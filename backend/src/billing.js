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
