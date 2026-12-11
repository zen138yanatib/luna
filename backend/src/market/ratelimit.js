// =====================================================================
// market/ratelimit.js — จำกัดจำนวนคำขอต่อช่วงเวลา (Lab 10)
// ---------------------------------------------------------------------
// fixed window — ตัวนับเก็บในตาราง rate_limits ของฐานข้อมูล
//   • รีสตาร์ตเซิร์ฟเวอร์แล้วตัวนับไม่หาย (เดิมเก็บในหน่วยความจำ รีสตาร์ตทีก็เริ่มนับใหม่)
//   • เปิดเซิร์ฟเวอร์หลายเครื่องที่ใช้ฐานข้อมูลเดียวกันก็นับรวมกันได้
//   • นับด้วยคำสั่ง upsert คำสั่งเดียว (atomic) ไม่มีปัญหายิงพร้อมกันแล้วนับหลุด
// ฐานข้อมูลมีปัญหา → ปล่อยผ่าน (fail open) แล้วเขียน log — ไม่ให้ทั้งเว็บล่มเพราะตัวนับ
// ปิดได้ด้วย MARKET_RATE_LIMIT=off (ใช้ตอนรันเทสต์)
// =====================================================================

import * as db from "../pg/db.js";

const enabled = () => (process.env.MARKET_RATE_LIMIT || "on").toLowerCase() !== "off";

// เพิ่มตัวนับของ key แล้วคืนค่าปัจจุบัน — เริ่มนับใหม่เองเมื่อหมดช่วงเวลา
export async function hit(key, windowMs, now = Date.now()) {
  const row = await db.one(
    `insert into rate_limits (key, count, reset_at) values ($1, 1, $2)
     on conflict (key) do update set
       count    = case when rate_limits.reset_at <= $3 then 1 else rate_limits.count + 1 end,
       reset_at = case when rate_limits.reset_at <= $3 then excluded.reset_at else rate_limits.reset_at end
     returning count, reset_at`,
    [key, now + windowMs, now]
  );
  // เก็บกวาดแถวที่หมดอายุเป็นครั้งคราว (ไม่ต้องตั้งงานแยก)
  if (Math.random() < 0.01) db.q(`delete from rate_limits where reset_at <= $1`, [now]).catch(() => {});
  return { count: Number(row.count), reset: Number(row.reset_at) };
}

export function rateLimit({ name, windowMs, max, key = (req) => req.user?.email || req.ip }) {
  return async (req, res, next) => {
    if (!enabled()) return next();
    const now = Date.now();
    let h;
    try {
      h = await hit(`${name}:${key(req)}`, windowMs, now);
    } catch (err) {
      console.error(`[ratelimit ${name}]`, err.message);
      return next();
    }
    if (h.count > max) {
      res.set("Retry-After", String(Math.max(1, Math.ceil((h.reset - now) / 1000))));
      return res.status(429).json({ error: "rate_limited" });
    }
    next();
  };
}

const MIN = 60 * 1000;
export const limits = {
  apply: rateLimit({ name: "apply", windowMs: 60 * MIN, max: 5 }),
  write: rateLimit({ name: "write", windowMs: MIN, max: 60 }),
  upload: rateLimit({ name: "upload", windowMs: MIN, max: 20 }),
  checkout: rateLimit({ name: "checkout", windowMs: MIN, max: 10 }),
  report: rateLimit({ name: "report", windowMs: 60 * MIN, max: 10 }),
  ai: rateLimit({ name: "ai", windowMs: MIN, max: 8 }),
  // หน้าสาธารณะ (SEO/แชร์ลิงก์) — นับต่อ IP เสมอ · เพดานกว้างเพราะ server ของหน้าเว็บ (Next.js) ยิงจาก IP เดียว
  // ปรับได้ด้วย MARKET_PUBLIC_RATE_MAX
  publicRead: rateLimit({ name: "public", windowMs: MIN, max: Math.max(1, Number(process.env.MARKET_PUBLIC_RATE_MAX) || 300), key: (req) => req.ip }),
};
