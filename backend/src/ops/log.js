// =====================================================================
// ops/log.js — request id + log แบบมีโครงสร้าง (JSON) + ปิดบังข้อมูลลับ
// ---------------------------------------------------------------------
// • ทุกคำขอมี request id (header X-Request-Id) — รับจาก proxy ได้ถ้ารูปแบบปลอดภัย ไม่งั้นสุ่มใหม่
//   ส่งกลับใน response และแนบใน log ทุกบรรทัดของคำขอนั้น → ผู้ใช้แจ้ง id มา ค้น log เจอทันที
// • LOG_FORMAT=json (ค่าเริ่มต้นใน production) → 1 บรรทัด = 1 JSON (ให้ docker logs / Loki / CloudWatch อ่าน)
//   LOG_FORMAT=pretty (ค่าเริ่มต้นตอนพัฒนา) → ข้อความอ่านง่ายเหมือนเดิม
// • ห้ามมีความลับใน log: รหัสผ่าน / token / cookie / key ถูกแทนด้วย [redacted]
//   อีเมลถูกปิดบังเหลือ a***@example.com · เลข/รหัสยาว ๆ ใน path ถูกแทนด้วย :id
// =====================================================================

import { randomUUID } from "node:crypto";
import { format } from "node:util";
import { isProd } from "../security.js";

export const logFormat = () => {
  const v = String(process.env.LOG_FORMAT || "").trim().toLowerCase();
  if (v === "json" || v === "pretty") return v;
  return isProd() ? "json" : "pretty";
};

// ---------- ปิดบังข้อมูล ----------
const EMAIL_RE = /([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const JWT_RE = /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}\b/g;
const BEARER_RE = /\b(Bearer|Basic)\s+[\w.~+/=-]{8,}/gi;
const LONG_HEX_RE = /\b[0-9a-f]{32,}\b/gi; // token สุ่ม (hex) เช่น refresh / reset token
const KEYISH_RE = /\b(sk|pk|skey|pkey|whsec|sk-ant)[-_][\w-]{8,}/gi; // API key รูปแบบที่รู้จัก
const URL_CRED_RE = /(\w+:\/\/)[^\s/:@]+:[^\s/@]+@/g; // postgres://user:pass@ / smtps://user:pass@
const SECRET_PARAM_RE = /(\b(?:access_token|refresh_token|token|code|key|secret|password|passwd|pass|sig|signature|verify|reset)=)[^&#\s]+/gi;

export const maskEmail = (s) => String(s ?? "").replace(EMAIL_RE, "$1***@$2");

// ทำความสะอาดข้อความอิสระ (ข้อความ error, stack, log) ก่อนเก็บ/ส่งออก
export function scrubText(s) {
  return String(s ?? "")
    .replace(URL_CRED_RE, "$1[redacted]@")
    .replace(BEARER_RE, "$1 [redacted]")
    .replace(JWT_RE, "[jwt]")
    .replace(KEYISH_RE, "[key]")
    .replace(SECRET_PARAM_RE, "$1[redacted]")
    .replace(LONG_HEX_RE, "[hex]")
    .replace(EMAIL_RE, "$1***@$2");
}

const SECRET_KEY_RE = /pass(word)?|secret|token|authorization|cookie|api[-_]?key|^key$|otp|mfa|totp|signature|dsn|smtp_url|database_url|card|cvv/i;

// ทำความสะอาด object ที่จะ log (ลึกไม่เกิน 4 ชั้น) — key ที่ดูเป็นความลับ → [redacted]
export function redact(v, depth = 0) {
  if (v == null || typeof v === "number" || typeof v === "boolean") return v;
  if (typeof v === "string") return scrubText(v);
  if (v instanceof Error) return { name: v.name, message: scrubText(v.message), code: v.code };
  if (depth > 3) return "[…]";
  if (Array.isArray(v)) return v.slice(0, 20).map((x) => redact(x, depth + 1));
  if (typeof v === "object") {
    const out = {};
    for (const [k, x] of Object.entries(v)) out[k] = SECRET_KEY_RE.test(k) ? "[redacted]" : redact(x, depth + 1);
    return out;
  }
  return String(v);
}

// path ของคำขอ → ไม่มี query string, ส่วนที่เป็น id/อีเมล/ตัวเลขถูกแทนด้วย :id (ใช้รวมกลุ่ม + ไม่รั่วข้อมูล)
export function normPath(p) {
  const path = String(p || "").split(/[?#]/)[0].slice(0, 300);
  return path
    .split("/")
    .map((seg) => (seg && (/\d/.test(seg) || seg.includes("@") || seg.includes("%40") || seg.length > 24) ? ":id" : seg))
    .join("/");
}

// ---------- เขียน log ----------
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const raw = { log: console.log.bind(console), warn: console.warn.bind(console), error: console.error.bind(console) };

function emit(level, msg, fields) {
  const sink = level === "error" ? raw.error : level === "warn" ? raw.warn : raw.log;
  if (logFormat() === "json") {
    sink(JSON.stringify({ ts: new Date().toISOString(), level, msg: scrubText(msg), ...redact(fields || {}) }));
  } else {
    const extra = fields && Object.keys(fields).length ? " " + JSON.stringify(redact(fields)) : "";
    sink(`${msg}${extra}`);
  }
}

export const log = {
  debug: (msg, f) => LEVELS.debug >= minLevel() && emit("debug", msg, f),
  info: (msg, f) => emit("info", msg, f),
  warn: (msg, f) => emit("warn", msg, f),
  error: (msg, f) => emit("error", msg, f),
};
function minLevel() {
  return LEVELS[String(process.env.LOG_LEVEL || "info").toLowerCase()] || LEVELS.info;
}

// โหมด JSON: ให้ console.* เดิมทั้งระบบออกเป็น JSON ที่ปิดบังแล้วด้วย (ไม่ต้องไล่แก้ทุกไฟล์)
let consoleInstalled = false;
export function installConsole() {
  if (consoleInstalled || logFormat() !== "json") return;
  consoleInstalled = true;
  const wrapC = (level) => (...args) => emit(level, format(...args).trim());
  console.log = wrapC("info");
  console.info = wrapC("info");
  console.warn = wrapC("warn");
  console.error = wrapC("error");
}

// ---------- request id ----------
const SAFE_ID = /^[A-Za-z0-9._:-]{8,80}$/;
// รับ id จากภายนอกเฉพาะเมื่อมี proxy ที่เชื่อถือคั่นหน้า (TRUST_PROXY) — ไม่งั้นผู้ใช้ส่ง id ซ้ำ/ปลอมมาปน log ได้
export function requestId(req, res, next) {
  const incoming = req.app?.get?.("trust proxy") ? req.headers["x-request-id"] : undefined;
  req.id = typeof incoming === "string" && SAFE_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader("X-Request-Id", req.id);
  next();
}

// ---------- access log (บรรทัดเดียวต่อคำขอ ตอนตอบเสร็จ) ----------
// ไม่ log health check (Docker/Caddy เรียกทุก 30 วิ) · ตอนพัฒนา log เฉพาะ /api และ /uploads ที่ไม่ใช่ OPTIONS
const QUIET = /^\/api\/health$/;
export function accessLog({ onFinish } = {}) {
  return (req, res, next) => {
    const t0 = process.hrtime.bigint();
    res.on("finish", () => {
      const ms = Number(process.hrtime.bigint() - t0) / 1e6;
      const path = req.originalUrl || req.url;
      try {
        onFinish?.(req, res, ms);
      } catch {
        /* ตัวรายงานพังต้องไม่ลาก log ไปด้วย */
      }
      if (QUIET.test(path.split("?")[0]) || req.method === "OPTIONS") return;
      const status = res.statusCode;
      const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";
      if (logFormat() === "json") {
        emit(level, "request", {
          rid: req.id,
          method: req.method,
          path: normPath(path),
          status,
          ms: Math.round(ms),
          ip: req.ip,
          user: req.user?.email ? maskEmail(req.user.email) : undefined,
          bytes: Number(res.getHeader("content-length")) || undefined,
        });
      } else {
        raw[level === "error" ? "error" : "log"](`  ${status} ${req.method} ${normPath(path)} ${ms.toFixed(0)}ms · ${req.id.slice(0, 8)}`);
      }
    });
    next();
  };
}
