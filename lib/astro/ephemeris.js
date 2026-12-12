/* =====================================================================
   astro/ephemeris.js — ตำแหน่งดาวจริงจาก astronomy-engine (MIT)
   ---------------------------------------------------------------------
   • ลองจิจูดสุริยวิถีแบบ "ปรากฏ" (apparent, true ecliptic & equinox of date) มองจากใจกลางโลก
     = ค่ามาตรฐานที่ ephemeris โหราศาสตร์ใช้ (ตรวจเทียบ JPL Horizons ใน backend/test/astro.test.js)
   • ราหู (North Node) = จุดโหนดของวงโคจรดวงจันทร์ ณ ขณะนั้น (osculating "true node")
     คำนวณจากเวกเตอร์ตำแหน่ง × ความเร็วของดวงจันทร์ · มี mean node (สูตร Meeus) ไว้เทียบ
   • อายนางศะลาหิรี (Lahiri / Chitrapaksha) สำหรับโหราศาสตร์ไทย/อินเดียแบบนิรายนะ
   • ลัคนา (Asc) · กลางฟ้า (MC) · เรือนแบบ Placidus และ Whole Sign
   ไฟล์นี้เป็นตรรกะล้วน (ไม่มีข้อความ UI) — ใช้ได้ทั้งในเบราว์เซอร์และใน node --test
   ===================================================================== */

import * as A from "astronomy-engine";

export const DEG = Math.PI / 180;
export const norm360 = (x) => ((x % 360) + 360) % 360;
// ระยะเชิงมุมแบบมีทิศ (-180, 180]
export const angDiff = (a, b) => {
  const d = norm360(a - b);
  return d > 180 ? d - 360 : d;
};
const sinD = (x) => Math.sin(x * DEG);
const cosD = (x) => Math.cos(x * DEG);
const tanD = (x) => Math.tan(x * DEG);
const atan2D = (y, x) => Math.atan2(y, x) / DEG;

// ดาวที่คำนวณ (ลำดับ = ลำดับที่แสดงในตาราง)
export const PLANETS = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
export const BODIES = [...PLANETS, "node"];
const BODY = {
  sun: A.Body.Sun,
  moon: A.Body.Moon,
  mercury: A.Body.Mercury,
  venus: A.Body.Venus,
  mars: A.Body.Mars,
  jupiter: A.Body.Jupiter,
  saturn: A.Body.Saturn,
  uranus: A.Body.Uranus,
  neptune: A.Body.Neptune,
  pluto: A.Body.Pluto,
};

export const toTime = (date) => (date instanceof A.AstroTime ? date : A.MakeTime(date));

// ลองจิจูด/ละติจูดสุริยวิถีปรากฏของดาว (องศา)
export function bodyEcliptic(id, date) {
  const t = toTime(date);
  if (id === "moon") {
    const m = A.EclipticGeoMoon(t);
    return { lon: norm360(m.lon), lat: m.lat };
  }
  if (id === "node") return { lon: trueNode(t), lat: 0 };
  const vec = A.GeoVector(BODY[id], t, true);
  const e = A.Ecliptic(vec);
  return { lon: norm360(e.elon), lat: e.elat };
}

// ราหูจริง (osculating): โหนดขึ้นของวงโคจรดวงจันทร์ในระบบสุริยวิถีของวันนั้น
export function trueNode(date) {
  const t = toTime(date);
  const s = A.GeoMoonState(t);
  const rot = A.Rotation_EQJ_ECT(t);
  const r = A.RotateVector(rot, new A.Vector(s.x, s.y, s.z, t));
  const v = A.RotateVector(rot, new A.Vector(s.vx, s.vy, s.vz, t));
  // h = r × v (โมเมนตัมเชิงมุม) → เส้นโหนด = k × h = (-hy, hx, 0)
  const hx = r.y * v.z - r.z * v.y;
  const hy = r.z * v.x - r.x * v.z;
  return norm360(atan2D(hx, -hy));
}

// ราหูเฉลี่ย (Meeus, Astronomical Algorithms บทที่ 47) — T = ศตวรรษจูเลียนนับจาก J2000 (TT)
export function meanNode(date) {
  const T = toTime(date).tt / 36525;
  return norm360(125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + (T * T * T) / 467441 - (T * T * T * T) / 60616000);
}

// ดาวทุกดวง ณ เวลาหนึ่ง พร้อมความเร็ว (องศา/วัน) และสถานะถอยหลัง (พักร์)
export function positions(date, ids = BODIES) {
  const t = toTime(date);
  const before = t.AddDays(-0.5);
  const after = t.AddDays(0.5);
  return ids.map((id) => {
    const { lon, lat } = bodyEcliptic(id, t);
    const speed = angDiff(bodyEcliptic(id, after).lon, bodyEcliptic(id, before).lon);
    // ราหูเดินถอยหลังโดยธรรมชาติ — ไม่ถือว่า "พักร์"
    return { id, lon, lat, speed, retro: id !== "node" && id !== "sun" && id !== "moon" && speed < 0 };
  });
}

// ---------------------------------------------------------------------
// อายนางศะ Lahiri (Chitrapaksha): ค่าอ้างอิงของ Swiss Ephemeris (SE_SIDM_LAHIRI)
//   = 22.460148° ที่ J1900 (JD 2415020.0) + ส่วนหมุนควงสะสมของจุดวสันตวิษุวัต (IAU 1976)
//   true = mean + นิวเทชันในลองจิจูด (ใช้กับลองจิจูดปรากฏ)
// ---------------------------------------------------------------------
const precessionArcsec = (T) => 5029.0966 * T + 1.11113 * T * T - 0.000006 * T * T * T;
export function lahiriAyanamsa(date, { mean = false } = {}) {
  const t = toTime(date);
  const T = t.tt / 36525;
  const T1900 = -1; // J1900 = J2000 − 1 ศตวรรษ (ห่าง 36525 วันพอดี)
  const ayan = 22.460148 + (precessionArcsec(T) - precessionArcsec(T1900)) / 3600;
  if (mean) return ayan;
  return ayan + A.e_tilt(t).dpsi / 3600;
}

// ---------------------------------------------------------------------
// ลัคนา / MC / เรือน
// ---------------------------------------------------------------------
export function obliquity(date) {
  return A.e_tilt(toTime(date)).tobl;
}
// RAMC = เวลาดาราคติปรากฏ ณ กรีนิช (ชม.) × 15 + ลองจิจูดตะวันออก
export function ramc(date, lonEast) {
  return norm360(A.SiderealTime(toTime(date)) * 15 + lonEast);
}
// จุดบนสุริยวิถีที่มีไรต์แอสเซนชัน ra → ลองจิจูดสุริยวิถี
const raToLon = (ra, eps) => norm360(atan2D(sinD(ra), cosD(ra) * cosD(eps)));
// ไรต์แอสเซนชัน/เดคลิเนชันของจุดบนสุริยวิถี (ละติจูด 0)
export const lonToEquatorial = (lon, eps) => ({
  ra: norm360(atan2D(sinD(lon) * cosD(eps), cosD(lon))),
  dec: Math.asin(sinD(eps) * sinD(lon)) / DEG,
});

export function angles(date, lat, lonEast) {
  const eps = obliquity(date);
  const R = ramc(date, lonEast);
  const mc = raToLon(R, eps);
  const asc = norm360(atan2D(cosD(R), -(sinD(R) * cosD(eps) + tanD(lat) * sinD(eps))));
  return { asc, mc, ramc: R, eps };
}

// Placidus: แบ่ง "ครึ่งส่วนโค้งกลางวัน/กลางคืน" ของแต่ละจุดเป็น 3 ส่วนเท่ากัน (หาค่าด้วยการวนซ้ำ)
// ละติจูดใกล้ขั้วโลก (|φ| > 66°) บางจุดไม่เคยขึ้น/ตก → คืน null ให้ผู้เรียกใช้ Whole Sign แทน
export function placidusCusps(date, lat, lonEast) {
  const { asc, mc, ramc: R, eps } = angles(date, lat, lonEast);
  if (Math.abs(lat) > 66) return null;
  const cusp = (f, below) => {
    // above: RA = RAMC + f·DSA · below: RA = RAMC + 180 − f·NSA
    let ra = norm360(R + (below ? 180 - f * 90 : f * 90));
    for (let i = 0; i < 50; i++) {
      const dec = Math.atan(sinD(ra) * tanD(eps)) / DEG;
      const x = -tanD(lat) * tanD(dec);
      if (x < -1 || x > 1) return null;
      const dsa = Math.acos(x) / DEG;
      const next = norm360(below ? R + 180 - f * (180 - dsa) : R + f * dsa);
      if (Math.abs(angDiff(next, ra)) < 1e-7) {
        ra = next;
        break;
      }
      ra = next;
    }
    return raToLon(ra, eps);
  };
  const c11 = cusp(1 / 3, false);
  const c12 = cusp(2 / 3, false);
  const c2 = cusp(2 / 3, true);
  const c3 = cusp(1 / 3, true);
  if ([c11, c12, c2, c3].some((c) => c === null)) return null;
  const c = [asc, c2, c3, norm360(mc + 180), norm360(c11 + 180), norm360(c12 + 180), norm360(asc + 180), norm360(c2 + 180), norm360(c3 + 180), mc, c11, c12];
  return c;
}

// Whole Sign: เรือน 1 = ราศีที่ลัคนาอยู่ทั้งราศี
export function wholeSignCusps(ascLon) {
  const start = Math.floor(norm360(ascLon) / 30) * 30;
  return Array.from({ length: 12 }, (_, i) => norm360(start + i * 30));
}

// ลองจิจูด lon อยู่ในเรือนไหน (1–12) ตามจุดเริ่มเรือน cusps[0..11]
export function houseOf(lon, cusps) {
  for (let i = 0; i < 12; i++) {
    const a = cusps[i];
    const b = cusps[(i + 1) % 12];
    const span = norm360(b - a);
    if (norm360(lon - a) < span) return i + 1;
  }
  return 1;
}

// ---------------------------------------------------------------------
// เวลาท้องถิ่น + เขตเวลา IANA → เวลา UTC (ใช้ฐานข้อมูลเขตเวลาของเบราว์เซอร์/Node ผ่าน Intl
// จึงรู้เวลาออมแสงและเขตเวลาในอดีตโดยไม่ต้องเรียก API ภายนอก)
// ---------------------------------------------------------------------
const dtfCache = new Map();
function tzParts(ms, tz) {
  let f = dtfCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    dtfCache.set(tz, f);
  }
  const p = {};
  for (const x of f.formatToParts(new Date(ms))) p[x.type] = x.value;
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
}
// ส่วนต่างเวลา (นาที) ของเขตเวลา tz ณ ขณะ ms
export function tzOffsetMinutes(ms, tz) {
  return Math.round((tzParts(ms, tz) - Math.floor(ms / 1000) * 1000) / 60000);
}
export function zonedToUtc({ y, m, d, hh = 12, mm = 0 }, tz) {
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let utc = guess - tzOffsetMinutes(guess, tz) * 60000;
  utc = guess - tzOffsetMinutes(utc, tz) * 60000; // รอบสอง: ช่วงเปลี่ยนเวลาออมแสง
  return new Date(utc);
}
