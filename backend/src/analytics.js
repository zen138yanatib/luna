// =====================================================================
// analytics.js — สถิติการใช้งานแบบเคารพความเป็นส่วนตัว (รวมยอดรายวันเท่านั้น)
// ---------------------------------------------------------------------
// เก็บแค่:  วัน · ชื่อเหตุการณ์ (ต้องอยู่ในรายการที่อนุญาต) · ภาษา · ชนิดอุปกรณ์ · จำนวน
// ไม่เก็บ:  อีเมล / user id / IP / user agent / cookie / ลายนิ้วมือเครื่อง — ไม่มีอะไรโยงกลับไปหาคนได้
//          (IP ถูกใช้ชั่วคราวแค่ในตัวจำกัดความถี่เท่านั้น เหมือนทุก API ของระบบ และไม่ถูกบันทึกลงตารางนี้)
// ชนิดอุปกรณ์คำนวณฝั่งหน้าเว็บจากความกว้างจอ (phone / tablet / desktop) — เซิร์ฟเวอร์ไม่อ่าน user agent
//
// ปิดได้ 3 ทาง: แอดมินปิดในค่าตั้งระบบ (analyticsEnabled) · เบราว์เซอร์ส่ง DNT: 1 · Sec-GPC: 1
//   → ตอบ 204 แล้วทิ้งข้อมูลเงียบ ๆ (หน้าเว็บเองก็เช็คก่อนส่งอยู่แล้ว)
//
// รูปแบบคำขอ (POST /api/analytics — text/plain หรือ JSON ไม่เกิน 4 KB):
//   { "e": [["open_chat", "th", "phone", 2], ["reading_done", "th", "phone", 1]] }
// =====================================================================

import { Router, text } from "express";
import * as db from "./pg/db.js";
import { getSettings } from "./settings.js";
import { rateLimit } from "./market/ratelimit.js";

export const SECTIONS = ["chat", "astro", "poker", "birthday", "phone", "prayer", "market"];
export const EVENTS = [
  ...SECTIONS.map((s) => `open_${s}`),
  "reading_done",
  "ai_chat_sent",
  "share",
  "signup",
  "email_verified",
  "first_reading",
  "topup_started",
  "topup_paid",
  "market_product_view",
  "add_to_cart",
  "order_placed",
];
export const FUNNEL = ["signup", "email_verified", "first_reading", "topup_paid"];
const LANGS = ["th", "en", "zh", "ja"];
const DEVICES = ["phone", "tablet", "desktop"];
export const LIMITS = { bodyBytes: 4096, tuples: 40, perTuple: 50 };
const DAY = 24 * 60 * 60 * 1000;

export const localDay = (ms = Date.now()) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// ตรวจและรวมรายการที่ส่งมา → Map(event|lang|device → count) · รูปแบบผิดทั้งก้อน = null
export function parseBatch(body) {
  let data = body;
  if (typeof body === "string") {
    try {
      data = JSON.parse(body);
    } catch {
      return null;
    }
  }
  const list = data?.e;
  if (!Array.isArray(list) || !list.length || list.length > LIMITS.tuples) return null;
  const out = new Map();
  let dropped = 0;
  for (const t of list) {
    if (!Array.isArray(t) || t.length !== 4) return null;
    const [name, lang, device, count] = t;
    if (!Number.isInteger(count) || count < 1 || count > LIMITS.perTuple) return null;
    // ชื่อที่ไม่รู้จัก → ทิ้ง (ไม่ให้ใครยัดข้อความอิสระลงฐานข้อมูล) · ภาษา/อุปกรณ์แปลก → "other"
    if (!EVENTS.includes(name)) {
      dropped++;
      continue;
    }
    const l = LANGS.includes(lang) ? lang : "other";
    const d = DEVICES.includes(device) ? device : "other";
    const k = `${name}|${l}|${d}`;
    out.set(k, (out.get(k) || 0) + count);
  }
  return { counts: out, dropped };
}

export async function record(counts, day = localDay()) {
  if (!counts.size) return 0;
  await db.tx(async (t) => {
    for (const [k, n] of counts) {
      const [event, lang, device] = k.split("|");
      await t.q(
        `insert into analytics_daily (day, event, lang, device, count) values ($1,$2,$3,$4,$5)
         on conflict (day, event, lang, device) do update set count = analytics_daily.count + excluded.count`,
        [day, event, lang, device, n]
      );
    }
  });
  return counts.size;
}

// ตัวรับข้อมูล: อ่าน body เองแบบจำกัดขนาด (sendBeacon ส่งเป็น text/plain เพื่อไม่ต้อง preflight ข้ามโดเมน)
// ต้อง mount "ก่อน" express.json() ของทั้งแอป — body ถูกอ่านแล้ว express.json จะข้ามไปเอง
export const analyticsBody = text({ type: () => true, limit: LIMITS.bodyBytes });

export function createAnalyticsRouter() {
  const r = Router();
  const limit = rateLimit({ name: "analytics", windowMs: 60 * 1000, max: 30, key: (req) => req.ip });
  r.post("/analytics", limit, async (req, res, next) => {
    try {
      const optOut = req.get("DNT") === "1" || req.get("Sec-GPC") === "1";
      if (optOut || !(await getSettings()).analyticsEnabled) return res.status(204).end();
      const batch = parseBatch(req.body);
      if (!batch) return res.status(400).json({ error: "bad_batch" });
      await record(batch.counts);
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });
  // body ใหญ่เกิน / อ่านไม่ได้
  r.use("/analytics", (err, req, res, next) => {
    if (err?.type === "entity.too.large") return res.status(413).json({ error: "too_large" });
    next(err);
  });
  return r;
}

// ---------------------------------------------------------------------
// รายงานสำหรับแอดมิน — ช่วง 7 / 30 / 90 วัน (นับรวมวันนี้)
// ---------------------------------------------------------------------
export async function analyticsReport(days = 30, now = Date.now()) {
  const range = [7, 30, 90].includes(Number(days)) ? Number(days) : 30;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const dayList = Array.from({ length: range }, (_, i) => localDay(today.getTime() - (range - 1 - i) * DAY + 12 * 3600 * 1000));
  const from = dayList[0];
  const rows = await db.q(
    `select day, event, lang, device, sum(count)::int as n from analytics_daily where day >= $1 and day <= $2 group by 1, 2, 3, 4`,
    [from, dayList[dayList.length - 1]]
  );
  const idx = new Map(dayList.map((d, i) => [d, i]));
  const totals = Object.fromEntries(EVENTS.map((e) => [e, 0]));
  const daily = Object.fromEntries(EVENTS.map((e) => [e, Array(range).fill(0)]));
  const byLang = {};
  const byDevice = {};
  let all = 0;
  for (const r of rows) {
    if (!(r.event in totals)) continue; // ชื่อเก่าที่เลิกใช้แล้ว
    totals[r.event] += r.n;
    daily[r.event][idx.get(r.day)] += r.n;
    byLang[r.lang] = (byLang[r.lang] || 0) + r.n;
    byDevice[r.device] = (byDevice[r.device] || 0) + r.n;
    all += r.n;
  }
  const sorted = (o) => Object.entries(o).map(([key, value]) => ({ key, value })).sort((a, b) => b.value - a.value);
  return {
    days: range,
    start: today.getTime() - (range - 1) * DAY,
    from,
    to: dayList[dayList.length - 1],
    total: all,
    totals,
    daily,
    sections: SECTIONS.map((s) => ({ key: s, value: totals[`open_${s}`] })),
    features: EVENTS.filter((e) => !e.startsWith("open_")).map((e) => ({ key: e, value: totals[e] })),
    funnel: FUNNEL.map((e) => ({ key: e, value: totals[e] })),
    byLang: sorted(byLang),
    byDevice: sorted(byDevice),
    enabled: (await getSettings()).analyticsEnabled,
  };
}
