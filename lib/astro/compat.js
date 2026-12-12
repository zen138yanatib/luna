/* =====================================================================
   astro/compat.js — ดูดวงคู่: รวม 4 ศาสตร์เป็นคะแนนเดียว (ไม่มีการสุ่ม — คนคู่เดิมได้ผลเดิมเสมอ)
   ---------------------------------------------------------------------
   1. ราศีตะวันตก: ดวงอาทิตย์–ดวงอาทิตย์ · ดวงจันทร์–ดวงจันทร์ · อาทิตย์ของคนหนึ่ง–จันทร์ของอีกคน
      (ดวงจันทร์คำนวณจากตำแหน่งจริง ณ เวลาเกิด — ไม่รู้เวลาใช้เที่ยงวัน และบอกว่า "โดยประมาณ" ถ้าวันนั้นจันทร์ย้ายราศี)
   2. วันเกิดถูกโฉลก (ตารางเดียวกับหน้า "วันเกิด" — lib/dayMatch.js) ดูทั้งสองทิศแล้วเฉลี่ย
   3. ปีนักษัตร: ลิ่วเหอ (คู่มิตร) · ซานเหอ (สามประสาน) · ปีเดียวกัน · ไห่ (ขัดใจ) · ชง (ปะทะ)
   4. เบอร์โทร (ถ้ากรอกทั้งคู่): คู่เลขของผลรวมเบอร์ทั้งสอง (ตารางเดียวกับหน้า "เบอร์โทร" — lib/phone.js)
      + คะแนนเบอร์ของแต่ละคน
   ===================================================================== */

import { MATCH, ownDay } from "../dayMatch";
import { SCORE, analyzePhone, isValidPhone, normalizePhone, ratePair } from "../phone";
import { bodyEcliptic, zonedToUtc } from "./ephemeris.js";
import { elementOf, signOf } from "./chart.js";

// คะแนนตามระยะห่างของราศี (0 = ราศีเดียวกัน … 6 = ตรงข้าม)
const SIGN_DIST_SCORE = [76, 55, 84, 44, 93, 50, 70];
// อาทิตย์ของคนหนึ่งกับจันทร์ของอีกคน: ร่วมราศี = คู่คลาสสิก (ใจตรงกับตัวตน)
const CROSS_DIST_SCORE = [95, 55, 84, 46, 92, 50, 74];
const signDist = (a, b) => {
  const d = (b - a + 12) % 12;
  return d > 6 ? 12 - d : d;
};

const LEVEL_SCORE = { best: 100, good: 88, mixed: 60, none: 55, bad: 22, same: 72 };

// ลิ่วเหอ (六合) คู่มิตรแท้ · ไห่ (六害) คู่ขัดใจ — ดัชนี 0 = ชวด (หนู)
const LIUHE = [[0, 1], [2, 11], [3, 10], [4, 9], [5, 8], [6, 7]];
const HAI = [[0, 7], [1, 6], [2, 5], [3, 4], [8, 11], [9, 10]];
const hasPair = (list, a, b) => list.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
export const CHINESE_SCORE = { liuhe: 95, sanhe: 90, same: 70, neutral: 62, hai: 40, chong: 30 };

// ปีนักษัตร (ยึดปีปฏิทินเหมือนหน้า "วันเกิด" — lib/birthday.js) · รับ พ.ศ. ได้
export const chineseAnimal = (year) => ((((year > 2200 ? year - 543 : year) + 536) % 12) + 12) % 12;
export function chineseRelation(a, b) {
  if (a === b) return "same";
  if (hasPair(LIUHE, a, b)) return "liuhe";
  if ((a - b + 12) % 4 === 0) return "sanhe";
  if ((a - b + 12) % 12 === 6) return "chong";
  if (hasPair(HAI, a, b)) return "hai";
  return "neutral";
}

// ข้อมูลโหราศาสตร์ของคนหนึ่งคน: { date: "YYYY-MM-DD", time?: "HH:MM", wedNight?: bool, phone?: string }
export function personInfo(p, tz = "Asia/Bangkok") {
  const [y, m, d] = p.date.split("-").map(Number);
  const [hh, mm] = p.time ? p.time.split(":").map(Number) : [12, 0];
  const at = zonedToUtc({ y, m, d, hh, mm }, tz);
  const sunSign = signOf(bodyEcliptic("sun", at).lon);
  const moonSign = signOf(bodyEcliptic("moon", at).lon);
  let moonApprox = false;
  if (!p.time) {
    const a = signOf(bodyEcliptic("moon", zonedToUtc({ y, m, d, hh: 0, mm: 0 }, tz)).lon);
    const b = signOf(bodyEcliptic("moon", zonedToUtc({ y, m, d, hh: 23, mm: 59 }, tz)).lon);
    moonApprox = a !== b;
  }
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 1; // 1 = อาทิตย์ (ตาม lib/dayMatch.js)
  // เกิดวันพุธหลัง 18:00 = ราหู (พุธกลางคืน) — ถ้ารู้เวลาคำนวณให้เอง
  const wedNight = weekday === 4 && (p.time ? hh >= 18 : !!p.wedNight);
  const digits = p.phone ? normalizePhone(p.phone) : "";
  return {
    sunSign,
    moonSign,
    moonApprox,
    element: elementOf(sunSign),
    day: ownDay(weekday, wedNight),
    weekday,
    animal: chineseAnimal(y),
    phone: isValidPhone(digits) ? digits : null,
  };
}

function dayLevel(a, b) {
  if (a === b) return "same";
  return MATCH[a]?.rel?.[b]?.lv || "none";
}

const digitRoot = (s) => {
  let n = [...s].reduce((t, c) => t + Number(c), 0);
  while (n > 9) n = [...String(n)].reduce((t, c) => t + Number(c), 0);
  return n;
};
const RANK = { bad: 0, neutral: 1, fair: 2, good: 3 };

export const WEIGHTS = { western: 0.35, thai: 0.25, chinese: 0.25, phone: 0.15 };

export function tierOf(score) {
  if (score >= 85) return "soulmates";
  if (score >= 72) return "great";
  if (score >= 58) return "good";
  if (score >= 45) return "effort";
  return "challenging";
}

export function compatibility(pa, pb, tz = "Asia/Bangkok") {
  const a = personInfo(pa, tz);
  const b = personInfo(pb, tz);

  const sunSun = SIGN_DIST_SCORE[signDist(a.sunSign, b.sunSign)];
  const moonMoon = SIGN_DIST_SCORE[signDist(a.moonSign, b.moonSign)];
  const cross = (CROSS_DIST_SCORE[signDist(a.sunSign, b.moonSign)] + CROSS_DIST_SCORE[signDist(b.sunSign, a.moonSign)]) / 2;
  const western = {
    score: Math.round(0.45 * sunSun + 0.25 * moonMoon + 0.3 * cross),
    sunSun,
    moonMoon,
    cross: Math.round(cross),
    elements: [a.element, b.element].sort().join("-"),
    sunDist: signDist(a.sunSign, b.sunSign),
  };

  const ab = dayLevel(a.day, b.day);
  const ba = dayLevel(b.day, a.day);
  const thai = { score: Math.round((LEVEL_SCORE[ab] + LEVEL_SCORE[ba]) / 2), ab, ba };

  const rel = chineseRelation(a.animal, b.animal);
  const chinese = { score: CHINESE_SCORE[rel], relation: rel };

  let phone = null;
  if (a.phone && b.phone) {
    const ra = digitRoot(a.phone);
    const rb = digitRoot(b.phone);
    const p1 = ratePair(`${ra}${rb}`);
    const p2 = ratePair(`${rb}${ra}`);
    const rating = RANK[p1.rating] <= RANK[p2.rating] ? p1.rating : p2.rating;
    const sa = analyzePhone(a.phone).score;
    const sb = analyzePhone(b.phone).score;
    phone = { score: Math.round(0.5 * SCORE[rating] + 0.25 * (sa + sb)), roots: [ra, rb], pair: `${ra}${rb}`, rating, scores: [sa, sb] };
  }

  const parts = { western, thai, chinese, ...(phone ? { phone } : {}) };
  let wsum = 0;
  let total = 0;
  for (const [k, v] of Object.entries(parts)) {
    wsum += WEIGHTS[k];
    total += WEIGHTS[k] * v.score;
  }
  const score = Math.round(total / wsum);
  const ranked = Object.entries(parts).sort((x, y) => y[1].score - x[1].score);
  return {
    score,
    tier: tierOf(score),
    a,
    b,
    parts,
    strongest: ranked[0][0],
    weakest: ranked[ranked.length - 1][0],
  };
}
