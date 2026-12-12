/* =====================================================================
   astro/chart.js — ผังดาวเกิด (natal chart): ตำแหน่งดาว ราศี เรือน มุมสัมพันธ์ (aspects)
   ---------------------------------------------------------------------
   computeChart({ date, lat, lon, timeKnown, zodiac, houseSystem })
     date       = Date (UTC) ของเวลาเกิด — ไม่รู้เวลา: ใช้เที่ยงวันท้องถิ่น และไม่คำนวณลัคนา/เรือน
     zodiac     = "tropical" (สายนะ ตะวันตก) | "sidereal" (นิรายนะ อายนางศะลาหิรี — โหราศาสตร์ไทย)
     houseSystem= "placidus" | "whole"
   ===================================================================== */

import { BODIES, angDiff, angles, houseOf, lahiriAyanamsa, norm360, placidusCusps, positions, wholeSignCusps } from "./ephemeris.js";

export const SIGN_IDS = ["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces"];
export const ELEMENT_OF = ["fire", "earth", "air", "water"]; // ราศี i → ธาตุ ELEMENT_OF[i % 4]
export const MODALITY_OF = ["cardinal", "fixed", "mutable"]; // ราศี i → MODALITY_OF[i % 3]
export const elementOf = (sign) => ELEMENT_OF[sign % 4];
export const modalityOf = (sign) => MODALITY_OF[sign % 3];
export const signOf = (lon) => Math.floor(norm360(lon) / 30) % 12;
export const degInSign = (lon) => norm360(lon) % 30;

// 15°12′ — ใช้แสดงในตาราง
export function fmtDeg(lon) {
  const d = degInSign(lon);
  let deg = Math.floor(d);
  let min = Math.round((d - deg) * 60);
  if (min === 60) {
    deg += 1;
    min = 0;
  }
  return `${deg}°${String(min).padStart(2, "0")}′`;
}

// มุมสัมพันธ์หลัก (major aspects) · orb = ระยะคลาดที่ยอมรับ (องศา) — ดวงอาทิตย์/จันทร์ได้เพิ่ม 2°
export const ASPECTS = [
  { id: "conjunction", angle: 0, orb: 8, kind: "neutral" },
  { id: "sextile", angle: 60, orb: 5, kind: "soft" },
  { id: "square", angle: 90, orb: 7, kind: "hard" },
  { id: "trine", angle: 120, orb: 7, kind: "soft" },
  { id: "opposition", angle: 180, orb: 8, kind: "hard" },
];
const LUMINARY = new Set(["sun", "moon"]);

export function findAspects(points) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const a = points[i];
      const b = points[j];
      // ราหู–ดาวอื่น: นับเฉพาะกุมกัน · ลัคนากับ MC ไม่เทียบกันเอง
      if ((a.id === "asc" || a.id === "mc") && (b.id === "asc" || b.id === "mc")) continue;
      const sep = Math.abs(angDiff(a.lon, b.lon));
      for (const asp of ASPECTS) {
        if ((a.id === "node" || b.id === "node") && asp.id !== "conjunction") continue;
        const extra = LUMINARY.has(a.id) || LUMINARY.has(b.id) ? 2 : 0;
        const orb = Math.abs(sep - asp.angle);
        if (orb <= asp.orb + extra) {
          out.push({ a: a.id, b: b.id, type: asp.id, kind: asp.kind, orb: Math.round(orb * 100) / 100, exact: orb < 1 });
          break;
        }
      }
    }
  }
  return out.sort((x, y) => x.orb - y.orb);
}

export function computeChart({ date, lat, lon, timeKnown = true, zodiac = "tropical", houseSystem = "placidus" }) {
  const ayanamsa = lahiriAyanamsa(date);
  const shift = zodiac === "sidereal" ? ayanamsa : 0;
  const conv = (l) => norm360(l - shift);

  const bodies = positions(date, BODIES).map((p) => ({ ...p, lon: conv(p.lon) }));

  let asc = null;
  let mc = null;
  let cusps = null;
  let usedSystem = null;
  if (timeKnown) {
    const a = angles(date, lat, lon);
    asc = conv(a.asc);
    mc = conv(a.mc);
    if (houseSystem === "placidus") {
      const pc = placidusCusps(date, lat, lon);
      if (pc) {
        cusps = pc.map(conv);
        usedSystem = "placidus";
      }
    }
    if (!cusps) {
      cusps = wholeSignCusps(asc);
      usedSystem = "whole";
    }
  }

  for (const b of bodies) {
    b.sign = signOf(b.lon);
    b.deg = degInSign(b.lon);
    b.house = cusps ? houseOf(b.lon, cusps) : null;
  }

  const points = [...bodies];
  if (asc !== null) points.push({ id: "asc", lon: asc }, { id: "mc", lon: mc });
  const aspects = findAspects(points);

  // สรุปธาตุ/คุณภาพ (นับดาว 10 ดวง: อาทิตย์–พลูโต)
  const elements = { fire: 0, earth: 0, air: 0, water: 0 };
  const modalities = { cardinal: 0, fixed: 0, mutable: 0 };
  for (const b of bodies) {
    if (b.id === "node") continue;
    elements[elementOf(b.sign)]++;
    modalities[modalityOf(b.sign)]++;
  }

  return {
    zodiac,
    ayanamsa,
    timeKnown: !!timeKnown,
    houseSystem: usedSystem,
    bodies,
    asc: asc === null ? null : { lon: asc, sign: signOf(asc), deg: degInSign(asc) },
    mc: mc === null ? null : { lon: mc, sign: signOf(mc), deg: degInSign(mc) },
    cusps,
    aspects,
    elements,
    modalities,
  };
}
