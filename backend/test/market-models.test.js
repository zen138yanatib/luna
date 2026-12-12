// เทสต์โครงข้อมูล marketplace (ฟังก์ชันล้วน ไม่แตะไฟล์ db) — รัน: npm test
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  validateShopInput,
  validateProductInput,
  createShop,
  createProduct,
  createOrder,
  canTransition,
  makeSlug,
  cleanText,
  publicShop,
  ORDER_STATUS as S,
  ORDER_TRANSITIONS,
  SHOP_STATUS,
  PRODUCT_STATUS,
  ESCROW_STATUS,
} from "../src/market/models.js";
import { calcMarketFee } from "../src/billing.js";

const goodProduct = { type: "product", title: "ชุดไหว้ขอพร", category: "worship", price: 199, stock: 5 };

test("shop: รับข้อมูลถูกต้อง และทำความสะอาดข้อความ", () => {
  const r = validateShopInput({ name: "  ร้าน   ดวงดี  ", category: "amulet" });
  assert.equal(r.error, undefined);
  assert.equal(r.value.name, "ร้าน ดวงดี");
  assert.equal(r.value.description, "");
});

test("shop: ปฏิเสธชื่อสั้น/ยาว และหมวดที่ไม่มี", () => {
  assert.equal(validateShopInput({ name: "a", category: "amulet" }).error, "shop_name_length");
  assert.equal(validateShopInput({ name: "x".repeat(61), category: "amulet" }).error, "shop_name_length");
  assert.equal(validateShopInput({ name: "ร้านดี", category: "drugs" }).error, "bad_category");
  assert.equal(validateShopInput(null).error, "bad_input");
});

test("shop: partial ตรวจเฉพาะฟิลด์ที่ส่งมา", () => {
  const r = validateShopInput({ description: "ใหม่" }, { partial: true });
  assert.deepEqual(r.value, { description: "ใหม่" });
});

test("product: ราคาต้องเป็นจำนวนเต็มบวกเท่านั้น", () => {
  for (const price of [0, -5, 9.5, "100", NaN, Infinity, 2_000_000]) {
    assert.equal(validateProductInput({ ...goodProduct, price }).error, "bad_price", `price=${price}`);
  }
  assert.equal(validateProductInput(goodProduct).value.price, 199);
});

test("product: stock เป็น null (ไม่จำกัด) หรือจำนวนเต็ม ≥ 0", () => {
  assert.equal(validateProductInput({ ...goodProduct, stock: null }).value.stock, null);
  assert.equal(validateProductInput({ ...goodProduct, stock: undefined }).value.stock, null);
  assert.equal(validateProductInput({ ...goodProduct, stock: 0 }).value.stock, 0);
  assert.equal(validateProductInput({ ...goodProduct, stock: -1 }).error, "bad_stock");
  assert.equal(validateProductInput({ ...goodProduct, stock: 1.5 }).error, "bad_stock");
});

test("product: ผู้ขายตั้งสถานะ removed เองไม่ได้", () => {
  assert.equal(validateProductInput({ ...goodProduct, status: "removed" }).error, "bad_product_status");
  assert.equal(validateProductInput({ ...goodProduct, status: "active" }).value.status, "active");
});

test("product: รูปต้องเป็น path ใน /uploads/ เท่านั้น (กัน URL ภายนอก / path traversal)", () => {
  assert.equal(validateProductInput({ ...goodProduct, images: ["/uploads/a1.webp"] }).error, undefined);
  for (const bad of ["https://evil.example/x.png", "/uploads/../db.json", "/uploads/..", "/uploads/.env", "javascript:alert(1)"]) {
    assert.equal(validateProductInput({ ...goodProduct, images: [bad] }).error, "bad_images", bad);
  }
  assert.equal(validateProductInput({ ...goodProduct, images: Array(9).fill("/uploads/a.png") }).error, "bad_images");
});

test("createShop / createProduct: มีค่าเริ่มต้นครบ และ id มี prefix", () => {
  const shop = createShop({ ownerEmail: "a@x.com", name: "ร้าน", category: "amulet", slug: "ร้าน" });
  assert.match(shop.id, /^shp_[0-9a-f]{16}$/);
  assert.equal(shop.status, SHOP_STATUS.PENDING);
  assert.equal(shop.balance, 0);

  const p = createProduct({ shopId: shop.id, ...validateProductInput(goodProduct).value });
  assert.match(p.id, /^prd_/);
  assert.equal(p.status, PRODUCT_STATUS.DRAFT);
  assert.equal(p.soldCount, 0);
});

test("createOrder: snapshot ราคา + คิดยอด/ค่าคอมถูก + พักเงินใน escrow", () => {
  const prodA = { id: "prd_a", type: "product", title: "เทียน", price: 120 };
  const prodB = { id: "prd_b", type: "service", title: "ดูดวง", price: 300 };
  const { order, items } = createOrder({
    buyerEmail: "b@x.com",
    shopId: "shp_1",
    items: [{ product: prodA, qty: 2 }, { product: prodB, qty: 1 }],
    commissionRate: 0.1,
    calcFee: (s) => calcMarketFee(s, 0.1),
  });
  assert.equal(order.subtotal, 540);
  assert.equal(order.fee, 54);
  assert.equal(order.sellerNet, 486);
  assert.equal(order.fee + order.sellerNet, order.subtotal);
  assert.deepEqual(order.escrow, { status: ESCROW_STATUS.HELD, amount: 540 });
  assert.equal(order.needsShipping, true);
  assert.equal(order.status, S.PAID);
  assert.ok(items.every((i) => i.orderId === order.id));

  // แก้ราคาสินค้าทีหลัง ไม่กระทบรายการในออเดอร์
  prodA.price = 999;
  assert.equal(items[0].unitPrice, 120);
});

test("calcMarketFee: เป็นจำนวนเต็มเสมอ และไม่เพี้ยนจาก float", () => {
  assert.equal(calcMarketFee(100, 0.29), 29); // 100*0.29 ใน float = 28.999…
  assert.equal(calcMarketFee(100, 0.07), 7);
  assert.equal(calcMarketFee(9, 0.1), 0); // ปัดลง
  assert.equal(calcMarketFee(0, 0.1), 0);
  for (let s = 1; s < 2000; s += 37) assert.ok(Number.isInteger(calcMarketFee(s, 0.123)));
});

test("state machine: เส้นทางหลักผ่าน, ย้อนกลับ/ข้ามขั้นไม่ได้", () => {
  assert.ok(canTransition(S.PAID, S.ACCEPTED));
  assert.ok(canTransition(S.ACCEPTED, S.SHIPPED));
  assert.ok(canTransition(S.DELIVERED, S.COMPLETED));
  assert.ok(canTransition(S.DISPUTED, S.CANCELLED));
  assert.ok(!canTransition(S.PAID, S.COMPLETED)); // ข้ามขั้น
  assert.ok(!canTransition(S.SHIPPED, S.CANCELLED)); // ส่งของแล้วยกเลิกเองไม่ได้ ต้องเปิดข้อพิพาท
  assert.ok(!canTransition(S.COMPLETED, S.DISPUTED)); // จบแล้วจบเลย
  assert.ok(!canTransition("nope", S.PAID));
});

test("state machine: ทุกสถานะมีในตาราง และปลายทางเป็นสถานะที่รู้จัก", () => {
  const all = Object.values(S);
  assert.deepEqual(Object.keys(ORDER_TRANSITIONS).sort(), [...all].sort());
  for (const tos of Object.values(ORDER_TRANSITIONS)) for (const t of tos) assert.ok(all.includes(t));
});

test("makeSlug: รองรับภาษาไทย และกันชื่อซ้ำ", () => {
  assert.equal(makeSlug("Lucky Shop!!"), "lucky-shop");
  assert.equal(makeSlug("ร้าน ดวงดี"), "ร้าน-ดวงดี");
  const taken = new Set(["lucky-shop", "lucky-shop-2"]);
  assert.equal(makeSlug("Lucky Shop", (s) => taken.has(s)), "lucky-shop-3");
  assert.match(makeSlug("!!!"), /^shop-[0-9a-f]{6}$/);
});

test("cleanText: ตัดอักขระควบคุม, multiline เก็บการขึ้นบรรทัด", () => {
  assert.equal(cleanText("a\u0000b\tc"), "ab c");
  assert.equal(cleanText("หนึ่ง\r\nสอง"), "หนึ่ง สอง");
  assert.equal(cleanText("บรรทัด1\n\n\n\nบรรทัด2", { multiline: true }), "บรรทัด1\n\nบรรทัด2");
  assert.equal(cleanText(123), "");
});

test("publicShop: คนนอกไม่เห็นยอดเงิน/อีเมลเจ้าของ", () => {
  const shop = createShop({ ownerEmail: "a@x.com", name: "ร้าน", category: "amulet", slug: "s" });
  const pub = publicShop(shop);
  assert.equal(pub.balance, undefined);
  assert.equal(pub.ownerEmail, undefined);
  assert.equal(publicShop(shop, { owner: true }).balance, 0);
  assert.equal(publicShop(null), null);
});
