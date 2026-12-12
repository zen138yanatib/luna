/* =====================================================================
   astro/horoscope.js — ดวงตามราศี (รายวัน/รายสัปดาห์/รายเดือน) จากตำแหน่งดาวจริง
   ---------------------------------------------------------------------
   ไม่มีการสุ่ม: ผลลัพธ์ขึ้นกับ (ราศีของผู้ใช้, ช่วงเวลา) เท่านั้น — วันเดียวกันได้ผลเดียวกันเสมอ
   ฟังก์ชันที่นี่คืน "โครงข้อมูล" (ดาวไหนอยู่ราศีไหน ทำมุมอะไรกับราศีผู้ใช้ เกิดเหตุการณ์อะไรเมื่อไหร่ คะแนนแต่ละด้าน)
   ส่วนคำบรรยายประกอบจากตารางความหมายใน lib/astroText.js ตอนแสดงผล (components/astro/Horoscope.jsx)
   จักรราศีแบบสายนะ (tropical) ตามธรรมเนียมดวงรายวันแบบตะวันตก
   ===================================================================== */

import * as A from "astronomy-engine";
import { angDiff, bodyEcliptic, norm360, positions, zonedToUtc } from "./ephemeris.js";
import { signOf } from "./chart.js";

// ราศี → ดาวเจ้าเรือน (แบบดั้งเดิม)
export const RULER = ["mars", "venus", "mercury", "moon", "sun", "mercury", "venus", "mars", "jupiter", "saturn", "saturn", "jupiter"];
// ดาวตามเลขประจำดาวแบบไทย (อาทิตย์ 1 … เสาร์ 7) — ใช้เป็นเลขมงคล/สีมงคลของวัน
export const THAI_PLANET_NUMBER = { sun: 1, moon: 2, mars: 3, mercury: 4, jupiter: 5, venus: 6, saturn: 7 };

// วันเกิด (เดือน 1–12, วัน) → ราศีแบบคร่าว ๆ ตามช่วงวันที่ที่นิยมใช้ (ใช้ตอนไม่รู้ปีเกิด)
const CUSP_DAY = [20, 19, 21, 20, 21, 21, 23, 23, 23, 23, 22, 22]; // วันแรกของราศีที่เริ่มในเดือนนั้น (ม.ค. 20 = กุมภ์)
export function sunSignByDate(month, day) {
  const startSign = (month + 8) % 12; // ราศีตอนต้นเดือน: ม.ค. = มังกร (9) · เม.ย. = เมษ (0)
  return day >= CUSP_DAY[month - 1] ? (startSign + 1) % 12 : startSign;
}

// ราศีของดวงอาทิตย์จริง ณ เที่ยงวันของวันเกิด (แม่นกว่าตารางช่วงวันที่ ตรงวันเปลี่ยนราศี)
export function sunSignAt(date) {
  return signOf(bodyEcliptic("sun", date).lon);
}

// ระยะห่างของราศี → ชนิดมุม (นับแบบราศีต่อราศี)
const REL_BY_DIST = ["conjunction", "semisextile", "sextile", "square", "trine", "quincunx", "opposition"];
export function relationOf(fromSign, toSign) {
  const d = (toSign - fromSign + 12) % 12;
  return REL_BY_DIST[d > 6 ? 12 - d : d];
}
// เรือนนับจากราศีผู้ใช้ (solar house 1–12)
export const solarHouse = (userSign, sign) => ((sign - userSign + 12) % 12) + 1;

const REL_VALUE = { conjunction: 0.8, semisextile: 0.2, sextile: 1, square: -1, trine: 1.4, quincunx: -0.5, opposition: -0.8 };
const BENEFIC = new Set(["venus", "jupiter"]);
const MALEFIC = new Set(["mars", "saturn"]);
function influence(planet, relation, retro) {
  let v = REL_VALUE[relation];
  if (BENEFIC.has(planet)) v = v > 0 ? v * 1.3 : v * 0.6;
  if (MALEFIC.has(planet)) v = relation === "conjunction" ? -0.4 : v > 0 ? v * 0.8 : v * 1.3;
  if (retro) v -= 0.3;
  return v;
}
// น้ำหนักของดาวแต่ละดวงต่อแต่ละด้าน
const AREAS = {
  love: { venus: 1.2, moon: 1, mars: 0.5, sun: 0.3 },
  work: { sun: 1, saturn: 1, mercury: 0.8, mars: 0.8, jupiter: 0.5 },
  money: { jupiter: 1.2, venus: 0.8, mercury: 0.5, saturn: 0.5, moon: 0.3 },
  health: { sun: 1, mars: 1, moon: 0.8, saturn: 0.4 },
};
export const AREA_IDS = Object.keys(AREAS);
const TRANSIT_IDS = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
const HIGHLIGHT_IDS = ["sun", "mercury", "venus", "mars", "jupiter", "saturn"];

// ภาพรวมดาว ณ ขณะหนึ่ง เทียบกับราศีผู้ใช้
export function snapshot(userSign, date) {
  const ps = positions(date, TRANSIT_IDS);
  const planets = ps.map((p) => {
    const sign = signOf(p.lon);
    const relation = relationOf(userSign, sign);
    return { id: p.id, lon: p.lon, sign, house: solarHouse(userSign, sign), relation, retro: p.retro, value: influence(p.id, relation, p.retro) };
  });
  const by = Object.fromEntries(planets.map((p) => [p.id, p]));
  const scores = {};
  for (const [area, w] of Object.entries(AREAS)) {
    let s = 0;
    let tw = 0;
    for (const [pid, wt] of Object.entries(w)) {
      s += by[pid].value * wt;
      tw += wt;
    }
    scores[area] = s / tw; // ประมาณ -1.3 … +1.8
  }
  return { planets, by, scores };
}

// คะแนนดิบ → ดาว 1–5
export const stars = (v) => Math.max(1, Math.min(5, Math.round(3 + v * 1.6)));

// ---------------------------------------------------------------------
// ค้นหาเหตุการณ์ในช่วงเวลา: ดาวย้ายราศี · ดาวหยุดนิ่ง (เริ่ม/เลิกพักร์) · ข้างขึ้นข้างแรม
// ---------------------------------------------------------------------
function bisect(fn, a, b, va) {
  // หาเวลาที่ fn เปลี่ยนค่า ระหว่าง a (ค่า va) กับ b — ละเอียด ~1 นาที
  let lo = a;
  let hi = b;
  while (hi - lo > 60000) {
    const mid = (lo + hi) / 2;
    if (fn(new Date(mid)) === va) lo = mid;
    else hi = mid;
  }
  return new Date(hi);
}
function changes(fn, start, end, stepMs) {
  const out = [];
  let t = start.getTime();
  let v = fn(new Date(t));
  while (t < end.getTime()) {
    const n = Math.min(t + stepMs, end.getTime());
    const nv = fn(new Date(n));
    if (nv !== v) out.push({ at: bisect(fn, t, n, v), from: v, to: nv });
    t = n;
    v = nv;
  }
  return out;
}
const H = 3600000;
const INGRESS_IDS = ["sun", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
const STATION_IDS = ["mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];

export function ingresses(start, end, ids = INGRESS_IDS) {
  const out = [];
  for (const id of ids) {
    for (const c of changes((d) => signOf(bodyEcliptic(id, d).lon), start, end, id === "moon" ? 6 * H : 24 * H)) {
      out.push({ type: "ingress", planet: id, sign: c.to, at: c.at });
    }
  }
  return out;
}
export function stations(start, end, ids = STATION_IDS) {
  const out = [];
  const speedSign = (id) => (d) => (angDiff(bodyEcliptic(id, new Date(d.getTime() + 6 * H)).lon, bodyEcliptic(id, new Date(d.getTime() - 6 * H)).lon) < 0 ? "R" : "D");
  for (const id of ids) {
    for (const c of changes(speedSign(id), start, end, 24 * H)) {
      out.push({ type: c.to === "R" ? "stationRetro" : "stationDirect", planet: id, sign: signOf(bodyEcliptic(id, c.at).lon), at: c.at });
    }
  }
  return out;
}
// ข้างขึ้นข้างแรม: 0 = จันทร์ดับ, 90 = ขึ้น 8 ค่ำ, 180 = เพ็ญ, 270 = แรม 8 ค่ำ
export function lunarPhases(start, end) {
  const out = [];
  for (const [phase, target] of [["newMoon", 0], ["firstQuarter", 90], ["fullMoon", 180], ["lastQuarter", 270]]) {
    let from = start;
    for (;;) {
      const t = A.SearchMoonPhase(target, from, (end - from) / 86400000);
      if (!t || t.date > end) break;
      out.push({ type: phase, at: t.date, sign: signOf(bodyEcliptic("moon", t.date).lon) });
      from = new Date(t.date.getTime() + 86400000);
    }
  }
  return out;
}

// ---------------------------------------------------------------------
// ดวงรายวัน / รายสัปดาห์ / รายเดือน
// day = { y, m, d } ตามปฏิทินของผู้ใช้ · tz = เขตเวลา (ค่าเริ่มต้นเวลาไทย)
// ---------------------------------------------------------------------
const dayStart = ({ y, m, d }, tz) => zonedToUtc({ y, m, d, hh: 0, mm: 0 }, tz);
const addDays = ({ y, m, d }, n) => {
  const x = new Date(Date.UTC(y, m - 1, d + n));
  return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() };
};
const sameDay = (a, b) => a.y === b.y && a.m === b.m && a.d === b.d;

function luckyOf(moonSign) {
  const ruler = RULER[moonSign];
  return { planet: ruler, number: THAI_PLANET_NUMBER[ruler] };
}

export function daily(userSign, day, tz = "Asia/Bangkok") {
  const start = dayStart(day, tz);
  const end = dayStart(addDays(day, 1), tz);
  const noon = zonedToUtc({ ...day, hh: 12, mm: 0 }, tz);
  const snap = snapshot(userSign, noon);
  const moonEvents = ingresses(start, end, ["moon"]);
  const events = [...moonEvents, ...ingresses(start, end), ...stations(start, end), ...lunarPhases(start, end)].sort((a, b) => a.at - b.at);
  const highlights = snap.planets
    .filter((p) => HIGHLIGHT_IDS.includes(p.id))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value) || HIGHLIGHT_IDS.indexOf(a.id) - HIGHLIGHT_IDS.indexOf(b.id))
    .slice(0, 3);
  return {
    period: "day",
    userSign,
    day,
    start,
    end,
    moon: snap.by.moon,
    planets: snap.planets,
    highlights,
    retro: snap.planets.filter((p) => p.retro).map((p) => p.id),
    scores: Object.fromEntries(AREA_IDS.map((a) => [a, stars(snap.scores[a])])),
    lucky: luckyOf(snap.by.moon.sign),
    events,
  };
}

function rangeReading(userSign, first, days, tz, period) {
  const start = dayStart(first, tz);
  const end = dayStart(addDays(first, days), tz);
  const daysOut = [];
  const sum = Object.fromEntries(AREA_IDS.map((a) => [a, 0]));
  for (let i = 0; i < days; i++) {
    const day = addDays(first, i);
    const snap = snapshot(userSign, zonedToUtc({ ...day, hh: 12, mm: 0 }, tz));
    const total = AREA_IDS.reduce((s, a) => s + snap.scores[a], 0);
    for (const a of AREA_IDS) sum[a] += snap.scores[a];
    daysOut.push({ day, moonSign: snap.by.moon.sign, moonHouse: snap.by.moon.house, total });
  }
  const mid = snapshot(userSign, new Date((start.getTime() + end.getTime()) / 2));
  const best = daysOut.reduce((b, x) => (x.total > b.total + 1e-9 ? x : b), daysOut[0]);
  const worst = daysOut.reduce((b, x) => (x.total < b.total - 1e-9 ? x : b), daysOut[0]);
  const events = [...ingresses(start, end), ...stations(start, end), ...lunarPhases(start, end)].sort((a, b) => a.at - b.at);
  // ธีมหลัก: ดาวเคลื่อนช้า (พฤหัส เสาร์) + ดวงอาทิตย์ (รายเดือน) / ดาวเคลื่อนเร็ว (รายสัปดาห์)
  const themeIds = period === "month" ? ["sun", "jupiter", "saturn", "venus", "mars"] : ["sun", "mercury", "venus", "mars"];
  const highlights = mid.planets
    .filter((p) => themeIds.includes(p.id))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value) || themeIds.indexOf(a.id) - themeIds.indexOf(b.id))
    .slice(0, 3);
  return {
    period,
    userSign,
    first,
    days: daysOut,
    start,
    end,
    sun: mid.by.sun,
    planets: mid.planets,
    highlights,
    retro: mid.planets.filter((p) => p.retro).map((p) => p.id),
    scores: Object.fromEntries(AREA_IDS.map((a) => [a, stars(sum[a] / days)])),
    best: best.day,
    worst: sameDay(best.day, worst.day) ? null : worst.day,
    events: events.filter((e) => e.planet !== "moon"),
    lucky: luckyOf(signOf(mid.by.moon.lon)),
  };
}

// สัปดาห์ = 7 วันเริ่มจากวันจันทร์ของสัปดาห์ที่มี day
export function weekly(userSign, day, tz = "Asia/Bangkok") {
  const dow = new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay(); // 0 = อาทิตย์
  const monday = addDays(day, -((dow + 6) % 7));
  return rangeReading(userSign, monday, 7, tz, "week");
}

export function monthly(userSign, day, tz = "Asia/Bangkok") {
  const first = { y: day.y, m: day.m, d: 1 };
  const days = new Date(Date.UTC(day.y, day.m, 0)).getUTCDate();
  return rangeReading(userSign, first, days, tz, "month");
}

export { norm360 };
