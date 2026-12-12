/* =====================================================================
   thaiCalendar.js — ปฏิทินจันทรคติไทย (ปฏิทินหลวง) + วันพระ + วันสำคัญ
                     + กาลโยค + สีมงคลประจำวัน + คะแนนฤกษ์อย่างง่าย
   ---------------------------------------------------------------------
   ฟังก์ชันล้วน (pure) ไม่มี import ไม่อ่านเวลาเครื่อง — ใช้ได้ทั้งหน้าเว็บและ backend
   (backend มีสำเนาที่ backend/src/push/thaiCalendar.js · เทสต์ตรวจว่าเหมือนกันทุกไบต์)
   วันที่ทั้งหมดเป็น "วันตามปฏิทิน" (y, m 1–12, d) ไม่มีเขตเวลา — ผู้เรียกตัดสินเองว่า "วันนี้" คือวันไหน

   ■ โครงสร้างปฏิทินจันทรคติไทย (ใช้คำนวณจริงทุกวัน)
     • ปีเริ่มที่ ขึ้น 1 ค่ำ เดือนอ้าย (ราว พ.ย.–ธ.ค.) · เดือนคี่ 29 วัน (ขึ้น 15 + แรม 14)
       เดือนคู่ 30 วัน (ขึ้น 15 + แรม 15)
     • ปกติมาส 354 วัน
     • อธิกวาร 355 วัน — เดือน 7 มี 30 วัน (เพิ่มแรม 15 ค่ำ เดือน 7)
     • อธิกมาส 384 วัน — มีเดือน 8 สองหน (เดือน 8 แรก / เดือน 8 หลัง) เดือนละ 30 วัน
       ปีอธิกมาส มาฆบูชาเลื่อนเป็นเดือน 4 วิสาขบูชาเป็นเดือน 7 อาสาฬหบูชา/เข้าพรรษาอยู่ในเดือน 8 หลัง
     • วันพระ = ขึ้น 8 · ขึ้น 15 · แรม 8 · วันสุดท้ายของเดือน (แรม 14 เดือนขาด / แรม 15 เดือนถ้วน)

   ■ ปีไหนเป็นอธิกมาส/อธิกวาร — ใช้ "ตารางปีของปฏิทินหลวง" ไม่ใช่สูตร
     ปฏิทินหลวงตัดสินอธิกมาส/อธิกวารโดยโหรหลวง (สุริยยาตร + ปรับให้ตรงกับดวงจันทร์จริง)
     สูตรสุริยยาตรล้วน ๆ (หรคุณ/อวมาน/ดิถี ตาม J.C. Eade, port จาก pythaidate) ให้ผลไม่ตรงกับ
     ปฏิทินที่ประกาศจริงหลายปี (เช่น ค.ศ. 1922/1925, 2014/2016 ปีอธิกวารสลับกัน; ค.ศ. 2012
     สูตร ลอย ชุนพงษ์ทอง ก็ได้อธิกมาสผิดปี) — จึงไม่ใช้สูตรประมาณ แต่ใช้ตารางประเภทปีที่ตีพิมพ์
     ในปฏิทินจันทรคติ พ.ศ. 2300–2700 ช่วง ค.ศ. 1914–2157 (พ.ศ. 2457–2700) ซึ่งชุด python
     "holidays" (vacanza/holidays, holidays/calendars/thai.py, MIT) คัดลอกไว้และตรวจกับ myhora.com
     จุดตั้งต้น: ขึ้น 1 ค่ำ เดือนอ้าย ของปีจันทรคติ ค.ศ. 1914 = 28 พ.ย. 1913
     (หนังสือเวียนกรมการปกครอง มท 0310.1/ว4 5 ก.พ. 2539)
     นอกช่วงนี้ฟังก์ชันคืน null (ไม่เดา)
     ตรวจกับวันพระที่เผยแพร่จริงปี 2568–2570 ใน backend/test/thai-calendar.test.js

   ■ กาลโยค (วันธงชัย/อธิบดี/อุบาทว์/โลกาวินาศ) — ตำราคิดเป็น "รายปี จ.ศ." (ปฏิทินโหรทุกเล่ม
     ใช้แบบนี้) ไม่ใช่รายเดือนจันทรคติ สูตรตาม th.wikipedia.org/wiki/กาลโยค :
       ธงชัย  = (จ.ศ.×10 + 3) mod 7      อุบาทว์   = (จ.ศ.×10 + 2) mod 7
       อธิบดี = (จ.ศ. mod 498) mod 7      โลกาวินาศ = (จ.ศ. + 1120) mod 7
     เศษ 1 = อาทิตย์ … 6 = ศุกร์ · เศษ 0 = เสาร์ · จ.ศ. = พ.ศ. − 1181 เปลี่ยนปีที่วันเถลิงศก
     (ใช้ 16 เม.ย. เป็นค่าประมาณ — ปฏิทินหลวงช่วงนี้เถลิงศก 16 เม.ย. แทบทุกปี)
     ตัวอย่าง จ.ศ. 1388 (เม.ย. 2569–เม.ย. 2570): ธงชัย จันทร์ · อธิบดี เสาร์ · อุบาทว์ อาทิตย์ ·
     โลกาวินาศ จันทร์ — ตรงกับที่สื่อโหราศาสตร์เผยแพร่

   ■ สีมงคลประจำวัน — ตามหลักทักษา: เรียงดาวรอบวง 1 2 3 4 7 5 8 6 (อาทิตย์ จันทร์ อังคาร พุธ
     เสาร์ พฤหัส ราหู ศุกร์) เริ่มจากดาวของวันนั้นเป็น บริวาร แล้ว อายุ เดช ศรี มูละ อุตสาหะ
     มนตรี กาลกิณี · ใช้: การงาน = เดช · การเงิน = มูละ · โชคลาภ = ศรี · เมตตา = มนตรี ·
     ควรเลี่ยง = กาลกิณี (เช่น วันจันทร์: การงานเขียว การเงินส้ม โชคม่วง เมตตาฟ้า เลี่ยงแดง)

   ทั้งหมดนี้เป็นความเชื่อ/เพื่อความบันเทิง — ไม่ใช่คำแนะนำทางศาสนาหรือวิทยาศาสตร์
   ===================================================================== */

const DAY_MS = 86400000;
const START_YEAR = 1914; // ปีจันทรคติ (นับตามปี ค.ศ. ที่เดือน 3–12 ตกอยู่)
const END_YEAR = 2157;
// ขึ้น 1 ค่ำ เดือนอ้าย ของปีจันทรคติ 1914
const START_DAY = Date.UTC(1913, 10, 28) / DAY_MS;

// ประเภทปี ค.ศ. 1914–2157 ทีละปี: 0 = ปกติมาส, 1 = อธิกวาร, 2 = อธิกมาส
// (ตารางปีของปฏิทินจันทรคติ พ.ศ. 2300–2700 — ดูหัวไฟล์)
const YEAR_TYPES =
  "12012020020120210201201202002021020120120021200201" +
  "20200210210202012002020120120200210210202012012020" +
  "02102012020120020210210200210202102020120120120020" +
  "20210201202012002021021020021020210202012002010120" +
  "20210201202012002021021020021020210202012002";

export const YEAR_TYPE_NAMES = ["normal", "athikawan", "athikamat"];
export const CAL_RANGE = { from: { y: 1913, m: 11, d: 28 }, toYear: END_YEAR };

// วันเริ่มต้นของแต่ละปีจันทรคติ (เลขวันนับจาก 1970-01-01)
const YEAR_START = [];
{
  let d = START_DAY;
  for (let g = START_YEAR; g <= END_YEAR + 1; g++) {
    YEAR_START.push(d);
    if (g <= END_YEAR) d += yearLength(g);
  }
}

function typeCode(g) {
  if (g < START_YEAR || g > END_YEAR) return -1;
  return YEAR_TYPES.charCodeAt(g - START_YEAR) - 48;
}

function yearLength(g) {
  const t = typeCode(g);
  return t === 2 ? 384 : t === 1 ? 355 : 354;
}

export function yearType(g) {
  const t = typeCode(g);
  return t < 0 ? null : YEAR_TYPE_NAMES[t];
}

// เดือนของปีจันทรคติ g ตามลำดับ: [{ month, second, len }] — second = เดือน 8 หลัง (ปีอธิกมาส)
export function monthsOfYear(g) {
  const t = typeCode(g);
  if (t < 0) return null;
  const out = [];
  for (let m = 1; m <= 12; m++) {
    const len = m % 2 === 0 ? 30 : m === 7 && t === 1 ? 30 : 29;
    out.push({ month: m, second: false, len });
    if (m === 8 && t === 2) out.push({ month: 8, second: true, len: 30 });
  }
  return out;
}

export const dayNumber = (y, m, d) => Date.UTC(y, m - 1, d) / DAY_MS;

export function fromDayNumber(n) {
  const dt = new Date(n * DAY_MS);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

// วันในสัปดาห์แบบโหราศาสตร์ไทย: 1 = อาทิตย์ … 7 = เสาร์
export const weekdayOf = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 1;

// ชื่อปีนักษัตร 0 = ชวด … 11 = กุน (เปลี่ยนปีที่ ขึ้น 1 ค่ำ เดือน 5 ตามปฏิทินจันทรคติไทย)
const animalIndex = (gYear) => (((gYear - 4) % 12) + 12) % 12;

/* วันที่สากล → วันจันทรคติไทย
   { lunarYear, yearType, month 1–12, second (เดือน 8 หลัง), firstOfDouble (เดือน 8 แรก),
     monthLen, dayOfMonth 1–30, waxing, day 1–15, holy: null|"waxing8"|"full"|"waning8"|"new",
     animal 0–11 } · นอกช่วงตาราง → null */
export function lunarDate(y, m, d) {
  const n = dayNumber(y, m, d);
  if (n < YEAR_START[0] || n >= YEAR_START[YEAR_START.length - 1]) return null;
  // ปี ค.ศ. ของวันนั้น หรือปีถัดไป (ธ.ค. อาจอยู่ในปีจันทรคติถัดไปแล้ว)
  let g = Math.min(Math.max(y, START_YEAR), END_YEAR + 1);
  while (g > START_YEAR && YEAR_START[g - START_YEAR] > n) g--;
  while (g < END_YEAR && YEAR_START[g + 1 - START_YEAR] <= n) g++;
  let off = n - YEAR_START[g - START_YEAR];
  const months = monthsOfYear(g);
  const t = typeCode(g);
  for (const mo of months) {
    if (off < mo.len) {
      const dom = off + 1;
      const waxing = dom <= 15;
      const day = waxing ? dom : dom - 15;
      let holy = null;
      if (dom === 8) holy = "waxing8";
      else if (dom === 15) holy = "full";
      else if (dom === 23) holy = "waning8";
      else if (dom === mo.len) holy = "new";
      return {
        lunarYear: g,
        yearType: YEAR_TYPE_NAMES[t],
        month: mo.month,
        second: mo.second,
        firstOfDouble: t === 2 && mo.month === 8 && !mo.second,
        monthLen: mo.len,
        dayOfMonth: dom,
        waxing,
        day,
        holy,
        animal: animalIndex(mo.month >= 5 ? g : g - 1),
      };
    }
    off -= mo.len;
  }
  return null; // ไม่ควรถึง
}

// วันจันทรคติ (ปี g, เดือน, ลำดับวัน 1–30) → วันที่สากล
function dateOf(g, month, second, dom) {
  const months = monthsOfYear(g);
  if (!months) return null;
  let n = YEAR_START[g - START_YEAR];
  for (const mo of months) {
    if (mo.month === month && mo.second === second) return fromDayNumber(n + dom - 1);
    n += mo.len;
  }
  return null;
}

/* วันสำคัญทางพุทธศาสนา (+ ลอยกระทง) ของปีจันทรคติ g — ทุกวันตกอยู่ในปี ค.ศ. g
   → [{ key, y, m, d }] */
export function buddhistHolidays(g) {
  const t = typeCode(g);
  if (t < 0) return [];
  const leap = t === 2;
  const list = [
    ["makha", leap ? 4 : 3, false, 15],
    ["visakha", leap ? 7 : 6, false, 15],
    ["atthami", leap ? 7 : 6, false, 23],
    ["asalha", 8, leap, 15],
    ["khaoPhansa", 8, leap, 16],
    ["okPhansa", 11, false, 15],
    ["loyKrathong", 12, false, 15],
  ];
  return list.map(([key, mo, sec, dom]) => ({ key, ...dateOf(g, mo, sec, dom) }));
}

// วันสำคัญของวันที่ระบุ → [key]
export function holidaysOn(y, m, d) {
  const out = [];
  for (const g of [y, y + 1]) {
    for (const h of buddhistHolidays(g)) if (h.y === y && h.m === m && h.d === d) out.push(h.key);
  }
  return out;
}

/* ---------- กาลโยค (รายปี จ.ศ.) ---------- */
const wd7 = (x) => {
  const r = ((x % 7) + 7) % 7;
  return r === 0 ? 7 : r;
};

// จ.ศ. ของวันที่ (เปลี่ยนปีที่ 16 เม.ย. — ดูหัวไฟล์)
export function chulaSakarat(y, m, d) {
  const afterSongkran = m > 4 || (m === 4 && d >= 16);
  return y + 543 - 1181 - (afterSongkran ? 0 : 1);
}

export function kalayoga(cs) {
  return {
    thongchai: wd7(cs * 10 + 3),
    athibodi: wd7(cs % 498),
    ubat: wd7(cs * 10 + 2),
    lokawinat: wd7(cs + 1120),
  };
}

/* ---------- สีมงคล (ทักษา) ---------- */
const TAKSA_RING = [1, 2, 3, 4, 7, 5, 8, 6];
export const TAKSA_ROLES = ["boriwan", "ayu", "dech", "sri", "mula", "utsaha", "montri", "kalakini"];

// ดาว (1–8) ที่ครองแต่ละตำแหน่งทักษา เริ่มจากดาวประจำวัน
export function taksa(planet) {
  const i = TAKSA_RING.indexOf(planet);
  const out = {};
  TAKSA_ROLES.forEach((role, k) => {
    out[role] = TAKSA_RING[(i + k) % 8];
  });
  return out;
}

// สีมงคลของวัน (weekday 1–7) → เลขดาวของแต่ละด้าน (map เป็นสีด้วย PLANET_COLORS ของ UI)
export function luckyColors(weekday) {
  const t = taksa(weekday);
  return { work: t.dech, money: t.mula, luck: t.sri, charm: t.montri, avoid: t.kalakini };
}

/* ---------- ข้อมูลรวมของวัน + คะแนนฤกษ์อย่างง่าย ----------
   คะแนนเริ่ม 3 · ธงชัย +1 · อธิบดี +1 · วันพระ/วันสำคัญ +0.5 · ข้างขึ้น +0.5
   อุบาทว์ −1.5 · โลกาวินาศ −1.5 · แรม 14–15 (เดือนดับ) −0.5 → ปัดเป็น 1–5 ดาว
   (สูตรของแอปเอง เพื่อความบันเทิง ไม่ใช่การให้ฤกษ์ของโหร) */
export function dayInfo(y, m, d) {
  const lunar = lunarDate(y, m, d);
  const weekday = weekdayOf(y, m, d);
  const cs = chulaSakarat(y, m, d);
  const k = kalayoga(cs);
  const flags = {
    thongchai: k.thongchai === weekday,
    athibodi: k.athibodi === weekday,
    ubat: k.ubat === weekday,
    lokawinat: k.lokawinat === weekday,
  };
  const holidays = holidaysOn(y, m, d);
  const next = fromDayNumber(dayNumber(y, m, d) + 1);
  const nextLunar = lunarDate(next.y, next.m, next.d);
  let score = 3;
  if (flags.thongchai) score += 1;
  if (flags.athibodi) score += 1;
  if (lunar?.holy || holidays.length) score += 0.5;
  if (lunar?.waxing) score += 0.5;
  if (flags.ubat) score -= 1.5;
  if (flags.lokawinat) score -= 1.5;
  if (lunar && !lunar.waxing && lunar.day >= 14) score -= 0.5;
  const rating = Math.max(1, Math.min(5, Math.round(score)));
  return {
    y,
    m,
    d,
    weekday,
    lunar,
    holy: !!lunar?.holy,
    holyEve: !!nextLunar?.holy,
    holidays,
    cs,
    kalayoga: k,
    flags,
    colors: luckyColors(weekday),
    rating,
  };
}

// วันพระทั้งหมดในเดือนสากล (y, m) → [{ d, holy, lunar }]
export function holyDaysInMonth(y, m) {
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const out = [];
  for (let d = 1; d <= days; d++) {
    const l = lunarDate(y, m, d);
    if (l?.holy) out.push({ d, holy: l.holy, lunar: l });
  }
  return out;
}

// วันพระถัดไป (รวมวันนี้) — ค้นไม่เกิน 40 วัน
export function nextHolyDay(y, m, d) {
  const n0 = dayNumber(y, m, d);
  for (let i = 0; i <= 40; i++) {
    const dt = fromDayNumber(n0 + i);
    const l = lunarDate(dt.y, dt.m, dt.d);
    if (l?.holy) return { ...dt, lunar: l, inDays: i };
  }
  return null;
}
