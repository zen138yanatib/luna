/* =====================================================================
   ข้างขึ้นข้างแรม — คำนวณจากวันที่จริง (ไม่ต้องใช้ API)
   ใช้เดือนจันทรคติเฉลี่ย 29.530588853 วัน นับจากจันทร์ดับอ้างอิง
   6 ม.ค. 2000 18:14 UTC (ความคลาดเคลื่อนไม่เกินราวครึ่งวัน — พอสำหรับการแสดงผล)
   ===================================================================== */

const SYNODIC = 29.530588853;
const REF_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);

/* phase: 0 = จันทร์ดับ, 0.25 = ขึ้นครึ่งดวง, 0.5 = เพ็ญ, 0.75 = แรมครึ่งดวง
   age: อายุดวงจันทร์ (วัน), illum: สัดส่วนที่สว่าง 0–1 */
export function moonPhase(date = new Date()) {
  const days = (date.getTime() - REF_NEW_MOON) / 86400000;
  const age = ((days % SYNODIC) + SYNODIC) % SYNODIC;
  const phase = age / SYNODIC;
  const illum = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  return { phase, age, illum };
}

const NAMES = {
  en: ["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous", "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"],
  zh: ["新月", "蛾眉月", "上弦月", "盈凸月", "满月", "亏凸月", "下弦月", "残月"],
  ja: ["新月", "三日月", "上弦の月", "十三夜月", "満月", "寝待月", "下弦の月", "有明月"],
};
const LIT = { en: (p) => `${p}% lit`, zh: (p) => `亮度 ${p}%`, ja: (p) => `輝き ${p}%` };

export function moonLabel({ phase, age, illum }, lang) {
  const pct = Math.round(illum * 100);
  if (lang === "th") {
    // ปฏิทินไทย: ข้างขึ้น 1–15 ค่ำ, ข้างแรม 1–15 ค่ำ
    const half = SYNODIC / 2;
    let name;
    if (age < 1 || age > SYNODIC - 0.6) name = "เดือนดับ";
    else if (Math.abs(age - half) < 0.75) name = "วันเพ็ญ (ขึ้น 15 ค่ำ)";
    else if (age < half) name = `ข้างขึ้น ${Math.min(15, Math.ceil(age))} ค่ำ`;
    else name = `ข้างแรม ${Math.min(15, Math.ceil(age - half))} ค่ำ`;
    return `${name} · สว่าง ${pct}%`;
  }
  const idx = Math.floor(((phase + 1 / 16) % 1) * 8);
  const l = NAMES[lang] ? lang : "en";
  return `${NAMES[l][idx]} · ${LIT[l](pct)}`;
}

/* เส้นขอบส่วนที่สว่างของดวงจันทร์ (SVG path) — วงกลมรัศมี r ที่จุด (cx, cy)
   ครึ่งนอก = ส่วนโค้งของขอบดวง, อีกเส้น = เส้นแบ่งมืด-สว่าง (วงรีรัศมี rx)
   ข้างขึ้นสว่างด้านขวา ข้างแรมสว่างด้านซ้าย (มองจากซีกโลกเหนือ) */
export function litPath(phase, cx, cy, r) {
  const rx = Math.abs(Math.cos(2 * Math.PI * phase)) * r;
  const top = `${cx} ${cy - r}`;
  const bottom = `${cx} ${cy + r}`;
  if (phase < 0.5) {
    const sweep = phase < 0.25 ? 0 : 1;
    return `M ${top} A ${r} ${r} 0 0 1 ${bottom} A ${rx} ${r} 0 0 ${sweep} ${top} Z`;
  }
  const sweep = phase < 0.75 ? 0 : 1;
  return `M ${top} A ${r} ${r} 0 0 0 ${bottom} A ${rx} ${r} 0 0 ${sweep} ${top} Z`;
}
