// =====================================================================
// routes/auth.js — สมัคร / ยืนยันอีเมล / เข้าสู่ระบบ / ต่ออายุ / ลืมรหัสผ่าน / ความปลอดภัยบัญชี
// ---------------------------------------------------------------------
// access token อายุสั้น (15 นาที, JWT) — หน้าเว็บถือไว้ในหน่วยความจำเท่านั้น
//   • มี ep (session_epoch) — ระงับบัญชี/เปลี่ยนรหัส/ออกทุกเครื่อง แล้ว token เก่าใช้ไม่ได้ทันที
// refresh token — อยู่ใน cookie แบบ HttpOnly (JavaScript อ่านไม่ได้ → XSS ขโมยไม่ได้)
//   • ฐานข้อมูลเก็บแค่ค่า hash (ข้อมูลรั่วก็เอาไปใช้ต่อไม่ได้)
//   • เปลี่ยนใหม่ทุกครั้งที่ต่ออายุ (rotation) — ตัวเก่ายังใช้ได้อีก 30 วิ เผื่อหลายแท็บต่ออายุพร้อมกัน
//   • ตัวเก่าที่ถูกใช้ซ้ำหลัง 30 วิ = มีคนขโมย cookie ไป → เพิกถอนทั้ง "สาย" (family) ของ session นั้น
//   • /refresh /logout /logout-all ต้องมี header X-Selene-Auth: 1 → เว็บอื่นยิงข้ามโดเมนไม่ได้ (กัน CSRF)
// token ยืนยันอีเมล / รีเซ็ตรหัส เก็บแบบ hash ในตาราง auth_tokens ใช้ได้ครั้งเดียว
// 2FA (TOTP): เปิดใช้แล้ว → /login ไม่ออก token แต่ตอบ { mfaRequired, mfaToken } (อายุ 5 นาที ใช้ได้ครั้งเดียว)
//   แล้ว /login/mfa รับ mfaToken + รหัส 6 หลัก (หรือรหัสกู้คืน) จึงออก token ให้ — ตั้งค่าที่ routes/mfa.js
// =====================================================================

import { createHash, randomBytes } from "node:crypto";
import { Router } from "express";
import * as db from "../pg/db.js";
import * as R from "../pg/repo.js";
import { hashPassword, verifyPassword, burnPasswordCheck, signAccessToken, verifyToken, isAdminIdentity, publicUser } from "../auth.js";
import { rateLimit } from "../market/ratelimit.js";
import * as opsAlerts from "../ops/alerts.js";
import { isProd } from "../security.js";
import { getSettings } from "../settings.js";
import { validateName, validateEmail, validatePassword, normLang } from "../validate.js";
import { recordConsent } from "./privacy.js";
import { adminRequireMfa } from "../mfa.js";
import * as MFA from "../mfaStore.js";
import { mountMfaRoutes } from "./mfa.js";
import * as REF from "../referral.js";

const now = () => Date.now();
const REFRESH_TTL = 30 * 24 * 60 * 60 * 1000; // 30 วัน ("จดจำฉันไว้")
const SESSION_TTL = 24 * 60 * 60 * 1000; // 1 วัน (ไม่ติ๊กจดจำ — cookie หายเมื่อปิดเบราว์เซอร์อยู่แล้ว)
// ช่วงผ่อนผันหลังหมุน token (ปรับได้เฉพาะตอนพัฒนา/เทสต์ด้วย REFRESH_GRACE_MS)
const ROTATE_GRACE = !isProd() && Number(process.env.REFRESH_GRACE_MS) > 0 ? Number(process.env.REFRESH_GRACE_MS) : 30 * 1000;
export const VERIFY_TTL = 24 * 60 * 60 * 1000;
export const RESET_TTL = 30 * 60 * 1000;

// ค่าจาก body ต้องเป็นข้อความเท่านั้น (ตัวเลข/อาร์เรย์/อ็อบเจ็กต์ = ถือว่าว่าง) — กัน 500 จาก .trim() ของชนิดอื่น
const str = (v, max = 1000) => (typeof v === "string" ? v.slice(0, max) : "");
const normEmail = (v) => str(v, 320).trim().toLowerCase();

export const findUser = (email) => R.get(db, "users", normEmail(email));

// ---------- middleware ----------
// ตรวจ token + ผู้ใช้ยังอยู่ + ไม่ถูกระงับ + epoch ตรง (ยังไม่ถูกเพิกถอน)
export async function auth(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    const payload = verifyToken(token);
    const user = payload && (await findUser(payload.sub));
    if (!user || (payload.ep || 0) !== (user.sessionEpoch || 0)) return res.status(401).json({ error: "unauthorized" });
    if (user.status === "suspended") return res.status(403).json({ error: "account_suspended", reason: user.statusReason || "" });
    req.user = user;
    touchSeen(user);
    next();
  } catch (err) {
    next(err);
  }
}

// บันทึก "เห็นล่าสุด" อย่างมากนาทีละครั้งต่อคน (ไม่เขียนฐานข้อมูลทุกคำขอ)
const seenAt = new Map();
function touchSeen(user) {
  const t = now();
  if (t - (seenAt.get(user.email) || 0) < 60_000) return;
  seenAt.set(user.email, t);
  if (seenAt.size > 50_000) seenAt.clear();
  db.q(`update users set last_seen_at = now() where email = $1`, [user.email]).catch(() => {});
}

// ADMIN_REQUIRE_MFA เปิดอยู่ (ค่าเริ่มต้นใน production) → แอดมินที่ยังไม่เปิด 2FA ใช้ API แอดมินไม่ได้
// ตอบ 403 mfa_setup_required ให้หน้าคอนโซลพาไปตั้งค่า 2FA (การตั้งค่าอยู่ที่ /api/auth/mfa ไม่ติดเงื่อนไขนี้)
export async function requireAdmin(req, res, next) {
  try {
    if (req.user.role !== "admin") return res.status(403).json({ error: "forbidden" });
    if (adminRequireMfa() && !(await MFA.mfaEnabled(db, req.user.email))) return res.status(403).json({ error: "mfa_setup_required" });
    next();
  } catch (err) {
    next(err);
  }
}

// ---------- refresh token ใน cookie ----------
export const REFRESH_COOKIE = "selene_rt";
export const hashToken = (t) => createHash("sha256").update(String(t)).digest("hex");

// SameSite: lax (ค่าเริ่มต้น) ใช้ได้เมื่อหน้าเว็บกับ API อยู่โดเมนหลักเดียวกัน เช่น example.com + api.example.com
// ถ้าอยู่คนละโดเมนจริง ๆ ต้องตั้ง COOKIE_SAMESITE=none (ซึ่งบังคับ Secure และเบราว์เซอร์บางตัวบล็อก cookie ข้ามเว็บ)
function cookieOptions() {
  const sameSite = (process.env.COOKIE_SAMESITE || "lax").toLowerCase() === "none" ? "None" : "Lax";
  const secure = isProd() || sameSite === "None" || (process.env.COOKIE_SECURE || "").toLowerCase() === "on";
  return { sameSite, secure };
}

function setRefreshCookie(res, token, persistent) {
  const { sameSite, secure } = cookieOptions();
  const parts = [`${REFRESH_COOKIE}=${token}`, "Path=/api/auth", "HttpOnly", `SameSite=${sameSite}`];
  if (secure) parts.push("Secure");
  if (persistent) parts.push(`Max-Age=${Math.floor(REFRESH_TTL / 1000)}`);
  res.append("Set-Cookie", parts.join("; "));
}

function clearRefreshCookie(res) {
  const { sameSite, secure } = cookieOptions();
  res.append("Set-Cookie", `${REFRESH_COOKIE}=; Path=/api/auth; HttpOnly; SameSite=${sameSite}${secure ? "; Secure" : ""}; Max-Age=0`);
}

function readCookie(req, name) {
  for (const part of String(req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return "";
      }
    }
  }
  return "";
}

// header นี้ทำให้เบราว์เซอร์ต้องถาม CORS ก่อน (preflight) — เว็บที่ไม่ได้อยู่ใน CORS_ORIGIN จึงสั่งแทนผู้ใช้ไม่ได้
export function requireAuthHeader(req, res, next) {
  if (req.get("X-Selene-Auth") !== "1") return res.status(403).json({ error: "csrf_header_required" });
  next();
}

const uaOf = (req) => str(req.get("user-agent"), 300);

// ออก access + refresh token ใหม่ · family = สายของ session เดียวกัน (สืบทอดตอน rotate)
export async function issueTokens(req, res, user, persistent, family = randomBytes(16).toString("hex")) {
  const accessToken = signAccessToken(user);
  const refreshToken = randomBytes(48).toString("hex");
  const t = now();
  await db.q(`delete from refresh_tokens where expires <= $1`, [t]);
  await db.q(
    `insert into refresh_tokens (token, email, expires, persistent, family, created_at, ip, ua) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [hashToken(refreshToken), user.email, t + (persistent ? REFRESH_TTL : SESSION_TTL), persistent, family, t, req.ip || null, uaOf(req)]
  );
  setRefreshCookie(res, refreshToken, persistent);
  return accessToken;
}

// เพิกถอนทุก session ของผู้ใช้ + ทำให้ access token ที่ออกไปแล้วใช้ไม่ได้ทันที — คืนผู้ใช้ที่อัปเดตแล้ว
export async function revokeAllSessions(c, email) {
  await c.q(`delete from refresh_tokens where email = $1`, [email]);
  return R.fromRow("users", await c.one(`update users set session_epoch = session_epoch + 1 where email = $1 returning *`, [email]));
}

// ---------- token ยืนยันอีเมล / รีเซ็ตรหัส (เก็บแบบ hash) ----------
export async function makeAuthToken(kind, email, ttl) {
  await db.q(`delete from auth_tokens where expires <= $1`, [now()]);
  // ลิงก์รีเซ็ตใช้ได้ทีละอันเดียว — ขอใหม่แล้วอันเก่าใช้ไม่ได้
  if (kind === "reset") await db.q(`delete from auth_tokens where email = $1 and kind = 'reset'`, [email]);
  const token = randomBytes(24).toString("hex");
  await db.q(`insert into auth_tokens (token, kind, email, expires) values ($1,$2,$3,$4)`, [hashToken(token), kind, email, now() + ttl]);
  return token;
}

// ใช้ token ได้ครั้งเดียว — ลบทิ้งทันทีในคำสั่งเดียวกับที่อ่าน
async function consumeAuthToken(kind, token) {
  const raw = str(token, 200);
  if (!raw) return null;
  const row = await db.one(`delete from auth_tokens where token = $1 and kind = $2 returning email, expires`, [hashToken(raw), kind]);
  return row && Number(row.expires) > now() ? row.email : null;
}

// ---------- ล็อกเมื่อกรอกรหัสผิดบ่อย (ตาราง login_fails — รีสตาร์ตแล้วไม่หาย) ----------
// นับแยกตาม "อีเมล + IP" → คนแปลกหน้ากรอกผิดใส่อีเมลเรา ไม่ทำให้เราเองถูกล็อก (กันใช้การล็อกกลั่นแกล้ง)
// ผิดครบ 5 ครั้ง → ล็อก 1 นาที แล้วยาวขึ้นเท่าตัวทุกรอบที่ผิดซ้ำ (สูงสุด 15 นาที)
// การเดารหัสจากหลาย IP ใส่บัญชีเดียวถูกจำกัดอีกชั้นด้วย rate limit ต่ออีเมล (login-email ด้านล่าง)
const MAX_FAILS = 5;
const LOCK_BASE_MS = 60 * 1000;
const LOCK_MAX_MS = 15 * 60 * 1000;
const FAIL_MEMORY_MS = 60 * 60 * 1000;
const failKey = (email, req) => `${email}|${req.ip || "?"}`;

async function lockedFor(key) {
  const f = await db.one(`select lock_until from login_fails where email = $1`, [key]);
  const left = f ? Number(f.lock_until) - now() : 0;
  return left > 0 ? Math.ceil(left / 1000) : 0;
}
async function recordFail(key) {
  const t = now();
  const row = await db.one(`select count, locks, last_at from login_fails where email = $1`, [key]);
  const f = row && t - Number(row.last_at) <= FAIL_MEMORY_MS ? { count: Number(row.count), locks: Number(row.locks) } : { count: 0, locks: 0 };
  let lockUntil = 0;
  f.count++;
  if (f.count >= MAX_FAILS) {
    lockUntil = t + Math.min(LOCK_MAX_MS, LOCK_BASE_MS * 2 ** f.locks);
    f.locks++;
    f.count = 0;
  }
  await db.q(
    `insert into login_fails (email, count, locks, lock_until, last_at) values ($1,$2,$3,$4,$5)
     on conflict (email) do update set count = $2, locks = $3, lock_until = greatest(login_fails.lock_until, $4), last_at = $5`,
    [key, f.count, f.locks, lockUntil, t]
  );
  if (Math.random() < 0.02) db.q(`delete from login_fails where last_at < $1 and lock_until < $2`, [t - FAIL_MEMORY_MS, t]).catch(() => {});
}
const clearFails = (key) => db.q(`delete from login_fails where email = $1`, [key]);
// แอดมินปลดล็อกให้ — ล้างทุก IP ของอีเมลนั้น + ตัวนับ 2FA
export const clearAllFails = (email) =>
  db.q(`delete from login_fails where email like $1 or email = $2`, [email.replace(/[\\%_]/g, (m) => "\\" + m) + "|%", mfaFailKey(email)]);

// ---------- ตัวนับการเดารหัส 2FA (ต่อบัญชี รวมทุก IP) — นับ "ก่อน" ตรวจรหัส ในคำสั่งเดียว ----------
// ถ้าอ่าน-แล้ว-เขียนแยกกัน คำขอที่ยิงพร้อมกันหลายร้อยครั้งจะผ่านด่านตรวจล็อกไปก่อนที่ใครจะบันทึกว่าผิด
// (ฐานข้อมูลจริงมีหลาย connection) → จองสิทธิ์เดา 1 ครั้งแบบ atomic: เกินโควตาแล้วล็อกทันที ทุกคำขอที่ตามมาถูกปฏิเสธ
// ถูกต้อง → ล้างตัวนับ · ผิด → ตัวนับคงไว้ (นับไปแล้วตอนจอง)
async function reserveMfaAttempt(email) {
  const key = mfaFailKey(email);
  const t = now();
  const row = await db.one(
    `insert into login_fails (email, count, locks, lock_until, last_at) values ($1, 1, 0, 0, $2)
     on conflict (email) do update set
       count = case when login_fails.last_at < $2 - $3 then 1 else login_fails.count + 1 end,
       locks = case when login_fails.last_at < $2 - $3 and login_fails.lock_until < $2 then 0 else login_fails.locks end,
       last_at = $2
     returning count, locks, lock_until`,
    [key, t, FAIL_MEMORY_MS]
  );
  if (Number(row.lock_until) > t) return Math.ceil((Number(row.lock_until) - t) / 1000);
  if (Number(row.count) > MAX_FAILS) {
    // คำขอแรกที่เกินโควตาเป็นคนตั้งเวลาล็อก (เงื่อนไข count > MAX ทำให้มีแค่คำขอเดียวที่อัปเดตสำเร็จ)
    const lockMs = Math.min(LOCK_MAX_MS, LOCK_BASE_MS * 2 ** Number(row.locks));
    await db.q(`update login_fails set lock_until = $2, locks = locks + 1, count = 0 where email = $1 and count > $3`, [key, t + lockMs, MAX_FAILS]);
    return Math.ceil(lockMs / 1000);
  }
  return 0;
}

// ประวัติการเข้าสู่ระบบ (ให้แอดมินตรวจเหตุผิดปกติ / ผู้ใช้ถูกเดารหัส)
export async function logLogin(email, ok, reason, req) {
  await db.q(`insert into login_history (email, ok, reason, ip, ua) values ($1,$2,$3,$4,$5)`, [email.slice(0, 254), ok, reason || null, req.ip || null, uaOf(req)]).catch(() => {});
  if (Math.random() < 0.01) db.q(`delete from login_history where at < now() - interval '180 days'`).catch(() => {});
}

// ---------- จำกัดจำนวนคำขอ (ต่อ IP และต่ออีเมล) ----------
// กันการเดารหัสไล่หลายบัญชี, สมัครสแปม, และยิงอีเมลรีเซ็ต/ยืนยันใส่ใครคนหนึ่งรัว ๆ
// ปิดได้ด้วย MARKET_RATE_LIMIT=off เหมือนตัวอื่น (ใช้ตอนรันเทสต์ — production ไม่ยอมเปิดถ้าตั้งไว้)
const MIN = 60 * 1000;
const byIp = (req) => req.ip;
const byEmail = (req) => normEmail(req.body?.email) || req.ip;
const byUser = (req) => req.user?.email || req.ip;
const authLimits = {
  login: rateLimit({ name: "auth-login", windowMs: 15 * MIN, max: 30, key: byIp }),
  loginEmail: rateLimit({ name: "auth-login-email", windowMs: 15 * MIN, max: 40, key: byEmail }),
  register: rateLimit({ name: "auth-register", windowMs: 60 * MIN, max: 10, key: byIp }),
  mailIp: rateLimit({ name: "auth-mail-ip", windowMs: 15 * MIN, max: 10, key: byIp }),
  mailEmail: rateLimit({ name: "auth-mail-email", windowMs: 60 * MIN, max: 3, key: byEmail }),
  token: rateLimit({ name: "auth-token", windowMs: 15 * MIN, max: 30, key: byIp }),
  refresh: rateLimit({ name: "auth-refresh", windowMs: MIN, max: 60, key: byIp }),
  account: rateLimit({ name: "auth-account", windowMs: 15 * MIN, max: 10, key: byUser }),
  mfa: rateLimit({ name: "auth-mfa", windowMs: 15 * MIN, max: 30, key: byIp }),
};
// กรอกรหัส 2FA ผิด: นับเข้าตัวล็อกเดิม (อีเมล+IP) และอีกตัวที่นับรวมทุก IP ของบัญชีนั้น
// (ไปถึงขั้นนี้ได้ต้องรู้รหัสผ่านแล้ว — ตัวนับรวมกันคนที่มีรหัสผ่านไล่เดารหัส 6 หลักจากหลาย IP)
// แอดมินกด "ปลดล็อก" (clearAllFails) ล้างตัวนับนี้ให้ด้วย
// key คนละรูปแบบกับ "อีเมล|IP" — ปลอม X-Forwarded-For เป็น "mfa" ก็ชนตัวนับนี้ไม่ได้
const mfaFailKey = (email) => `mfa:${email}`;

// แอดมินตามรายชื่อใน ADMIN_EMAILS ได้สิทธิ์ตอนล็อกอิน — เฉพาะบัญชีที่ "ยืนยันอีเมลแล้ว" เท่านั้น
// (ใครก็สมัครด้วยอีเมลในรายชื่อได้ แต่คนที่เปิดกล่องจดหมายนั้นได้จริงเท่านั้นที่ยืนยันได้)
export async function resolveRole(user) {
  if (user && user.verified === true && isAdminIdentity(user.email) && user.role !== "admin") {
    opsAlerts.roleChanged({ actor: "ADMIN_EMAILS", target: user.email, from: user.role, to: "admin", via: "ADMIN_EMAILS" });
    return R.update(db, "users", user.email, { role: "admin" });
  }
  return user;
}

// hooks ให้ Lab 13 (อีเมล) ใส่การส่งอีเมลจริงได้ — ค่าเริ่มต้น: โหมดสาธิต คืน token ให้หน้าเว็บแสดงลิงก์
const hooks = {
  onVerifyToken: async (user, token) => ({ verifyToken: token }),
  onResetToken: async (user, token) => ({ resetToken: token }),
  // มีคนสมัครด้วยอีเมลที่มีบัญชีอยู่แล้ว → แจ้งเจ้าของอีเมล (ไม่บอกผู้สมัคร)
  onExistingSignup: async () => {},
};
export function setAuthHooks(h) {
  Object.assign(hooks, h);
}
// แอดมินสั่งส่งลิงก์รีเซ็ต/ยืนยันให้ผู้ใช้ (ใช้ hook เดียวกัน → ส่งอีเมลจริงตามโหมดของระบบ)
export async function sendResetFor(user) {
  return hooks.onResetToken(user, await makeAuthToken("reset", user.email, RESET_TTL));
}
export async function sendVerifyFor(user) {
  return hooks.onVerifyToken(user, await makeAuthToken("verify", user.email, VERIFY_TTL));
}

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

// ล็อกอินผ่านครบทุกขั้นแล้ว → ยกสิทธิ์ตาม ADMIN_EMAILS / บันทึกประวัติ / ออก token
async function completeLogin(req, res, user, persistent, extra = {}) {
  user = await resolveRole(user);
  await db.q(`update users set last_login_at = now(), last_login_ip = $2 where email = $1`, [user.email, req.ip || null]);
  await logLogin(user.email, true, null, req);
  const accessToken = await issueTokens(req, res, user, persistent);
  res.json({ accessToken, user: publicUser(user), ...extra });
}

export function createAuthRouter() {
  const r = Router();

  r.post("/register", authLimits.register, wrap(async (req, res) => {
    if (!(await getSettings()).signupsOpen) return res.status(403).json({ error: "signups_closed" });
    const name = str(req.body?.name, 200).trim();
    const email = normEmail(req.body?.email);
    const password = str(req.body?.password, 200);
    const err = validateName(name) || validateEmail(email) || validatePassword(password);
    if (err) return res.status(400).json({ error: err });
    // PDPA: ต้องยอมรับข้อกำหนดและนโยบายความเป็นส่วนตัวก่อนสมัคร · การตลาดเป็นทางเลือก (ไม่ติ๊กไว้ให้)
    if (req.body?.acceptTerms !== true) return res.status(400).json({ error: "terms_required" });

    // ไม่เปิดเผยว่าอีเมลนี้มีบัญชีแล้วหรือยัง: ตอบเหมือนสมัครใหม่ทุกประการ (และ hash รหัสผ่านทุกครั้ง
    // ให้ใช้เวลาเท่ากัน) แล้วแจ้งเจ้าของอีเมลตัวจริงทางอีเมลแทน — ยังไม่ยืนยัน = ส่งลิงก์ยืนยันใหม่
    const passHash = await hashPassword(password);
    const generic = () => res.json({ ok: true, needVerify: true });
    const existing = await findUser(email);
    if (existing) {
      hooks.onExistingSignup(existing, req).catch((e) => console.error("[auth] existing signup notice:", e.message));
      return generic();
    }

    // ตอนพัฒนา: คนแรกที่สมัครได้เป็นแอดมิน (สะดวกตอนลองระบบ — เซิร์ฟเวอร์โหมดนี้รับเฉพาะเครื่องตัวเอง)
    // production: ปิด — ไม่งั้นถ้าฐานข้อมูลว่าง (เพิ่งติดตั้ง/ถูกรีเซ็ต) คนแปลกหน้าที่สมัครก่อนจะได้สิทธิ์แอดมิน
    //             แอดมินจริงให้ใส่อีเมลไว้ใน ADMIN_EMAILS
    // อีเมลใน ADMIN_EMAILS "ไม่" ได้สิทธิ์ตอนสมัคร (ยังไม่ยืนยันว่าเป็นเจ้าของอีเมล) — ได้ตอนล็อกอินหลังยืนยันแล้ว (resolveRole)
    const isFirst = !isProd() && !(await db.one(`select 1 from users limit 1`));
    let user;
    try {
      user = await db.tx(async (t) => {
        const u = await R.insert(t, "users", {
          name,
          email,
          passHash,
          provider: "email",
          role: isFirst ? "admin" : "user",
          verified: false,
          lang: normLang(req.body?.lang),
          marketingOptIn: req.body?.marketingOptIn === true,
        });
        await recordConsent(t, email, "terms", true, req.ip);
        await recordConsent(t, email, "privacy", true, req.ip);
        await recordConsent(t, email, "marketing", req.body?.marketingOptIn === true, req.ip);
        return u;
      });
    } catch (e) {
      if (e?.code === db.PG.UNIQUE) return generic(); // สมัครซ้อนกันพร้อมกัน — ตอบแบบเดียวกัน
      throw e;
    }
    // ชวนเพื่อน: รหัสผิด/ชวนตัวเอง/ปิดระบบ → ไม่ผูก แต่สมัครผ่านเสมอ (ตอบเหมือนกันทุกกรณี — ไม่บอกว่ารหัสใช้ได้ไหม)
    if (req.body?.ref) await REF.attachReferral(email, req.body.ref, { ip: req.ip }).catch(() => {});
    const token = await makeAuthToken("verify", email, VERIFY_TTL);
    res.json({ ok: true, needVerify: true, ...(await hooks.onVerifyToken(user, token, req)) });
  }));

  r.post("/verify", authLimits.token, wrap(async (req, res) => {
    const email = await consumeAuthToken("verify", req.body?.token);
    if (!email) return res.status(400).json({ error: "invalid_or_expired" });
    const user = await R.update(db, "users", email, { verified: true });
    if (!user) return res.status(400).json({ error: "invalid_or_expired" });
    await REF.rewardSoon(user.email); // ซื้อไว้ก่อนยืนยันอีเมล → ได้รางวัลชวนเพื่อนตอนนี้ (ไม่ throw)
    res.json({ ok: true, email: user.email });
  }));

  r.post("/resend-verify", authLimits.mailIp, authLimits.mailEmail, wrap(async (req, res) => {
    const user = await findUser(req.body?.email);
    if (!user || user.verified || user.status === "suspended") return res.json({ ok: true }); // ไม่เปิดเผยสถานะบัญชี
    const token = await makeAuthToken("verify", user.email, VERIFY_TTL);
    res.json({ ok: true, ...(await hooks.onVerifyToken(user, token, req)) });
  }));

  r.post("/login", authLimits.login, authLimits.loginEmail, wrap(async (req, res) => {
    const email = normEmail(req.body?.email);
    const password = str(req.body?.password, 200);
    // รับได้ทั้งอีเมลและชื่อผู้ใช้ (เช่น "admin") ขอแค่ไม่ว่างและไม่ยาวเกิน
    if (!email || !password || email.length > 254) return res.status(400).json({ error: "invalid_credentials" });
    const key = failKey(email, req);
    const wait = await lockedFor(key);
    if (wait) {
      await logLogin(email, false, "locked", req);
      res.set("Retry-After", String(wait));
      return res.status(423).json({ error: "account_locked", retryAfter: wait });
    }

    let user = await findUser(email);
    const ok = user && user.passHash ? await verifyPassword(password, user.passHash) : await burnPasswordCheck(password);
    if (!ok) {
      await recordFail(key);
      await logLogin(email, false, user ? "bad_password" : "no_user", req);
      await opsAlerts.noteLoginFail(req.ip); // ผิดถี่จาก IP เดียว → แจ้งแอดมิน
      return res.status(401).json({ error: "invalid_credentials" });
    }
    if (!user.verified) {
      await logLogin(user.email, false, "unverified", req);
      return res.status(403).json({ error: "email_not_verified" });
    }
    // รหัสถูกแล้วจึงบอกว่าถูกระงับ (คนเดารหัสไม่รู้ว่าบัญชีนี้ถูกระงับ)
    if (user.status === "suspended") {
      await logLogin(email, false, "suspended", req);
      return res.status(403).json({ error: "account_suspended", reason: user.statusReason || "" });
    }

    // "จดจำฉันไว้" (ค่าเริ่มต้น) = cookie อยู่ 30 วัน · ไม่ติ๊ก = cookie หายเมื่อปิดเบราว์เซอร์
    const remember = req.body?.remember !== false;
    // เปิด 2FA อยู่ → ยังไม่ออก token และยังไม่ล้างตัวนับรหัสผิด (ล้างเมื่อผ่านขั้นที่สองแล้วเท่านั้น)
    if (await MFA.mfaEnabled(db, user.email)) {
      const mfaToken = await MFA.createChallenge(user.email, remember);
      return res.json({ mfaRequired: true, mfaToken, expiresIn: MFA.CHALLENGE_TTL / 1000 });
    }
    await clearFails(key);
    await completeLogin(req, res, user, remember);
  }));

  // ขั้นที่สองของการล็อกอิน: mfaToken + code (รหัส 6 หลักจากแอป) หรือ recoveryCode
  r.post("/login/mfa", authLimits.mfa, wrap(async (req, res) => {
    const mfaToken = str(req.body?.mfaToken, 200);
    const ch = await MFA.claimChallenge(mfaToken);
    if (!ch) return res.status(400).json({ error: "mfa_expired" });
    const user = await findUser(ch.email);
    if (!user || !user.verified || user.status === "suspended") {
      await MFA.finishChallenge(mfaToken);
      if (user?.status === "suspended") return res.status(403).json({ error: "account_suspended", reason: user.statusReason || "" });
      return res.status(400).json({ error: "mfa_expired" });
    }
    const key = failKey(user.email, req);
    const wait = Math.max(await lockedFor(key), await reserveMfaAttempt(user.email));
    if (wait) {
      await logLogin(user.email, false, "locked", req);
      res.set("Retry-After", String(wait));
      return res.status(423).json({ error: "account_locked", retryAfter: wait });
    }
    const recoveryCode = str(req.body?.recoveryCode, 40);
    const ok = recoveryCode ? await MFA.useRecovery(db, user.email, recoveryCode) : (await MFA.useTotp(db, user.email, str(req.body?.code, 20))) !== null;
    if (!ok) {
      await recordFail(key); // ตัวนับต่อบัญชีถูกนับไปแล้วตอนจองสิทธิ์ (reserveMfaAttempt)
      await logLogin(user.email, false, recoveryCode ? "bad_recovery_code" : "bad_mfa_code", req);
      return res.status(400).json({ error: "invalid_code", attemptsLeft: ch.attemptsLeft });
    }
    // ใช้ mfaToken ได้ครั้งเดียว — คำขอซ้อนที่ผ่านรหัสมาพร้อมกันได้ token แค่คำขอเดียว
    if (!(await MFA.finishChallenge(mfaToken))) return res.status(400).json({ error: "mfa_expired" });
    await clearFails(key);
    await clearFails(mfaFailKey(user.email));
    if (recoveryCode) {
      const left = await MFA.recoveryRemaining(db, user.email);
      await R.audit(db, user.email, "auth.mfa_recovery_used", user.email, { remaining: left, ip: req.ip || null }, "aud_" + randomBytes(8).toString("hex"));
    }
    await completeLogin(req, res, user, ch.persistent, { recoveryUsed: !!recoveryCode });
  }));

  r.post("/refresh", authLimits.refresh, requireAuthHeader, wrap(async (req, res) => {
    const token = readCookie(req, REFRESH_COOKIE);
    const hash = token && hashToken(token);
    const t = now();
    const entry = hash && (await db.one(`select email, expires, persistent, family, rotated_at from refresh_tokens where token = $1 and expires > $2`, [hash, t]));
    const deny = () => {
      clearRefreshCookie(res);
      return res.status(401).json({ error: "invalid_refresh" });
    };
    if (!entry) return deny();
    // token ที่หมุนไปแล้วถูกใช้ซ้ำหลังช่วงผ่อนผัน = มีสำเนาอยู่ในมือคนอื่น → ตัดทั้งสาย (ทั้งเราและคนร้ายต้องล็อกอินใหม่)
    if (entry.rotated_at && t - Number(entry.rotated_at) > ROTATE_GRACE) {
      await db.q(`delete from refresh_tokens where family = $1`, [entry.family]);
      await R.audit(db, entry.email, "auth.refresh_reuse", entry.email, { ip: req.ip || null }, "aud_" + randomBytes(8).toString("hex")).catch(() => {});
      opsAlerts.refreshReuse(entry.email, req.ip); // แจ้งแอดมินทางอีเมล
      return deny();
    }
    const user = await findUser(entry.email);
    if (!user || user.status === "suspended") {
      await db.q(`delete from refresh_tokens where family = $1`, [entry.family]);
      return deny();
    }
    // หมุน token: ออกตัวใหม่ในสายเดิม แล้วทำเครื่องหมายตัวเก่าว่าหมุนแล้ว (ยังใช้ได้อีก 30 วิ เผื่อแท็บอื่นกำลังต่ออายุพร้อมกัน)
    await db.q(`update refresh_tokens set rotated_at = coalesce(rotated_at, $2) where token = $1`, [hash, t]);
    const accessToken = await issueTokens(req, res, user, entry.persistent, entry.family);
    res.json({ accessToken, user: publicUser(user) });
  }));

  r.post("/logout", requireAuthHeader, wrap(async (req, res) => {
    const token = readCookie(req, REFRESH_COOKIE);
    if (token) {
      // ลบทั้งสายของ session นี้ (รวมตัวที่หมุนไปแล้ว) — ไม่ใช่แค่ตัวปัจจุบัน
      const row = await db.one(`select family from refresh_tokens where token = $1`, [hashToken(token)]);
      if (row?.family) await db.q(`delete from refresh_tokens where family = $1`, [row.family]);
      else await db.q(`delete from refresh_tokens where token = $1`, [hashToken(token)]);
    }
    clearRefreshCookie(res);
    res.json({ ok: true });
  }));

  // ออกจากระบบทุกเครื่อง (รวมเครื่องนี้) — ใช้เมื่อสงสัยว่ามีคนอื่นเข้าบัญชี
  r.post("/logout-all", requireAuthHeader, auth, wrap(async (req, res) => {
    await revokeAllSessions(db, req.user.email);
    await R.audit(db, req.user.email, "auth.logout_all", req.user.email, { ip: req.ip || null }, "aud_" + randomBytes(8).toString("hex"));
    clearRefreshCookie(res);
    res.json({ ok: true });
  }));

  r.get("/me", auth, (req, res) => res.json({ user: publicUser(req.user) }));

  // session ที่ยังเปิดอยู่ของฉัน (หนึ่งแถวต่อหนึ่งการล็อกอิน)
  r.get("/sessions", auth, wrap(async (req, res) => {
    res.json({ sessions: await sessionsOf(req.user.email) });
  }));

  // เปลี่ยนรหัสผ่าน (รู้รหัสเดิม) → เครื่องอื่นทั้งหมดถูกออกจากระบบ · เครื่องนี้ได้ token ใหม่ต่อเลย
  r.post("/change-password", authLimits.account, requireAuthHeader, auth, wrap(async (req, res) => {
    const current = str(req.body?.currentPassword, 200);
    const next = str(req.body?.newPassword, 200);
    const u = req.user;
    if (!u.passHash || !current || !(await verifyPassword(current, u.passHash))) return res.status(401).json({ error: "invalid_credentials" });
    const pwErr = validatePassword(next);
    if (pwErr) return res.status(400).json({ error: pwErr });
    if (await verifyPassword(next, u.passHash)) return res.status(400).json({ error: "same_password" });
    const user = await db.tx(async (t) => {
      await t.q(`update users set pass_hash = $2 where email = $1`, [u.email, await hashPassword(next)]);
      const updated = await revokeAllSessions(t, u.email);
      await R.audit(t, u.email, "auth.password_change", u.email, { ip: req.ip || null }, "aud_" + randomBytes(8).toString("hex"));
      return updated;
    });
    await db.q(`delete from auth_tokens where email = $1 and kind = 'reset'`, [u.email]);
    const accessToken = await issueTokens(req, res, user, true);
    res.json({ ok: true, accessToken, user: publicUser(user) });
  }));

  // ตั้งค่า 2FA ของตัวเอง (routes/mfa.js)
  mountMfaRoutes(r, { auth, requireAuthHeader, limit: authLimits.account, issueTokens, revokeAllSessions });

  r.post("/request-reset", authLimits.mailIp, authLimits.mailEmail, wrap(async (req, res) => {
    const user = await findUser(req.body?.email);
    if (!user || !user.passHash || user.status === "suspended") return res.json({ ok: true }); // ไม่เปิดเผยสถานะบัญชี
    const token = await makeAuthToken("reset", user.email, RESET_TTL);
    res.json({ ok: true, ...(await hooks.onResetToken(user, token, req)) });
  }));

  r.post("/reset", authLimits.token, wrap(async (req, res) => {
    const pwErr = validatePassword(str(req.body?.password, 200));
    if (pwErr) return res.status(400).json({ error: pwErr });
    const email = await consumeAuthToken("reset", req.body?.token);
    if (!email) return res.status(400).json({ error: "invalid_or_expired" });
    // ตั้งรหัสใหม่ผ่านลิงก์ = ยืนยันความเป็นเจ้าของอีเมลแล้ว · เพิกถอน session เก่าทั้งหมด (รวม access token ที่ยังไม่หมดอายุ)
    const exists = await db.tx(async (t) => {
      const u = await R.update(t, "users", email, { passHash: await hashPassword(req.body.password), verified: true });
      if (!u) return false;
      await revokeAllSessions(t, email);
      await R.audit(t, email, "auth.password_reset", email, { ip: req.ip || null }, "aud_" + randomBytes(8).toString("hex"));
      return true;
    });
    if (!exists) return res.status(400).json({ error: "invalid_or_expired" });
    await clearAllFails(email);
    res.json({ ok: true, email });
  }));

  return r;
}

// รายการ session ที่ยังใช้ได้ (ต่อสาย — ตัวล่าสุดที่ยังไม่ถูกหมุน)
export async function sessionsOf(email) {
  const rows = await db.q(
    `select family, max(created_at) as last_used, min(created_at) as started, bool_or(persistent) as persistent,
            (array_agg(ip order by created_at desc))[1] as ip, (array_agg(ua order by created_at desc))[1] as ua
       from refresh_tokens where email = $1 and expires > $2
      group by family having bool_or(rotated_at is null) order by max(created_at) desc limit 50`,
    [email, now()]
  );
  return rows.map((r) => ({
    id: String(r.family || "").slice(0, 8),
    startedAt: Number(r.started) || null,
    lastUsedAt: Number(r.last_used) || null,
    persistent: !!r.persistent,
    ip: r.ip || null,
    ua: r.ua || "",
  }));
}
