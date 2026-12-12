// เทสต์กฎทางธุรกิจของ marketplace ทั้งหมด (Lab 2–11) บน PostgreSQL (PGlite ในหน่วยความจำ)
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { memoryDb, makeUser, grant, balance, code } from "./helpers.js";

process.env.UPLOAD_DIR = join(mkdtempSync(join(tmpdir(), "selene-up-")), "uploads");
process.env.MARKET_COMMISSION_RATE = "0.10";
// เทสต์ชุดนี้ไม่ได้ทดสอบค่าส่ง → ส่งธรรมดาฟรี ตัวเลขเงินจะได้ตรงไปตรงมา (ค่าส่งทดสอบใน shipping.test.js)
process.env.FREE_SHIPPING_MIN = "1";
const db = await memoryDb();
const R = await import("../src/pg/repo.js");
const svc = await import("../src/market/service.js");
const { saveImage, imageExists } = await import("../src/market/uploads.js");
const { ORDER_STATUS: OS, ESCROW_STATUS: ESC } = await import("../src/market/models.js");

let k = 0;
const key = () => `test-key-${++k}-xxxxxxxx`;
const balanced = async () => {
  const m = await svc.moneyCheck();
  assert.ok(m.balanced, JSON.stringify(m));
};
const shopBal = async (id) => (await R.get(db, "shops", id)).balance;
const prod = (id) => R.get(db, "products", id);
const ord = (id) => R.getOrder(db, id);

const admin = await makeUser(db, "admin@x.com", "admin");
const seller = await makeUser(db, "seller@x.com");
const seller2 = await makeUser(db, "seller2@x.com");
const buyer = await makeUser(db, "buyer@x.com");
const buyer2 = await makeUser(db, "buyer2@x.com");
const ship = { name: "ผู้ซื้อ ทดสอบ", phone: "0812345678", address: "99/9 ถนนสุขุมวิท กรุงเทพฯ 10110" };
let shop, shop2, amulet, reading, candle, order1;

// =================================================================== Lab 2
test("Lab 2: สมัครร้าน → รออนุมัติ → อนุมัติ", async () => {
  shop = await svc.applyShop(seller, { name: "ร้านดวงดี", description: "ของมงคล", category: "amulet" });
  assert.equal(shop.status, "pending");
  assert.equal(await code(() => svc.applyShop(seller, { name: "อีกร้าน", category: "amulet" })), "shop_exists");
  assert.equal(await code(() => svc.applyShop(seller2, { name: "ร้านดวงดี", category: "amulet" })), "shop_name_taken");
  assert.equal(await code(() => svc.applyShop(seller2, { name: "ร้านดวงดี".toUpperCase(), category: "amulet" })), "shop_name_taken");
  assert.equal(await code(() => svc.moderateShop(admin, shop.id, "reject")), "reason_required");
  assert.equal(await code(() => svc.moderateShop(admin, shop.id, "suspend", "x")), "bad_shop_status");
  shop = await svc.moderateShop(admin, shop.id, "approve");
  assert.equal(shop.status, "approved");
  assert.ok(shop.approvedAt);
});

test("Lab 2: ถูกปฏิเสธแล้วแก้ไขยื่นใหม่ได้ (slug เดิม)", async () => {
  shop2 = await svc.applyShop(seller2, { name: "Moon Tarot", category: "tarot_deck" });
  const slug = shop2.slug;
  await svc.moderateShop(admin, shop2.id, "reject", "ข้อมูลไม่ครบ");
  shop2 = await svc.applyShop(seller2, { name: "Moon Tarot Studio", description: "ครบแล้ว", category: "tarot_deck" });
  assert.equal(shop2.status, "pending");
  assert.equal(shop2.slug, slug);
  assert.equal(shop2.statusReason, "");
  shop2 = await svc.moderateShop(admin, shop2.id, "approve");
});

test("Lab 2: บัญชีรับเงินต้องถูกรูปแบบ", async () => {
  assert.equal(
    await code(() => svc.updateOwnShop(shop, { payoutInfo: { bankName: "KBank", accountName: "สมชาย", accountNo: "12" } })),
    "payout_account_no"
  );
  shop = await svc.updateOwnShop(shop, { payoutInfo: { bankName: "KBank", accountName: "สมชาย ใจดี", accountNo: "123-4-56789-0" } });
  assert.equal(shop.payoutInfo.accountNo, "1234567890");
  assert.equal(await code(() => svc.updateOwnShop(shop, {})), "nothing_to_update");
});

// =================================================================== Lab 3
test("Lab 3: สร้าง/แก้/ลบสินค้า + ตรวจรูปที่อัปโหลดจริง", async () => {
  // ต้องเป็น PNG จริง — saveImage ตรวจโครงสร้างทั้งไฟล์ตอนลบ metadata
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAYAAAD+Bd/7AAAAKUlEQVR4AczKoQ0AAAgDQdIFWYBh8KyKxhZbh+WTc4/2pKoYKtjRh2EBAAD//6VB+skAAAAGSURBVAMA1XUWZdSSqH4AAAAASUVORK5CYII=", "base64");
  // ไฟล์ที่มีแค่หัว PNG แต่ข้างในเสีย → ไม่บันทึก
  assert.equal(await code(async () => saveImage(Buffer.concat([png.subarray(0, 8), Buffer.alloc(32)]))), "bad_image_type");
  const path = saveImage(png);
  assert.equal(await code(async () => saveImage(Buffer.from("<html><script>alert(1)</script>"))), "bad_image_type");
  const opts = { imageExists };
  assert.equal(
    await code(() => svc.createProductFor(shop, { type: "product", title: "พระ", category: "amulet", price: 100, images: ["/uploads/aaaaaaaaaaaaaaaaaaaaaaaa.png"] }, opts)),
    "image_not_found"
  );
  amulet = await svc.createProductFor(shop, { type: "product", title: "พระผงรุ่นแรก", category: "amulet", price: 500, stock: 2, images: [path], status: "active" }, opts);
  candle = await svc.createProductFor(shop, { type: "product", title: "เทียนมงคล", category: "worship", price: 59, stock: 100, status: "active" }, opts);
  reading = await svc.createProductFor(shop2, { type: "service", title: "ดูไพ่ทาโรต์ 30 นาที", category: "reading", price: 300, status: "active" }, opts);
  assert.equal(reading.stock, null);
  assert.deepEqual(amulet.images, [path]);

  const draft = await svc.createProductFor(shop, { type: "product", title: "ร่าง", category: "other", price: 10 }, opts);
  assert.equal(draft.status, "draft");
  await svc.updateProduct(draft, { price: 20 });
  assert.equal((await prod(draft.id)).price, 20);
  await svc.deleteProduct(draft);
  assert.equal(await prod(draft.id), null);
});

// =================================================================== Lab 4
test("Lab 4: ค้นหา / กรอง / เรียง / เฉพาะสินค้าที่เปิดขาย", async () => {
  const ids = async (q) => (await svc.searchProducts(q)).items.map((p) => p.id);
  assert.equal((await svc.searchProducts()).total, 3);
  assert.deepEqual(await ids({ q: "พระผง" }), [amulet.id]);
  assert.deepEqual(await ids({ q: "studio" }), [reading.id]); // ค้นจากชื่อร้านได้ (ไม่สนตัวพิมพ์)
  assert.deepEqual(await ids({ q: "100%_" }), []); // อักขระพิเศษไม่ทำ SQL เพี้ยน
  assert.deepEqual(await ids({ type: "service" }), [reading.id]);
  assert.deepEqual(await ids({ min: 100, max: 400 }), [reading.id]);
  assert.deepEqual((await svc.searchProducts({ sort: "price_asc" })).items.map((p) => p.price), [59, 300, 500]);
  const pg2 = await svc.searchProducts({ limit: 2, page: 2 });
  assert.deepEqual([pg2.items.length, pg2.total, pg2.pages], [1, 3, 2]);
  assert.equal((await svc.searchProducts({ shop: shop.slug })).total, 2);
  assert.equal((await svc.searchProducts({ q: "'; drop table products; --" })).total, 0);

  await svc.updateProduct(candle, { status: "hidden" });
  assert.equal((await svc.searchProducts()).total, 2);
  assert.equal(await code(() => svc.getProductView(candle.id, buyer)), "product_not_found");
  assert.equal((await svc.getProductView(candle.id, seller)).isOwner, true);
  await svc.updateProduct(candle, { status: "active" });
  const sv = await svc.getShopView(shop.slug);
  assert.equal(sv.products.length, 2);
  assert.equal(sv.shop.balance, undefined);
});

// =================================================================== Lab 5
test("Lab 5: ตะกร้าแยกตามร้าน และบอกปัญหาแต่ละรายการ", async () => {
  await svc.setCart(buyer, [{ productId: amulet.id, qty: 1 }, { productId: amulet.id, qty: 1 }, { productId: reading.id, qty: 1 }, { productId: "prd_ghost", qty: 1 }]);
  const q = await svc.quoteCart(buyer);
  assert.equal(q.groups.length, 2);
  assert.equal(q.count, 3); // พระ 2 (รวมบรรทัดซ้ำ) + ดูดวง 1, ตัด prd_ghost ทิ้ง
  assert.equal(q.total, 1300);
  assert.equal(q.problems, 0);

  await svc.addToCart(buyer, amulet.id, 1); // 3 ชิ้น แต่มีแค่ 2
  const g = (await svc.quoteCart(buyer)).groups.find((x) => x.shop.id === shop.id);
  assert.equal(g.items[0].problem, "insufficient_stock");
  assert.equal(g.ok, false);
  await svc.setCart(buyer, [{ productId: amulet.id, qty: 2 }, { productId: reading.id, qty: 1 }]);

  await svc.setCart(seller, [{ productId: candle.id, qty: 1 }]);
  assert.equal((await svc.quoteCart(seller)).groups[0].items[0].problem, "own_product");
  assert.equal(await code(() => svc.setCart(buyer, [{ productId: amulet.id, qty: 0 }])), "bad_qty");
});

// =================================================================== Lab 6
test("Lab 6: เงินไม่พอ → ไม่มีอะไรเปลี่ยน (rollback)", async () => {
  await grant(db, buyer.email, 100);
  const before = (await db.one(`select count(*)::int as n from ledger`)).n;
  assert.equal(await code(() => svc.checkout(buyer, { shopId: shop.id, shipping: ship, idempotencyKey: key() })), "insufficient_tokens");
  assert.equal(await balance(db, buyer.email), 100);
  assert.equal((await prod(amulet.id)).stock, 2);
  assert.equal((await db.one(`select count(*)::int as n from ledger`)).n, before);
  assert.equal((await db.one(`select count(*)::int as n from orders`)).n, 0);
});

test("Lab 6: ต้องมีที่อยู่ถ้ามีของต้องส่ง / ต้องมี idempotency key", async () => {
  await grant(db, buyer.email, 4900); // รวม 5000
  assert.equal(await code(() => svc.checkout(buyer, { shopId: shop.id, idempotencyKey: key() })), "shipping_required");
  assert.equal(await code(() => svc.checkout(buyer, { shopId: shop.id, shipping: ship })), "idempotency_key_required");
});

test("Lab 6: ชำระสำเร็จ → หักเงิน, ตัดสต็อก, พัก escrow, ล้างตะกร้าเฉพาะร้านนั้น + กดซ้ำไม่ตัดซ้ำ", async () => {
  const k1 = key();
  const { order, replay } = await svc.checkout(buyer, { shopId: shop.id, shipping: ship, idempotencyKey: k1 });
  order1 = order;
  assert.equal(replay, false);
  assert.deepEqual([order.subtotal, order.fee, order.sellerNet], [1000, 100, 900]);
  assert.deepEqual(order.escrow, { status: ESC.HELD, amount: 1000 });
  assert.equal(await balance(db, buyer.email), 4000);
  assert.equal((await prod(amulet.id)).stock, 0);
  assert.deepEqual((await svc.getCartItems(buyer.email)).map((i) => i.productId), [reading.id]);

  const again = await svc.checkout(buyer, { shopId: shop.id, shipping: ship, idempotencyKey: k1 });
  assert.equal(again.replay, true);
  assert.equal(again.order.id, order.id);
  assert.equal(await balance(db, buyer.email), 4000);
  await balanced();
});

test("Lab 11: กดจ่ายพร้อมกันด้วย key เดียวกัน → ได้ออเดอร์เดียว ตัดเงินครั้งเดียว", async () => {
  await svc.setCart(buyer, [{ productId: candle.id, qty: 1 }, { productId: reading.id, qty: 1 }]);
  const k2 = key();
  const before = await balance(db, buyer.email);
  const results = await Promise.all([1, 2, 3].map(() => svc.checkout(buyer, { shopId: shop.id, shipping: ship, idempotencyKey: k2 })));
  assert.equal(new Set(results.map((r) => r.order.id)).size, 1);
  assert.equal(results.filter((r) => !r.replay).length, 1);
  assert.equal(await balance(db, buyer.email), before - 59);
  // ยกเลิกเพื่อไม่ให้กระทบเทสต์ถัดไป
  await svc.actOnOrder(buyer, results[0].order.id, "cancel");
  await balanced();
});

test("Lab 11: สองคนแย่งสินค้าชิ้นสุดท้ายพร้อมกัน → ได้คนเดียว สต็อกไม่ติดลบ", async () => {
  const last = await svc.createProductFor(shop, { type: "product", title: "ชิ้นสุดท้าย", category: "amulet", price: 10, stock: 1, status: "active" });
  const racers = [buyer, buyer2];
  await grant(db, buyer2.email, 100);
  for (const u of racers) await svc.setCart(u, [{ productId: last.id, qty: 1 }]);
  const out = await Promise.allSettled(racers.map((u) => svc.checkout(u, { shopId: shop.id, shipping: ship, idempotencyKey: key() })));
  assert.equal(out.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await prod(last.id)).stock, 0);
  const winner = out.find((r) => r.status === "fulfilled").value.order;
  await svc.actOnOrder(winner.buyerEmail === buyer.email ? buyer : buyer2, winner.id, "cancel");
  await svc.updateProduct(await prod(last.id), { status: "hidden" });
  await svc.setCart(buyer, [{ productId: reading.id, qty: 1 }]);
  await svc.setCart(buyer2, []);
  await balanced();
});

test("Lab 6: สต็อกหมดแล้ว คนที่สองซื้อไม่ได้", async () => {
  await grant(db, buyer2.email, 4900); // รวม 5000
  await svc.setCart(buyer2, [{ productId: amulet.id, qty: 1 }]);
  assert.equal((await svc.quoteCart(buyer2)).groups[0].items[0].problem, "out_of_stock");
  assert.equal(await code(() => svc.checkout(buyer2, { shopId: shop.id, shipping: ship, idempotencyKey: key() })), "cart_has_problems");
  assert.equal(await balance(db, buyer2.email), 5000);
});

// =================================================================== Lab 7
test("Lab 7: สิทธิ์ตามบทบาท และเส้นทางสถานะ", async () => {
  assert.equal(await code(() => svc.actOnOrder(buyer, order1.id, "accept")), "forbidden");
  assert.equal(await code(() => svc.actOnOrder(buyer2, order1.id, "accept")), "order_not_found");
  assert.equal(await code(() => svc.actOnOrder(seller, order1.id, "deliver")), "bad_transition");
  assert.equal(await code(() => svc.actOnOrder(seller, order1.id, "nope")), "bad_action");

  const view = await svc.getOrder(seller, order1.id);
  assert.deepEqual(view.actions.sort(), ["accept", "cancel"]);
  assert.equal(view.buyerEmail, undefined);
  assert.equal(view.shipping.phone, "0812345678");

  await svc.actOnOrder(seller, order1.id, "accept");
  assert.equal(await code(() => svc.actOnOrder(buyer, order1.id, "cancel")), "buyer_cannot_cancel");
  assert.equal(await code(() => svc.actOnOrder(seller, order1.id, "start")), "needs_shipping");
  await svc.actOnOrder(seller, order1.id, "ship", { carrier: "flash", trackingNo: "TH123456" });
  await svc.actOnOrder(seller, order1.id, "deliver");
  assert.ok((await ord(order1.id)).autoCompleteAt);
  assert.equal(await shopBal(shop.id), 0);

  await svc.actOnOrder(buyer, order1.id, "complete");
  const o = await ord(order1.id);
  assert.equal(o.status, OS.COMPLETED);
  assert.equal(o.escrow.status, ESC.RELEASED);
  assert.equal(o.trackingNo, "TH123456");
  assert.equal(await shopBal(shop.id), 900);
  assert.equal((await prod(amulet.id)).soldCount, 2);
  assert.deepEqual(o.history.map((x) => x.status), ["paid", "accepted", "shipped", "delivered", "completed"]);
  assert.equal(await code(() => svc.actOnOrder(buyer, order1.id, "complete")), "bad_transition");
  await balanced();
});

test("Lab 7: ผู้ซื้อยกเลิกก่อนผู้ขายรับ → คืนเงิน + คืนสต็อก", async () => {
  await svc.setCart(buyer2, [{ productId: candle.id, qty: 3 }]);
  const stock0 = (await prod(candle.id)).stock;
  const { order } = await svc.checkout(buyer2, { shopId: shop.id, shipping: ship, idempotencyKey: key() });
  assert.equal(await balance(db, buyer2.email), 5000 - 177);
  assert.equal((await prod(candle.id)).stock, stock0 - 3);
  await svc.actOnOrder(buyer2, order.id, "cancel", { note: "สั่งผิด" });
  assert.equal(await balance(db, buyer2.email), 5000);
  assert.equal((await prod(candle.id)).stock, stock0);
  assert.equal((await ord(order.id)).escrow.status, ESC.REFUNDED);
  await balanced();
});

test("Lab 7: งานตามเวลา — ไม่รับใน 48 ชม. ยกเลิกเอง / ไม่ยืนยันใน 7 วัน จบเอง", async () => {
  await svc.setCart(buyer2, [{ productId: candle.id, qty: 1 }]);
  const a = (await svc.checkout(buyer2, { shopId: shop.id, shipping: ship, idempotencyKey: key() })).order;
  const b = (await svc.checkout(buyer, { shopId: shop2.id, idempotencyKey: key() })).order;
  assert.equal(b.needsShipping, false);
  for (const act of ["accept", "start", "deliver"]) await svc.actOnOrder(seller2, b.id, act);

  assert.equal(await svc.sweepOrders(Date.now()), 0);
  assert.equal(await svc.sweepOrders(Date.now() + svc.AUTO_COMPLETE_MS + 1000), 2);
  assert.equal((await ord(a.id)).status, OS.CANCELLED);
  assert.equal((await ord(b.id)).status, OS.COMPLETED);
  assert.equal(await shopBal(shop2.id), 270);
  await balanced();
});

// =================================================================== Lab 8
test("Lab 8: ถอนเงิน — กันยอดไว้, แอดมินปฏิเสธคืนยอด, จ่ายแล้วปิดรายการ", async () => {
  assert.equal(await code(async () => svc.requestPayout(await R.get(db, "shops", shop2.id), seller2, 200)), "payout_info_required");
  const s = await R.get(db, "shops", shop.id);
  assert.equal(await code(() => svc.requestPayout(s, seller, 50)), "bad_amount");
  assert.equal(await code(() => svc.requestPayout(s, seller, 5000)), "insufficient_balance");

  const p1 = await svc.requestPayout(s, seller, 400);
  assert.equal(await shopBal(shop.id), 500);
  assert.equal(await code(() => svc.requestPayout(s, seller, 100)), "payout_pending");
  assert.equal(await code(() => svc.processPayout(admin, p1.id, "reject")), "reason_required");
  await svc.processPayout(admin, p1.id, "reject", "เลขบัญชีผิด");
  assert.equal(await shopBal(shop.id), 900);
  await balanced();

  const p2 = await svc.requestPayout(await R.get(db, "shops", shop.id), seller, 900);
  await svc.processPayout(admin, p2.id, "paid", "โอนแล้ว");
  assert.equal(await shopBal(shop.id), 0);
  assert.equal((await R.get(db, "payouts", p2.id)).status, "paid");
  assert.equal(await code(() => svc.processPayout(admin, p2.id, "paid")), "payout_not_pending");
  await balanced();

  const sum = await svc.sellerSummary(await R.get(db, "shops", shop.id));
  assert.equal(sum.totalEarned, 900);
  assert.equal(sum.payouts.length, 2);
});

// =================================================================== Lab 9
test("Lab 9: รีวิวได้ครั้งเดียว เฉพาะออเดอร์ที่จบแล้ว และคำนวณคะแนนใหม่", async () => {
  assert.equal(await code(() => svc.reviewOrder(buyer2, order1.id, { rating: 5 })), "order_not_found");
  assert.equal(await code(() => svc.reviewOrder(buyer, order1.id, { rating: 6 })), "bad_rating");
  await svc.reviewOrder(buyer, order1.id, { rating: 4, comment: "ของแท้ ส่งไว" });
  assert.equal(await code(() => svc.reviewOrder(buyer, order1.id, { rating: 5 })), "already_reviewed");
  assert.equal((await R.get(db, "shops", shop.id)).ratingAvg, 4);
  assert.equal((await prod(amulet.id)).ratingCount, 1);
  assert.equal((await prod(candle.id)).ratingCount, 0);
  assert.equal((await svc.getProductView(amulet.id)).reviews[0].buyer, "b***r"); // ชื่อปิดบัง: ตัวแรก + *** + ตัวท้าย
});

test("Lab 9: ข้อพิพาท → แช่แข็งเงิน → แอดมินตัดสิน (คืนเงิน / ปล่อยเงิน)", async () => {
  const before = await balance(db, buyer.email);
  await svc.setCart(buyer, [{ productId: candle.id, qty: 2 }]);
  const o = (await svc.checkout(buyer, { shopId: shop.id, shipping: ship, idempotencyKey: key() })).order;
  assert.equal(await code(() => svc.openDispute(buyer, o.id, { reason: "not_received", detail: "ยังไม่ได้รับของเลยครับ" })), "cannot_dispute");
  await svc.actOnOrder(seller, o.id, "accept");
  await svc.actOnOrder(seller, o.id, "ship", { carrier: "flash", trackingNo: "TH123456789" });
  assert.equal(await code(() => svc.openDispute(buyer, o.id, { reason: "not_received", detail: "สั้น" })), "detail_length");
  const d = await svc.openDispute(buyer, o.id, { reason: "not_received", detail: "ผ่านมาสองสัปดาห์ยังไม่ได้รับของ" });
  assert.equal((await ord(o.id)).escrow.status, ESC.FROZEN);
  assert.equal(await code(() => svc.openDispute(buyer, o.id, { reason: "other", detail: "เปิดซ้ำอีกครั้งนะ" })), "dispute_exists");
  await svc.respondDispute(seller, o.id, "ส่งไปแล้ว เลขพัสดุ TH999");
  assert.equal(await code(() => svc.respondDispute(seller, o.id, "ตอบซ้ำ")), "already_responded");
  assert.equal(await code(() => svc.respondDispute(buyer, o.id, "ไม่ใช่ผู้ขาย")), "order_not_found");

  await svc.resolveDispute(admin, d.id, "refund", "ไม่มีหลักฐานการส่ง");
  assert.equal((await ord(o.id)).status, OS.CANCELLED);
  assert.equal(await balance(db, buyer.email), before);
  assert.equal((await R.get(db, "disputes", d.id)).status, "resolved_refund");
  assert.equal(await code(() => svc.resolveDispute(admin, d.id, "release", "x")), "dispute_closed");

  await svc.setCart(buyer, [{ productId: reading.id, qty: 1 }]);
  const o2 = (await svc.checkout(buyer, { shopId: shop2.id, idempotencyKey: key() })).order;
  for (const a of ["accept", "start", "deliver"]) await svc.actOnOrder(seller2, o2.id, a);
  const shop2Before = await shopBal(shop2.id);
  const d2 = await svc.openDispute(buyer, o2.id, { reason: "service_not_provided", detail: "หมอดูไม่เข้าห้องสนทนาตามนัด" });
  assert.equal((await ord(o2.id)).autoCompleteAt, null);
  assert.equal(await svc.sweepOrders(Date.now() + svc.AUTO_COMPLETE_MS * 2), 0);
  await svc.resolveDispute(admin, d2.id, "release", "มีหลักฐานแชทว่าให้บริการแล้ว");
  assert.equal((await ord(o2.id)).status, OS.COMPLETED);
  assert.equal(await shopBal(shop2.id), shop2Before + 270);
  await balanced();
});

test("Lab 9: รายงานสินค้า → แอดมินถอด → ผู้ขายเปิดเองไม่ได้", async () => {
  assert.equal(await code(() => svc.reportProduct(seller, candle.id, { reason: "scam" })), "own_product");
  const r = await svc.reportProduct(buyer, candle.id, { reason: "misleading", detail: "รูปไม่ตรงปก" });
  assert.equal(await code(() => svc.reportProduct(buyer, candle.id, { reason: "scam" })), "already_reported");
  await svc.reportProduct(buyer2, candle.id, { reason: "scam" });
  await svc.resolveReport(admin, r.id, "remove", "ผิดนโยบาย");
  assert.equal((await prod(candle.id)).status, "removed");
  assert.ok((await R.all(db, "reports", "product_id = $1", [candle.id])).every((x) => x.status === "actioned"));
  assert.equal(await code(async () => svc.updateProduct(await prod(candle.id), { status: "active" })), "product_removed");
  assert.equal((await svc.searchProducts({ q: "เทียน" })).total, 0);
});

// =================================================================== Lab 10
test("Lab 10: สถิติ + audit + ยอดเงินสมดุล", async () => {
  const st = await svc.marketStats();
  assert.equal(st.shops.approved, 2);
  assert.ok(st.gmv >= 1300);
  assert.equal(st.fees, (await svc.moneyCheck()).fees);
  assert.equal(st.money.balanced, true);
  assert.equal(st.daily.length, 14);
  const actions = (await svc.listAudit()).map((a) => a.action);
  for (const a of ["shop.apply", "shop.approve", "shop.reject", "order.checkout", "payout.paid", "dispute.refund", "report.remove"]) {
    assert.ok(actions.includes(a), a);
  }
  assert.ok((await svc.listDisputes())[0].order.buyerEmail);
});

test("Lab 10: ระงับร้าน → สินค้าหายจากแคตตาล็อก, เปิดคืนแล้วกลับมา", async () => {
  await svc.moderateShop(admin, shop2.id, "suspend", "รอตรวจสอบ");
  assert.equal((await svc.searchProducts({ q: "ทาโรต์" })).total, 0);
  assert.equal(await code(async () => svc.getShopView((await R.get(db, "shops", shop2.id)).slug)), "shop_not_found");
  await svc.moderateShop(admin, shop2.id, "reinstate");
  assert.equal((await svc.searchProducts({ q: "ทาโรต์" })).total, 1);
});
