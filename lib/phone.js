/* =====================================================================
   phone.js — ดูดวงเบอร์โทรศัพท์จาก "คู่เลข" ที่ติดกัน
   ---------------------------------------------------------------------
   วิธีคิด
     1. เอาเฉพาะตัวเลข (+66 → 0) ไม่นับ 0 ตัวแรกของเบอร์ (เป็นรหัสนำหน้าที่ทุกเบอร์มีเหมือนกัน)
     2. ตัดเป็นคู่ติดกัน เช่น 0812345678 → 81 12 23 34 45 56 67 78
     3. ให้คะแนนแต่ละคู่ตามตาราง RULES ด้านล่าง
          ดี = 100 · พอใช้ = 60 · ไม่มีในตาราง (กลาง ๆ) = 50 · ไม่ดี = 0
     4. คะแนนรวม = ค่าเฉลี่ยของทุกคู่ → เป็น % จาก 100

   คู่ที่อยู่ในตารางหลายกลุ่มแล้วผลไม่ตรงกัน (เช่น 52 ดีในกลุ่มเลข 5 แต่ไม่ดีในกลุ่มเลข 2)
   จะใช้ผลที่ "แย่ที่สุด" — ถือคู่เสียไว้ก่อนตามหลักเลขศาสตร์ทั่วไป
   ===================================================================== */

import { withLangs } from "./i18n";

// ตารางคู่เลข (ใช้ได้ทั้งเบอร์โทรและบ้านเลขที่) — debt = ใช้แล้วมีหนี้ตลอดชีวิต
const RULES = {
  1: { good: "15 19", fair: "01 10 11 14 16 18", bad: "12 21 13 31 17 71" },
  2: { good: "22 23 24 26 27 28 29", bad: "02 20 21 12 25 52" },
  3: { good: "32 35 36 39", fair: "33", bad: "03 30 31 13 34 43 37 73 38 83" },
  4: { good: "41 42 45 46 49", fair: "44 47", bad: "04 40 43 34 48 84" },
  5: { good: "05 50 51 52 53 54 55 56 59", bad: "58 85 57 75", debt: true },
  6: { good: "06 60 62 63 64 65 66 68 69", fair: "61 66", bad: "67 76" },
  7: { good: "72 77 78 79", fair: "74", bad: "07 70 71 73 76 75", debt: true },
  8: { good: "82 86 87 88 89", fair: "80 81 83 84 85" },
  9: { good: "09 90 91 92 93 94 95 96 97 98 99 19 29 39 49 59 69 79 89" }, // เลข 9 ถูกทั้งหมด
};

const RANK = { bad: 0, neutral: 1, fair: 2, good: 3 };
export const SCORE = { good: 100, fair: 60, neutral: 50, bad: 0 };

// รวมตารางเป็น map: "52" → { rating, groups: [5, 2], debt }
const PAIRS = {};
for (const [digit, r] of Object.entries(RULES)) {
  for (const rating of ["good", "fair", "bad"]) {
    for (const p of (r[rating] || "").split(" ").filter(Boolean)) {
      const cur = PAIRS[p];
      const debt = rating === "bad" && !!r.debt;
      if (!cur) PAIRS[p] = { rating, groups: [+digit], debt };
      else {
        if (!cur.groups.includes(+digit)) cur.groups.push(+digit);
        if (RANK[rating] < RANK[cur.rating]) cur.rating = rating; // ใช้ผลที่แย่ที่สุด
        cur.debt = cur.debt || debt;
      }
    }
  }
}

export function ratePair(p) {
  return PAIRS[p] || { rating: "neutral", groups: [], debt: false };
}

// "+66 81-234-5678" → "0812345678"
export function normalizePhone(input) {
  let d = String(input || "").replace(/\D/g, "");
  if (d.startsWith("66") && d.length >= 11) d = "0" + d.slice(2);
  return d;
}

// เบอร์ไทย: มือถือ 10 หลัก / บ้าน 9 หลัก ขึ้นต้นด้วย 0
export function isValidPhone(digits) {
  return /^0\d{8,9}$/.test(digits);
}

export function analyzePhone(digits) {
  const body = digits.slice(1); // ไม่นับ 0 ตัวแรก
  const pairs = [];
  for (let i = 0; i < body.length - 1; i++) {
    const p = body.slice(i, i + 2);
    pairs.push({ pair: p, ...ratePair(p) });
  }
  const total = pairs.reduce((s, x) => s + SCORE[x.rating], 0);
  const score = pairs.length ? Math.round(total / pairs.length) : 0;
  const count = { good: 0, fair: 0, neutral: 0, bad: 0 };
  pairs.forEach((x) => count[x.rating]++);
  return { digits, pairs, score, count, grade: gradeOf(score), debt: pairs.some((x) => x.debt) };
}

export function gradeOf(score) {
  if (score >= 80) return "excellent";
  if (score >= 60) return "good";
  if (score >= 40) return "fair";
  return "poor";
}

// 0812345678 → 081-234-5678 · 021234567 → 02-123-4567
export function formatPhone(d) {
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  if (d.length === 9) return `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}`;
  return d;
}

// จัดรูปแบบระหว่างพิมพ์ (ทีละตัว): มือถือ 081-234-5678 · กรุงเทพฯ 02-123-4567 · ต่างจังหวัด 053-123-456
// ขึ้นต้นด้วย + = รหัสประเทศ → "+66 81-234-5678"
export function formatTyping(raw) {
  const s = String(raw || "");
  let d = s.replace(/\D/g, "");
  // เบอร์ไทยในประเทศขึ้นต้นด้วย 0 เสมอ — ขึ้นต้น 66 จึงเป็นรหัสประเทศแน่นอน
  const plus = s.trimStart().startsWith("+") || /^66/.test(d);
  if (plus) {
    const cc = d.slice(0, 2);
    const rest = d.slice(2, 11);
    if (!rest) return "+" + cc;
    return "+" + cc + " " + groupLocal(rest, false);
  }
  d = d.slice(0, d[1] && "689".includes(d[1]) ? 10 : d.length > 9 && d[0] === "0" ? 9 : 10);
  return groupLocal(d, true);
}
function groupLocal(d, withZero) {
  // ไม่มี 0 นำหน้า (หลังรหัสประเทศ) → มือถือ 81-234-5678 · กทม. 2-123-4567
  const lead = withZero ? 1 : 0;
  const k = d[lead];
  const sizes = !k ? [d.length] : "689".includes(k) ? [lead + 2, 3, 4] : k === "2" ? [lead + 1, 3, 4] : [lead + 2, 3, 3];
  const out = [];
  let i = 0;
  for (const n of sizes) {
    if (i >= d.length) break;
    out.push(d.slice(i, i + n));
    i += n;
  }
  return out.join("-");
}

export const PHONE_TEXT = {
  en: {
    deckBtn: "📱 Phone Number",
    title: "Phone Numerology",
    subtitle: "Every pair of digits in your number carries its own energy — see how lucky yours is.",
    label: "Phone number",
    placeholder: "e.g. 081-234-5678",
    reveal: "Read my number",
    emptyTitle: "Your number’s score appears here",
    emptyBody: "Enter a Thai mobile or landline number to see its overall score and how each pair of digits reads.",
    clear: "Clear",
    resultOverline: "Your number",
    breakdownTitle: "Breakdown",
    summaryTitle: "Summary",
    scoreOutOf: (n) => `${n} out of 100`,
    invalid: "Enter a Thai phone number: 10 digits for mobile or 9 for landline, starting with 0.",
    scoreLabel: "Number score",
    grades: { excellent: "Excellent number", good: "Good number", fair: "Average number", poor: "Handle with care" },
    gradeNotes: {
      excellent: "Nearly every pair supports you — a number worth keeping.",
      good: "Mostly positive pairs, with a few that are just okay.",
      fair: "A mix of strong and weak pairs; it works, but could be better.",
      poor: "Several unfavorable pairs — you may want a number that suits you better.",
    },
    pairUnit: "pairs",
    pairsTitle: "Digit pairs",
    pairsNote: "The leading 0 is skipped because every Thai number starts with it.",
    ratings: { good: "Good", fair: "Okay", neutral: "Neutral", bad: "Bad" },
    groupOf: (g) => `Group ${g.join(" & ")}`,
    notInTable: "Not in the table",
    debtWarn: "Contains a pair said to bring lifelong debt",
    debtPairs: "Debt pairs:",
    howTitle: "How the score works",
    how: "Each pair: Good = 100 · Okay = 60 · Neutral = 50 · Bad = 0. The score is the average of all pairs. If a pair appears in more than one group with different results, the worse result counts.",
  },
  th: {
    deckBtn: "📱 เบอร์โทร",
    title: "ดูดวงเบอร์โทร",
    subtitle: "คู่เลขทุกคู่ในเบอร์ของคุณมีพลังต่างกัน มาดูกันว่าเบอร์นี้เป็นมงคลแค่ไหน",
    label: "เบอร์โทรศัพท์",
    placeholder: "เช่น 081-234-5678",
    reveal: "ดูดวงเบอร์นี้",
    emptyTitle: "คะแนนเบอร์ของคุณจะแสดงที่นี่",
    emptyBody: "กรอกเบอร์มือถือหรือเบอร์บ้าน เพื่อดูคะแนนรวมและความหมายของคู่เลขทุกคู่",
    clear: "ล้าง",
    resultOverline: "เบอร์ของคุณ",
    breakdownTitle: "สัดส่วนคู่เลข",
    summaryTitle: "สรุปผล",
    scoreOutOf: (n) => `${n} จาก 100 คะแนน`,
    invalid: "กรอกเบอร์โทรไทยให้ถูกต้อง: มือถือ 10 หลัก หรือเบอร์บ้าน 9 หลัก ขึ้นต้นด้วย 0",
    scoreLabel: "คะแนนเบอร์",
    grades: { excellent: "เบอร์ดีมาก", good: "เบอร์ดี", fair: "เบอร์ปานกลาง", poor: "เบอร์ควรระวัง" },
    gradeNotes: {
      excellent: "คู่เลขเกือบทั้งหมดส่งเสริมคุณ เป็นเบอร์ที่ควรเก็บไว้",
      good: "คู่เลขส่วนใหญ่ดี มีบางคู่ที่แค่พอใช้",
      fair: "มีทั้งคู่ดีและคู่เสียปนกัน ใช้ได้แต่ยังไม่สุด",
      poor: "มีคู่เลขที่ไม่ถูกหลายคู่ ลองพิจารณาเบอร์ที่เหมาะกับคุณกว่านี้",
    },
    pairUnit: "คู่",
    pairsTitle: "คู่เลขในเบอร์",
    pairsNote: "ไม่นับเลข 0 ตัวแรก เพราะเบอร์ไทยทุกเบอร์ขึ้นต้นด้วย 0 เหมือนกัน",
    ratings: { good: "ดี", fair: "พอใช้", neutral: "กลาง ๆ", bad: "ไม่ดี" },
    groupOf: (g) => `กลุ่มเลข ${g.join(" และ ")}`,
    notInTable: "ไม่มีในตาราง",
    debtWarn: "มีคู่เลขที่ว่ากันว่าใช้แล้วมีหนี้ตลอดชีวิต",
    debtPairs: "คู่ที่เป็นหนี้:",
    howTitle: "วิธีคิดคะแนน",
    how: "แต่ละคู่: ดี = 100 · พอใช้ = 60 · กลาง ๆ = 50 · ไม่ดี = 0 แล้วเอาค่าเฉลี่ยของทุกคู่มาเป็นคะแนน ถ้าคู่ไหนอยู่หลายกลุ่มแล้วผลไม่ตรงกัน จะใช้ผลที่แย่กว่า",
  },
  zh: {
    deckBtn: "📱 手机号码",
    title: "手机号码数字占卜",
    subtitle: "号码中的每一对数字都蕴含着不同的能量——来看看你的号码有多吉利。",
    label: "手机号码",
    placeholder: "例如 081-234-5678",
    reveal: "解读我的号码",
    emptyTitle: "号码分数将显示在这里",
    emptyBody: "输入泰国手机或座机号码，查看总分以及每一对数字的含义。",
    clear: "清除",
    resultOverline: "你的号码",
    breakdownTitle: "构成",
    summaryTitle: "总结",
    scoreOutOf: (n) => `100 分中得 ${n} 分`,
    invalid: "请输入泰国电话号码：手机为 10 位、座机为 9 位，并以 0 开头。",
    scoreLabel: "号码分数",
    grades: { excellent: "极佳号码", good: "好号码", fair: "普通号码", poor: "需谨慎的号码" },
    gradeNotes: {
      excellent: "几乎每一对数字都在助你——值得保留的好号码。",
      good: "大部分数字对都很好，只有少数一般。",
      fair: "强弱数字对混杂；可以使用，但还能更好。",
      poor: "有好几对不利的数字——不妨考虑换一个更适合你的号码。",
    },
    pairUnit: "对",
    pairsTitle: "数字对",
    pairsNote: "开头的 0 不计入，因为所有泰国号码都以 0 开头。",
    ratings: { good: "好", fair: "尚可", neutral: "中性", bad: "不好" },
    groupOf: (g) => `数字组 ${g.join("、")}`,
    notInTable: "不在表中",
    debtWarn: "含有据说会带来终生债务的数字对",
    debtPairs: "债务数字对：",
    howTitle: "分数如何计算",
    how: "每一对：好 = 100 · 尚可 = 60 · 中性 = 50 · 不好 = 0。分数为所有数字对的平均值。若某一对出现在多个组中且结果不同，以较差的结果为准。",
  },
  ja: {
    deckBtn: "📱 電話番号",
    title: "電話番号占い",
    subtitle: "番号に並ぶ数字のペアには、それぞれ異なるエネルギーが宿っています。あなたの番号の運気を見てみましょう。",
    label: "電話番号",
    placeholder: "例：081-234-5678",
    reveal: "番号を占う",
    emptyTitle: "ここに番号のスコアが表示されます",
    emptyBody: "タイの携帯または固定電話の番号を入力すると、総合スコアと各ペアの意味がわかります。",
    clear: "クリア",
    resultOverline: "あなたの番号",
    breakdownTitle: "内訳",
    summaryTitle: "まとめ",
    scoreOutOf: (n) => `100点中${n}点`,
    invalid: "タイの電話番号を入力してください。携帯は 10 桁、固定電話は 9 桁で、0 から始まります。",
    scoreLabel: "番号スコア",
    grades: { excellent: "とても良い番号", good: "良い番号", fair: "普通の番号", poor: "注意が必要な番号" },
    gradeNotes: {
      excellent: "ほぼすべてのペアがあなたを後押ししています。大切にしたい番号です。",
      good: "ほとんどのペアが良く、まあまあのペアが少しあります。",
      fair: "強いペアと弱いペアが混ざっています。使えますが、もっと良くなる余地があります。",
      poor: "相性の悪いペアがいくつかあります。あなたにもっと合う番号を検討してもよいでしょう。",
    },
    pairUnit: "ペア",
    pairsTitle: "数字のペア",
    pairsNote: "タイの番号はすべて 0 から始まるため、先頭の 0 は数えません。",
    ratings: { good: "良い", fair: "まあまあ", neutral: "普通", bad: "悪い" },
    groupOf: (g) => `グループ ${g.join("・")}`,
    notInTable: "表に記載なし",
    debtWarn: "一生借金がつきまとうと言われるペアが含まれています",
    debtPairs: "借金のペア：",
    howTitle: "スコアの計算方法",
    how: "各ペア：良い = 100 · まあまあ = 60 · 普通 = 50 · 悪い = 0。すべてのペアの平均がスコアになります。あるペアが複数のグループに属し結果が異なる場合は、悪いほうの結果を採用します。",
  },
};

// เติมภาษาจีน/ญี่ปุ่น (คีย์ที่ยังไม่แปลใช้ภาษาอังกฤษ) — ดู lib/i18n.js
withLangs(PHONE_TEXT);
