// =====================================================================
// server.js — Selene Backend API (ประกอบทุกส่วนเข้าด้วยกัน)
// ---------------------------------------------------------------------
//  ฐานข้อมูล:  PostgreSQL (DATABASE_URL) หรือ PGlite ในเครื่อง — ดู src/pg/db.js
//  auth:      /api/auth/*          src/routes/auth.js
//  wallet:    /api/wallet*         src/routes/wallet.js
//  AI:        /api/ai/*            (ด้านล่าง) · AI ในตลาดอยู่ที่ src/market/ai.js
//  market:    /api/market/*        src/market/routes.js
//  admin:     /api/admin/*         src/routes/admin.js
//  history:   /api/history*        src/routes/history.js
//  ค่าตั้งระบบที่แก้ได้ขณะรัน (เปิด/ปิด AI, ตลาด, ระบบเงิน, ประกาศ, ปิดปรับปรุง) — src/settings.js
// =====================================================================

import http from "node:http";
import "dotenv/config";
import "./src/config-check.js"; // ต้องมาก่อน import อื่น — ค่าอันตรายใน production = ไม่เปิดเซิร์ฟเวอร์
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import helmet from "helmet";

import { initDb, closeDb, dbKind, q } from "./src/pg/db.js";
import * as R from "./src/pg/repo.js";
import { importJsonIfNeeded } from "./src/pg/importJson.js";
import { hashPassword, verifyToken } from "./src/auth.js";
import { allowedOrigins, isProd, listenHost, parseTrustProxy, seedAdminEnabled } from "./src/security.js";
import { auth, requireAdmin, createAuthRouter, findUser, setAuthHooks, sendVerifyFor } from "./src/routes/auth.js";
import { createPrivacyRouter } from "./src/routes/privacy.js";
import { createHistoryRouter } from "./src/routes/history.js";
import { sendMail, demoLinks, mailMode } from "./src/mail/mailer.js";
import { render } from "./src/mail/templates.js";
import { createWalletRouter, chargeAction, refundCharge } from "./src/routes/wallet.js";
import { createPaymentsRouter } from "./src/routes/payments.js";
import { createMembershipRouter, createAdminMembershipRouter } from "./src/routes/membership.js";
import { sweepMemberships, releaseDailyPerk } from "./src/membership.js";
import { sweepReferrals } from "./src/referral.js";
import { createAdminRouter, recordJob } from "./src/routes/admin.js";
import { sweepPayments } from "./src/payments/service.js";
import { paymentConfig } from "./src/payments/providers.js";
import { createMarketRouter } from "./src/market/routes.js";
import { rateLimit, internalCaller } from "./src/market/ratelimit.js";
import { pickModel, reserveAiUse, releaseAiUse, streamText, MAX_OUTPUT } from "./src/ai.js";
import { getSettings, publicSettings } from "./src/settings.js";
import { serveUploads, backfillUploads, sweepUploads } from "./src/market/uploads.js";
import { sweepOrders } from "./src/market/service.js";
import { sweepReturns } from "./src/market/returns.js";
import { sweepReviewUploads } from "./src/market/reviews.js";
import { requestId, accessLog, log, normPath } from "./src/ops/log.js";
import { noteServerError } from "./src/ops/errors.js";
import { clientErrorBody, createClientErrorRouter, createOpsAdminRouter } from "./src/routes/ops.js";
import { createAdminOpsRouter } from "./src/routes/adminOps.js";
import { createChatRouter } from "./src/routes/chat.js";
import * as chatStore from "./src/chatMemory.js";
import { analyticsBody, createAnalyticsRouter } from "./src/analytics.js";
import { createPushRouter } from "./src/push/routes.js";
import { pushConfig, pushPublicConfig, startPushScheduler } from "./src/push/service.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 8787;
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// query string แบบเรียบ (a=1&b=2) — ไม่ให้ ?x[y]=1 กลายเป็น object ที่โค้ดไม่ได้คาดไว้
app.set("query parser", "simple");

// ---------- request id + access log (src/ops/log.js) ----------
// 5xx ที่ route ตอบเองโดยไม่ throw ก็ถูกเก็บเข้ามุมมอง error ของแอดมินด้วย (ตัดสินตอนตอบเสร็จ)
app.use(requestId);
app.use(accessLog({ onFinish: (req, res) => res.statusCode >= 500 && noteServerError(req, res, null) }));

// ---------- security headers ----------
app.use(
  helmet({
    contentSecurityPolicy: false, // เป็น API (ตอบ JSON/ข้อความ) ไม่ได้เสิร์ฟ HTML
    crossOriginResourcePolicy: { policy: "cross-origin" }, // ให้ frontend คนละ origin อ่านได้
  })
);

// ---------- proxy (ดู TRUST_PROXY ใน .env.example) ----------
const trustProxy = parseTrustProxy();
if (trustProxy !== false) app.set("trust proxy", trustProxy);

// ---------- CORS ----------
// อนุญาตเฉพาะโดเมนหน้าเว็บที่ตั้งไว้ + ส่ง cookie ได้ (refresh token อยู่ใน cookie HttpOnly)
const cors_ = allowedOrigins();
app.use(
  cors({
    origin: cors_.any ? true : cors_.list,
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization", "X-Selene-Auth"],
    exposedHeaders: ["Retry-After", "Content-Disposition", "X-Request-Id"],
  })
);
app.use("/api/client-errors", clientErrorBody); // รายงาน error จากหน้าเว็บ: body ≤ 8 KB (ต้องมาก่อนตัวหลัก)
// สถิติการใช้งาน: อ่าน body เองแบบจำกัด 4 KB (ต้องมาก่อน express.json — ดู src/analytics.js)
app.use("/api/analytics", analyticsBody);
app.use(express.json({ limit: "1mb" }));

// API ตอบข้อมูลส่วนตัว — ห้ามแคชระหว่างทาง (proxy/เบราว์เซอร์ที่ใช้ร่วมกัน)
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

// เพดานรวมต่อ IP กันยิงถล่ม (ตัวจำกัดเฉพาะจุดเข้มกว่านี้อยู่ที่แต่ละ route)
const apiIpLimit = rateLimit({ name: "api-ip", windowMs: 60 * 1000, max: 600, key: (req) => req.ip });
// คำขอจาก server ของ Next (X-Internal-Key ถูกต้อง) ไม่นับรวมกับ IP ผู้ใช้ — มีถังของตัวเองใน limits.publicRead
app.use("/api", (req, res, next) => (internalCaller(req) ? next() : apiIpLimit(req, res, next)));

// ================= health / ค่าตั้งสาธารณะ =================
// health ตอบแค่ว่ายังมีชีวิต — รายละเอียดระบบ (ฐานข้อมูล, key, อีเมล) ดูได้ที่ /api/admin/system เท่านั้น
app.get("/api/health", (req, res) => res.json({ ok: true, time: Date.now() }));
// push = { publicKey } เมื่อตั้ง VAPID ครบ (ไม่ตั้ง = null → หน้าเว็บซ่อนการตั้งค่าแจ้งเตือน)
app.get("/api/config", wrap(async (req, res) => res.json({ ...publicSettings(await getSettings()), push: pushPublicConfig() })));

// ---------- ปิดปรับปรุง ----------
// ผู้ใช้ทั่วไปเรียก API ไม่ได้ (ยกเว้นล็อกอิน/ค่าตั้ง/health) · แอดมินใช้ได้ตามปกติเพื่อแก้ไขระบบ
const MAINT_OPEN = [/^\/api\/(health|config|legal)$/, /^\/api\/auth\//, /^\/api\/payments\/webhook\//];
app.use("/api", wrap(async (req, res, next) => {
  if (!(await getSettings()).maintenance) return next();
  if (MAINT_OPEN.some((re) => re.test(req.baseUrl + req.path))) return next();
  const header = req.headers.authorization || "";
  const payload = verifyToken(header.startsWith("Bearer ") ? header.slice(7) : "");
  const user = payload && (await findUser(payload.sub));
  if (user?.role === "admin" && user.status !== "suspended") return next();
  res.set("Retry-After", "300");
  res.status(503).json({ error: "maintenance" });
}));

// ================= auth / wallet =================
// อีเมลยืนยัน/รีเซ็ต: ส่งอีเมลเสมอ · คืน token ให้หน้าเว็บแสดงลิงก์เฉพาะโหมดสาธิต (ยังไม่ตั้ง SMTP_URL)
setAuthHooks({
  onVerifyToken: async (user, token) => {
    await sendMail({ to: user.email, ...render("verify", { lang: user.lang, name: user.name, token }) });
    return demoLinks() ? { verifyToken: token } : {};
  },
  onResetToken: async (user, token) => {
    await sendMail({ to: user.email, ...render("reset", { lang: user.lang, name: user.name, token }) });
    return demoLinks() ? { resetToken: token } : {};
  },
  // สมัครซ้ำด้วยอีเมลที่มีบัญชีแล้ว: ยังไม่ยืนยัน → ส่งลิงก์ยืนยันใหม่ · ยืนยันแล้ว → แจ้งว่ามีบัญชีอยู่แล้ว
  onExistingSignup: async (user) => {
    if (user.deletedAt || user.status === "suspended" || !user.email.includes("@")) return;
    if (!user.verified) return void (await sendVerifyFor(user));
    await sendMail({ to: user.email, ...render("accountExists", { lang: user.lang, name: user.name }) });
  },
});
app.use("/api/auth", createAuthRouter());
app.use("/api/auth/oauth", (await import("./src/routes/oauth.js")).createOAuthRouter()); // Google / Facebook / LINE
app.use("/api", createPrivacyRouter());
app.use("/api", createHistoryRouter()); // ประวัติการดูดวง + บันทึก (src/routes/history.js)
app.use("/api", createWalletRouter());
app.use("/api/payments", createPaymentsRouter());
app.use("/api", createMembershipRouter()); // สมาชิก Selene Plus + ชวนเพื่อน (src/routes/membership.js)
app.use("/api/chat", createChatRouter()); // บทสนทนา + ความจำของแชท (src/routes/chat.js)
app.use("/api/client-errors", createClientErrorRouter());
app.use("/api/push", createPushRouter()); // แจ้งเตือน Web Push (src/push/)

// ================= สถิติการใช้งานแบบรวมยอด (ไม่ระบุตัวตน — ไม่ต้องล็อกอิน) =================
app.use("/api", createAnalyticsRouter());

// ================= บันทึกสถิติการดูดวง =================
// "ai" ไม่อยู่ในรายการ — สถิติ AI บันทึกโดยเซิร์ฟเวอร์เองตอนเรียก AI (ปลอมยอด/เผาโควตาไม่ได้)
const EVENT_TYPES = ["tarot", "poker", "birthday", "phone"];
const eventLimit = rateLimit({ name: "events", windowMs: 60 * 1000, max: 60 });
app.post("/api/events", auth, eventLimit, wrap(async (req, res) => {
  const type = EVENT_TYPES.includes(req.body?.type) ? req.body.type : "tarot";
  await q(`insert into events (email, name, type, ts) values ($1,$2,$3,$4)`, [req.user.email, req.user.name, type, Date.now()]);
  res.json({ ok: true });
}));

// ================= AI ทำนาย / แชท (Claude ผ่าน src/ai.js) =================
// ลำดับต่อคำขอ: เปิดใช้อยู่ไหม → จำกัดความถี่ → จองโควตารายวัน → หักโทเคน (ฝั่ง server) → สตรีม
// ล้มเหลวก่อนได้ข้อความแรก (หรือผู้ใช้กดหยุดก่อนได้อะไรเลย) → คืนโทเคน + คืนโควตา
const aiLimit = rateLimit({ name: "ai-core", windowMs: 60 * 1000, max: 12 });

// onComplete(text) — เรียกเมื่อได้คำตอบ (ครบ หรือบางส่วนถ้าผู้ใช้กดหยุด) ก่อนปิดการตอบ — ใช้บันทึกบทสนทนา
async function runAi(req, res, { feature, action, system, prompt, messages, maxTokens, perk, onComplete }) {
  const settings = await getSettings();
  if (!settings.aiEnabled) return res.status(503).json({ error: "ai_disabled" });
  const model = pickModel(req.body?.model, settings.aiModels);

  const reservation = await reserveAiUse(req.user, model, feature);
  if (!reservation) return res.status(429).json({ error: "daily_limit_reached" });

  const charge = await chargeAction(req.user.email, action, { perk }).catch(async (err) => {
    await releaseAiUse(reservation);
    throw err;
  });
  if (charge.short) {
    await releaseAiUse(reservation);
    return res.status(402).json({ error: "insufficient_tokens", cost: charge.cost, balance: charge.balance });
  }

  // ผู้ใช้ปิดหน้า/กดหยุด → ยกเลิกคำขอไป Claude ด้วย (ไม่เสียค่าใช้จ่ายต่อ)
  const ac = new AbortController();
  res.on("close", () => {
    if (!res.writableFinished) ac.abort();
  });

  let started = false;
  let full = "";
  const undo = async (why) => {
    if (charge.charged) await refundCharge(req.user.email, charge.ledgerId, why).catch((e) => console.error("[ai refund]", e.message));
    if (charge.perk) await releaseDailyPerk(req.user.email); // สิทธิ์ AI ไพ่ประจำวันฟรีของสมาชิก — คืนให้ใช้ใหม่ได้
    await releaseAiUse(reservation);
  };
  try {
    await streamText({
      model,
      system,
      prompt,
      messages,
      maxTokens,
      signal: ac.signal,
      onText: (chunk) => {
        // ส่ง header ตอนได้ข้อความแรก — ถ้าพลาดก่อนหน้านั้นยังตอบเป็น JSON error ได้
        if (!started) {
          started = true;
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.setHeader("X-Accel-Buffering", "no"); // ให้ Nginx ส่งต่อทีละส่วน ไม่รอครบ
        }
        full += chunk;
        res.write(chunk);
      },
    });
  } catch (err) {
    if (!started) {
      await undo(ac.signal.aborted ? "client_aborted" : err.code || "upstream_error");
      if (ac.signal.aborted || res.writableEnded) return;
      return res.status(err.status || 502).json({ error: err.code || "upstream_error" });
    }
    // สตรีมไปแล้วบางส่วน — จบเท่าที่ได้ (ผู้ใช้ได้คำตอบไปแล้ว จึงไม่คืนเงิน)
  }
  if (!started) {
    await undo("empty");
    if (!res.writableEnded && !ac.signal.aborted) return res.status(502).json({ error: "ai_empty" });
    return;
  }
  if (onComplete) await onComplete(full).catch((e) => console.error("[ai onComplete]", e.message));
  if (!res.writableEnded) res.end();
}

const SYSTEM_PROMPT =
  "You are a warm, insightful tarot, cartomancy and astrology reader. " +
  "Respond ONLY with the reading itself — no preamble, no reasoning, no meta-commentary, no headings. " +
  "Be poetic but clear, kind, and hopeful. Reply in the language requested by the user. " +
  "Keep it under about 400 words. Fortune-telling is for entertainment: never present predictions as certain.";

app.post("/api/ai/interpret", auth, aiLimit, wrap(async (req, res) => {
  const prompt = req.body?.prompt;
  if (!prompt || typeof prompt !== "string" || prompt.length > 8000) return res.status(400).json({ error: "bad_prompt" });
  // perk: "dailyCard" = AI อ่านไพ่ประจำวัน (สมาชิกฟรีวันละครั้ง — ตรวจสิทธิ์ฝั่ง server ใน chargeAction)
  const perk = req.body?.perk === "dailyCard" ? "dailyCard" : undefined;
  // สิทธิ์ฟรีใช้ได้กับคำขอไพ่ประจำวันสั้น ๆ เท่านั้น (ของจริงยาว ~400 ตัวอักษร) — กันเอาสิทธิ์ฟรีไปถามเรื่องยาวอื่น
  if (perk && (prompt.length > 800 || !/card of the day/i.test(prompt))) return res.status(400).json({ error: "bad_prompt" });
  await runAi(req, res, { feature: "reading", action: "ai", system: SYSTEM_PROMPT, prompt, maxTokens: MAX_OUTPUT.reading, perk });
}));

// ================= แชทกับ AI (บทสนทนาหลายรอบ) =================
// แบบใหม่: { conversationId, message } — ประวัติเก็บฝั่ง server (src/chatMemory.js) + ความจำข้ามวันใน system prompt
// แบบเดิม: { messages } — หน้าเว็บส่งประวัติมาทั้งชุด (ยังรับไว้เพื่อความเข้ากันได้ · ไม่บันทึก)
const CHAT_SYSTEM =
  "You are Selene, a warm and gentle moonlit fortune-teller living inside a fortune-telling app. " +
  "You chat about astrology, tarot, Thai numerology (lucky phone numbers, birth dates), dreams, " +
  "auspicious colors and days, and everyday worries, and you are happy to talk about anything else too. " +
  "Answer in the same language the user writes in. Keep replies conversational and fairly short " +
  "(a few short paragraphs at most) unless asked for more. Use plain text, no markdown headings or tables. " +
  "Fortune-telling is for entertainment: never present predictions as certain, and for health, legal or " +
  "money decisions gently suggest a qualified professional.";
const CHAT_MAX_TURNS = 40;
const CHAT_MAX_CHARS = 4000; // ต่อข้อความ
const CHAT_MAX_TOTAL = 40000; // ทั้งบทสนทนา

// ตรวจรูปบทสนทนา: user/assistant สลับกัน เริ่มและจบด้วย user — คืน null ถ้าไม่ถูกต้อง
function cleanChat(raw) {
  if (!Array.isArray(raw) || !raw.length || raw.length > CHAT_MAX_TURNS) return null;
  let total = 0;
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const m = raw[i];
    const role = i % 2 === 0 ? "user" : "assistant";
    if (!m || m.role !== role || typeof m.content !== "string") return null;
    const content = m.content.trim();
    if (!content || content.length > CHAT_MAX_CHARS) return null;
    total += content.length;
    out.push({ role, content });
  }
  if (out[out.length - 1].role !== "user" || total > CHAT_MAX_TOTAL) return null;
  return out;
}

app.post("/api/ai/chat", auth, aiLimit, wrap(async (req, res) => {
  const email = req.user.email;
  if (req.body?.conversationId !== undefined) {
    const id = req.body.conversationId;
    const turn = await chatStore.prepareTurn(email, id, req.body?.message);
    if (turn.error) return res.status(turn.status).json({ error: turn.error });
    const system = CHAT_SYSTEM + (await chatStore.memoryPrompt(email, id));
    return runAi(req, res, {
      feature: "chat",
      action: "chat",
      system,
      messages: turn.messages,
      maxTokens: MAX_OUTPUT.chat,
      onComplete: (reply) => chatStore.saveTurn(req.user, id, turn.text, reply),
    });
  }
  const messages = cleanChat(req.body?.messages);
  if (!messages) return res.status(400).json({ error: "bad_messages" });
  const system = CHAT_SYSTEM + (await chatStore.memoryPrompt(email));
  await runAi(req, res, { feature: "chat", action: "chat", system, messages, maxTokens: MAX_OUTPUT.chat });
}));

// ================= marketplace (ดู src/market/) =================
// ปิดตลาด (settings.marketEnabled=false): หยุด "การค้าใหม่" เท่านั้น — ออเดอร์/คืนสินค้า/ถอนเงินที่ค้างอยู่ยังทำต่อได้
// ปิด AI (settings.aiEnabled=false): ผู้ช่วย AI ในตลาดหยุดด้วย
const MARKET_NEW_TRADE = [
  ["POST", /^\/shops$/],
  ["PUT", /^\/cart$/],
  ["POST", /^\/cart\/items$/],
  ["POST", /^\/orders\/checkout$/],
  ["POST", /^\/seller\/products$/],
  ["POST", /^\/seller\/uploads$/],
  ["POST", /^\/ai\//],
];
app.use("/api/market", wrap(async (req, res, next) => {
  const s = await getSettings();
  if (req.method === "POST" && /^\/ai\//.test(req.path) && !s.aiEnabled) return res.status(503).json({ error: "ai_disabled" });
  if (!s.marketEnabled && MARKET_NEW_TRADE.some(([m, re]) => m === req.method && re.test(req.path))) {
    return res.status(503).json({ error: "market_disabled" });
  }
  next();
}));
app.use("/api/market", createMarketRouter({ auth, requireAdmin }));
serveUploads(app); // รูปสินค้า → /uploads/<ชื่อสุ่ม>

// ================= แอดมิน =================
app.use("/api/admin/ops", auth, requireAdmin, createOpsAdminRouter()); // error ล่าสุดในหน้าสถานะระบบ
app.use("/api/admin", auth, requireAdmin, createAdminRouter());
app.use("/api/admin", auth, requireAdmin, createAdminOpsRouter());
app.use("/api/admin", auth, requireAdmin, createAdminMembershipRouter()); // สมาชิก/ชวนเพื่อน: ดู · ให้ · เพิกถอน (มีเหตุผล + audit) // จัดการออเดอร์โดยตรง · รายงานการเงิน · สถิติการใช้งาน

// ---------- ไม่พบ route ----------
app.use("/api", (req, res) => res.status(404).json({ error: "not_found" }));

// ---------- ตัวดัก error สุดท้าย: ตอบ JSON เสมอ ไม่ส่ง stack trace ให้ client ----------
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "bad_json" });
  if (err?.type === "entity.too.large") return res.status(413).json({ error: "too_large" });
  // error ที่ระบุสถานะ 4xx มาเอง (เช่น express.static → 403/404) ส่งต่อตามนั้น
  const st = err?.status || err?.statusCode;
  if (st >= 400 && st < 500) return res.status(st).json({ error: st === 404 ? "not_found" : "bad_request" });
  log.error("unhandled error", { rid: req.id, method: req.method, path: normPath(req.originalUrl), err: err?.message, stack: err?.stack?.split("\n").slice(0, 6).join(" | ") });
  noteServerError(req, res, err);
  res.status(500).json({ error: "server_error", requestId: req.id }); // ผู้ใช้แจ้ง id นี้มา → ค้น log เจอ
});

// ---------- seed บัญชีแอดมินเริ่มต้น ----------
// ตอนพัฒนา: เปิดเป็นค่าเริ่มต้น (admin/admin ถ้าไม่ได้ตั้งรหัส — เซิร์ฟเวอร์โหมดนี้รับเฉพาะเครื่องตัวเอง)
// production: ปิดเป็นค่าเริ่มต้น — ถ้าตั้ง SEED_ADMIN=on ต้องมี SEED_ADMIN_PASSWORD ที่แข็งแรง (ไม่งั้น config-check ไม่ยอมเปิด)
async function seedAdmin() {
  if (!seedAdminEnabled()) return;
  const email = (process.env.SEED_ADMIN_EMAIL || "admin").trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || (isProd() ? "" : "admin");
  if (!password) return;
  if (await findUser(email)) return; // มีอยู่แล้ว ไม่ทับ
  await R.insert({ q, one: async (s, p) => (await q(s, p))[0] }, "users", {
    name: "Admin",
    email,
    passHash: await hashPassword(password),
    provider: "email",
    role: "admin",
    verified: true, // ข้ามการยืนยันอีเมล
  });
  // ไม่พิมพ์รหัสผ่านลง log ใน production
  console.log(isProd() ? `  ✦ สร้างบัญชีแอดมินให้แล้ว → ${email}` : `  ✦ สร้างบัญชีแอดมินให้แล้ว → ${email} / ${password}  (⚠ เปลี่ยนก่อนใช้จริง)`);
}

// งานตามเวลา — แต่ละงานแยกกัน งานหนึ่งพังไม่ลากงานอื่น · ไม่ซ้อนรอบ (รอบก่อนยังไม่จบ = ข้าม)
const JOBS = [
  ["orders", sweepOrders],
  ["returns", sweepReturns],
  ["payments", sweepPayments],
  ["memberships", sweepMemberships], // โทเคนรายเดือน + อีเมลเตือนหมดอายุ
  ["referrals", sweepReferrals],
  ["uploads", sweepUploads],
  ["reviewUploads", sweepReviewUploads],
];
let sweeping = false;
async function sweepAll() {
  if (sweeping) return;
  sweeping = true;
  try {
    for (const [name, fn] of JOBS) {
      const t0 = Date.now();
      try {
        await fn();
        recordJob(name, { ok: true, ms: Date.now() - t0 });
      } catch (e) {
        console.error(`sweep ${name}`, e.message);
        recordJob(name, { ok: false, ms: Date.now() - t0, error: e.message });
      }
    }
  } finally {
    sweeping = false;
  }
}

let server = null;
async function start() {
  await initDb();
  console.log(`✦ database: ${dbKind()}`);

  // ย้ายข้อมูลจาก db.json (ระบบเก่า) ครั้งแรกที่เปิดด้วยฐานข้อมูลใหม่
  if (process.env.DATA_DIR !== "memory") {
    const res = await importJsonIfNeeded({ dataDir: process.env.DATA_DIR || join(__dirname, "data") });
    if (res.imported) console.log(`  ✦ นำเข้าข้อมูลจาก db.json แล้ว`, res.counts, `→ สำรองไว้ที่ ${res.backup}`);
  }
  await seedAdmin();
  await backfillUploads().catch((e) => console.error("backfill uploads", e.message));

  // ยกเลิกออเดอร์ที่ผู้ขายไม่รับใน 48 ชม. / ปิดออเดอร์ที่ผู้ซื้อไม่ยืนยันใน 7 วัน / คืนสินค้า / เติมเงินที่ค้าง / รูปที่ไม่ได้ใช้
  setInterval(sweepAll, 60 * 1000).unref();
  // แจ้งเตือน Web Push ตามเวลา (ไพ่ประจำวัน / วันพระ) — ส่งซ้ำไม่ได้เพราะจองในตาราง push_sent ก่อนส่ง
  if (pushConfig().enabled) startPushScheduler({ onResult: (r) => recordJob("push", r) });

  const host = listenHost();
  server = app.listen(PORT, host, () => {
    console.log(`✦ Selene backend running on http://${host === "0.0.0.0" ? "localhost" : host}:${PORT}`);
    console.log(`  ✦ อีเมล: ${mailMode()}${mailMode() === "outbox" ? " (ยังไม่ตั้ง SMTP_URL — อีเมลถูกเขียนลง data/outbox และแสดงลิงก์บนหน้าจอแทน)" : ""}`);
    const pc = paymentConfig();
    console.log(pc.provider ? `  ✦ เติมเงิน: ${pc.provider} (${pc.methods.join(", ")})` : "  ✦ เติมเงิน: ปิดอยู่ (ตั้ง PAYMENT_PROVIDER=mock เพื่อทดลอง หรือ omise เพื่อใช้จริง)");
    console.log(pushConfig().enabled ? "  ✦ แจ้งเตือน Web Push: เปิด" : "  ✦ แจ้งเตือน Web Push: ปิดอยู่ (ตั้ง VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT — ดู README)");
    if (!process.env.ANTHROPIC_API_KEY) {
      console.warn("  ⚠ ยังไม่ได้ตั้ง ANTHROPIC_API_KEY ใน .env — ฟีเจอร์ AI จะยังใช้ไม่ได้");
    }
  });
  servers.push(server);
  // โหมดพัฒนา (ไม่ได้ตั้ง HOST): รับทั้ง 127.0.0.1 และ ::1 — "localhost" ในบางเครื่อง/บางโปรแกรม resolve เป็น IPv6
  // ยังเป็น loopback ทั้งคู่ (คนในเครือข่ายเดียวกันต่อไม่ได้) · เครื่องที่ไม่มี IPv6 ก็ข้ามไปเงียบ ๆ
  if (!process.env.HOST && host === "127.0.0.1") {
    const v6 = harden(http.createServer(app));
    v6.on("error", () => {});
    v6.listen(PORT, "::1", () => servers.push(v6));
  }
  harden(server);
}
const servers = [];
// กันคำขอค้างตลอดไป (สตรีม AI ยาวสุดราว 2 นาที)
function harden(s) {
  s.requestTimeout = 5 * 60 * 1000;
  s.headersTimeout = 65 * 1000;
  s.keepAliveTimeout = 61 * 1000;
  return s;
}

// ---------- ปิดเซิร์ฟเวอร์อย่างนุ่มนวล (deploy ใหม่ / Ctrl+C) ----------
// หยุดรับคำขอใหม่ → รอคำขอที่ค้างจบ (สูงสุด 10 วิ) → ปิดฐานข้อมูล
let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`\n✦ ได้รับ ${signal} — กำลังปิดเซิร์ฟเวอร์…`);
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  try {
    await Promise.all(servers.map((s) => new Promise((r) => s.close(() => r()))));
    await closeDb();
  } catch (e) {
    console.error("shutdown", e.message);
  }
  process.exit(0);
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
// error ที่หลุดมาโดยไม่มีใครจับ — เขียน log ไว้ ไม่ปล่อยให้เงียบ (ไม่ปิดเซิร์ฟเวอร์เพราะ promise เดียว)
process.on("unhandledRejection", (err) => console.error("[unhandledRejection]", err?.message || err));

start().catch((err) => {
  console.error("✗ เริ่มเซิร์ฟเวอร์ไม่สำเร็จ:", err);
  process.exit(1);
});
