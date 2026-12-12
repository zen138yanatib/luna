// =====================================================================
// market/models.js — โครงข้อมูลของ Marketplace (แหล่งความจริงแหล่งเดียว)
// ---------------------------------------------------------------------
// ไฟล์นี้ "ไม่แตะฐานข้อมูล" — มีแค่ค่าคงที่, ตัวตรวจ input และฟังก์ชันสร้างแถว
// ทำให้เทสต์ได้โดยไม่ต้องมีไฟล์ db.json (ดู test/market-models.test.js)
//
// ความสัมพันธ์:
//   users(email) 1──1 shops ──< products
//   users(email) 1──< orders >── shops        orders 1──< orderItems
//   orderItems 1──1 reviews   orders 1──1 disputes       shops 1──< payouts   (รีวิว: ดู reviews.js)
//
// หลักการเรื่องเงิน:
//   • ทุกจำนวนเป็น "โทเคน" จำนวนเต็ม ห้ามมีทศนิยม (1 โทเคน = 1 บาท ตาม billing.js)
//   • orderItems เก็บ "ราคา ณ ตอนซื้อ" (snapshot) — ผู้ขายแก้ราคาทีหลังไม่กระทบออเดอร์เก่า
//   • เงินของผู้ซื้อถูกพักใน escrow ของออเดอร์ จนกว่าออเดอร์จะจบ
// =====================================================================

import { randomBytes } from "node:crypto";

// ---------------------------------------------------------------------
// ค่าคงที่ / enum
// ---------------------------------------------------------------------

// หมวดหมู่ — key ใช้ในข้อมูล, label ใช้แสดงผล (frontend ดึงจาก /api/market/meta)
export const CATEGORIES = [
  { key: "reading", label: "ดูดวงตัวต่อตัว" },
  { key: "amulet", label: "พระเครื่อง / เครื่องราง" },
  { key: "worship", label: "ของไหว้ / ชุดบูชา" },
  { key: "crystal", label: "หินมงคล / คริสตัล" },
  { key: "tarot_deck", label: "ไพ่ทาโรต์ / อุปกรณ์ดูดวง" },
  { key: "ritual", label: "พิธีกรรม / แก้ชง / สะเดาะเคราะห์" },
  { key: "other", label: "อื่น ๆ" },
];
export const CATEGORY_KEYS = CATEGORIES.map((c) => c.key);

export const SHOP_STATUS = Object.freeze({
  PENDING: "pending", // ยื่นสมัคร รอแอดมิน
  APPROVED: "approved", // เปิดขายได้
  REJECTED: "rejected", // ไม่ผ่าน (แก้แล้วยื่นใหม่ได้)
  SUSPENDED: "suspended", // ถูกระงับ — สินค้าไม่แสดง รับออเดอร์ใหม่ไม่ได้
});

export const PRODUCT_TYPE = Object.freeze({
  PRODUCT: "product", // ของจริง ต้องจัดส่ง
  SERVICE: "service", // บริการ เช่น ดูดวงออนไลน์ ไม่ต้องมีที่อยู่
});

export const PRODUCT_STATUS = Object.freeze({
  DRAFT: "draft", // ผู้ขายยังไม่เผยแพร่
  ACTIVE: "active", // แสดงในแคตตาล็อก
  HIDDEN: "hidden", // ผู้ขายซ่อนเอง
  REMOVED: "removed", // แอดมินถอด (ผู้ขายเปิดเองไม่ได้)
});

export const ORDER_STATUS = Object.freeze({
  PAID: "paid", // จ่ายแล้ว เงินอยู่ใน escrow รอผู้ขายรับ
  ACCEPTED: "accepted", // ผู้ขายรับออเดอร์
  SHIPPED: "shipped", // ส่งของแล้ว (product)
  IN_SERVICE: "in_service", // กำลังให้บริการ (service)
  DELIVERED: "delivered", // ผู้ขายแจ้งว่าส่งมอบแล้ว รอผู้ซื้อยืนยัน
  COMPLETED: "completed", // จบ — ปล่อย escrow ให้ผู้ขาย
  CANCELLED: "cancelled", // ยกเลิก — คืนเงินผู้ซื้อ
  DISPUTED: "disputed", // มีข้อพิพาท — escrow ถูกแช่แข็ง
});

// เส้นทางที่อนุญาต (Lab 7 จะบังคับใช้ผ่าน canTransition)
// ออเดอร์ที่จบแล้ว (completed / cancelled) เปลี่ยนต่อไม่ได้
const S = ORDER_STATUS;
export const ORDER_TRANSITIONS = Object.freeze({
  [S.PAID]: [S.ACCEPTED, S.CANCELLED],
  [S.ACCEPTED]: [S.SHIPPED, S.IN_SERVICE, S.CANCELLED, S.DISPUTED],
  [S.SHIPPED]: [S.DELIVERED, S.DISPUTED],
  [S.IN_SERVICE]: [S.DELIVERED, S.DISPUTED],
  [S.DELIVERED]: [S.COMPLETED, S.DISPUTED],
  [S.DISPUTED]: [S.COMPLETED, S.CANCELLED], // แอดมินตัดสิน: ปล่อยเงิน หรือ คืนเงิน
  [S.COMPLETED]: [],
  [S.CANCELLED]: [],
});
export const FINAL_ORDER_STATUSES = [S.COMPLETED, S.CANCELLED];

export function canTransition(from, to) {
  return (ORDER_TRANSITIONS[from] || []).includes(to);
}

export const ESCROW_STATUS = Object.freeze({
  HELD: "held", // พักเงินไว้
  FROZEN: "frozen", // ติดข้อพิพาท
  RELEASED: "released", // โอนให้ผู้ขายแล้ว (หักค่าคอมแล้ว)
  REFUNDED: "refunded", // คืนผู้ซื้อแล้ว
});

export const DISPUTE_STATUS = Object.freeze({
  OPEN: "open",
  REFUNDED: "resolved_refund", // ตัดสินให้ผู้ซื้อ
  RELEASED: "resolved_release", // ตัดสินให้ผู้ขาย
});

export const PAYOUT_STATUS = Object.freeze({
  REQUESTED: "requested",
  PAID: "paid",
  REJECTED: "rejected",
});

// ชนิดรายการใน ledger ที่ marketplace เพิ่มเข้ามา (ต่อจาก topup / spend / grant เดิม)
export const LEDGER_TYPE = Object.freeze({
  HOLD: "market_hold", // ผู้ซื้อจ่าย → เงินเข้า escrow
  RELEASE: "market_release", // escrow → ผู้ขาย (ยอดหลังหักค่าคอม)
  FEE: "market_fee", // ค่าคอมเข้าแพลตฟอร์ม
  REFUND: "market_refund", // escrow → คืนผู้ซื้อ
  PAYOUT: "market_payout", // ผู้ขายถอนออกจากระบบ
});

// ขีดจำกัด — รวมไว้ที่เดียว ให้ frontend ใช้ตรวจล่วงหน้าได้ด้วย
export const LIMITS = Object.freeze({
  shopName: [2, 60],
  shopDescription: [0, 1000],
  productTitle: [2, 120],
  productDescription: [0, 5000],
  price: [1, 1_000_000],
  stock: [0, 100_000],
  images: 8,
  qtyPerItem: [1, 99],
  reviewComment: [0, 1000],
  disputeDetail: [10, 2000],
  payout: [100, 1_000_000],
  variants: 20,
  variantName: [1, 40],
  weightG: [1, 50000],
});

// ---------------------------------------------------------------------
// ตัวช่วยทั่วไป
// ---------------------------------------------------------------------

export const nowISO = () => new Date().toISOString();

// id มี prefix บอกชนิด อ่าน log แล้วรู้ทันทีว่าเป็นอะไร เช่น shp_1a2b3c4d5e6f7a8b
export function newId(prefix) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

// ตัดช่องว่างหัวท้าย + ยุบช่องว่างซ้อน + ตัดอักขระควบคุม (ยกเว้นขึ้นบรรทัดใหม่ถ้า multiline)
export function cleanText(v, { multiline = false } = {}) {
  if (typeof v !== "string") return "";
  // whitespace (tab / ขึ้นบรรทัด) → ช่องว่างก่อน ไม่อย่างนั้นคำจะติดกัน ("a\tb" → "ab")
  let s = v
    .replace(/\r\n?/g, "\n")
    .replace(multiline ? /\t/g : /[\t\n]/g, " ")
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "");
  s = multiline
    ? s.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n")
    : s.replace(/\s+/g, " ");
  return s.trim();
}

// slug สำหรับ URL ร้าน — รองรับตัวอักษรไทย, ถ้าเหลือว่างใช้ค่าสุ่ม
// exists(slug) → boolean ใช้กันชื่อซ้ำ (ส่งมาจากชั้นที่เข้าถึง DB)
export function makeSlug(name, exists = () => false) {
  const base =
    cleanText(name)
      .toLowerCase()
      .replace(/[^a-z0-9฀-๿]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || `shop-${randomBytes(3).toString("hex")}`;
  let slug = base;
  for (let n = 2; exists(slug); n++) slug = `${base}-${n}`;
  return slug;
}

const isInt = (v) => Number.isInteger(v);
const inRange = (v, [min, max]) => v >= min && v <= max;

// ---------------------------------------------------------------------
// ตัวตรวจ input — คืน { error } หรือ { value } (value = ข้อมูลที่ทำความสะอาดแล้ว)
// partial=true ใช้ตอนแก้ไข: ตรวจเฉพาะฟิลด์ที่ส่งมา
// ---------------------------------------------------------------------

export function validateShopInput(input, { partial = false } = {}) {
  if (!input || typeof input !== "object") return { error: "bad_input" };
  const out = {};

  if (!partial || "name" in input) {
    const name = cleanText(input.name);
    if (!name) return { error: "shop_name_required" };
    if (!inRange(name.length, LIMITS.shopName)) return { error: "shop_name_length" };
    out.name = name;
  }
  if (!partial || "description" in input) {
    const d = cleanText(input.description ?? "", { multiline: true });
    if (!inRange(d.length, LIMITS.shopDescription)) return { error: "shop_description_length" };
    out.description = d;
  }
  if (!partial || "category" in input) {
    if (!CATEGORY_KEYS.includes(input.category)) return { error: "bad_category" };
    out.category = input.category;
  }
  return { value: out };
}

export function validateProductInput(input, { partial = false } = {}) {
  if (!input || typeof input !== "object") return { error: "bad_input" };
  const out = {};

  if (!partial || "type" in input) {
    if (!Object.values(PRODUCT_TYPE).includes(input.type)) return { error: "bad_product_type" };
    out.type = input.type;
  }
  if (!partial || "title" in input) {
    const t = cleanText(input.title);
    if (!t) return { error: "title_required" };
    if (!inRange(t.length, LIMITS.productTitle)) return { error: "title_length" };
    out.title = t;
  }
  if (!partial || "description" in input) {
    const d = cleanText(input.description ?? "", { multiline: true });
    if (!inRange(d.length, LIMITS.productDescription)) return { error: "description_length" };
    out.description = d;
  }
  if (!partial || "category" in input) {
    if (!CATEGORY_KEYS.includes(input.category)) return { error: "bad_category" };
    out.category = input.category;
  }
  if (!partial || "price" in input) {
    // ไม่รับ "100" (string) หรือ 99.5 — ราคาต้องเป็นจำนวนเต็มโทเคนเท่านั้น
    if (!isInt(input.price) || !inRange(input.price, LIMITS.price)) return { error: "bad_price" };
    out.price = input.price;
  }
  if (!partial || "stock" in input) {
    // null = ไม่จำกัด (เหมาะกับบริการ) / ตัวเลข = จำนวนคงเหลือ
    const st = input.stock ?? null;
    if (st !== null && (!isInt(st) || !inRange(st, LIMITS.stock))) return { error: "bad_stock" };
    out.stock = st;
  }
  if ("images" in input) {
    const imgs = input.images;
    if (!Array.isArray(imgs) || imgs.length > LIMITS.images) return { error: "bad_images" };
    // Lab 3 จะเก็บเฉพาะ path ที่ระบบอัปโหลดให้เอง — ตอนนี้รับแค่ชื่อไฟล์ใน /uploads/
    // ชื่อไฟล์ห้ามขึ้นต้นด้วยจุด (กัน "..", ".env") และห้ามมี "/" ซ้อน
    if (!imgs.every((p) => typeof p === "string" && /^\/uploads\/[\w-][\w.-]*$/.test(p)))
      return { error: "bad_images" };
    out.images = imgs;
  } else if (!partial) {
    out.images = [];
  }
  if ("status" in input) {
    // ผู้ขายตั้งได้แค่ draft / active / hidden — removed เป็นของแอดมิน
    const allowed = [PRODUCT_STATUS.DRAFT, PRODUCT_STATUS.ACTIVE, PRODUCT_STATUS.HIDDEN];
    if (!allowed.includes(input.status)) return { error: "bad_product_status" };
    out.status = input.status;
  }
  if ("weightG" in input) {
    // น้ำหนักต่อชิ้น (กรัม) ใช้คิดค่าส่ง — null = ใช้ค่าเริ่มต้นของระบบ
    const w = input.weightG ?? null;
    if (w !== null && (!isInt(w) || !inRange(w, LIMITS.weightG))) return { error: "bad_weight" };
    out.weightG = w;
  }
  if ("variants" in input && input.variants !== undefined) {
    const v = validateVariantsInput(input.variants);
    if (v.error) return v;
    out.variants = v.value;
  }
  return { value: out };
}

// ---------------------------------------------------------------------
// ตัวเลือกสินค้า (Lab 14) — [{ id?, name, price, stock }] สูงสุด 20 แบบ
// id มี = แก้ของเดิม / ไม่มี = เพิ่มใหม่ · ชื่อห้ามซ้ำ (ไม่สนตัวพิมพ์)
// ส่ง [] = เลิกใช้ตัวเลือก (กลับไปใช้ราคา/สต็อกของสินค้าเอง)
// ---------------------------------------------------------------------
export function validateVariantsInput(list) {
  if (!Array.isArray(list) || list.length > LIMITS.variants) return { error: "bad_variants" };
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") return { error: "bad_variants" };
    const name = cleanText(raw.name);
    if (!inRange(name.length, LIMITS.variantName)) return { error: "variant_name_length" };
    if (seen.has(name.toLowerCase())) return { error: "variant_name_duplicate" };
    seen.add(name.toLowerCase());
    if (!isInt(raw.price) || !inRange(raw.price, LIMITS.price)) return { error: "bad_variant_price" };
    const stock = raw.stock ?? null;
    if (stock !== null && (!isInt(stock) || !inRange(stock, LIMITS.stock))) return { error: "bad_variant_stock" };
    if (raw.id !== undefined && (typeof raw.id !== "string" || !/^var_[0-9a-f]{16}$/.test(raw.id))) return { error: "bad_variants" };
    const weightG = raw.weightG ?? null;
    if (weightG !== null && (!isInt(weightG) || !inRange(weightG, LIMITS.weightG))) return { error: "bad_weight" };
    out.push({ ...(raw.id ? { id: raw.id } : {}), name, price: raw.price, stock, weightG });
  }
  return { value: out };
}

// ---------------------------------------------------------------------
// ฟังก์ชันสร้างแถว — ใส่ค่าเริ่มต้นครบทุกฟิลด์ (โครงข้อมูลอยู่ที่นี่ที่เดียว)
// รับ input ที่ผ่าน validate…Input มาแล้ว
// ---------------------------------------------------------------------

export function createShop({ ownerEmail, name, description = "", category, slug }) {
  const t = nowISO();
  return {
    id: newId("shp"),
    ownerEmail,
    name,
    slug,
    description,
    category,
    status: SHOP_STATUS.PENDING,
    statusReason: "", // เหตุผลตอน reject / suspend
    balance: 0, // รายได้ที่ถอนได้ (หลังหักค่าคอม) — เพิ่มเมื่อ escrow ถูกปล่อย
    payoutInfo: null, // { bankName, accountName, accountNo } — เจ้าของ/แอดมินเท่านั้น
    ratingAvg: 0,
    ratingCount: 0,
    createdAt: t,
    updatedAt: t,
    approvedAt: null,
  };
}

export function createProduct({ shopId, type, title, description = "", category, price, stock = null, images = [], status, weightG = null }) {
  const t = nowISO();
  return {
    id: newId("prd"),
    shopId,
    type,
    title,
    description,
    category,
    price,
    stock,
    images,
    status: status || PRODUCT_STATUS.DRAFT,
    hasVariants: false,
    weightG,
    soldCount: 0,
    ratingAvg: 0,
    ratingCount: 0,
    createdAt: t,
    updatedAt: t,
  };
}

// items: [{ product, qty, variant? }] — product/variant คือแถวจาก DB (ใช้ทำ snapshot)
// คืน { order, items } ให้ชั้น service บันทึกพร้อมกัน
// shippingFee: ค่าส่ง (ผู้ซื้อจ่าย พักใน escrow แล้วให้ร้านเต็มจำนวน — ไม่หักค่าคอม)
export function createOrder({
  buyerEmail,
  shopId,
  items,
  commissionRate,
  calcFee,
  shipping = null,
  shippingMethod = null,
  shippingFee = 0,
  note = "",
  idempotencyKey = null,
  defaultWeightG = 0,
}) {
  const t = nowISO();
  const id = newId("ord");
  const rows = items.map(({ product, qty, variant = null }) => {
    const unitPrice = variant ? variant.price : product.price; // snapshot ราคา ณ ตอนซื้อ
    return {
      id: newId("itm"),
      orderId: id,
      productId: product.id,
      variantId: variant?.id ?? null,
      variantName: variant?.name ?? null, // snapshot ชื่อตัวเลือก (ลบตัวเลือกทีหลังก็ยังเห็น)
      type: product.type,
      title: product.title, // snapshot
      unitPrice,
      qty,
      lineTotal: unitPrice * qty,
      weightG: variant?.weightG ?? product.weightG ?? defaultWeightG,
    };
  });
  const subtotal = rows.reduce((sum, r) => sum + r.lineTotal, 0);
  const fee = calcFee(subtotal);
  const order = {
    id,
    buyerEmail,
    shopId,
    status: ORDER_STATUS.PAID,
    subtotal, // ค่าสินค้า (ผู้ซื้อจ่าย subtotal + shippingFee)
    commissionRate, // snapshot อัตราค่าคอม ณ ตอนซื้อ
    fee, // ค่าคอมแพลตฟอร์ม
    shippingFee, // ค่าส่ง (ให้ร้านเต็มจำนวน)
    shippingMethod,
    sellerNet: subtotal - fee + shippingFee, // ผู้ขายได้เมื่อจบ
    escrow: { status: ESCROW_STATUS.HELD, amount: subtotal + shippingFee },
    needsShipping: rows.some((r) => r.type === PRODUCT_TYPE.PRODUCT),
    shipping, // { name, phone, address } — เฉพาะออเดอร์ที่มีของจริง
    note,
    idempotencyKey,
    history: [{ status: ORDER_STATUS.PAID, at: t, by: buyerEmail }],
    createdAt: t,
    updatedAt: t,
  };
  return { order, items: rows };
}

export function createReview({ order, rating, comment = "" }) {
  return {
    id: newId("rev"),
    orderId: order.id,
    shopId: order.shopId,
    buyerEmail: order.buyerEmail,
    rating, // 1–5
    comment,
    createdAt: nowISO(),
  };
}

export function createDispute({ order, openedBy, reason, detail }) {
  const t = nowISO();
  return {
    id: newId("dsp"),
    orderId: order.id,
    shopId: order.shopId,
    openedBy,
    reason,
    detail,
    status: DISPUTE_STATUS.OPEN,
    resolution: "",
    resolvedBy: null,
    createdAt: t,
    updatedAt: t,
    resolvedAt: null,
  };
}

export function createPayout({ shopId, amount, requestedBy }) {
  const t = nowISO();
  return {
    id: newId("pay"),
    shopId,
    amount,
    status: PAYOUT_STATUS.REQUESTED,
    requestedBy,
    note: "",
    processedBy: null,
    createdAt: t,
    updatedAt: t,
    processedAt: null,
  };
}

// ---------------------------------------------------------------------
// มุมมองสาธารณะ — ตัดข้อมูลที่คนนอกไม่ควรเห็นก่อนส่งให้ client
// ---------------------------------------------------------------------

export function publicShop(shop, { owner = false } = {}) {
  if (!shop) return null;
  const base = {
    id: shop.id,
    name: shop.name,
    slug: shop.slug,
    description: shop.description,
    category: shop.category,
    status: shop.status,
    ratingAvg: shop.ratingAvg,
    ratingCount: shop.ratingCount,
    createdAt: shop.createdAt,
  };
  // เจ้าของร้านเห็นยอดเงินและเหตุผลการปฏิเสธ คนอื่นไม่เห็น (อีเมลเจ้าของก็ไม่เปิดเผย)
  return owner
    ? { ...base, balance: shop.balance, payoutInfo: shop.payoutInfo || null, statusReason: shop.statusReason, approvedAt: shop.approvedAt }
    : base;
}

export function publicProduct(p) {
  if (!p) return null;
  const { id, shopId, type, title, description, category, price, stock, images, status, soldCount, ratingAvg, ratingCount, createdAt } = p;
  // hasVariants: ราคา = ราคาเริ่มต้น (ต่ำสุดของตัวเลือก), สต็อก = รวมทุกตัวเลือก
  return { id, shopId, type, title, description, category, price, stock, images, status, soldCount, ratingAvg, ratingCount, createdAt, hasVariants: !!p.hasVariants };
}

// ---------------------------------------------------------------------
// ตัวตรวจ input เพิ่มเติม (Lab 2, 6, 8, 9)
// ---------------------------------------------------------------------

// ที่อยู่จัดส่ง — ต้องมีเฉพาะออเดอร์ที่มีของจริง
export function validateShipping(input) {
  if (!input || typeof input !== "object") return { error: "shipping_required" };
  const name = cleanText(input.name);
  const phone = cleanText(input.phone).replace(/[\s-]/g, "");
  const address = cleanText(input.address, { multiline: true });
  if (name.length < 2 || name.length > 80) return { error: "shipping_name" };
  if (!/^\+?[0-9]{9,15}$/.test(phone)) return { error: "shipping_phone" };
  if (address.length < 10 || address.length > 300) return { error: "shipping_address" };
  return { value: { name, phone, address } };
}

// บัญชีรับเงินของร้าน (ใช้ตอนแอดมินโอนเงินถอน) — เห็นเฉพาะเจ้าของร้านและแอดมิน
export function validatePayoutInfo(input) {
  if (!input || typeof input !== "object") return { error: "bad_payout_info" };
  const bankName = cleanText(input.bankName);
  const accountName = cleanText(input.accountName);
  const accountNo = cleanText(input.accountNo).replace(/[\s-]/g, "");
  if (bankName.length < 2 || bankName.length > 60) return { error: "payout_bank" };
  if (accountName.length < 2 || accountName.length > 80) return { error: "payout_account_name" };
  if (!/^[0-9]{10,15}$/.test(accountNo)) return { error: "payout_account_no" };
  return { value: { bankName, accountName, accountNo } };
}

export function validateReviewInput(input) {
  const rating = input?.rating;
  if (!isInt(rating) || rating < 1 || rating > 5) return { error: "bad_rating" };
  const comment = cleanText(input.comment ?? "", { multiline: true });
  if (!inRange(comment.length, LIMITS.reviewComment)) return { error: "comment_length" };
  return { value: { rating, comment } };
}

export const DISPUTE_REASONS = ["not_received", "not_as_described", "damaged", "service_not_provided", "other"];
export function validateDisputeInput(input) {
  if (!DISPUTE_REASONS.includes(input?.reason)) return { error: "bad_reason" };
  const detail = cleanText(input.detail ?? "", { multiline: true });
  if (!inRange(detail.length, LIMITS.disputeDetail)) return { error: "detail_length" };
  return { value: { reason: input.reason, detail } };
}

export const REPORT_REASONS = ["prohibited", "scam", "misleading", "offensive", "other"];
export const REPORT_STATUS = Object.freeze({ OPEN: "open", DISMISSED: "dismissed", ACTIONED: "actioned" });
export function validateReportInput(input) {
  if (!REPORT_REASONS.includes(input?.reason)) return { error: "bad_reason" };
  const detail = cleanText(input.detail ?? "", { multiline: true });
  if (detail.length > 1000) return { error: "detail_length" };
  return { value: { reason: input.reason, detail } };
}

export function createReport({ productId, shopId, reporterEmail, reason, detail }) {
  const t = nowISO();
  return {
    id: newId("rpt"),
    productId,
    shopId,
    reporterEmail,
    reason,
    detail,
    status: REPORT_STATUS.OPEN,
    resolvedBy: null,
    note: "",
    createdAt: t,
    updatedAt: t,
  };
}
