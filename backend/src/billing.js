// =====================================================================
// billing.js — ราคาแพ็กเกจ + ค่าใช้จ่ายต่อการดูดวง (แหล่งความจริงแหล่งเดียว)
// ---------------------------------------------------------------------
// frontend ไม่ได้ก๊อปตัวเลขพวกนี้ไว้เอง แต่ดึงจาก GET /api/wallet
// อยากปรับราคา/แพ็กเกจ แก้ที่ไฟล์นี้ไฟล์เดียวแล้วรีสตาร์ท backend
//
// ⚠️ BILLING_ENABLED ปิดอยู่ = "เตรียมไว้ ยังไม่ใช้จริง"
//    • ดูดวงไม่ถูกหักโทเคน (/api/wallet/spend ตอบ charged:false)
//    • /api/wallet/topup ปิดรับ (503) เพราะยังไม่มีช่องทางชำระเงิน
//    เปิดใช้จริงเมื่อไหร่ ตั้ง BILLING_ENABLED=on ใน .env
// =====================================================================

export const BILLING_ENABLED =
  (process.env.BILLING_ENABLED || "off").toLowerCase() === "on";

export const CURRENCY = "THB";

// แพ็กเกจเติมเงิน — amount = บาท, tokens = โทเคนหลัก, bonus = แถม
// อัตราฐาน 1 บาท = 1 โทเคน ยิ่งเติมเยอะยิ่งแถมมาก
export const PACKAGES = [
  { id: "starter", amount: 20, tokens: 20, bonus: 0 },
  { id: "regular", amount: 50, tokens: 50, bonus: 5, popular: true },
  { id: "value", amount: 100, tokens: 100, bonus: 20 },
  { id: "grand", amount: 300, tokens: 300, bonus: 100 },
];

// ค่าใช้จ่ายต่อครั้ง (โทเคน) — คีย์ต้องตรงกับที่ frontend ส่งมาใน /api/wallet/spend
// ai แพงกว่าเพราะมีต้นทุนเรียก Claude จริง / prayer เป็นหน้าอ่าน ไม่คิดเงิน
export const COSTS = {
  tarot1: 1,
  tarot3: 2,
  poker1: 1,
  poker3: 2,
  birthday: 1,
  astro: 1, // หมวดดวงดาว: วาดผังดาวเกิด / ดูดวงคู่ (ดวงรายวันดูฟรี)
  phone: 1,
  ai: 5,
  chat: 1, // ต่อข้อความที่ส่งในหน้าแชท
  prayer: 0,
};

export function findPackage(id) {
  return PACKAGES.find((p) => p.id === id) || null;
}

// โทเคนที่ได้รับจริง = หลัก + โบนัส
export function packageTokens(pack) {
  return pack.tokens + pack.bonus;
}

// แพ็กเกจในรูปแบบที่ส่งให้ frontend (แนบยอดรวมมาให้เลย ไม่ต้องบวกเอง)
export function publicPackages() {
  return PACKAGES.map((p) => ({ ...p, total: packageTokens(p) }));
}

// ---------------------------------------------------------------------
// สมาชิกรายเดือน "Selene Plus" (migration 016_membership · src/membership.js)
// ---------------------------------------------------------------------
// ซื้อผ่านช่องทางเดียวกับเติมเงิน (POST /api/payments { planId, method }) — พร้อมเพย์จ่ายอัตโนมัติไม่ได้
// จึงเป็นแบบ "ซื้อเป็นช่วง" + อีเมลเตือนก่อนหมดอายุ · ซื้อซ้ำ = ต่อเวลาจากวันหมดอายุเดิม (ไม่คิดตามสัดส่วน)
//   days        ระยะเวลาที่ได้ต่อการซื้อ 1 ครั้ง
//   grants      จำนวนครั้งที่ได้โทเคนรายเดือน (ครั้งแรกทันทีที่ซื้อ ที่เหลือทุก ๆ grantEveryDays วันระหว่างยังเป็นสมาชิก)
// สิทธิประโยชน์ (ปรับที่นี่ที่เดียว):
//   grantTokens      โทเคนที่ได้ต่อเดือน
//   discountPct      ส่วนลดค่าดูดวง/AI ทุกอย่าง (ปัดเศษ ไม่ต่ำกว่า 1 โทเคนถ้าราคาเดิม > 0) — คิดใน actionCost() ที่เดียว
//   aiLimitMultiplier  โควตา AI ต่อวัน × เท่านี้ (เฉพาะเมื่อแอดมินตั้งโควตาไว้ > 0 · 0 = ไม่จำกัดอยู่แล้ว)
//   freeDailyCard    ให้ AI อ่านไพ่ประจำวันฟรีวันละ 1 ครั้ง
//   reminderDays     ส่งอีเมลเตือนก่อนหมดอายุกี่วัน (เรียงจากมากไปน้อย)
export const MEMBERSHIP = {
  plans: [
    { id: "plus_month", amount: 99, days: 30, grants: 1 },
    { id: "plus_year", amount: 990, days: 365, grants: 12, popular: true }, // ราคา 10 เดือน ได้ 12
  ],
  grantTokens: 60,
  grantEveryDays: 30,
  discountPct: 30,
  aiLimitMultiplier: 3,
  freeDailyCard: true,
  reminderDays: [7, 1],
};

export function findPlan(id) {
  return MEMBERSHIP.plans.find((p) => p.id === id) || null;
}

export function publicPlans() {
  return MEMBERSHIP.plans.map((p) => ({ ...p, grantTokens: MEMBERSHIP.grantTokens }));
}

export function publicBenefits() {
  const { grantTokens, grantEveryDays, discountPct, aiLimitMultiplier, freeDailyCard } = MEMBERSHIP;
  return { grantTokens, grantEveryDays, discountPct, aiLimitMultiplier, freeDailyCard };
}

// ราคาจริงต่อครั้ง — "แหล่งเดียว" ที่ทุกจุดหักโทเคนใช้ (chargeAction ใน routes/wallet.js)
export function actionCost(action, { member = false } = {}) {
  const base = COSTS[action];
  if (base === undefined) return undefined;
  if (!member || base === 0) return base;
  return Math.max(1, Math.round((base * (100 - MEMBERSHIP.discountPct)) / 100));
}

export function costTable({ member = false } = {}) {
  return Object.fromEntries(Object.keys(COSTS).map((k) => [k, actionCost(k, { member })]));
}

// ---------------------------------------------------------------------
// ชวนเพื่อน (migration 017_referral · src/referral.js)
// ---------------------------------------------------------------------
// ได้รางวัลเมื่อเพื่อน "ยืนยันอีเมล + ซื้อครั้งแรก" (เติมเงินหรือสมาชิก) — การซื้อด้วยเงินจริงกันบัญชีปลอมได้ดีกว่านับจำนวนการดูดวง
//   referrerTokens   ผู้ชวน · refereeTokens  เพื่อนที่ถูกชวน
//   monthlyCap       ผู้ชวนได้รางวัลไม่เกินกี่คนต่อเดือน (เกินแล้วเพื่อนยังได้ของตัวเอง ผู้ชวนไม่ได้)
//   attachDays       บัญชีที่สมัครแล้ว (เช่นผ่าน OAuth) ผูกรหัสเพิ่มภายหลังได้ภายในกี่วัน
//   networkDays      IP เดียวกันกับผู้ชวนภายในกี่วันย้อนหลัง = ไม่ให้รางวัล
export const REFERRAL = {
  referrerTokens: 30,
  refereeTokens: 15,
  monthlyCap: 10,
  attachDays: 7,
  networkDays: 30,
};

// ---------------------------------------------------------------------
// Marketplace — ค่าคอมมิชชันที่แพลตฟอร์มหักจากยอดขาย
// ตั้งผ่าน .env: MARKET_COMMISSION_RATE (0–0.5) ค่าเริ่มต้น 0.10 = 10%
// ---------------------------------------------------------------------
function readRate() {
  const r = parseFloat(process.env.MARKET_COMMISSION_RATE ?? "0.10");
  return Number.isFinite(r) && r >= 0 && r <= 0.5 ? r : 0.1;
}
export const MARKET_COMMISSION_RATE = readRate();

// ปัดเศษลง (ผู้ขายได้ประโยชน์จากเศษ) — ผลเป็นจำนวนเต็มเสมอ
// ใช้ rate ที่ส่งมาได้ เพื่อคำนวณออเดอร์เก่าด้วยอัตราตอนซื้อ
// คิดเป็น basis point (1/10000) แบบจำนวนเต็ม — กันเลขทศนิยมเพี้ยน
// เช่น 100 * 0.29 ใน float = 28.999… ถ้า floor ตรง ๆ จะได้ 28 แทน 29
export function calcMarketFee(subtotal, rate = MARKET_COMMISSION_RATE) {
  const bps = Math.round(rate * 10000);
  return Math.floor((subtotal * bps) / 10000);
}
