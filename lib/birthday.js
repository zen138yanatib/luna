/* =====================================================================
   birthday.js — ดูดวงวันเดือนปีเกิด (เลข 3 หลัก + ตาราง 8 สัตว์)
   ---------------------------------------------------------------------
   เลข 3 หลัก = [ปีนักษัตร][เดือน][วันในสัปดาห์]  ทุกหลักวนอยู่ในช่วง 1-7

     หลักที่ 1  ปีนักษัตร : ชวด=1 ฉลู=2 ... มะเมีย=7 มะแม=8→1 ... กุน=12→5
     หลักที่ 2  เดือน     : พฤศจิกายน=1 ธันวาคม=2 ... พฤษภาคม=7 มิถุนายน=8→1 ...
     หลักที่ 3  วัน       : อาทิตย์=1 จันทร์=2 ... เสาร์=7

   ตัวอย่าง 1 มีนาคม 2545 → 7 (มะเมีย) 5 (มีนาคม) 6 (ศุกร์) = 756
   ===================================================================== */

/* ============================================================
   [ จุดที่ 1 ]  ตาราง 8 สัตว์  (เรียงตามเข็มนาฬิกา เริ่มที่ "บนซ้าย")

      ลำดับวง : วัว → ครุฑ → แมว → สิงห์ → เสือ → นาค → หนู → ช้าง

      วัว  | ครุฑ   | แมว        ← วัว = บนซ้าย (เริ่มนับที่นี่)
      ช้าง | (ว่าง)  | สิงห์
      หนู  | นาค    | เสือ

   * อยากหมุนจุดเริ่ม ให้แก้ RING_POS แค่บรรทัดเดียว
   ============================================================ */

// ตำแหน่งช่องในตาราง 3x3 เรียงตามเข็ม เริ่มที่บนซ้าย (5 = ช่องกลาง ไม่ใช้)
const RING_POS = [1, 2, 3, 6, 9, 8, 7, 4];

export const ANIMALS = [
  { id: "wua",   emoji: "🐮", name: { th: "วัว",   en: "Ox" },
    desc: { th: "ขยัน อดทน หนักแน่น เป็นที่พึ่งของคนรอบข้าง การงานมั่นคงจากความเพียร",
            en: "Diligent, patient, and steady — a dependable soul whose effort builds lasting security." } },
  { id: "krut",  emoji: "🦅", name: { th: "ครุฑ",  en: "Garuda" },
    desc: { th: "สูงส่ง องอาจ มีอำนาจวาสนา ไปได้ไกล",
            en: "Soaring and commanding — carries authority and rises far above the crowd." } },
  { id: "maew",  emoji: "🐱", name: { th: "แมว",   en: "Cat" },
    desc: { th: "มีเสน่ห์ อิสระ รู้จังหวะ เอาตัวรอดเก่ง",
            en: "Charming and independent — quick to read a room and always lands on its feet." } },
  { id: "sing",  emoji: "🦁", name: { th: "สิงห์", en: "Lion" },
    desc: { th: "สง่างาม เชื่อมั่นในตัวเอง ทำสิ่งใดมักโดดเด่น",
            en: "Proud and self-assured — carries a noble air and tends to stand out wherever they go." } },
  { id: "suea",  emoji: "🐯", name: { th: "เสือ",  en: "Tiger" },
    desc: { th: "กล้าหาญ มีอำนาจ เป็นผู้นำโดยธรรมชาติ แต่ต้องระวังใจร้อน",
            en: "Brave and commanding — a natural leader, bold of heart, but mindful of a quick temper." } },
  { id: "nak",   emoji: "🐉", name: { th: "นาค",   en: "Naga" },
    desc: { th: "ลึกซึ้ง มีบารมี เจ้าน้ำเจ้าท่า ผู้ใหญ่อุ้มชู",
            en: "Deep and dignified — a keeper of hidden wealth, watched over by powerful patrons." } },
  { id: "nu",    emoji: "🐭", name: { th: "หนู",   en: "Rat" },
    desc: { th: "ช่างสังเกต รอบคอบ เก็บออมเก่ง เอาตัวรอดได้ทุกสถานการณ์",
            en: "Observant and prudent — a careful saver with foresight who adapts and survives anything." } },
  { id: "chang", emoji: "🐘", name: { th: "ช้าง",  en: "Elephant" },
    desc: { th: "ใจกว้าง มีบารมี มั่นคง ค่อยเป็นค่อยไปแต่ยั่งยืน",
            en: "Generous and dignified — respected and supported by elders; slow but enduring success." } },
];

// ใส่ num (ลำดับในวง 1-8) และ pos (ช่องในตาราง) ให้อัตโนมัติ
ANIMALS.forEach((a, i) => {
  a.num = i + 1;
  a.pos = RING_POS[i];
});

/* ============================================================
   [ จุดที่ 2 ]  12 นักษัตร + สูตรเลข 3 หลัก
   ============================================================ */
export const ZODIAC = [
  { th: "ชวด",    en: "Rat" },      // 1
  { th: "ฉลู",    en: "Ox" },       // 2
  { th: "ขาล",    en: "Tiger" },    // 3
  { th: "เถาะ",   en: "Rabbit" },   // 4
  { th: "มะโรง",  en: "Dragon" },   // 5
  { th: "มะเส็ง", en: "Snake" },    // 6
  { th: "มะเมีย", en: "Horse" },    // 7
  { th: "มะแม",   en: "Goat" },     // 8 → 1
  { th: "วอก",    en: "Monkey" },   // 9 → 2
  { th: "ระกา",   en: "Rooster" },  // 10 → 3
  { th: "จอ",     en: "Dog" },      // 11 → 4
  { th: "กุน",    en: "Pig" },      // 12 → 5
];

// รับได้ทั้ง พ.ศ. และ ค.ศ. (เผื่ออนาคตเปลี่ยนปฏิทินเป็น พ.ศ.)
function toCE(y) { return y > 2200 ? y - 543 : y; }

// วนเลขให้อยู่ในช่วง 1-7  (8→1, 9→2, ...)
function wrap7(n) { return ((n - 1) % 7) + 1; }

// ลำดับปีนักษัตร 0-11 (0 = ชวด) ; ยึดปีปฏิทิน 1 ม.ค.
function zodiacIndex(year) {
  return (((toCE(year) + 536) % 12) + 12) % 12;
}

// ลำดับเดือน 1-12 โดยเริ่มนับ พฤศจิกายน = 1
function monthOrder(month) { return ((month + 1) % 12) + 1; }

// → { code:"756", d1, d2, d3, zi, dow }
export function computeCode(day, month, year) {
  const ce = toCE(year);
  const zi = zodiacIndex(year);
  const dow = new Date(ce, month - 1, day).getDay(); // 0=อาทิตย์
  const d1 = wrap7(zi + 1);              // ปีนักษัตร
  const d2 = wrap7(monthOrder(month));   // เดือน
  const d3 = dow + 1;                    // วันในสัปดาห์ (อาทิตย์=1)
  return { code: "" + d1 + d2 + d3, d1, d2, d3, zi, dow };
}

/* ============================================================
   [ จุดที่ 3 ]  วิธีหาสัตว์ประจำตัว

     • ผู้หญิง เริ่มนับที่ "วัว"   (ตัวที่ 1 ของวง)
     • ผู้ชาย  เริ่มนับที่ "เสือ"  (ตัวที่ 5 ของวง)
     • นับตามเข็มนาฬิกา เป็นจำนวน (อายุ + 1) ตัว
     • ถ้าเกิดก่อน 10 เมษายน → คาบเกี่ยว ได้สัตว์ตัวถัดไปอีกหนึ่งตัว
   ============================================================ */

const START_INDEX = { f: 0, m: 4 };   // f = หญิง เริ่มวัว, m = ชาย เริ่มเสือ
const CUTOFF = { month: 4, day: 10 }; // เกิดก่อนวันนี้ = คาบเกี่ยว 2 ตัว

// อายุปัจจุบัน (ปีเต็ม) จากวันเกิด
function calcAge(day, month, year) {
  const ce = toCE(year);
  const now = new Date();
  let age = now.getFullYear() - ce;
  const passed = (now.getMonth() + 1) * 100 + now.getDate() >= month * 100 + day;
  if (!passed) age--;
  return age;
}

// เกิดก่อน 10 เมษายน หรือไม่ (ดูแค่วัน-เดือน)
function isEarly(day, month) {
  return month < CUTOFF.month || (month === CUTOFF.month && day < CUTOFF.day);
}

// → { age, count, animals: [ตัวหลัก, (ตัวคาบเกี่ยว)] }
export function pickAnimals(r, g) {
  const age = calcAge(r.day, r.month, r.year);
  const count = age + 1;
  const start = START_INDEX[g] || 0;
  const i = (((start + count - 1) % 8) + 8) % 8;
  const list = [ANIMALS[i]];
  if (isEarly(r.day, r.month)) list.push(ANIMALS[(i + 1) % 8]);
  return { age, count, animals: list };
}

// ---------- ข้อความสองภาษา ----------
export const BIRTH_TEXT = {
  en: {
    deckBtn: "🎂 Birth Date",
    title: "Selene",
    subtitle: "Enter your date of birth to reveal your number and day-animal.",
    birthdate: "Date of birth",
    pickPrompt: "Select your date…",
    months: ["January","February","March","April","May","June","July","August","September","October","November","December"],
    weekShort: ["Su","Mo","Tu","We","Th","Fr","Sa"],
    reveal: "Reveal my reading ✨",
    needDate: "Please pick your date of birth first ✦",
    bornOn: "You were born on",
    yourNumber: "Your number",
    codeLabel: "Your three-digit code",
    yearOf: "Year of the",
    genderLabel: "You are",
    male: "Male",
    female: "Female",
    ageLine: (a, n) => "Age " + a + " → count " + n + " around the ring",
    overlapNote: "Born before 10 April — the reading straddles two animals.",
    tableTitle: "The eight animals",
    dows: ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],
  },
  th: {
    deckBtn: "🎂 วันเกิด",
    title: "Selene",
    subtitle: "กรอกวันเดือนปีเกิดของคุณ เพื่อดูเลขประจำตัวและสัตว์ประจำวันเกิด",
    birthdate: "วันเดือนปีเกิด",
    pickPrompt: "เลือกวันเกิดของคุณ…",
    months: ["มกราคม","กุมภาพันธ์","มีนาคม","เมษายน","พฤษภาคม","มิถุนายน","กรกฎาคม","สิงหาคม","กันยายน","ตุลาคม","พฤศจิกายน","ธันวาคม"],
    weekShort: ["อา","จ","อ","พ","พฤ","ศ","ส"],
    reveal: "ดูดวงของฉัน ✨",
    needDate: "กรุณาเลือกวันเดือนปีเกิดก่อนนะคะ ✦",
    bornOn: "คุณเกิดวัน",
    yourNumber: "เลขประจำตัวของคุณ",
    codeLabel: "เลขประจำวันเกิดของคุณ",
    yearOf: "ปี",
    genderLabel: "เพศ",
    male: "ชาย",
    female: "หญิง",
    ageLine: (a, n) => "อายุ " + a + " ปี → นับ " + n + " ตัวตามเข็ม",
    overlapNote: "เกิดก่อน 10 เมษายน จึงคาบเกี่ยว 2 ตัว",
    tableTitle: "ตารางสัตว์ทั้ง 8",
    dows: ["อาทิตย์","จันทร์","อังคาร","พุธ","พฤหัสบดี","ศุกร์","เสาร์"],
  },
};

export const MIN_YEAR = 1920;
