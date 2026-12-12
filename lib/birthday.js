/* =====================================================================
   birthday.js — ดูดวงวันเดือนปีเกิด (เลข 3 หลัก + ตาราง 8 สัตว์)
   ---------------------------------------------------------------------
   เลข 3 หลัก = [ปีนักษัตร][เดือน][วันในสัปดาห์]  ทุกหลักวนอยู่ในช่วง 1-7

     หลักที่ 1  ปีนักษัตร : ชวด=1 ฉลู=2 ... มะเมีย=7 มะแม=8→1 ... กุน=12→5
     หลักที่ 2  เดือน     : พฤศจิกายน=1 ธันวาคม=2 ... พฤษภาคม=7 มิถุนายน=8→1 ...
     หลักที่ 3  วัน       : อาทิตย์=1 จันทร์=2 ... เสาร์=7

   ตัวอย่าง 1 มีนาคม 2545 → 7 (มะเมีย) 5 (มีนาคม) 6 (ศุกร์) = 756
   ===================================================================== */

import { withLangs } from "./i18n";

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
  { id: "wua",   emoji: "🐮", name: { th: "วัว",   en: "Ox", zh: "牛", ja: "牛" },
    desc: { th: "ขยัน อดทน หนักแน่น เป็นที่พึ่งของคนรอบข้าง การงานมั่นคงจากความเพียร",
            en: "Diligent, patient, and steady — a dependable soul whose effort builds lasting security.", zh: "勤奋、坚忍、稳重——是身边人可以依靠的人，凭借努力成就稳固的事业。", ja: "勤勉で忍耐強く、どっしりとしています。周りから頼られる存在で、努力によって揺るぎない安定を築きます。" } },
  { id: "krut",  emoji: "🦅", name: { th: "ครุฑ",  en: "Garuda", zh: "迦楼罗", ja: "ガルーダ" },
    desc: { th: "สูงส่ง องอาจ มีอำนาจวาสนา ไปได้ไกล",
            en: "Soaring and commanding — carries authority and rises far above the crowd.", zh: "高贵、威武——拥有权势与福分，能够飞得高远。", ja: "気高く堂々としています。権威と福運に恵まれ、遠く高く飛躍します。" } },
  { id: "maew",  emoji: "🐱", name: { th: "แมว",   en: "Cat", zh: "猫", ja: "猫" },
    desc: { th: "มีเสน่ห์ อิสระ รู้จังหวะ เอาตัวรอดเก่ง",
            en: "Charming and independent — quick to read a room and always lands on its feet.", zh: "富有魅力、独立自主——懂得把握时机，善于化险为夷。", ja: "魅力的で自立心があり、場の空気を素早く読み、どんな時もうまく切り抜けます。" } },
  { id: "sing",  emoji: "🦁", name: { th: "สิงห์", en: "Lion", zh: "狮子", ja: "獅子" },
    desc: { th: "สง่างาม เชื่อมั่นในตัวเอง ทำสิ่งใดมักโดดเด่น",
            en: "Proud and self-assured — carries a noble air and tends to stand out wherever they go.", zh: "气宇轩昂、自信满满——无论做什么往往都出类拔萃。", ja: "気品があり自信に満ちています。何をしても人目を引き、際立つ存在です。" } },
  { id: "suea",  emoji: "🐯", name: { th: "เสือ",  en: "Tiger", zh: "虎", ja: "虎" },
    desc: { th: "กล้าหาญ มีอำนาจ เป็นผู้นำโดยธรรมชาติ แต่ต้องระวังใจร้อน",
            en: "Brave and commanding — a natural leader, bold of heart, but mindful of a quick temper.", zh: "勇敢、有威严——天生的领袖，胆识过人，但需留意脾气急躁。", ja: "勇敢で威厳があり、生まれながらのリーダーです。ただし短気には気をつけましょう。" } },
  { id: "nak",   emoji: "🐉", name: { th: "นาค",   en: "Naga", zh: "那伽", ja: "ナーガ" },
    desc: { th: "ลึกซึ้ง มีบารมี เจ้าน้ำเจ้าท่า ผู้ใหญ่อุ้มชู",
            en: "Deep and dignified — a keeper of hidden wealth, watched over by powerful patrons.", zh: "深沉、有威望——守护着隐藏的财富，常得贵人扶持。", ja: "思慮深く威厳があります。秘められた富を守り、力ある目上の人に支えられます。" } },
  { id: "nu",    emoji: "🐭", name: { th: "หนู",   en: "Rat", zh: "鼠", ja: "鼠" },
    desc: { th: "ช่างสังเกต รอบคอบ เก็บออมเก่ง เอาตัวรอดได้ทุกสถานการณ์",
            en: "Observant and prudent — a careful saver with foresight who adapts and survives anything.", zh: "观察入微、谨慎周到——善于储蓄，有远见，在任何处境中都能求存。", ja: "観察力に優れ慎重です。先を見通して上手に蓄え、どんな状況でも生き抜きます。" } },
  { id: "chang", emoji: "🐘", name: { th: "ช้าง",  en: "Elephant", zh: "象", ja: "象" },
    desc: { th: "ใจกว้าง มีบารมี มั่นคง ค่อยเป็นค่อยไปแต่ยั่งยืน",
            en: "Generous and dignified — respected and supported by elders; slow but enduring success.", zh: "心胸宽广、有威望、稳重——受长辈尊重与扶持，成功虽来得慢却长久。", ja: "寛大で威厳があり、安定しています。目上の人に敬われ支えられ、ゆっくりでも長く続く成功をつかみます。" } },
];

// ใส่ num (ลำดับในวง 1-8) และ pos (ช่องในตาราง) ให้อัตโนมัติ
ANIMALS.forEach((a, i) => {
  a.num = i + 1;
  a.pos = RING_POS[i];
});

/* ============================================================
   [ จุดที่ 1.5 ]  สัตว์คู่ — แต่ละตัวมีคู่ตัวเดียว (ชี้ทางเดียว)
     วัว→สิงห์  สิงห์→หนู  หนู→ครุฑ  ครุฑ→เสือ
     เสือ→ช้าง  ช้าง→แมว  แมว→นาค  นาค→วัว
   (ทุกคู่คือการกระโดดแบบม้าหมากรุกในตาราง 3x3 ต่อกันเป็นวงเดียว)
   ============================================================ */
export const PAIR = {
  wua: "sing",
  sing: "nu",
  nu: "krut",
  krut: "suea",
  suea: "chang",
  chang: "maew",
  maew: "nak",
  nak: "wua",
};

// สัตว์คู่ของตัวนี้
export function pairOf(id) {
  return ANIMALS.find((a) => a.id === PAIR[id]);
}

/* ============================================================
   [ จุดที่ 2 ]  12 นักษัตร + สูตรเลข 3 หลัก
   ============================================================ */
export const ZODIAC = [
  { th: "ชวด",    en: "Rat",     zh: "鼠", ja: "子（ねずみ）" },      // 1
  { th: "ฉลู", en: "Ox", zh: "牛", ja: "丑（うし）" },       // 2
  { th: "ขาล", en: "Tiger", zh: "虎", ja: "寅（とら）" },    // 3
  { th: "เถาะ", en: "Rabbit", zh: "兔", ja: "卯（うさぎ）" },   // 4
  { th: "มะโรง", en: "Dragon", zh: "龙", ja: "辰（たつ）" },   // 5
  { th: "มะเส็ง", en: "Snake", zh: "蛇", ja: "巳（へび）" },    // 6
  { th: "มะเมีย", en: "Horse", zh: "马", ja: "午（うま）" },    // 7
  { th: "มะแม", en: "Goat", zh: "羊", ja: "未（ひつじ）" },     // 8 → 1
  { th: "วอก", en: "Monkey", zh: "猴", ja: "申（さる）" },   // 9 → 2
  { th: "ระกา", en: "Rooster", zh: "鸡", ja: "酉（とり）" },  // 10 → 3
  { th: "จอ", en: "Dog", zh: "狗", ja: "戌（いぬ）" },      // 11 → 4
  { th: "กุน", en: "Pig", zh: "猪", ja: "亥（いのしし）" },      // 12 → 5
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

// → { age, count, animals: [ตัวที่นับถึง, (ตัวคาบเกี่ยว)], main, pair }
export function pickAnimals(r, g) {
  const age = calcAge(r.day, r.month, r.year);
  const count = age + 1;
  const start = START_INDEX[g] || 0;
  const i = (((start + count - 1) % 8) + 8) % 8;
  const list = [ANIMALS[i]];
  if (isEarly(r.day, r.month)) list.push(ANIMALS[(i + 1) % 8]);
  // คาบเกี่ยว 2 ตัว → ใช้ตัวหลังเป็นตัวหลัก (เช่น เสือ+นาค → นาค)
  const main = list[list.length - 1];
  return { age, count, animals: list, main, pair: pairOf(main.id) };
}

/* ============================================================
   [ จุดที่ 4 ]  บวกเลขตาม "สัตว์คู่" ของตัวหลัก (ไม่ใช่ตัวหลักเอง)
     บวกเลขเท่ากับลำดับในวง − 1 เข้าไปทุกหลัก แล้ววนให้อยู่ใน 1-7 เหมือนเดิม
       วัว +0  ครุฑ +1  แมว +2  สิงห์ +3  เสือ +4  นาค +5  หนู +6  ช้าง +7
     ตัวอย่าง ตัวหลักนาค → คู่คือวัว → 756 + 0 = 756
              ตัวหลักหนู → คู่คือครุฑ → 756 + 1 → 8 6 7 → 1 6 7
     จากนั้นบวก 1 ทุกหลักต่ออีก 2 รอบ (วน 1-7) → ได้ 3 เลข
       756 → 167 → 271
   ============================================================ */
export function shiftCode(c, animal) {
  const add = animal.num - 1;
  const codes = [0, 1, 2].map((extra) =>
    [c.d1, c.d2, c.d3].map((d) => wrap7(d + add + extra)).join("")
  );
  return { add, codes };
}

/* ============================================================
   [ จุดที่ 5 ]  ความหมายของเลข 1-7 (ใช้กับทุกหลักของเลขทั้ง 3 ชุด)
   ============================================================ */
export const NUMBER_MEANING = {
  1: {
    th: ["ผู้นำ", "หัวหน้า", "ไฟ", "โดดเดี่ยว", "ของสีแดง", "ตัดสินใจ", "เป้าหมาย", "คาดหวัง", "มีโอกาสพบเจอคนชั้นสูง"],
    en: ["Leader", "Boss", "Fire", "Solitude", "Red things", "Decisions", "Goals", "Expectations", "Chance to meet people of high status"],
    zh: ["领导者", "上司", "火", "孤独", "红色的东西", "做决定", "目标", "期望", "有机会结识上流人士"],
    ja: ["リーダー", "上司", "火", "孤独", "赤い物", "決断", "目標", "期待", "身分の高い人に出会う機会"],
  },
  2: {
    th: ["ทอง", "ของสีเหลือง", "คู่ครอง", "เพื่อนร่วมงาน", "มีเสน่ห์", "ได้พบเจอเพื่อนสัตว์สองเท้า", "ทำงานสองที่ได้ค่าคอม",
         "มีโอกาสเป็นที่ 2 มีเจ้านาย 1 คน", "มีโอกาสสองจิตสองใจ", "มีโอกาสบ้านสองหลัง", "มีโอกาสดีสองแยกสอง", "มีโอกาสมีลูก",
         "มีโอกาสสูญเสียของรัก", "ทำธุรกิจน้ำ", "ของสวยงาม", "เซอร์ไพรส์"],
    en: ["Gold", "Yellow things", "Partner", "Colleagues", "Charm", "Meeting two-legged friends", "Two jobs with commission",
         "Second in line, one boss above", "Being of two minds", "Two homes", "Double good fortune", "Chance of a child",
         "Losing something dear", "Water business", "Beautiful things", "Surprises"],
    zh: ["金子", "黄色的东西", "伴侣", "同事", "有魅力", "遇见两足的朋友", "兼两份工作、赚取佣金",
         "居于第二、上有一位上司", "三心二意", "拥有两处房子", "好事成双", "有机会添子女",
         "可能失去心爱之物", "与水相关的生意", "美丽的事物", "惊喜"],
    ja: ["金（ゴールド）", "黄色い物", "伴侶", "同僚", "魅力", "二本足の友に出会う", "二つの仕事で歩合を得る",
         "二番手で、上司が一人いる", "心が二つに揺れる", "家を二軒持つ", "良いことが二重に訪れる", "子宝に恵まれる機会",
         "大切なものを失う", "水に関わる商売", "美しい物", "サプライズ"],
  },
  3: {
    th: ["รถ", "เครื่องจักร", "ปากเสียง", "ซื้อ/ขายพาหนะ", "เลื่อนตำแหน่ง", "ปืน (ไม่ควรยุ่ง)", "ตัดสินใจพลาด",
         "ขี้โวยวาย", "ใจร้อน", "จอมทัพ (เป็นหัวหน้า เลื่อนตำแหน่ง)", "อุบัติเหตุ", "สื่อ"],
    en: ["Cars", "Machinery", "Arguments", "Buying/selling vehicles", "Promotion", "Guns (stay away)", "Wrong decisions",
         "Loud temper", "Impatience", "Commander (leading, promotion)", "Accidents", "Media"],
    zh: ["汽车", "机械", "口角争执", "买卖车辆", "升职", "枪械（切勿沾手）", "决策失误",
         "爱大声嚷嚷", "性急", "统帅（当领头人、升职）", "意外事故", "媒体"],
    ja: ["車", "機械", "口論", "乗り物の売買", "昇進", "銃（関わらないこと）", "判断ミス",
         "怒鳴りやすい", "短気", "総大将（リーダー・昇進）", "事故", "メディア"],
  },
  4: {
    th: ["อสังหาริมทรัพย์", "บ้าน", "ที่ดิน", "สัตว์สี่เท้า", "การเริ่มต้น", "ขายที่", "ซื้อที่"],
    en: ["Real estate", "Home", "Land", "Four-legged animals", "New beginnings", "Selling land", "Buying land"],
    zh: ["不动产", "房屋", "土地", "四足动物", "新的开始", "卖地", "买地"],
    ja: ["不動産", "家", "土地", "四本足の動物", "新たな始まり", "土地を売る", "土地を買う"],
  },
  5: {
    th: ["เดินทาง", "คนรู้จักใหม่", "เพื่อน", "ซ่อมแซม", "รีโนเวท", "ขยาย"],
    en: ["Travel", "New acquaintances", "Friends", "Repairs", "Renovation", "Expansion"],
    zh: ["出行", "新相识", "朋友", "修缮", "翻新装修", "扩展"],
    ja: ["旅", "新しい知り合い", "友人", "修理", "リノベーション", "拡大"],
  },
  6: {
    th: ["บริวาร", "ลูกน้อง", "เพื่อน", "เทพที่ยึดเหนี่ยว", "ของสีขาว", "ของสีน้ำเงิน", "ธรรมชาติ", "ต้นไม้", "เครื่องประดับ"],
    en: ["Followers", "Subordinates", "Friends", "Guardian deity", "White things", "Blue things", "Nature", "Trees", "Jewelry"],
    zh: ["随从", "下属", "朋友", "心中依靠的神明", "白色的东西", "蓝色的东西", "大自然", "树木", "首饰"],
    ja: ["従者", "部下", "友人", "心の拠り所となる神", "白い物", "青い物", "自然", "樹木", "装飾品"],
  },
  7: {
    th: ["เดินทาง", "กำแพง", "คดีความ", "ปากเสียง", "มีข้อความพิพาท", "ทะเลาะเบาะแว้ง", "ต่างประเทศ", "ติดต่อ", "เปลี่ยนใจ"],
    en: ["Travel", "Walls/obstacles", "Lawsuits", "Arguments", "Disputes", "Quarrels", "Abroad", "Contacts", "Change of heart"],
    zh: ["出行", "墙壁／阻碍", "官司诉讼", "口角争执", "纠纷", "争吵", "海外", "联络往来", "改变心意"],
    ja: ["旅", "壁／障害", "訴訟", "口論", "紛争", "喧嘩", "海外", "連絡・交渉", "心変わり"],
  },
};

// ---------- ข้อความสองภาษา ----------
export const BIRTH_TEXT = {
  en: {
    deckBtn: "🎂 Birth Date",
    title: "Birth-Date Reading",
    subtitle: "Enter your date of birth to reveal your number and day-animal.",
    birthdate: "Date of birth",
    pickPrompt: "Select your date…",
    months: ["January","February","March","April","May","June","July","August","September","October","November","December"],
    weekShort: ["Su","Mo","Tu","We","Th","Fr","Sa"],
    reveal: "Reveal my reading",
    needDate: "Please pick your date of birth first.",
    bornOn: "You were born on",
    // ลำดับคำต่างกันในแต่ละภาษา จึงเป็นฟังก์ชัน
    yearLabel: (zodiac) => `Year of the ${zodiac}`,
    dayLabel: (dow) => dow,
    bornDay: (dow) => `You were born on a ${dow}`,
    bornLine: ({ dow, day, month, year }) => `You were born on ${dow}, ${month} ${day}, ${year}`,
    yourNumber: "Your number",
    codeLabel: "Your three-digit code",
    yearOf: "Year of the",
    genderLabel: "You are",
    male: "Male",
    female: "Female",
    ageLine: (a, n) => "Age " + a + " → count " + n + " around the ring",
    overlapNote: "Born before 10 April — the reading straddles two animals.",
    tableTitle: "The eight animals",
    shiftLabel: "Code after adding your pair animal",
    meaningTitle: (code) => "Meaning of " + code,
    pairsLabel: "Paired with",
    mainLabel: "Main",
    mainNote: "Two animals — the later one is your main animal.",
    pairsNote: "Arrows point from each animal to its pair — gold is yours.",
    dows: ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],
    calDialog: "Choose your date of birth",
    calPrev: "Previous month",
    calNext: "Next month",
    calMonth: "Month",
    calYear: "Year",
    calSwitch: "Choose month and year",
    emptyTitle: "Your reading appears here",
    emptyBody: "Pick your date of birth to reveal your three-digit code, your day animal and the days that suit you.",
    reportOverline: "Your reading",
    animalTitle: "Your day animal",
    numbersOverline: "Numbers",
    tableOverline: "Chart",
    calHint: "Use the arrow keys to move between days · Page Up/Down changes month · Esc closes",
  },
  th: {
    deckBtn: "🎂 วันเกิด",
    title: "ดวงวันเกิด",
    subtitle: "กรอกวันเดือนปีเกิดของคุณ เพื่อดูเลขประจำตัวและสัตว์ประจำวันเกิด",
    birthdate: "วันเดือนปีเกิด",
    pickPrompt: "เลือกวันเกิดของคุณ…",
    months: ["มกราคม","กุมภาพันธ์","มีนาคม","เมษายน","พฤษภาคม","มิถุนายน","กรกฎาคม","สิงหาคม","กันยายน","ตุลาคม","พฤศจิกายน","ธันวาคม"],
    weekShort: ["อา","จ","อ","พ","พฤ","ศ","ส"],
    reveal: "ดูดวงของฉัน",
    needDate: "กรุณาเลือกวันเดือนปีเกิดก่อนนะคะ",
    bornOn: "คุณเกิดวัน",
    yearLabel: (zodiac) => `ปี${zodiac}`,
    dayLabel: (dow) => `วัน${dow}`,
    bornDay: (dow) => `คุณเกิดวัน${dow}`,
    bornLine: ({ dow, day, month, year }) => `คุณเกิดวัน${dow}ที่ ${day} ${month} ${year}`,
    yourNumber: "เลขประจำตัวของคุณ",
    codeLabel: "เลขประจำวันเกิดของคุณ",
    yearOf: "ปี",
    genderLabel: "เพศ",
    male: "ชาย",
    female: "หญิง",
    ageLine: (a, n) => "อายุ " + a + " ปี → นับ " + n + " ตัวตามเข็ม",
    overlapNote: "เกิดก่อน 10 เมษายน จึงคาบเกี่ยว 2 ตัว",
    tableTitle: "ตารางสัตว์ทั้ง 8",
    shiftLabel: "เลขหลังบวกตามสัตว์คู่ของคุณ",
    meaningTitle: (code) => "ความหมายของเลข " + code,
    pairsLabel: "คู่กับ",
    mainLabel: "ตัวหลัก",
    mainNote: "ได้ 2 ตัว ให้ใช้ตัวหลังเป็นตัวหลัก",
    pairsNote: "ลูกศรชี้จากสัตว์ไปหาคู่ของมัน เส้นสีทองคือคู่ของคุณ",
    dows: ["อาทิตย์","จันทร์","อังคาร","พุธ","พฤหัสบดี","ศุกร์","เสาร์"],
    calDialog: "เลือกวันเดือนปีเกิด",
    calPrev: "เดือนก่อนหน้า",
    calNext: "เดือนถัดไป",
    calMonth: "เดือน",
    calYear: "ปี",
    calSwitch: "เลือกเดือนและปี",
    emptyTitle: "ผลดวงของคุณจะแสดงที่นี่",
    emptyBody: "เลือกวันเดือนปีเกิด แล้วดูเลขประจำวันเกิด 3 หลัก สัตว์ประจำตัว และวันที่ถูกโฉลกกับคุณ",
    reportOverline: "ผลดวงของคุณ",
    animalTitle: "สัตว์ประจำตัวของคุณ",
    numbersOverline: "ตัวเลข",
    tableOverline: "ตาราง",
    calHint: "ใช้ปุ่มลูกศรเลื่อนไปมาระหว่างวัน · Page Up/Down เปลี่ยนเดือน · Esc ปิด",
  },
  zh: {
    deckBtn: "🎂 生日",
    title: "生日占卜",
    subtitle: "输入你的出生日期，揭晓你的命数与本命动物。",
    birthdate: "出生日期",
    pickPrompt: "选择你的生日…",
    months: ["1月","2月","3月","4月","5月","6月","7月","8月","9月","10月","11月","12月"],
    weekShort: ["日","一","二","三","四","五","六"],
    reveal: "揭晓我的运势",
    needDate: "请先选择你的出生日期。",
    bornOn: "你出生于",
    yearLabel: (zodiac) => `${zodiac}年`,
    dayLabel: (dow) => dow,
    bornDay: (dow) => `你出生于${dow}`,
    bornLine: ({ dow, day, month, year }) => `你出生于${year}年${month}${day}日，${dow}`,
    yourNumber: "你的命数",
    codeLabel: "你的三位数密码",
    yearOf: "生肖",
    genderLabel: "性别",
    male: "男",
    female: "女",
    ageLine: (a, n) => "年龄 " + a + " 岁 → 沿圆环顺时针数 " + n + " 格",
    overlapNote: "出生于4月10日之前——运势横跨两种动物。",
    tableTitle: "八种动物",
    shiftLabel: "加上配对动物后的数字",
    meaningTitle: (code) => code + " 的含义",
    pairsLabel: "配对",
    mainLabel: "主",
    mainNote: "得到两种动物时，以后一种为你的主动物。",
    pairsNote: "箭头从每种动物指向它的配对——金色那条是你的。",
    dows: ["星期日","星期一","星期二","星期三","星期四","星期五","星期六"],
    calDialog: "选择你的出生日期",
    calPrev: "上个月",
    calNext: "下个月",
    calMonth: "月份",
    calYear: "年份",
    calSwitch: "选择月份和年份",
    emptyTitle: "你的运势将显示在这里",
    emptyBody: "选择出生日期，揭晓你的三位数密码、本命动物，以及与你相合的日子。",
    reportOverline: "你的运势",
    animalTitle: "你的本命动物",
    numbersOverline: "数字",
    tableOverline: "图表",
    calHint: "用方向键在日期间移动 · Page Up/Down 切换月份 · Esc 关闭",
  },
  ja: {
    deckBtn: "🎂 誕生日",
    title: "誕生日占い",
    subtitle: "生年月日を入力すると、あなたの数字と守護動物がわかります。",
    birthdate: "生年月日",
    pickPrompt: "お誕生日を選んでください…",
    months: ["1月","2月","3月","4月","5月","6月","7月","8月","9月","10月","11月","12月"],
    weekShort: ["日","月","火","水","木","金","土"],
    reveal: "占いを見る",
    needDate: "まず生年月日を選んでください。",
    bornOn: "あなたの誕生日は",
    yearLabel: (zodiac) => `${zodiac}年`,
    dayLabel: (dow) => dow,
    bornDay: (dow) => `あなたは${dow}生まれです`,
    bornLine: ({ dow, day, month, year }) => `あなたは${year}年${month}${day}日（${dow}）生まれです`,
    yourNumber: "あなたの数字",
    codeLabel: "あなたの3桁の数字",
    yearOf: "干支",
    genderLabel: "性別",
    male: "男性",
    female: "女性",
    ageLine: (a, n) => a + "歳 → 輪を時計回りに " + n + " つ数えます",
    overlapNote: "4月10日より前に生まれたため、2つの動物にまたがります。",
    tableTitle: "8つの動物",
    shiftLabel: "ペアの動物を足した後の数字",
    meaningTitle: (code) => code + " の意味",
    pairsLabel: "ペア",
    mainLabel: "メイン",
    mainNote: "動物が2つの場合は、後の方があなたのメインの動物です。",
    pairsNote: "矢印は各動物からペアの相手を指しています。金色があなたのペアです。",
    dows: ["日曜日","月曜日","火曜日","水曜日","木曜日","金曜日","土曜日"],
    calDialog: "生年月日を選んでください",
    calPrev: "前の月",
    calNext: "次の月",
    calMonth: "月",
    calYear: "年",
    calSwitch: "月と年を選ぶ",
    emptyTitle: "ここに占い結果が表示されます",
    emptyBody: "生年月日を選ぶと、3桁の数字・守護動物・相性の良い曜日がわかります。",
    reportOverline: "あなたの占い結果",
    animalTitle: "あなたの守護動物",
    numbersOverline: "数字",
    tableOverline: "図表",
    calHint: "矢印キーで日付を移動 · Page Up/Downで月を切り替え · Escで閉じる",
  },
};

export const MIN_YEAR = 1920;

// ปุ่มแชร์การ์ดดวงวันเกิด (components/BirthdaySection.jsx → components/share/ShareSheet.jsx ใช้ button เป็นชื่อปุ่ม)
export const SHARE_TEXT = {
  th: {
    button: "แชร์การ์ดดวงของฉัน",
    title: "การ์ดดวงวันเกิดของคุณ",
    making: "กำลังวาดการ์ด…",
    share: "แชร์",
    download: "ดาวน์โหลดรูป",
    close: "ปิด",
    error: "สร้างรูปไม่สำเร็จ ลองใหม่อีกครั้งนะคะ",
    retry: "ลองใหม่",
    hint: "บันทึกรูปแล้วโพสต์ลงสตอรี่หรือส่งให้เพื่อนได้เลย",
    kicker: "ดวงวันเกิด",
    footer: "✦ ดูดวงใต้แสงจันทร์กับ Selene ✦",
    shareText: "เลขประจำวันเกิดของฉันคือ {code} ✦ ลองดูของคุณที่ Selene",
  },
  en: {
    button: "Share my reading card",
    title: "Your birth reading card",
    making: "Drawing your card…",
    share: "Share",
    download: "Download image",
    close: "Close",
    error: "Couldn't create the image — please try again.",
    retry: "Try again",
    hint: "Save it to your story or send it to a friend.",
    kicker: "Birth reading",
    footer: "✦ Moonlit fortunes by Selene ✦",
    shareText: "My birth number is {code} ✦ Find yours on Selene",
  },
  zh: {
    button: "分享我的运势卡",
    title: "你的生日运势卡",
    making: "正在绘制卡片…",
    share: "分享",
    download: "下载图片",
    close: "关闭",
    error: "图片生成失败，请重试。",
    retry: "重试",
    hint: "保存后可以发到动态或分享给朋友。",
    kicker: "生日运势",
    footer: "✦ Selene · 月光下的占卜 ✦",
    shareText: "我的生日数字是 {code} ✦ 来 Selene 看看你的吧",
  },
  ja: {
    button: "占いカードをシェア",
    title: "あなたの誕生日占いカード",
    making: "カードを作成中…",
    share: "シェア",
    download: "画像をダウンロード",
    close: "閉じる",
    error: "画像を作成できませんでした。もう一度お試しください。",
    retry: "もう一度",
    hint: "保存してストーリーに投稿したり、友だちに送ったりできます。",
    kicker: "誕生日占い",
    footer: "✦ Selene · 月明かりの占い ✦",
    shareText: "私の誕生数は {code} ✦ あなたのも Selene で占ってみて",
  },
};

// เติมภาษาจีน/ญี่ปุ่น (คีย์ที่ยังไม่แปลใช้ภาษาอังกฤษ) — ดู lib/i18n.js
withLangs(BIRTH_TEXT);
withLangs(SHARE_TEXT);
