/* =====================================================================
   dayMatch.js — วันเกิดถูกโฉลก/ไม่ถูกกับวันไหน + วิธีทำบุญประจำวันเกิด
   ---------------------------------------------------------------------
   เลขประจำวัน: อาทิตย์ 1 · จันทร์ 2 · อังคาร 3 · พุธ(กลางวัน) 4 · พฤหัส 5 · ศุกร์ 6 · เสาร์ 7
                ราหู (พุธกลางคืน) 8 · เลข 9 = คนที่ไม่รู้วันเกิดตัวเอง
   ระดับ:  best = ถูกที่สุด · good = ถูกโฉลก · mixed = มีเงื่อนไข (ถูกกับคนวันนั้น แต่ไม่ถูกกับเลข / ต้องยอม)
           bad = ไม่ถูก · ไม่มีในตาราง = ไม่ได้ระบุ
   avoidNum = ถูกกับคนวันนั้น แต่ "เลข" ของวันนั้นไม่ถูก → ใส่ในเลขที่ควรเลี่ยง
   ===================================================================== */

import { withLangs } from "./i18n";

export const DAYS = {
  1: { th: "อาทิตย์", en: "Sunday", zh: "星期日", ja: "日曜日", short: { th: "อา.", en: "Sun", zh: "周日", ja: "日" }, color: "#e5484d" },
  2: { th: "จันทร์", en: "Monday", zh: "星期一", ja: "月曜日", short: { th: "จ.", en: "Mon", zh: "周一", ja: "月" }, color: "#eab308" },
  3: { th: "อังคาร", en: "Tuesday", zh: "星期二", ja: "火曜日", short: { th: "อ.", en: "Tue", zh: "周二", ja: "火" }, color: "#ec4899" },
  4: { th: "พุธกลางวัน", en: "Wednesday (day)", zh: "星期三白天", ja: "水曜日の昼", short: { th: "พ.", en: "Wed", zh: "周三", ja: "水" }, color: "#16a34a" },
  8: { th: "ราหู (พุธกลางคืน)", en: "Rahu (Wed night)", zh: "星期三晚上（罗睺）", ja: "水曜日の夜（ラーフ）", short: { th: "ราหู", en: "Rahu", zh: "罗睺", ja: "ラーフ" }, color: "#475569" },
  5: { th: "พฤหัสบดี", en: "Thursday", zh: "星期四", ja: "木曜日", short: { th: "พฤ.", en: "Thu", zh: "周四", ja: "木" }, color: "#f97316" },
  6: { th: "ศุกร์", en: "Friday", zh: "星期五", ja: "金曜日", short: { th: "ศ.", en: "Fri", zh: "周五", ja: "金" }, color: "#38bdf8" },
  7: { th: "เสาร์", en: "Saturday", zh: "星期六", ja: "土曜日", short: { th: "ส.", en: "Sat", zh: "周六", ja: "土" }, color: "#8b5cf6" },
};
// ลำดับรอบวงล้อ (เริ่มด้านบน ตามเข็มนาฬิกา)
export const RING_ORDER = [1, 2, 3, 4, 8, 5, 6, 7];

const note = (th, en, zh, ja) => ({ th, en, zh, ja });

// ตารางจากผู้ใช้ — วันเกิดของเรา → ถูก/ไม่ถูกกับวันไหน
export const MATCH = {
  1: {
    rel: {
      5: { lv: "good" },
      6: { lv: "good" },
      3: { lv: "mixed", avoidNum: true, note: note("ถูกกับคนวันอังคาร แต่ไม่ถูกกับเลข 3", "Gets on with Tuesday people, but not with the number 3", "与星期二出生的人相合，但与数字 3 不合", "火曜日生まれの人とは相性が良いですが、数字の 3 とは合いません") },
    },
  },
  2: {
    rel: {
      4: { lv: "good" },
      7: { lv: "good" },
      1: { lv: "mixed", avoidNum: true, note: note("ถูกกับคนวันอาทิตย์ แต่ไม่ถูกกับเลข 1", "Gets on with Sunday people, but not with the number 1", "与星期日出生的人相合，但与数字 1 不合", "日曜日生まれの人とは相性が良いですが、数字の 1 とは合いません") },
      8: { lv: "good", note: note("ราหูคือเลข 8", "Rahu is the number 8", "罗睺对应数字 8", "ラーフは数字の 8 です") },
    },
    nine: true,
  },
  3: {
    rel: {
      6: { lv: "good" },
      5: { lv: "good" },
      2: { lv: "good" },
      7: { lv: "bad", note: note("ไม่ถูกกับวันเสาร์และเลข 7", "Clashes with Saturday and the number 7", "与星期六及数字 7 相冲", "土曜日と数字の 7 とは相性が悪いです") },
    },
  },
  4: {
    rel: {
      2: { lv: "good" },
      7: { lv: "good" },
      5: { lv: "good", note: note("เฉพาะคนเกิดพุธกลางวัน", "Wednesday-daytime births only", "仅限星期三白天出生的人", "水曜日の昼に生まれた人のみ") },
    },
  },
  8: {
    // พุธกลางคืน: ตารางระบุไว้แค่ "พุธ ถูกกับวันจันทร์และวันเสาร์" (เลข 5 เฉพาะพุธกลางวัน)
    rel: {
      2: { lv: "good" },
      7: { lv: "good" },
    },
  },
  5: {
    rel: {
      1: { lv: "best", note: note("อันดับ 1", "No. 1 match", "最佳第 1 名", "相性第 1 位") },
      6: { lv: "good", note: note("อันดับ 2 (รองลงมา)", "No. 2 (second best)", "第 2 名（次佳）", "第 2 位（次に良い）") },
      3: { lv: "good", note: note("อันดับ 3 (รองลงมาอีก)", "No. 3 (third best)", "第 3 名（再次之）", "第 3 位（その次に良い）") },
      4: { lv: "good" },
      2: { lv: "bad" },
      7: { lv: "bad" },
    },
  },
  6: {
    rel: {
      3: { lv: "good" },
      5: { lv: "good" },
      1: { lv: "mixed", note: note("ค่อนข้างยอมคนวันอาทิตย์", "Tends to give way to Sunday people", "往往会迁就星期日出生的人", "日曜日生まれの人には譲りがちです") },
    },
  },
  7: {
    rel: {
      2: { lv: "good" },
      8: { lv: "good" },
      4: { lv: "mixed", avoidNum: true, note: note("ถูกกับคนวันพุธ แต่ไม่ถูกกับเลข 4", "Gets on with Wednesday people, but not with the number 4", "与星期三出生的人相合，但与数字 4 不合", "水曜日生まれの人とは相性が良いですが、数字の 4 とは合いません") },
    },
    nine: true,
  },
};

export const LEVELS = ["best", "good", "mixed", "bad", "none"];
// สีสถานะชุดเดียวกับแผนภูมิเบอร์โทร
export const LEVEL_COLOR = { best: "#0ea371", good: "#0ea371", mixed: "#e0951a", bad: "#e5484d", none: "#94a3b8" };
export const LEVEL_ICON = { best: "★", good: "✓", mixed: "~", bad: "✕", none: "–" };

// วันเกิด (1-7) + เกิดพุธกลางคืนไหม → เลขประจำตัว (1-8)
export function ownDay(d3, wedNight) {
  return d3 === 4 && wedNight ? 8 : d3;
}

// → { own, others: [{ day, lv, note, avoidNum }], lucky: [เลข], avoid: [เลข], nine }
export function dayMatches(own) {
  const row = MATCH[own];
  const others = RING_ORDER.filter((d) => d !== own).map((d) => {
    const r = row.rel[d];
    return r ? { day: d, ...r } : { day: d, lv: "none" };
  });
  const lucky = others.filter((o) => o.lv === "best" || o.lv === "good").map((o) => o.day);
  if (row.nine) lucky.push(9);
  const avoid = others.filter((o) => o.lv === "bad" || o.avoidNum).map((o) => o.day);
  return { own, others, lucky: lucky.sort(), avoid: avoid.sort(), nine: !!row.nine };
}

// วิธีทำบุญ — พุธแสดงทั้งข้อทั่วไปของวันพุธ และข้อของกลางวัน/กลางคืน
const MERIT_BASE = {
  1: { emoji: "🦅", animal: note("พญาครุฑ", "Garuda", "迦楼罗（金翅鸟）", "ガルーダ"), items: note("ห้ามกินสัตว์ปีก · ปล่อยนก", "Avoid eating poultry · Release birds", "忌吃禽类 · 放生鸟类", "鳥肉を食べない · 鳥を放す") },
  2: { emoji: "🐯", animal: note("เสือ", "Tiger", "老虎", "虎"), items: note("บริจาคเนื้อสดให้คนยากไร้ · ให้อาหารแมว/เสือ", "Donate fresh meat to people in need · Feed cats (or tigers)", "向贫困者捐赠鲜肉 · 喂猫（或老虎）", "困っている人に生肉を寄付する · 猫（または虎）に餌をあげる") },
  3: { emoji: "🦁", animal: note("สิงโต เจ้าป่า", "Lion, king of the forest", "狮子，森林之王", "森の王、ライオン"), items: note("ทำบุญที่ดิน เสื่อ รองเท้า หิน ดิน ทราย", "Donate land, mats, shoes, stones, soil or sand", "捐赠土地、草席、鞋子、石头、泥土或沙子", "土地、ござ、靴、石、土、砂を寄付する") },
  4: { emoji: "🐘", animal: note("ช้าง", "Elephant", "大象", "象"), items: note("ทำบุญโรงศพ · ให้อาหารช้าง · ทำบุญพระพิฆเนศ ช้างสามเศียร", "Donate to coffin funds · Feed elephants · Make offerings to Ganesha or Erawan", "捐助棺木基金 · 喂大象 · 供奉象神或三头神象", "棺の基金に寄付する · 象に餌をあげる · ガネーシャやエラワン（三つ頭の象）にお供えする") },
  "4d": { emoji: "🐘", animal: note("ช้างเผือกมีงา (พุธกลางวัน)", "Tusked white elephant (Wed day)", "有牙白象（星期三白天）", "牙のある白象（水曜日の昼）"), items: note("ตักบาตร · ถวายพระปางอุ้มบาตร", "Give alms to monks · Offer a Buddha image in the alms-bowl posture", "向僧人布施斋饭 · 供奉托钵佛像", "托鉢の僧侶に施す · 托鉢の姿の仏像を奉納する") },
  8: { emoji: "🌑", animal: note("ราหู · ช้างเผือกไม่มีงา (พุธกลางคืน)", "Rahu · Tuskless white elephant (Wed night)", "罗睺 · 无牙白象（星期三晚上）", "ラーフ · 牙のない白象（水曜日の夜）"), items: note("ทำบุญของดำ เช่น น้ำโค้ก เฉาก๊วย", "Offer black things, like cola or grass jelly", "供奉黑色的东西，如可乐或仙草冻", "コーラや仙草ゼリーなど、黒いものをお供えする") },
  5: { emoji: "🐭", animal: note("หนู", "Rat", "老鼠", "ネズミ"), items: note("ทำบุญข้าวสาร น้ำผึ้ง · ทำบุญยา", "Donate rice and honey · Donate medicine", "捐赠白米和蜂蜜 · 捐赠药品", "お米とはちみつを寄付する · 薬を寄付する") },
  6: { emoji: "🐰", animal: note("กระต่าย", "Rabbit", "兔子", "ウサギ"), items: note("ทำบุญของหวาน ของหอม ของสวยงาม", "Offer sweets, fragrant and beautiful things", "供奉甜点、芳香与美丽的物品", "お菓子や香りのよいもの、美しいものをお供えする") },
  7: { emoji: "🐍", animal: note("พญานาค", "Naga", "那伽（龙王）", "ナーガ"), items: note("ทำบุญน้ำดื่ม ของหนัก พัดลม เหล็ก อิฐมอญ", "Donate drinking water, heavy things, fans, iron or bricks", "捐赠饮用水、重物、电风扇、铁器或红砖", "飲み水、重いもの、扇風機、鉄、レンガを寄付する") },
};

export function meritFor(d3, wedNight) {
  if (d3 !== 4) return [MERIT_BASE[d3]];
  return [MERIT_BASE[4], wedNight ? MERIT_BASE[8] : MERIT_BASE["4d"]];
}

export const MATCH_TEXT = {
  en: {
    title: "Which days suit you",
    you: "You",
    wedLabel: "Born on Wednesday —",
    wedDay: "Daytime (06:00–17:59)",
    wedNight: "Night (18:00–05:59)",
    levels: { best: "Best match", good: "Good match", mixed: "With conditions", bad: "Clash", none: "Not listed" },
    tapHint: "Tap a day to see details",
    luckyNums: "Lucky numbers",
    avoidNums: "Numbers to avoid",
    nineNote: "9 = people who don't know their birth day",
    meritTitle: "Merit-making for your birth day",
    overline: "Day harmony",
    numbersTitle: "Your numbers",
    meritOverline: "Boost your luck",
  },
  th: {
    title: "วันเกิดของคุณถูกกับวันไหน",
    you: "คุณ",
    wedLabel: "เกิดวันพุธ —",
    wedDay: "กลางวัน (06:00–17:59)",
    wedNight: "กลางคืน (18:00–05:59)",
    levels: { best: "ถูกที่สุด", good: "ถูกโฉลก", mixed: "มีเงื่อนไข", bad: "ไม่ถูก", none: "ไม่ได้ระบุ" },
    tapHint: "แตะที่วันเพื่อดูรายละเอียด",
    luckyNums: "เลขที่ถูกโฉลก",
    avoidNums: "เลขที่ควรเลี่ยง",
    nineNote: "เลข 9 = คนที่ไม่รู้วันเกิดตัวเอง",
    meritTitle: "วิธีทำบุญเสริมดวงประจำวันเกิด",
    overline: "ความถูกโฉลก",
    numbersTitle: "เลขประจำวันเกิด",
    meritOverline: "เสริมดวง",
  },
  zh: {
    title: "你的出生星期与哪些日子相合",
    you: "你",
    wedLabel: "星期三出生——",
    wedDay: "白天（06:00–17:59）",
    wedNight: "晚上（18:00–05:59）",
    levels: { best: "最相合", good: "相合", mixed: "有条件", bad: "相冲", none: "未列出" },
    tapHint: "点按某一天查看详情",
    luckyNums: "幸运数字",
    avoidNums: "应避开的数字",
    nineNote: "9 = 不知道自己出生星期的人",
    meritTitle: "出生星期的行善转运方法",
    overline: "相合之日",
    numbersTitle: "你的数字",
    meritOverline: "开运",
  },
  ja: {
    title: "あなたと相性の良い曜日",
    you: "あなた",
    wedLabel: "水曜日生まれ —",
    wedDay: "昼（06:00–17:59）",
    wedNight: "夜（18:00–05:59）",
    levels: { best: "最高の相性", good: "相性が良い", mixed: "条件つき", bad: "相性が悪い", none: "記載なし" },
    tapHint: "曜日をタップすると詳細が見られます",
    luckyNums: "ラッキーナンバー",
    avoidNums: "避けたい数字",
    nineNote: "9 = 自分の生まれた曜日を知らない人",
    meritTitle: "生まれた曜日の開運の功徳",
    overline: "曜日の相性",
    numbersTitle: "あなたの数字",
    meritOverline: "開運",
  },
};

// เติมภาษาจีน/ญี่ปุ่น (คีย์ที่ยังไม่แปลใช้ภาษาอังกฤษ) — ดู lib/i18n.js
withLangs(MATCH_TEXT);
