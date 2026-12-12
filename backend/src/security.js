// =====================================================================
// security.js — ตรวจค่าตั้งค่าที่อันตรายตอนเปิดเซิร์ฟเวอร์
// ---------------------------------------------------------------------
// production (NODE_ENV=production) = "ปิดไว้ก่อนเมื่อไม่แน่ใจ" (fail closed)
//   ค่าที่ทำให้ยึดบัญชี/ปลอมเป็นแอดมินได้ → ไม่ยอมเปิดเซิร์ฟเวอร์เลย
// ตอนพัฒนา (ค่าอื่น) = แค่เตือน เพื่อให้รันในเครื่องได้สะดวกเหมือนเดิม
// =====================================================================

import { oauthConfigCheck } from "./oauth/providers.js";

export const isProd = () => process.env.NODE_ENV === "production";

// ค่าตัวอย่างที่เคยอยู่ในโค้ด/ไฟล์ .env.example — ถือว่า "ไม่ได้ตั้ง"
const PLACEHOLDER_SECRETS = new Set(["dev-insecure-secret-change-me", "change-me-to-a-long-random-string"]);
export const MIN_SECRET_LENGTH = 32;
const WEAK_ADMIN_PASSWORDS = new Set(["admin", "password", "123456", "12345678", "admin123", "changeme"]);

export function jwtSecretProblem(secret = process.env.JWT_SECRET) {
  if (!secret) return "JWT_SECRET is not set";
  if (PLACEHOLDER_SECRETS.has(secret)) return "JWT_SECRET is still the example placeholder";
  if (secret.length < MIN_SECRET_LENGTH) return `JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters`;
  return null;
}

// ---------- คีย์เข้ารหัส secret ของ 2FA (ดู mfa.js) ----------
// MFA_ENC_KEY = 32 ไบต์ เขียนเป็น hex 64 ตัว หรือ base64 · ไม่ตั้ง = สร้างจาก JWT_SECRET ด้วย HKDF
export function parseMfaKey(v) {
  const s = String(v || "").trim();
  if (!s) return null;
  if (/^[0-9a-fA-F]{64}$/.test(s)) return Buffer.from(s, "hex");
  const b = Buffer.from(s, "base64");
  return b.length === 32 ? b : null;
}
export function mfaKeyProblem(v = process.env.MFA_ENC_KEY) {
  if (!v) return null;
  return parseMfaKey(v) ? null : "MFA_ENC_KEY must be 32 bytes (64 hex characters or base64)";
}

// production: ปิดการ seed เป็นค่าเริ่มต้น (ต้องตั้ง SEED_ADMIN=on เองถ้าต้องการ)
export function seedAdminEnabled() {
  const v = (process.env.SEED_ADMIN || "").toLowerCase();
  if (v === "on") return true;
  if (v === "off") return false;
  return !isProd();
}

export function seedAdminPasswordProblem(pw = process.env.SEED_ADMIN_PASSWORD) {
  if (!pw) return "SEED_ADMIN_PASSWORD is not set";
  if (WEAK_ADMIN_PASSWORDS.has(pw.toLowerCase())) return "SEED_ADMIN_PASSWORD is a well-known default";
  if (pw.length < 12) return "SEED_ADMIN_PASSWORD must be at least 12 characters";
  return null;
}

// ---------- CORS: โดเมนหน้าเว็บที่อนุญาต ----------
// ส่ง cookie (refresh token) ข้ามโดเมนได้ต้องระบุโดเมนชัด ๆ — ใช้ * ไม่ได้ใน production
// ไม่ตั้ง CORS_ORIGIN → ใช้ FRONTEND_URL (+ localhost:3000 ตอนพัฒนา)
const normOrigin = (o) => String(o || "").trim().replace(/\/+$/, "");

export function allowedOrigins() {
  const raw = (process.env.CORS_ORIGIN || "").split(",").map(normOrigin).filter(Boolean);
  if (raw.includes("*")) return { any: true, list: [] };
  const list = raw.length ? raw : [normOrigin(process.env.FRONTEND_URL)].filter(Boolean);
  if (!raw.length && !isProd()) list.push("http://localhost:3000", "http://127.0.0.1:3000");
  return { any: false, list: [...new Set(list)] };
}

// ---------- trust proxy ----------
// วาง backend หลัง Nginx / Cloudflare / load balancer → ต้องบอก Express ให้เชื่อ X-Forwarded-For
// ไม่งั้น req.ip จะเป็น IP ของ proxy → ทุกคนถูกนับ rate limit รวมกันเป็นคนเดียว
// TRUST_PROXY=1 (มี proxy 1 ชั้น — ใช้บ่อยสุด) · loopback · 10.0.0.0/8 · true · ไม่ตั้ง = ไม่เชื่อ
// ---------- ที่อยู่ที่เซิร์ฟเวอร์รับการเชื่อมต่อ ----------
// โหมดพัฒนามีของสะดวกที่อันตรายถ้าเปิดสู่อินเทอร์เน็ต (admin/admin, คืนลิงก์รีเซ็ตรหัสใน API, คนแรกเป็นแอดมิน)
// จึงรับเฉพาะเครื่องตัวเอง (127.0.0.1) เป็นค่าเริ่มต้น — production รับทุก interface ตามปกติ
// HOST=0.0.0.0 ตอนพัฒนา ต้องยืนยันด้วย ALLOW_DEV_ON_NETWORK=on (เช่น ทดสอบจากมือถือในวง LAN เดียวกัน)
const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost"]);
export function listenHost() {
  const h = String(process.env.HOST || "").trim();
  if (h) return h;
  return isProd() ? "0.0.0.0" : "127.0.0.1";
}
export const isLoopbackHost = (h) => LOOPBACK.has(String(h).trim().toLowerCase());

export function parseTrustProxy(v = process.env.TRUST_PROXY) {
  const t = String(v || "").trim().toLowerCase();
  if (!t || t === "false" || t === "off" || t === "0") return false;
  if (t === "true") return true;
  if (/^\d+$/.test(t)) return Number(t);
  return t;
}

// คืนรายการปัญหา: errors = production เปิดไม่ได้, warnings = แค่เตือน
export function checkConfig() {
  const errors = [];
  const warnings = [];
  const prod = isProd();
  const flag = (msg) => (prod ? errors : warnings).push(msg);

  const secret = jwtSecretProblem();
  if (secret) flag(`${secret} — anyone could forge login tokens (including admin).`);

  if (seedAdminEnabled()) {
    const pw = seedAdminPasswordProblem();
    if (pw) flag(`SEED_ADMIN is on but ${pw} — set a strong password or SEED_ADMIN=off.`);
  }

  const cors = allowedOrigins();
  if (cors.any) flag("CORS_ORIGIN is * — any website could call the API with your users' login cookie. Set it to your site's origin.");
  else if (prod && !cors.list.length) errors.push("Set CORS_ORIGIN (or FRONTEND_URL) to your site's origin, e.g. https://selene.example.com");

  // คีย์ 2FA ตั้งผิดรูปแบบ = ถอด secret ไม่ได้ → ผู้ใช้ที่เปิด 2FA ล็อกอินไม่ได้
  const mfaKey = mfaKeyProblem();
  if (mfaKey) flag(mfaKey);

  // เข้าสู่ระบบด้วย Google/Facebook/LINE (oauth/providers.js)
  const oauth = oauthConfigCheck();
  errors.push(...oauth.errors);
  warnings.push(...oauth.warnings);

  if (prod) {
    if (!process.env.MFA_ENC_KEY) warnings.push("MFA_ENC_KEY is not set — 2FA secrets are encrypted with a key derived from JWT_SECRET, so rotating JWT_SECRET will break existing 2FA (users would need recovery codes).");
    if (["off", "false", "0"].includes((process.env.ADMIN_REQUIRE_MFA || "").trim().toLowerCase())) warnings.push("ADMIN_REQUIRE_MFA=off — admin accounts can use the admin API without two-factor authentication.");
    if (!process.env.SMTP_URL) warnings.push("SMTP_URL is not set — verification/reset emails go to data/outbox only.");
    // ผู้ให้บริการจำลอง = กดจ่ายสำเร็จได้เองโดยไม่มีเงินจริง → ใครก็เสกโทเคนได้
    if ((process.env.PAYMENT_PROVIDER || "").toLowerCase() === "mock") errors.push("PAYMENT_PROVIDER=mock in production — anyone could mint free tokens. Use omise or leave it unset.");
    // ตัวปิด rate limit มีไว้สำหรับรันเทสต์ — ปิดใน production = เดารหัสผ่าน/ยิง AI ได้ไม่จำกัด
    if ((process.env.MARKET_RATE_LIMIT || "").toLowerCase() === "off") errors.push("MARKET_RATE_LIMIT=off in production — this disables login/AI/market rate limits.");
    const tp = parseTrustProxy();
    const ik = process.env.INTERNAL_API_KEY || "";
    if (ik && ik.length < 16) errors.push("INTERNAL_API_KEY is too short — use at least 16 random characters (openssl rand -hex 32).");
    if (!ik) warnings.push("INTERNAL_API_KEY is not set — public shop/product pages rendered by the Next server share one rate-limit bucket with that server's IP.");
    if (tp === false) warnings.push("TRUST_PROXY is not set — if the API runs behind a proxy (Nginx/Cloudflare), set TRUST_PROXY=1 or rate limits will lump all users together.");
    // true = เชื่อ X-Forwarded-For ทุกค่า → ใครก็ปลอม IP หลบ rate limit / ปั่นตัวนับล็อกของคนอื่นได้ → ไม่ยอมเปิดใน production
    if (tp === true) errors.push("TRUST_PROXY=true trusts any X-Forwarded-For header, so clients can fake their IP to dodge rate limits and lockouts. Use the number of proxy hops (e.g. TRUST_PROXY=1) instead.");
  } else if (!isLoopbackHost(listenHost()) && (process.env.ALLOW_DEV_ON_NETWORK || "").toLowerCase() !== "on") {
    // โหมดพัฒนาเปิดรับจากเครือข่าย = ใครในวงเดียวกันก็ล็อกอิน admin/admin หรือขอลิงก์รีเซ็ตรหัสของคนอื่นได้
    errors.push(`HOST=${listenHost()} exposes a development-mode server to the network (seeded admin/admin, reset links returned by the API). Set NODE_ENV=production, or ALLOW_DEV_ON_NETWORK=on if you really mean it.`);
  }
  return { errors, warnings };
}

export function assertSafeConfig() {
  const { errors, warnings } = checkConfig();
  for (const w of warnings) console.warn(`  ⚠ ${w}`);
  if (errors.length) {
    console.error("\n✖ Refusing to start in production with unsafe settings:");
    for (const e of errors) console.error(`  • ${e}`);
    console.error("");
    process.exit(1);
  }
}
