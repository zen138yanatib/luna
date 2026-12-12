// Lab 16: ขอคืนสินค้า / คืนเงินบางส่วน
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { memoryDb, makeUser, grant, balance, code } from "./helpers.js";

process.env.UPLOAD_DIR = join(mkdtempSync(join(tmpdir(), "selene-ret-")), "uploads");
process.env.MARKET_COMMISSION_RATE = "0.10";
delete process.env.FREE_SHIPPING_MIN;
const db = await memoryDb();
const R = await import("../src/pg/repo.js");
const svc = await import("../src/market/service.js");
const RET = await import("../src/market/returns.js");

let k = 0;
const key = () => `ret-key-${++k}-xxxxxxxx`;
const TR = { carrier: "flash", trackingNo: "TH0000000001" };
const admin = await makeUser(db, "admin@x.com", "admin");
const seller = await makeUser(db, "seller@x.com");
const buyer = await makeUser(db, "buyer@x.com");
const stranger = await makeUser(db, "stranger@x.com");
const addr = { name: "ผู้ซื้อ", phone: "0812345678", address: "1 ถนนทดสอบ กรุงเทพฯ 10100" };
let shop, candle, incense, reading;

const ord = (id) => R.getOrder(db, id);
const shopBal = async () => (await R.get(db, "shops", shop.id)).balance;
const stock = async (id) => (await R.get(db, "products", id)).stock;
const balanced = async () => assert.ok((await svc.moneyCheck()).balanced, JSON.stringify(await svc.moneyCheck()));

// ซื้อ → ส่ง → ส่งมอบ (ยังไม่ยืนยันรับ — escrow ยังพักอยู่)
async function deliveredOrder(lines) {
  await svc.setCart(buyer, lines);
  const { order } = await svc.checkout(buyer, { shopId: shop.id, shipping: addr, idempotencyKey: key() });
  await svc.actOnOrder(seller, order.id, "accept");
  if (order.needsShipping) await svc.actOnOrder(seller, order.id, "ship", TR);
  else await svc.actOnOrder(seller, order.id, "start");
  await svc.actOnOrder(seller, order.id, "deliver");
  return { order, items: await R.all(db, "order_items", "order_id = $1", [order.id], "order by unit_price") };
}

test("เตรียมร้านและสินค้า", async () => {
  shop = await svc.applyShop(seller, { name: "ร้านคืนของ", category: "worship" });
  shop = await svc.moderateShop(admin, shop.id, "approve");
  candle = await svc.createProductFor(shop, { type: "product", title: "เทียน", category: "worship", price: 100, stock: 20, weightG: 100, status: "active" });
  incense = await svc.createProductFor(shop, { type: "product", title: "ธูป", category: "worship", price: 50, stock: 20, weightG: 100, status: "active" });
  reading = await svc.createProductFor(shop, { type: "service", title: "สวดออนไลน์", category: "ritual", price: 300, status: "active" });
  await grant(db, buyer.email, 10000);
});

test("คืนเงินบางส่วน (ไม่ต้องส่งของกลับ): คืนเฉพาะชิ้นที่เสีย, ร้านได้ส่วนที่เหลือ, ค่าคอมคิดใหม่", async () => {
  const { order, items } = await deliveredOrder([{ productId: candle.id, qty: 2 }, { productId: incense.id, qty: 2 }]);
  // ค่าสินค้า 300 + ค่าส่ง 35 (400 ก.) = 335
  assert.deepEqual([order.subtotal, order.shippingFee, order.escrow.amount], [300, 35, 335]);
  const [inc, can] = items; // เรียงตามราคา: ธูป 50, เทียน 100
  const b0 = await balance(db, buyer.email);

  assert.equal(await code(() => RET.requestReturn(buyer, order.id, { type: "refund_only", reason: "damaged", detail: "สั้น", items: [{ orderItemId: can.id, qty: 1 }] })), "detail_length");
  assert.equal(await code(() => RET.requestReturn(buyer, order.id, { type: "refund_only", reason: "damaged", detail: "เทียนหักครึ่งมาเลย", items: [{ orderItemId: can.id, qty: 3 }] })), "bad_return_items");
  assert.equal(await code(() => RET.requestReturn(stranger, order.id, { type: "refund_only", reason: "damaged", detail: "เทียนหักครึ่งมาเลย", items: [{ orderItemId: can.id, qty: 1 }] })), "order_not_found");

  const ret = await RET.requestReturn(buyer, order.id, { type: "refund_only", reason: "damaged", detail: "เทียนหักครึ่งมาเลย 1 แท่ง", items: [{ orderItemId: can.id, qty: 1 }] });
  assert.deepEqual([ret.amount, ret.shippingRefund, ret.status], [100, 0, "requested"]); // คืนไม่ครบ → ไม่คืนค่าส่ง
  assert.equal((await ord(order.id)).autoCompleteAt, null); // หยุดนับเวลาปิดออเดอร์

  // ระหว่างมีคำขอ: ยืนยันรับ / เปิดข้อพิพาท / ขอซ้ำ ไม่ได้
  assert.equal(await code(() => svc.actOnOrder(buyer, order.id, "complete")), "return_in_progress");
  assert.equal(await code(() => svc.openDispute(buyer, order.id, { reason: "damaged", detail: "ของเสียหายครับผม" })), "return_in_progress");
  assert.equal(await code(() => RET.requestReturn(buyer, order.id, { type: "refund_only", reason: "damaged", detail: "ขอซ้ำอีกรอบนะ", items: [{ orderItemId: inc.id, qty: 1 }] })), "return_exists");
  const view = await svc.getOrder(buyer, order.id);
  assert.ok(!view.actions.includes("complete") && !view.actions.includes("return"));
  assert.deepEqual((await svc.getOrder(seller, order.id)).return.actions, ["approve", "reject"]);

  // คนอื่น / ผู้ซื้อ อนุมัติแทนร้านไม่ได้
  assert.equal(await code(() => RET.actOnReturn(stranger, ret.id, "approve")), "return_not_found");
  assert.equal(await code(() => RET.actOnReturn(buyer, ret.id, "approve")), "bad_return_action");

  await RET.actOnReturn(seller, ret.id, "approve");
  const o = await ord(order.id);
  assert.equal(o.status, "completed");
  assert.equal(o.refundedAmount, 100);
  assert.equal(await balance(db, buyer.email), b0 + 100);
  // ร้านได้: (300-100) − ค่าคอม 10% ของ 200 + ค่าส่ง 35 = 215
  assert.deepEqual([o.fee, o.sellerNet], [20, 215]);
  assert.equal(await shopBal(), 215);
  assert.equal((await R.get(db, "products", candle.id)).soldCount, 1); // ขายจริง 1 จาก 2
  assert.equal((await R.get(db, "returns", ret.id)).status, "refunded");
  await balanced();
});

test("คืนสินค้าครบทุกชิ้น (ส่งของกลับ): ร้านยืนยันรับ → คืนเงินเต็ม + ค่าส่ง, คืนสต็อก, ออเดอร์ยกเลิก", async () => {
  const s0 = await stock(candle.id);
  const { order, items } = await deliveredOrder([{ productId: candle.id, qty: 2 }]);
  const bal0 = await balance(db, buyer.email);
  const shop0 = await shopBal();
  const ret = await RET.requestReturn(buyer, order.id, { type: "return_refund", reason: "wrong_item", detail: "ได้สีผิด สั่งสีแดงได้สีขาว", items: [{ orderItemId: items[0].id, qty: 2 }] });
  assert.deepEqual([ret.amount, ret.shippingRefund], [200, 35]); // คืนครบ → คืนค่าส่งด้วย

  await RET.actOnReturn(seller, ret.id, "approve");
  assert.equal((await R.get(db, "returns", ret.id)).status, "approved");
  assert.equal(await code(() => RET.actOnReturn(seller, ret.id, "received")), "bad_return_action"); // ยังไม่ส่งกลับ
  assert.equal(await code(() => RET.actOnReturn(buyer, ret.id, "ship", { carrier: "flash", trackingNo: "1" })), "bad_tracking_no");
  await RET.actOnReturn(buyer, ret.id, "ship", { carrier: "thaipost", trackingNo: "EF123456789TH" });
  const v = await svc.getOrder(seller, order.id);
  assert.equal(v.return.tracking.carrierName, "ไปรษณีย์ไทย");
  assert.deepEqual(v.return.actions, ["received"]);

  await RET.actOnReturn(seller, ret.id, "received");
  const o = await ord(order.id);
  assert.deepEqual([o.status, o.escrow.status, o.refundedAmount], ["cancelled", "refunded", 235]);
  assert.equal(await balance(db, buyer.email), bal0 + 235);
  assert.equal(await shopBal(), shop0); // ร้านไม่ได้อะไร
  assert.equal(await stock(candle.id), s0); // ของกลับเข้าสต็อก
  await balanced();
});

test("ร้านปฏิเสธ → ผู้ซื้อเปิดข้อพิพาทต่อได้ / ขอใหม่ไม่ได้ / ออเดอร์กลับมานับเวลาปิด", async () => {
  const { order, items } = await deliveredOrder([{ productId: incense.id, qty: 1 }]);
  const ret = await RET.requestReturn(buyer, order.id, { type: "refund_only", reason: "not_as_described", detail: "กลิ่นไม่ตรงตามที่ลงไว้", items: [{ orderItemId: items[0].id, qty: 1 }] });
  assert.equal(await code(() => RET.actOnReturn(seller, ret.id, "reject", { note: "" })), "reason_required");
  await RET.actOnReturn(seller, ret.id, "reject", { note: "สินค้าตรงตามรูปทุกอย่าง" });
  assert.ok((await ord(order.id)).autoCompleteAt);
  assert.equal(await code(() => RET.requestReturn(buyer, order.id, { type: "refund_only", reason: "other", detail: "ขอใหม่อีกครั้งนะครับ", items: [{ orderItemId: items[0].id, qty: 1 }] })), "return_exists");
  const d = await svc.openDispute(buyer, order.id, { reason: "not_as_described", detail: "ร้านไม่ยอมคืนเงินทั้งที่ของไม่ตรง" });
  assert.ok(d.id);
  await svc.resolveDispute(admin, d.id, "refund", "ตรวจรูปแล้วไม่ตรงจริง");
  await balanced();
});

test("ผู้ซื้อยกเลิกคำขอเอง → ขอใหม่ได้", async () => {
  const { order, items } = await deliveredOrder([{ productId: incense.id, qty: 1 }]);
  const ret = await RET.requestReturn(buyer, order.id, { type: "refund_only", reason: "other", detail: "เปลี่ยนใจไม่ขอคืนแล้ว", items: [{ orderItemId: items[0].id, qty: 1 }] });
  await RET.actOnReturn(buyer, ret.id, "cancel");
  assert.ok((await svc.getOrder(buyer, order.id)).actions.includes("return"));
  await svc.actOnOrder(buyer, order.id, "complete");
  await balanced();
});

test("ขอ → ยกเลิก วนซ้ำไม่ได้: ยกเลิกเองได้ครั้งเดียว (กันดองเงินผู้ขายไว้ใน escrow)", async () => {
  const { order, items } = await deliveredOrder([{ productId: candle.id, qty: 1 }]);
  const body = { type: "refund_only", reason: "other", detail: "ทดสอบการขอซ้ำหลายรอบ", items: [{ orderItemId: items[0].id, qty: 1 }] };
  const r1 = await RET.requestReturn(buyer, order.id, body);
  await RET.actOnReturn(buyer, r1.id, "cancel");
  const r2 = await RET.requestReturn(buyer, order.id, body);
  await RET.actOnReturn(buyer, r2.id, "cancel");
  assert.equal(await code(() => RET.requestReturn(buyer, order.id, body)), "return_exists");
  assert.ok((await ord(order.id)).autoCompleteAt, "ออเดอร์กลับมานับเวลาปิดเอง");
  await svc.actOnOrder(buyer, order.id, "complete");
  await balanced();
});

test("บริการ: ส่งของกลับไม่ได้ ขอได้แค่คืนเงิน", async () => {
  const { order, items } = await deliveredOrder([{ productId: reading.id, qty: 1 }]);
  assert.equal(await code(() => RET.requestReturn(buyer, order.id, { type: "return_refund", reason: "other", detail: "หมอดูไม่เข้าตามนัดเลย", items: [{ orderItemId: items[0].id, qty: 1 }] })), "return_refund_needs_goods");
  const ret = await RET.requestReturn(buyer, order.id, { type: "refund_only", reason: "other", detail: "หมอดูไม่เข้าตามนัดเลย", items: [{ orderItemId: items[0].id, qty: 1 }] });
  await RET.actOnReturn(seller, ret.id, "approve");
  assert.equal((await ord(order.id)).status, "cancelled"); // คืนครบ (บริการไม่มีค่าส่ง)
  await balanced();
});

test("อัตโนมัติ: ร้านไม่ตอบ 3 วัน → อนุมัติ / ไม่ส่งกลับ 7 วัน → ยกเลิก / ร้านไม่ยืนยันรับ 7 วัน → คืนเงิน", async () => {
  const day = 24 * 3600 * 1000;
  const a = await deliveredOrder([{ productId: candle.id, qty: 1 }]);
  const ra = await RET.requestReturn(buyer, a.order.id, { type: "refund_only", reason: "damaged", detail: "แตกตอนขนส่งมาถึง", items: [{ orderItemId: a.items[0].id, qty: 1 }] });
  const b = await deliveredOrder([{ productId: incense.id, qty: 1 }]);
  const rb = await RET.requestReturn(buyer, b.order.id, { type: "return_refund", reason: "wrong_item", detail: "ได้ของผิดชิ้นมาครับ", items: [{ orderItemId: b.items[0].id, qty: 1 }] });
  const c = await deliveredOrder([{ productId: incense.id, qty: 1 }]);
  const rc = await RET.requestReturn(buyer, c.order.id, { type: "return_refund", reason: "damaged", detail: "กล่องบุบ ธูปหักหมด", items: [{ orderItemId: c.items[0].id, qty: 1 }] });
  await RET.actOnReturn(seller, rc.id, "approve");
  await RET.actOnReturn(buyer, rc.id, "ship", TR);

  assert.equal(await RET.sweepReturns(Date.now()), 0);
  assert.equal(await RET.sweepReturns(Date.now() + 3 * day + 1000), 2); // ra อนุมัติ+คืนเงิน, rb อนุมัติรอส่งกลับ
  assert.equal((await R.get(db, "returns", ra.id)).status, "refunded");
  assert.equal((await R.get(db, "returns", rb.id)).status, "approved");

  assert.equal(await RET.sweepReturns(Date.now() + 11 * day), 2); // rb ไม่ส่งกลับ → ยกเลิก, rc ร้านไม่ยืนยัน → คืนเงิน
  assert.equal((await R.get(db, "returns", rb.id)).status, "cancelled");
  assert.ok((await ord(b.order.id)).autoCompleteAt); // ออเดอร์ b กลับมานับเวลาปิดเอง
  assert.equal((await R.get(db, "returns", rc.id)).status, "refunded");
  assert.equal((await ord(c.order.id)).status, "cancelled");
  await balanced();
});

test("ยอดรวมทั้งระบบยังตรงหลังทุกกรณี", async () => {
  const tx = await import("../src/adminTx.js");
  const check = await tx.walletCheck();
  assert.equal(check.ok, true, JSON.stringify(check.mismatches));
  await balanced();
});
