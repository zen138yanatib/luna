/* =====================================================================
   todayLogic.js — คำนวณของหน้า "วันนี้" (ไม่มี UI)
   ไพ่/บทสวดประจำวันสุ่มแบบกำหนดได้ (seed จากอีเมล + วันที่ในเครื่อง) → วันเดียวกันได้ใบเดิมเสมอ
   ===================================================================== */

import { useEffect, useState } from "react";
import { TAROT_DECK } from "@/lib/tarotDeck";
import { PRAYER_CATEGORIES } from "@/lib/prayers";
import { MATCH } from "@/lib/dayMatch";

// วันที่ในเครื่องแบบ YYYY-MM-DD (ไม่ใช่ UTC — เที่ยงคืนตามเวลาผู้ใช้)
export function dateKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// FNV-1a 32 บิต — แฮชสั้น ๆ ที่ให้ผลเหมือนกันทุกเครื่อง
export function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// ไพ่ประจำวัน: ใบ + ตั้ง/กลับหัว
export function dailyCard(email, key) {
  const seed = `${String(email || "").toLowerCase()}|${key}`;
  const card = TAROT_DECK[hash(seed) % TAROT_DECK.length];
  const reversed = hash(seed + "|rev") % 3 === 0; // กลับหัวราว 1 ใน 3 — วันส่วนใหญ่เป็นไพ่ตั้ง
  return { card, reversed };
}

// บทสวดประจำวัน (เหมือนกันทุกคนในวันเดียวกัน)
const ALL_PRAYERS = PRAYER_CATEGORIES.flatMap((c) => c.prayers.map((p) => ({ ...p, cat: c })));
export function dailyPrayer(key) {
  return ALL_PRAYERS[hash("prayer|" + key) % ALL_PRAYERS.length];
}

// เลขประจำวันของวันนี้ (1 อาทิตย์ … 7 เสาร์ · พุธหลัง 18:00 = 8 ราหู)
export function dayNumber(d = new Date()) {
  const n = d.getDay() + 1;
  return n === 4 && d.getHours() >= 18 ? 8 : n;
}

// คนเกิดวันไหนเข้ากันดีกับวันนี้ (ตาราง MATCH ของวันนี้ ระดับ best/good) — best ขึ้นก่อน
export function harmonyDays(n) {
  const rel = MATCH[n]?.rel || {};
  return Object.entries(rel)
    .filter(([, r]) => r.lv === "best" || r.lv === "good")
    .map(([d, r]) => ({ day: Number(d), best: r.lv === "best" }))
    .sort((a, b) => b.best - a.best);
}

// ช่วงเวลาของคำทักทาย
export function partOfDay(h) {
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 17) return "afternoon";
  if (h >= 17 && h < 21) return "evening";
  return "night";
}

// เวลาปัจจุบัน อัปเดตทุกนาที (เปิดหน้าค้างข้ามเที่ยงคืน → ไพ่/วันเปลี่ยนตาม)
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60 * 1000);
    const onVis = () => document.visibilityState === "visible" && setNow(new Date());
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
  return now;
}

const safeGet = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const safeSet = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* โหมดส่วนตัว/พื้นที่เต็ม — ไม่จำก็ได้ */
  }
};

// จำนวนวันที่เข้ามาต่อเนื่อง: { last: "YYYY-MM-DD", count }
export function useStreak(email, key) {
  const [count, setCount] = useState(null);
  useEffect(() => {
    if (!email) return;
    const k = `selene_streak:${String(email).toLowerCase()}`;
    let prev = null;
    try {
      prev = JSON.parse(safeGet(k) || "null");
    } catch {
      prev = null;
    }
    const y = new Date(`${key}T12:00:00`);
    y.setDate(y.getDate() - 1);
    let next;
    if (prev?.last === key) next = Math.max(1, Number(prev.count) || 1);
    else if (prev?.last === dateKey(y)) next = (Number(prev.count) || 0) + 1;
    else next = 1;
    safeSet(k, JSON.stringify({ last: key, count: next }));
    setCount(next);
  }, [email, key]);
  return count;
}

// เปิดไพ่วันนี้ไปแล้วหรือยัง (จำไว้ในเครื่อง — รีโหลดแล้วยังเปิดอยู่)
export function useRevealed(email, key) {
  const k = `selene_today_card:${String(email || "").toLowerCase()}`;
  const [revealed, setRevealed] = useState(null); // null = ยังไม่ได้อ่านค่า
  useEffect(() => {
    setRevealed(safeGet(k) === key);
  }, [k, key]);
  const reveal = () => {
    safeSet(k, key);
    setRevealed(true);
  };
  return [revealed, reveal];
}
