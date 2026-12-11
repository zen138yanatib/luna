// =====================================================================
// market/ratelimit.js — จำกัดจำนวนคำขอต่อช่วงเวลา (Lab 10)
// ---------------------------------------------------------------------
// fixed window — เลือกที่เก็บตัวนับได้ด้วย RATE_LIMIT_STORE
//   memory (ค่าเริ่มต้น) เก็บใน Map ของโปรเซส — เร็ว ไม่แตะฐานข้อมูลทุกคำขอ
//                        แต่รีสตาร์ตแล้วเริ่มนับใหม่ และแต่ละโปรเซสนับแยกกัน
//   pg                   เก็บในตาราง rate_limits — รีสตาร์ตแล้วไม่หาย และ backend หลายเครื่อง
//                        ที่ใช้ฐานข้อมูลเดียวกันนับรวมกัน (นับด้วย upsert คำสั่งเดียว — atomic)
// ที่เก็บมีปัญหา → ปล่อยผ่าน (fail open) แล้วเขียน log — ไม่ให้ทั้งเว็บล่มเพราะตัวนับ
// ปิดได้ด้วย MARKET_RATE_LIMIT=off (ใช้ตอนรันเทสต์ — production ไม่ยอมเปิดถ้าตั้งไว้)
// =====================================================================

import * as db from "../pg/db.js";
import { timingSafeEqual } from "node:crypto";

const enabled = () => (process.env.MARKET_RATE_LIMIT || "on").toLowerCase() !== "off";

// ---------- ที่เก็บแบบหน่วยความจำ ----------
// จำกัดจำนวน key กันหน่วยความจำบวม (เช่น ถูกยิงจาก IP สุ่มจำนวนมาก) — เต็มแล้วล้างตัวที่หมดอายุ/เก่าสุดทิ้ง
const MEMORY_MAX_KEYS = 50_000;
export function createMemoryStore({ maxKeys = MEMORY_MAX_KEYS } = {}) {
  const map = new Map(); // key → { count, reset }
  let lastSweep = 0;
  function sweep(now) {
    for (const [k, v] of map) if (v.reset <= now) map.delete(k);
    // ยังเกิน → ลบตัวที่ใส่ไว้นานสุด (Map เรียงตามลำดับที่ใส่)
    for (const k of map.keys()) {
      if (map.size < maxKeys) break;
      map.delete(k);
    }
    lastSweep = now;
  }
  return {
    kind: "memory",
    async hit(key, windowMs, now = Date.now()) {
      if (map.size >= maxKeys || now - lastSweep > 60_000) sweep(now);
      let e = map.get(key);
      if (!e || e.reset <= now) {
        e = { count: 0, reset: now + windowMs };
        map.delete(key); // ใส่ใหม่ให้ไปอยู่ท้ายสุด (ใหม่สุด)
        map.set(key, e);
      }
      e.count++;
      return { count: e.count, reset: e.reset };
    },
    size: () => map.size,
    clear: () => map.clear(),
  };
}

// ---------- ที่เก็บแบบ PostgreSQL (ตาราง rate_limits จาก migration 007) ----------
export const pgStore = {
  kind: "pg",
  // เพิ่มตัวนับของ key แล้วคืนค่าปัจจุบัน — เริ่มนับใหม่เองเมื่อหมดช่วงเวลา
  async hit(key, windowMs, now = Date.now()) {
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
  },
};

export const memoryStore = createMemoryStore();
export const stores = { memory: memoryStore, pg: pgStore };

// อ่านค่าทุกครั้ง (ไม่จำไว้ตอน import) — เทสต์สลับได้ และ .env โหลดก่อนหรือหลังก็ได้
export function storeKind(v = process.env.RATE_LIMIT_STORE) {
  // ค่าเริ่มต้น = pg (เหมือนเดิม): รีสตาร์ตแล้วตัวนับไม่หาย และหลายเครื่องนับรวมกัน — memory ต้องเลือกเอง
  return String(v || "").trim().toLowerCase() === "memory" ? "memory" : "pg";
}
export const activeStore = () => stores[storeKind()];

export const hit = (key, windowMs, now = Date.now()) => activeStore().hit(key, windowMs, now);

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

// ---------- คำขอจาก server ของ Next (หน้าสาธารณะ SSR / รูป OG / sitemap) ----------
// ทุกหน้าที่ Next เรนเดอร์มาจาก IP เดียว (เครื่อง frontend) → ถ้านับรวมกับผู้ใช้ทั่วไป คนยิง /product/<สุ่ม>
// ไม่กี่ร้อยครั้งจะทำให้หน้าสาธารณะของทุกคน "ใช้ไม่ได้" → Next แนบ X-Internal-Key (INTERNAL_API_KEY ตรงกันทั้งสองฝั่ง)
// แล้วได้ถังของตัวเองที่ใหญ่กว่า (MARKET_PUBLIC_INTERNAL_RATE_MAX) · ไม่ตั้งคีย์ = ทำงานแบบเดิม
export function internalCaller(req) {
  const k = process.env.INTERNAL_API_KEY || "";
  const got = req.get?.("x-internal-key");
  if (k.length < 16 || typeof got !== "string" || got.length !== k.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(k));
}
const PUBLIC_MAX = Math.max(1, Number(process.env.MARKET_PUBLIC_RATE_MAX) || 300);
const INTERNAL_MAX = Math.max(1, Number(process.env.MARKET_PUBLIC_INTERNAL_RATE_MAX) || 6000);

const MIN = 60 * 1000;
const publicPerIp = rateLimit({ name: "public", windowMs: MIN, max: PUBLIC_MAX, key: (req) => req.ip });
const publicInternal = rateLimit({ name: "public-internal", windowMs: MIN, max: INTERNAL_MAX, key: () => "internal" });
export const limits = {
  apply: rateLimit({ name: "apply", windowMs: 60 * MIN, max: 5 }),
  write: rateLimit({ name: "write", windowMs: MIN, max: 60 }),
  upload: rateLimit({ name: "upload", windowMs: MIN, max: 20 }),
  checkout: rateLimit({ name: "checkout", windowMs: MIN, max: 10 }),
  report: rateLimit({ name: "report", windowMs: 60 * MIN, max: 10 }),
  ai: rateLimit({ name: "ai", windowMs: MIN, max: 8 }),
  // หน้าสาธารณะ (SEO/แชร์ลิงก์) — นับต่อ IP เสมอ · เพดานกว้างเพราะ server ของหน้าเว็บ (Next.js) ยิงจาก IP เดียว
  // ปรับได้ด้วย MARKET_PUBLIC_RATE_MAX
  publicRead: (req, res, next) => (internalCaller(req) ? publicInternal : publicPerIp)(req, res, next),
};
