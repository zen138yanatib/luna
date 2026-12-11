// แอดมินจัดการออเดอร์โดยตรง: ยกเลิก + คืนเงินเต็ม/บางส่วน · ปล่อยเงินให้ร้าน · ตัดสินคำขอคืน · บันทึกภายใน
// ทุกการกระทำ: ต้องมีเหตุผล · ห้ามทำกับของตัวเอง · กดซ้ำไม่ทำซ้ำ · audit · ตรวจยอดต้องเป็นศูนย์ทุกครั้ง
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { memoryDb, makeUser, grant, balance, code } from "./helpers.js";

process.env.UPLOAD_DIR = join(mkdtempSync(join(tmpdir(), "selene-aord-")), "uploads");
process.env.MARKET_COMMISSION_RATE = "0.10";
delete process.env.FREE_SHIPPING_MIN;
const db = await memoryDb();
const R = await import("../src/pg/repo.js");
const svc = await import("../src/market/service.js");
const RET = await import("../src/market/returns.js");
const AO = await import("../src/market/adminOrders.js");
const { walletCheck } = await import("../src/adminTx.js");

let k = 0;
const key = () => `aord-key-${++k}-xxxxxxxx`;
const rid = () => `req-${++k}-${Math.random().toString(36).slice(2, 10)}`;
const TR = { carrier: "flash", trackingNo: "TH0000000001" };
const addr = { name: "ผู้ซื้อ", phone: "0812345678", address: "1 ถนนทดสอบ กรุงเทพฯ 10100" };
const admin = await makeUser(db, "admin@x.com", "admin");
const admin2 = await makeUser(db, "admin2@x.com", "admin");
const seller = await makeUser(db, "seller@x.com");
const buyer = await makeUser(db, "buyer@x.com");
let shop, candle, ownShop, ownProduct;

const ord = (id) => R.getOrder(db, id);
const shopBal = async (id = shop.id) => (await R.get(db, "shops", id)).balance;
const stock = async (id) => (await R.get(db, "products", id)).stock;
const fees = async () => (await db.one(`select coalesce(sum(tokens),0)::int as n from ledger where type = 'market_fee'`)).n;

// ตรวจยอดทั้งสองแบบต้องเป็นศูนย์: ทุกกระเป๋า/ร้านตรงกับ ledger และเงินในตลาดไม่หายไม่งอก
async function reconciled(label) {
  const w = await walletCheck();
  assert.equal(w.mismatches.length, 0, `${label}: ${JSON.stringify(w.mismatches)}`);
  const m = await svc.moneyCheck();
  assert.ok(m.balanced, `${label}: ${JSON.stringify(m)}`);
}

async function placeOrder(qty = 2, s = shop, p = candle, who = buyer) {
  await svc.setCart(who, [{ productId: p.id, qty }]);
  return (await svc.checkout(who, { shopId: s.id, shipping: addr, idempotencyKey: key() })).order;
}
async function deliveredOrder(qty = 2) {
  const o = await placeOrder(qty);
  await svc.actOnOrder(seller, o.id, "accept");
  await svc.actOnOrder(seller, o.id, "ship", TR);
  await svc.actOnOrder(seller, o.id, "deliver");
  return ord(o.id);
}

test("เตรียมร้าน สินค้า และเงินผู้ซื้อ", async () => {
  shop = await svc.applyShop(seller, { name: "ร้านแอดมินจัดการ", category: "worship" });
  shop = await svc.moderateShop(admin, shop.id, "approve");
  candle = await svc.createProductFor(shop, { type: "product", title: "เทียน", category: "worship", price: 500, stock: 20, weightG: 100, status: "active" });
  // ร้านของแอดมินเอง (ใช้ทดสอบ conflict of interest)
  ownShop = await svc.applyShop(admin, { name: "ร้านของแอดมิน", category: "worship" });
  ownShop = await svc.moderateShop(admin2, ownShop.id, "approve");
  ownProduct = await svc.createProductFor(ownShop, { type: "service", title: "สวดให้", category: "ritual", price: 200, status: "active" });
  await grant(db, buyer.email, 20000);
  await reconciled("start");
});

test("ยกเลิก + คืนเต็มจำนวน (ยังไม่รับออเดอร์): เงินคืนครบ สต็อกคืน audit มีเหตุผล", async () => {
  const b0 = await balance(db, buyer.email);
  const s0 = await stock(candle.id);
  const o = await placeOrder(2);
  assert.equal(await balance(db, buyer.email), b0 - o.escrow.amount);
  assert.equal(await stock(candle.id), s0 - 2);

  assert.equal(await code(() => AO.adminCancelOrder(admin, o.id, { reason: "" })), "reason_required");
  const r = rid();
  const out = await AO.adminCancelOrder(admin, o.id, { reason: "ร้านแจ้งว่าของหมด", requestId: r });
  assert.equal(out.replay, false);
  assert.equal(out.refund, o.escrow.amount);
  const after = await ord(o.id);
  assert.deepEqual([after.status, after.escrow.status, after.refundedAmount, after.fee, after.sellerNet], ["cancelled", "refunded", o.escrow.amount, 0, 0]);
  assert.equal(after.history.at(-1).note, "admin_cancel_full");
  assert.equal(await balance(db, buyer.email), b0);
  assert.equal(await stock(candle.id), s0);
  const a = await db.one(`select * from audit where action = 'order.admin_cancel' and target = $1`, [o.id]);
  assert.equal(a.actor, admin.email);
  assert.equal(a.detail.reason, "ร้านแจ้งว่าของหมด");
  assert.equal(a.detail.refund, o.escrow.amount);
  await reconciled("full cancel");

  // กดซ้ำด้วย requestId เดิม → replay ไม่คืนเงินซ้ำ · requestId ใหม่ → ออเดอร์ปิดแล้ว
  const again = await AO.adminCancelOrder(admin, o.id, { reason: "กดซ้ำ", requestId: r });
  assert.equal(again.replay, true);
  assert.equal(await balance(db, buyer.email), b0);
  assert.equal(await code(() => AO.adminCancelOrder(admin, o.id, { reason: "กดซ้ำอีก", requestId: rid() })), "order_closed");
  assert.equal(await code(() => AO.adminCancelOrder(admin, o.id, { reason: "ไม่มี requestId" })), "order_closed");
  assert.equal((await db.one(`select count(*)::int as n from audit where action = 'order.admin_cancel' and target = $1`, [o.id])).n, 1);
  await reconciled("full cancel replay");
});

test("กดยกเลิกพร้อมกันสองครั้ง: สำเร็จครั้งเดียว เงินคืนครั้งเดียว", async () => {
  const b0 = await balance(db, buyer.email);
  const o = await placeOrder(1);
  const res = await Promise.allSettled([
    AO.adminCancelOrder(admin, o.id, { reason: "ซ้อน 1", requestId: rid() }),
    AO.adminCancelOrder(admin, o.id, { reason: "ซ้อน 2", requestId: rid() }),
  ]);
  assert.equal(res.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(res.find((x) => x.status === "rejected").reason.code, "order_closed");
  assert.equal(await balance(db, buyer.email), b0);
  await reconciled("concurrent cancel");
});

test("ยกเลิก + คืนบางส่วน (ส่งของแล้ว): ผู้ซื้อได้ X ร้านได้ส่วนที่เหลือหลังหักค่าคอมใหม่ ค่าส่งไปที่ร้าน", async () => {
  const o = await placeOrder(2);
  await svc.actOnOrder(seller, o.id, "accept");
  await svc.actOnOrder(seller, o.id, "ship", TR);
  const fresh = await ord(o.id);
  const ship = fresh.shippingFee;
  assert.ok(ship > 0, "ออเดอร์นี้มีค่าส่ง");
  const b0 = await balance(db, buyer.email);
  const sb0 = await shopBal();
  const f0 = await fees();

  assert.equal(await code(() => AO.adminCancelOrder(admin, o.id, { reason: "เกิน", refund: fresh.escrow.amount + 1 })), "bad_refund_amount");
  assert.equal(await code(() => AO.adminCancelOrder(admin, o.id, { reason: "ศูนย์", refund: 0 })), "bad_refund_amount");
  assert.equal(await code(() => AO.adminCancelOrder(admin, o.id, { reason: "ทศนิยม", refund: 1.5 })), "bad_refund_amount");

  const out = await AO.adminCancelOrder(admin, o.id, { reason: "ของเสียหายครึ่งหนึ่ง", refund: 400, requestId: rid() });
  // ค่าสินค้า 1000: คืน 400 → เหลือค่าสินค้า 600 → ค่าคอม 60 → ร้านได้ 540 + ค่าส่งเต็ม
  const after = await ord(o.id);
  assert.deepEqual([after.status, after.escrow.status, after.refundedAmount, after.fee, after.sellerNet], ["cancelled", "released", 400, 60, 540 + ship]);
  assert.equal(after.history.at(-1).note, "admin_cancel_partial");
  assert.equal(out.refund, 400);
  assert.equal(await balance(db, buyer.email), b0 + 400);
  assert.equal(await shopBal(), sb0 + 540 + ship);
  assert.equal(await fees(), f0 + 60);
  await reconciled("partial cancel");
});

test("คืนบางส่วนเกินค่าสินค้า: ส่วนเกินตัดจากค่าส่ง ร้านไม่เสียค่าคอม", async () => {
  const o = await placeOrder(1); // 500 + ค่าส่ง
  const ship = o.shippingFee;
  const sb0 = await shopBal();
  await AO.adminCancelOrder(admin, o.id, { reason: "คืนค่าสินค้าทั้งหมด ค่าส่งบางส่วน", refund: 500 + 1 });
  const after = await ord(o.id);
  assert.deepEqual([after.fee, after.sellerNet], [0, ship - 1]);
  assert.equal(await shopBal(), sb0 + ship - 1);
  await reconciled("partial over goods");
});

test("ปล่อยเงินให้ร้าน (บังคับจบ): ร้านได้ยอดหลังหักค่าคอม ยอดขายนับ · ซ้ำไม่ได้", async () => {
  const o = await deliveredOrder(2);
  const sb0 = await shopBal();
  const f0 = await fees();
  const out = await AO.adminReleaseOrder(admin, o.id, { reason: "ผู้ซื้อยืนยันทางแชทว่าได้รับแล้ว", requestId: rid() });
  assert.equal(out.replay, false);
  const after = await ord(o.id);
  assert.deepEqual([after.status, after.escrow.status, after.autoCompleteAt], ["completed", "released", null]);
  assert.equal(after.history.at(-1).note, "admin_release");
  assert.equal(await shopBal(), sb0 + o.sellerNet);
  assert.equal(await fees(), f0 + o.fee);
  assert.equal(await code(() => AO.adminReleaseOrder(admin, o.id, { reason: "อีกรอบ" })), "order_closed");
  assert.equal(await code(() => AO.adminCancelOrder(admin, o.id, { reason: "ยกเลิกหลังจบ" })), "order_closed");
  await reconciled("release");
});

test("ปล่อยเงินไม่ได้ถ้ามีคำขอคืนค้าง · แอดมินอนุมัติคำขอคืน → คืนเงินทันที · replay ไม่คืนซ้ำ", async () => {
  const o = await deliveredOrder(2);
  const [item] = await R.all(db, "order_items", "order_id = $1", [o.id]);
  const ret = await RET.requestReturn(buyer, o.id, { type: "refund_only", reason: "damaged", detail: "เทียนหักมาหนึ่งแท่ง", items: [{ orderItemId: item.id, qty: 1 }] });
  assert.equal(await code(() => AO.adminReleaseOrder(admin, o.id, { reason: "ปล่อยเงิน" })), "return_in_progress");
  const detail = await AO.adminOrderDetail(o.id);
  assert.deepEqual(detail.adminActions, ["note", "cancel"]);
  assert.equal(detail.activeReturnId, ret.id);

  assert.equal(await code(() => RET.adminDecideReturn(admin, ret.id, "approve", { reason: "" })), "reason_required");
  assert.equal(await code(() => RET.adminDecideReturn(admin, ret.id, "steal", { reason: "xxx" })), "bad_action");
  const b0 = await balance(db, buyer.email);
  const sb0 = await shopBal();
  const r = rid();
  const out = await RET.adminDecideReturn(admin, ret.id, "approve", { reason: "ร้านไม่ตอบ ดูรูปแล้วเสียจริง", requestId: r });
  assert.equal(out.return.status, "refunded");
  assert.equal(await balance(db, buyer.email), b0 + 500);
  // เหลือค่าสินค้า 500 → ค่าคอม 50 → ร้านได้ 450 + ค่าส่ง
  const after = await ord(o.id);
  assert.equal(after.status, "completed");
  assert.equal(await shopBal(), sb0 + 450 + o.shippingFee);
  await reconciled("return approve");

  const again = await RET.adminDecideReturn(admin, ret.id, "approve", { reason: "กดซ้ำ", requestId: r });
  assert.equal(again.replay, true);
  assert.equal(await balance(db, buyer.email), b0 + 500);
  assert.equal(await code(() => RET.adminDecideReturn(admin, ret.id, "reject", { reason: "เปลี่ยนใจ", requestId: rid() })), "return_closed");
  const a = await db.one(`select * from audit where action = 'return.admin_approve' and target = $1`, [ret.id]);
  assert.equal(a.detail.reason, "ร้านไม่ตอบ ดูรูปแล้วเสียจริง");
  await reconciled("return approve replay");
});

test("แอดมินปฏิเสธคำขอคืน: เงินยังพักอยู่ ออเดอร์กลับมานับเวลาปิดเอง แล้วค่อยปล่อยเงินได้", async () => {
  const o = await deliveredOrder(1);
  const [item] = await R.all(db, "order_items", "order_id = $1", [o.id]);
  const ret = await RET.requestReturn(buyer, o.id, { type: "return_refund", reason: "not_as_described", detail: "สีไม่ตรงกับในรูปเลย", items: [{ orderItemId: item.id, qty: 1 }] });
  const b0 = await balance(db, buyer.email);
  const out = await RET.adminDecideReturn(admin, ret.id, "reject", { reason: "รูปที่ส่งมาตรงกับสินค้า", requestId: rid() });
  assert.equal(out.return.status, "rejected");
  assert.equal(out.return.history.at(-1).note, "admin_rejected");
  const mid = await ord(o.id);
  assert.equal(mid.escrow.status, "held");
  assert.ok(mid.autoCompleteAt, "ออเดอร์กลับมานับเวลาปิดเอง");
  assert.equal(await balance(db, buyer.email), b0);
  await reconciled("return reject");
  await AO.adminReleaseOrder(admin, o.id, { reason: "ปิดงานหลังปฏิเสธคำขอคืน" });
  await reconciled("release after reject");
});

test("ยกเลิกออเดอร์ที่มีคำขอคืนค้าง: ปิดคำขอ คืนเงินเต็ม · มีข้อพิพาทเปิดอยู่: ปิดข้อพิพาทเป็นคืนเงิน", async () => {
  const o = await deliveredOrder(1);
  const [item] = await R.all(db, "order_items", "order_id = $1", [o.id]);
  const ret = await RET.requestReturn(buyer, o.id, { type: "refund_only", reason: "damaged", detail: "แตกมาทั้งชิ้นเลยค่ะ", items: [{ orderItemId: item.id, qty: 1 }] });
  const b0 = await balance(db, buyer.email);
  await AO.adminCancelOrder(admin, o.id, { reason: "ของแตกทั้งชิ้น คืนเต็ม" });
  assert.equal(await balance(db, buyer.email), b0 + o.escrow.amount);
  assert.equal((await RET.returnsOfOrder(o.id))[0].status, "cancelled");
  assert.ok(!(await RET.activeReturnFor(o.id)));
  await reconciled("cancel with return");

  const o2 = await placeOrder(1);
  await svc.actOnOrder(seller, o2.id, "accept");
  await svc.actOnOrder(seller, o2.id, "ship", TR);
  const d = await svc.openDispute(buyer, o2.id, { reason: "not_received", detail: "รอมาสองอาทิตย์แล้วยังไม่ได้ของ" });
  assert.equal((await ord(o2.id)).escrow.status, "frozen");
  await AO.adminCancelOrder(admin, o2.id, { reason: "ขนส่งยืนยันว่าของหาย" });
  const dd = await R.get(db, "disputes", d.id);
  assert.deepEqual([dd.status, dd.resolvedBy, dd.resolution], ["resolved_refund", admin.email, "ขนส่งยืนยันว่าของหาย"]);
  await reconciled("cancel with dispute");
});

test("ห้ามแอดมินจัดการออเดอร์ของร้านตัวเอง (มีแอดมินคนอื่น) — แอดมินอีกคนทำได้", async () => {
  await svc.setCart(buyer, [{ productId: ownProduct.id, qty: 1 }]);
  const o = (await svc.checkout(buyer, { shopId: ownShop.id, idempotencyKey: key() })).order;
  assert.equal(await code(() => AO.adminCancelOrder(admin, o.id, { reason: "ร้านตัวเอง" })), "conflict_of_interest");
  assert.equal(await code(() => AO.adminReleaseOrder(admin, o.id, { reason: "ร้านตัวเอง" })), "conflict_of_interest");
  assert.equal(await code(() => AO.adminAddNote(admin, o.id, { text: "ร้านตัวเอง" })), "conflict_of_interest");
  await AO.adminReleaseOrder(admin2, o.id, { reason: "แอดมินคนอื่นตรวจแล้ว" });
  assert.equal(await shopBal(ownShop.id), 180);
  await reconciled("conflict");
});

test("บันทึกภายใน + รายละเอียดออเดอร์ครบ (ผู้ซื้อ ร้าน เงิน ledger คืนสินค้า audit)", async () => {
  const o = await placeOrder(1);
  assert.equal(await code(() => AO.adminAddNote(admin, o.id, { text: "  " })), "reason_required");
  const r = rid();
  await AO.adminAddNote(admin, o.id, { text: "ลูกค้าโทรมาถามสถานะ", requestId: r });
  assert.equal((await AO.adminAddNote(admin, o.id, { text: "ลูกค้าโทรมาถามสถานะ", requestId: r })).replay, true);
  const d = await AO.adminOrderDetail(o.id);
  assert.equal(d.notes.length, 1);
  assert.equal(d.notes[0].text, "ลูกค้าโทรมาถามสถานะ");
  assert.equal(d.buyer.email, buyer.email);
  assert.equal(d.shop.ownerEmail, seller.email);
  assert.equal(d.order.buyerEmail, buyer.email);
  assert.equal(d.order.items.length, 1);
  assert.equal(d.money.paid, o.escrow.amount);
  assert.deepEqual(d.ledger.map((x) => x.type), ["market_hold"]);
  assert.deepEqual(d.adminActions, ["note", "cancel", "release"]);
  assert.equal(await code(() => AO.adminOrderDetail("ord_nope")), "order_not_found");
  await AO.adminCancelOrder(admin, o.id, { reason: "ปิดเทสต์" });
  const d2 = await AO.adminOrderDetail(o.id);
  assert.deepEqual(d2.adminActions, ["note"]);
  assert.ok(d2.audit.some((a) => a.action === "order.admin_cancel"));
  assert.deepEqual(d2.ledger.map((x) => x.type).sort(), ["market_hold", "market_refund"]);
  await reconciled("end");
});
