// =====================================================================
// mfa.js — ยืนยันตัวตนสองชั้นด้วยรหัสจากแอป (TOTP, RFC 6238) — ใช้แค่ node:crypto
// ---------------------------------------------------------------------
// • รหัส 6 หลัก เปลี่ยนทุก 30 วิ (HMAC-SHA1) · ยอมรับช่วงก่อน/หลัง 1 ช่วง (นาฬิกาเครื่องผู้ใช้คลาดได้ ±30 วิ)
// • กันใช้รหัสเดิมซ้ำ: จำ "ช่วงเวลา" (time-step) ล่าสุดที่ใช้แล้วต่อผู้ใช้ — รหัสต้องอยู่ช่วงที่ใหม่กว่าเท่านั้น
// • secret เก็บแบบเข้ารหัส AES-256-GCM (ผูกกับอีเมลเป็น AAD — ย้ายข้อมูลข้ามแถวแล้วถอดไม่ได้)
//     คีย์: MFA_ENC_KEY (32 ไบต์ เป็น hex 64 ตัว หรือ base64) · ไม่ตั้ง = สร้างจาก JWT_SECRET ด้วย HKDF
//     ⚠ ใช้คีย์จาก JWT_SECRET แล้วเปลี่ยน JWT_SECRET ภายหลัง = secret เดิมถอดไม่ได้ (ผู้ใช้ต้องใช้รหัสกู้คืน)
// • รหัสกู้คืน 10 ชุด ใช้ได้ชุดละครั้ง เก็บแค่ hash (SHA-256 — รหัสสุ่ม 50 บิต เดาย้อนกลับไม่ได้)
// =====================================================================

import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { isProd, parseMfaKey, mfaKeyProblem } from "./security.js";

export const STEP_SECONDS = 30;
export const DIGITS = 6;
export const WINDOW = 1; // ±1 ช่วง
export const ISSUER = "Selene";
export const RECOVERY_COUNT = 10;

// ---------- base32 (RFC 4648, ไม่มี padding) — รูปแบบที่แอป authenticator รับ ----------
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(str) {
  const clean = String(str || "").toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error("bad base32");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

// ---------- HOTP / TOTP ----------
export function hotp(secret, counter, digits = DIGITS) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac("sha1", secret).update(msg).digest();
  const off = mac[mac.length - 1] & 0x0f;
  const bin = ((mac[off] & 0x7f) << 24) | (mac[off + 1] << 16) | (mac[off + 2] << 8) | mac[off + 3];
  return String(bin % 10 ** digits).padStart(digits, "0");
}

export const timeStep = (ms = Date.now()) => Math.floor(ms / 1000 / STEP_SECONDS);
export const totp = (secret, ms = Date.now()) => hotp(secret, timeStep(ms));

const sameText = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

// รหัสถูกในช่วง ±WINDOW และใหม่กว่า lastStep → คืนช่วงเวลาที่ตรง (เอาไปบันทึกกันใช้ซ้ำ) · ไม่ถูก → null
export function verifyTotp(secret, code, { ms = Date.now(), lastStep = 0 } = {}) {
  const c = normalizeTotp(code);
  if (!c) return null;
  const now = timeStep(ms);
  let hit = null;
  // ไล่ครบทุกช่วง (ไม่หยุดตอนเจอ) — เวลาตอบไม่บอกว่าตรงช่วงไหน
  for (let s = now - WINDOW; s <= now + WINDOW; s++) {
    if (s > lastStep && sameText(hotp(secret, s), c) && hit === null) hit = s;
  }
  return hit;
}

export const normalizeTotp = (code) => {
  const c = String(code ?? "").replace(/[\s-]/g, "");
  return /^\d{6}$/.test(c) ? c : null;
};

export const newSecret = () => randomBytes(20); // 160 บิต ตามที่ RFC 4226 แนะนำ

export function otpauthUri(secretB32, account) {
  const label = encodeURIComponent(`${ISSUER}:${account}`);
  return `otpauth://totp/${label}?secret=${secretB32}&issuer=${encodeURIComponent(ISSUER)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}

// ---------- คีย์เข้ารหัส secret ----------
// ตัวอ่าน/ตรวจค่า MFA_ENC_KEY อยู่ที่ security.js (ใช้ตรวจค่าตั้งค่าตอนเปิดเซิร์ฟเวอร์ด้วย)
export { parseMfaKey as parseKey, mfaKeyProblem } from "./security.js";

let cached = null;
export function encKey() {
  const raw = process.env.MFA_ENC_KEY || "";
  const jwt = process.env.JWT_SECRET || "";
  const id = raw + "\u0000" + jwt;
  if (cached?.id === id) return cached;
  let key = parseMfaKey(raw);
  let source = "MFA_ENC_KEY";
  if (!key) {
    if (raw && isProd()) throw new Error(mfaKeyProblem(raw));
    // ไม่ได้ตั้ง (หรือตั้งผิดตอนพัฒนา) → สร้างจาก JWT_SECRET · ตอนพัฒนาที่ไม่มี JWT_SECRET ใช้คีย์คงที่ (ข้อมูลทดลองเท่านั้น)
    source = jwt ? "JWT_SECRET" : "dev";
    if (!jwt && isProd()) throw new Error("JWT_SECRET is not set");
    key = Buffer.from(hkdfSync("sha256", jwt || "selene-dev-only-mfa-key", "selene-mfa", "totp-secret-v1", 32));
  }
  cached = { id, key, source };
  return cached;
}

// รูปแบบที่เก็บ: v1.<iv>.<tag>.<ciphertext> (base64url)
export function encryptSecret(secret, email) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", encKey().key, iv);
  c.setAAD(Buffer.from(String(email)));
  const ct = Buffer.concat([c.update(secret), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
}

export function decryptSecret(stored, email) {
  const [v, iv, tag, ct] = String(stored || "").split(".");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("bad mfa secret format");
  const d = createDecipheriv("aes-256-gcm", encKey().key, Buffer.from(iv, "base64url"));
  d.setAAD(Buffer.from(String(email)));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]);
}

// ---------- รหัสกู้คืน ----------
// รูปแบบ xxxxx-xxxxx (base32 ตัวเล็ก 10 ตัว = 50 บิต) — พิมพ์/อ่านง่าย ไม่มีตัวที่สับสนกับตัวเลข 0/1
export function newRecoveryCodes(n = RECOVERY_COUNT) {
  return Array.from({ length: n }, () => {
    const s = base32Encode(randomBytes(7)).slice(0, 10).toLowerCase();
    return `${s.slice(0, 5)}-${s.slice(5)}`;
  });
}
export const normalizeRecovery = (code) => {
  const c = String(code ?? "").toLowerCase().replace(/[\s-]/g, "");
  return /^[a-z2-7]{10}$/.test(c) ? c : null;
};
export const hashRecovery = (code) => createHash("sha256").update("selene-mfa-recovery:" + normalizeRecovery(code)).digest("hex");

// ---------- บังคับแอดมินใช้ 2FA ----------
// ADMIN_REQUIRE_MFA=on|off · ไม่ตั้ง = เปิดใน production / ปิดตอนพัฒนา
export function adminRequireMfa() {
  const v = (process.env.ADMIN_REQUIRE_MFA || "").trim().toLowerCase();
  if (["on", "true", "1"].includes(v)) return true;
  if (["off", "false", "0"].includes(v)) return false;
  return isProd();
}
