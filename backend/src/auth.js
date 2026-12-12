// =====================================================================
// auth.js — เครื่องมือด้านการยืนยันตัวตน (แฮชรหัส, JWT, ตรวจสิทธิ์แอดมิน)
// =====================================================================

import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { isProd, jwtSecretProblem } from "./security.js";

// คีย์เซ็น JWT — ห้ามมีค่าตั้งต้นที่คนอื่นรู้ (เดิมเคยเป็น "dev-insecure-secret-change-me" ซึ่งใครก็ปลอม token ได้)
// production: ไม่ตั้ง/ตั้งไม่ดี → server.js ไม่ยอมเปิด (ดู security.js)
// ตอนพัฒนา: ไม่ตั้ง → สุ่มใหม่ทุกครั้งที่เปิด (access token เดิมใช้ไม่ได้หลังรีสตาร์ต แต่ refresh token ยังต่ออายุให้ได้)
function loadSecret() {
  const s = process.env.JWT_SECRET;
  const problem = jwtSecretProblem(s);
  if (!problem) return s;
  if (isProd()) throw new Error(problem);
  if (s && !/placeholder/.test(problem)) return s; // สั้นไปแต่ตั้งเองตั้งใจ (เช่น ในเทสต์) — ใช้ได้ตอนพัฒนา
  return randomBytes(48).toString("hex");
}
const SECRET = loadSecret();
const ADMIN_LIST = (process.env.ADMIN_EMAILS || "")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

export async function hashPassword(pw) {
  return bcrypt.hash(pw, 10);
}
export async function verifyPassword(pw, hash) {
  return bcrypt.compare(pw, hash);
}

// ผู้ใช้ไม่มีอยู่จริง → ยังเสียเวลาเทียบรหัสเท่ากัน (กันเดาว่ามีบัญชีนี้ไหมจากเวลาตอบ)
const DUMMY_HASH = bcrypt.hashSync(randomBytes(16).toString("hex"), 10);
export async function burnPasswordCheck(pw) {
  await bcrypt.compare(String(pw || ""), DUMMY_HASH);
  return false;
}

// access token อายุสั้น (15 นาที) — ต่ออายุด้วย refresh token
// ep = session_epoch ของผู้ใช้ตอนออก token: แอดมินระงับบัญชี / เปลี่ยนรหัส / "ออกจากระบบทุกเครื่อง"
//      จะเพิ่มค่านี้ → token ที่ออกไปก่อนหน้าใช้ไม่ได้ทันที (ไม่ต้องรอหมดอายุ 15 นาที)
const JWT_OPTS = { algorithm: "HS256", issuer: "selene", audience: "selene-api" };
export function signAccessToken(user) {
  return jwt.sign({ sub: user.email, ep: user.sessionEpoch || 0 }, SECRET, { ...JWT_OPTS, expiresIn: "15m" });
}
export function verifyToken(token) {
  if (!token || typeof token !== "string" || token.length > 2048) return null;
  try {
    return jwt.verify(token, SECRET, { algorithms: ["HS256"], issuer: JWT_OPTS.issuer, audience: JWT_OPTS.audience });
  } catch {
    return null;
  }
}

// ตรงกับรายชื่อแอดมินไหม — ต้องตรงกับ "อีเมลเต็ม" เท่านั้น
// (เดิมเทียบชื่อที่แสดง และส่วนหน้า @ ด้วย → ใครสมัครชื่อ "yanatib" หรือใช้ yanatib@โดเมนอะไรก็ได้ ก็กลายเป็นแอดมิน)
// รายการที่ไม่มี @ (เช่น "admin") จะตรงได้เฉพาะบัญชีที่ "อีเมล" เป็นคำนั้นพอดี
// ซึ่งมีแค่บัญชี seed — คนทั่วไปสมัครแบบนั้นไม่ได้เพราะระบบบังคับรูปแบบอีเมล
export function isAdminIdentity(email) {
  return ADMIN_LIST.includes((email || "").trim().toLowerCase());
}

// ตัดข้อมูลลับ (passHash, salt) ออกก่อนส่งกลับให้ client
export function publicUser(u) {
  return {
    name: u.name,
    email: u.email,
    provider: u.provider || "email",
    role: u.role || "user",
    createdAt: u.createdAt,
    lang: u.lang || "th",
    marketingOptIn: !!u.marketingOptIn,
    status: u.status || "active",
    hasPassword: !!u.passHash, // บัญชีที่สมัครด้วย Google/Facebook/LINE อาจไม่มีรหัสผ่าน
  };
}
