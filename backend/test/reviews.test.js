// เทสต์รีวิวสินค้า (verified purchase) — service บน PGlite ในหน่วยความจำ + API ผ่าน router จริง (in-process)
//   ผู้ซื้อจริงเท่านั้น · 1 รายการในออเดอร์ = 1 รีวิว · ต้องจบออเดอร์ก่อน · ช่วงเวลาแก้ไข 30 วัน
//   ผู้ขายตอบได้เฉพาะร้านตัวเอง · รายงาน → แอดมินซ่อน/คืน เปลี่ยนคะแนนรวม · เขียนพร้อมกันคะแนนไม่เพี้ยน
//   ชื่อถูกปิดบัง/ไม่มีอีเมล · ตรวจ input · จำกัดจำนวนรูป
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { memoryDb, makeUser, grant, code } from "./helpers.js";

process.env.UPLOAD_DIR = join(mkdtempSync(join(tmpdir(), "selene-rev-")), "uploads");
process.env.MARKET_COMMISSION_RATE = "0.10";
process.env.FREE_SHIPPING_MIN = "1";
process.env.MARKET_RATE_LIMIT = "off";
process.env.RATE_LIMIT_STORE = "memory";
const db = await memoryDb();
const R = await import("../src/pg/repo.js");
const svc = await import("../src/market/service.js");
const REV = await import("../src/market/reviews.js");
const RET = await import("../src/market/returns.js");
const { saveImage, imageExists } = await import("../src/market/uploads.js");
const { createMarketRouter } = await import("../src/market/routes.js");
const express = (await import("express")).default;

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAYAAAD+Bd/7AAAAKUlEQVR4AczKoQ0AAAgDQdIFWYBh8KyKxhZbh+WTc4/2pKoYKtjRh2EBAAD//6VB+skAAAAGSURBVAMA1XUWZdSSqH4AAAAASUVORK5CYII=",
  "base64"
);
const ship = { name: "ผู้ซื้อ ทดสอบ", phone: "0812345678", address: "99/9 ถนนสุขุมวิท กรุงเทพฯ 10110" };
let k = 0;
const key = () => `rev-key-${++k}-xxxxxxxx`;

const admin = await makeUser(db, "admin@rev.test", "admin");
const admin2 = await makeUser(db, "admin2@rev.test", "admin");
const seller = await makeUser(db, "seller@rev.test");
const seller2 = await makeUser(db, "seller2@rev.test");
// ชื่อที่แสดงเป็นภาษาไทย — ต้องถูกปิดบังเป็น "ส***ย"
const buyer = await R.insert(db, "users", { email: "somchai@rev.test", name: "สมชาย", role: "user", verified: true, provider: "email" });
const buyer2 = await makeUser(db, "anna@rev.test");
const stranger = await makeUser(db, "stranger@rev.test");
for (const u of [buyer, buyer2, stranger]) await grant(db, u.email, 100000);

const opts = { imageExists };
let shop = await svc.applyShop(seller, { name: "ร้านรีวิว", category: "amulet" });
shop = await svc.moderateShop(admin, shop.id, "approve");
let shop2 = await svc.applyShop(seller2, { name: "Other Shop", category: "crystal" });
shop2 = await svc.moderateShop(admin, shop2.id, "approve");
const amulet = await svc.createProductFor(shop, { type: "product", title: "พระผง", category: "amulet", price: 100, stock: 1000, status: "active" }, opts);
const candle = await svc.createProductFor(shop, { type: "product", title: "เทียน", category: "worship", price: 50, stock: 1000, status: "active" }, opts);
const crystal = await svc.createProductFor(shop2, { type: "product", title: "Quartz", category: "crystal", price: 80, stock: 1000, status: "active" }, opts);

const OWNERS = new Map([[shop.id, seller], [shop2.id, seller2]]);
// ซื้อ → (ถึงขั้นที่ต้องการ) · stop: "paid" | "delivered" | "completed"
async function buy(user, lines, s = shop, stop = "completed") {
  await svc.setCart(user, lines);
  const o = (await svc.checkout(user, { shopId: s.id, shipping: ship, idempotencyKey: key() })).order;
  if (stop === "paid") return o;
  const owner = OWNERS.get(s.id);
  await svc.actOnOrder(owner, o.id, "accept");
  await svc.actOnOrder(owner, o.id, "ship", { carrier: "kex", trackingNo: "TH12345678" });
  await svc.actOnOrder(owner, o.id, "deliver");
  if (stop === "delivered") return o;
  await svc.actOnOrder(user, o.id, "complete");
  return o;
}
const itemsOf = (orderId) => R.all(db, "order_items", "order_id = $1", [orderId], "order by id");
const prod = (id) => R.get(db, "products", id);
const shopRow = (id) => R.get(db, "shops", id);

// ค่าเฉลี่ย/จำนวนที่เก็บไว้ ต้องตรงกับที่คำนวณสดจากรีวิวที่แสดงอยู่เสมอ
async function assertConsistent(productId, shopId) {
  const live = await db.one(`select count(*)::int as n, coalesce(round(avg(rating)::numeric, 2), 0)::float as a from reviews where product_id = $1 and status = 'visible'`, [productId]);
  const p = await prod(productId);
  assert.equal(p.ratingCount, live.n, "product count");
  assert.equal(p.ratingAvg, live.a, "product avg");
  const sum = await REV.reviewSummary({ productId });
  assert.equal(sum.count, live.n);
  assert.equal(Object.values(sum.histogram).reduce((a, b) => a + b, 0), live.n, "histogram total");
  const ls = await db.one(`select count(*)::int as n, coalesce(round(avg(rating)::numeric, 2), 0)::float as a from reviews where shop_id = $1 and status = 'visible'`, [shopId]);
  const s = await shopRow(shopId);
  assert.equal(s.ratingCount, ls.n, "shop count");
  assert.equal(s.ratingAvg, ls.a, "shop avg");
}

let order1, review1;

// ----------------------------------------------------------------- สิทธิ์ / ลำดับขั้น
test("รีวิวได้เฉพาะผู้ซื้อจริง และต้องจบออเดอร์ก่อน (ไม่ใช่ตอนจ่าย/ส่งมอบ)", async () => {
  const paid = await buy(buyer, [{ productId: amulet.id, qty: 1 }], shop, "paid");
  assert.equal(await code(() => svc.reviewOrder(buyer, paid.id, { rating: 5 })), "order_not_completed");
  const delivered = await buy(buyer, [{ productId: amulet.id, qty: 1 }], shop, "delivered");
  assert.equal(await code(() => svc.reviewOrder(buyer, delivered.id, { rating: 5 })), "order_not_completed");
  assert.ok(!(await svc.getOrder(buyer, delivered.id)).actions.includes("review"));

  order1 = await buy(buyer, [{ productId: amulet.id, qty: 1 }]);
  // คนอื่น (รวมถึงเจ้าของร้าน) รีวิวออเดอร์นี้ไม่ได้ — ตอบเหมือนไม่มีออเดอร์นี้
  assert.equal(await code(() => svc.reviewOrder(stranger, order1.id, { rating: 5 })), "order_not_found");
  assert.equal(await code(() => svc.reviewOrder(seller, order1.id, { rating: 5 })), "order_not_found");
  assert.equal(await code(() => svc.reviewOrder(buyer, "ord_nope", { rating: 5 })), "order_not_found");
  const view = await svc.getOrder(buyer, order1.id);
  assert.ok(view.actions.includes("review"));
  assert.equal(view.reviewable.length, 1);
});

test("ออเดอร์ที่ถูกยกเลิก/คืนเงิน รีวิวไม่ได้ · รายการที่คืนเงินครบแล้วรีวิวไม่ได้", async () => {
  const o = await buy(buyer, [{ productId: amulet.id, qty: 1 }], shop, "paid");
  await svc.actOnOrder(buyer, o.id, "cancel");
  assert.equal(await code(() => svc.reviewOrder(buyer, o.id, { rating: 1 })), "order_not_completed");

  // 2 รายการ · คืนเงินรายการเทียนครบ → ออเดอร์จบด้วยยอดที่เหลือ → รีวิวได้เฉพาะพระ
  const o2 = await buy(buyer, [{ productId: amulet.id, qty: 1 }, { productId: candle.id, qty: 2 }], shop, "delivered");
  const its2 = await itemsOf(o2.id);
  const a = its2.find((i) => i.productId === amulet.id);
  const c = its2.find((i) => i.productId === candle.id);
  const ret = await RET.requestReturn(buyer, o2.id, { type: "refund_only", reason: "damaged", detail: "เทียนหักมาทั้งสองแท่ง", items: [{ orderItemId: c.id, qty: 2 }] });
  await RET.actOnReturn(seller, ret.id, "approve");
  const after = await R.getOrder(db, o2.id);
  assert.equal(after.status, "completed");
  const v = await svc.getOrder(buyer, o2.id);
  assert.deepEqual(v.reviewable, [a.id]);
  assert.equal(await code(() => svc.reviewOrder(buyer, o2.id, { itemId: c.id, rating: 1 })), "item_refunded");
  await svc.reviewOrder(buyer, o2.id, { itemId: a.id, rating: 4 });
  assert.ok(!(await svc.getOrder(buyer, o2.id)).actions.includes("review"));
});

test("1 รายการในออเดอร์ = 1 รีวิว · ระบุรายการเมื่อออเดอร์มีหลายรายการ", async () => {
  review1 = await svc.reviewOrder(buyer, order1.id, { rating: 5, comment: "ของแท้ ส่งไว" });
  assert.equal(review1.rating, 5);
  assert.equal(review1.canEdit, true);
  assert.equal(await code(() => svc.reviewOrder(buyer, order1.id, { rating: 4 })), "already_reviewed");
  const [item] = await itemsOf(order1.id);
  assert.equal(await code(() => svc.reviewOrder(buyer, order1.id, { itemId: item.id, rating: 4 })), "already_reviewed");

  const multi = await buy(buyer, [{ productId: amulet.id, qty: 1 }, { productId: candle.id, qty: 1 }]);
  assert.equal(await code(() => svc.reviewOrder(buyer, multi.id, { rating: 4 })), "item_required");
  const its = await itemsOf(multi.id);
  // รายการของออเดอร์อื่นใช้ไม่ได้
  assert.equal(await code(() => svc.reviewOrder(buyer, multi.id, { itemId: item.id, rating: 4 })), "item_not_found");
  for (const it of its) await svc.reviewOrder(buyer, multi.id, { itemId: it.id, rating: it.productId === amulet.id ? 3 : 4 });
  const v = await svc.getOrder(buyer, multi.id);
  assert.equal(v.reviews.length, 2);
  assert.deepEqual(v.reviewable, []);
  // ผู้ขายเห็นรีวิวในออเดอร์ แต่ไม่เห็นข้อมูลการแก้ไขของผู้ซื้อ
  const sv = await svc.getOrder(seller, multi.id);
  assert.equal(sv.reviews.length, 2);
  assert.equal(sv.reviews[0].canEdit, undefined);
  await assertConsistent(amulet.id, shop.id);
  await assertConsistent(candle.id, shop.id);
});

test("ส่งรีวิวรายการเดียวกันซ้อนกัน → สำเร็จอันเดียว", async () => {
  const o = await buy(buyer2, [{ productId: candle.id, qty: 1 }]);
  const res = await Promise.allSettled([1, 2, 3].map((n) => svc.reviewOrder(buyer2, o.id, { rating: n + 2 })));
  assert.equal(res.filter((r) => r.status === "fulfilled").length, 1);
  assert.ok(res.filter((r) => r.status === "rejected").every((r) => r.reason.code === "already_reviewed"));
  assert.equal((await db.one(`select count(*)::int as n from reviews where order_id = $1`, [o.id])).n, 1);
  await assertConsistent(candle.id, shop.id);
});

test("เขียนรีวิวพร้อมกันหลายคน → คะแนนเฉลี่ย/จำนวน/ฮิสโตแกรมถูกต้อง", async () => {
  const users = [];
  for (let i = 0; i < 12; i++) {
    const u = await makeUser(db, `crowd${i}@rev.test`);
    await grant(db, u.email, 1000);
    users.push(u);
  }
  const orders = [];
  for (const u of users) orders.push(await buy(u, [{ productId: crystal.id, qty: 1 }], shop2));
  const ratings = users.map((_, i) => (i % 5) + 1);
  await Promise.all(users.map((u, i) => svc.reviewOrder(u, orders[i].id, { rating: ratings[i], comment: `รีวิว ${i}` })));
  const p = await prod(crystal.id);
  const avg = Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 100) / 100;
  assert.equal(p.ratingCount, 12);
  assert.equal(p.ratingAvg, avg);
  const sum = await REV.reviewSummary({ productId: crystal.id });
  assert.deepEqual(sum.histogram, { 1: 3, 2: 3, 3: 2, 4: 2, 5: 2 });
  assert.equal(sum.average, avg);
  // แก้ + ลบ พร้อมกันก็ยังตรง
  const mine = await R.all(db, "reviews", "product_id = $1", [crystal.id]);
  await Promise.all([
    ...mine.slice(0, 4).map((r) => REV.updateReview(users.find((u) => u.email === r.buyerEmail), r.id, { rating: 5 })),
    ...mine.slice(4, 7).map((r) => REV.deleteReview(users.find((u) => u.email === r.buyerEmail), r.id)),
  ]);
  await assertConsistent(crystal.id, shop2.id);
  assert.equal((await prod(crystal.id)).ratingCount, 9);
});

// ----------------------------------------------------------------- ตรวจ input / ข้อความ
test("ตรวจ input: คะแนน 1–5 จำนวนเต็ม · ข้อความ ≤ 1000 · ตัด HTML/อักขระควบคุม", async () => {
  const o = await buy(buyer2, [{ productId: amulet.id, qty: 1 }]);
  for (const bad of [0, 6, 4.5, "5", null, undefined]) assert.equal(await code(() => svc.reviewOrder(buyer2, o.id, { rating: bad })), "bad_rating");
  assert.equal(await code(() => svc.reviewOrder(buyer2, o.id, { rating: 5, comment: "ก".repeat(1001) })), "comment_length");
  assert.equal(await code(() => svc.reviewOrder(buyer2, o.id, { rating: 5, comment: { x: 1 } })), "comment_length");
  assert.equal(await code(() => svc.reviewOrder(buyer2, o.id, { rating: 5, photos: "x" })), "bad_photos");
  const r = await svc.reviewOrder(buyer2, o.id, {
    rating: 4,
    comment: "  ดีมาก<script>alert(1)</script> <b>ชอบ</b>‮กลับทิศ\u0007\n\n\n\nบรรทัดใหม่ <3  ",
  });
  assert.ok(!/[<>]script|<b>|‮|\u0007/.test(r.comment), r.comment);
  assert.match(r.comment, /^ดีมาก alert\(1\) ชอบ กลับทิศ\n\nบรรทัดใหม่ <3$/);
  assert.equal(REV.cleanReviewText("<img src=x onerror=alert(1)>hi"), "hi");
});

test("ชื่อผู้รีวิวถูกปิดบัง · ไม่มีอีเมลหลุดในข้อมูลสาธารณะ", async () => {
  assert.equal(REV.maskName("สมชาย"), "ส***ย");
  assert.equal(REV.maskName("Ann Lee"), "A***e");
  assert.equal(REV.maskName("A"), "A***");
  assert.equal(REV.maskName(""), "***");
  assert.equal(REV.maskName("someone@example.com"), "s***e");
  assert.equal(REV.maskName("สมศักดิ์"), "ส***ดิ์"); // ตัวท้ายไม่ใช่สระ/วรรณยุกต์ลอย ๆ
  const view = await svc.getProductView(amulet.id);
  assert.ok(view.reviews.some((r) => r.buyer === "ส***ย"));
  const json = JSON.stringify(view) + JSON.stringify(await REV.listReviews({ productId: amulet.id }, { sort: "lowest" }));
  assert.ok(!json.includes("@rev.test"), "no emails");
  assert.ok(!json.includes(order1.id), "no order ids");
});

// ----------------------------------------------------------------- รูป
test("รูปรีวิว: สูงสุด 3 รูป · ต้องเป็นรูปของตัวเองที่อัปโหลดจริง · ใช้ซ้ำข้ามรีวิวไม่ได้", async () => {
  assert.equal(await code(() => REV.saveReviewPhoto(stranger, PNG)), "no_reviewable_orders");
  assert.equal(await code(() => REV.saveReviewPhoto(buyer, Buffer.from("<html>"))), "bad_image_type");
  const photos = [];
  for (let i = 0; i < 4; i++) photos.push(await REV.saveReviewPhoto(buyer, PNG));
  const o = await buy(buyer, [{ productId: candle.id, qty: 1 }]);
  assert.equal(await code(() => svc.reviewOrder(buyer, o.id, { rating: 5, photos })), "too_many_photos");
  assert.equal(await code(() => svc.reviewOrder(buyer, o.id, { rating: 5, photos: [photos[0], photos[0]] })), "bad_photos");
  assert.equal(await code(() => svc.reviewOrder(buyer, o.id, { rating: 5, photos: ["/uploads/aaaaaaaaaaaaaaaaaaaaaaaa.png"] })), "image_not_found");
  assert.equal(await code(() => svc.reviewOrder(buyer, o.id, { rating: 5, photos: ["https://evil.example/x.png"] })), "bad_photos");
  // รูปของคนอื่น
  const other = await REV.saveReviewPhoto(buyer2, PNG);
  assert.equal(await code(() => svc.reviewOrder(buyer, o.id, { rating: 5, photos: [other] })), "image_not_found");
  // รูปสินค้าของผู้ขาย (คนละตาราง) ใช้เป็นรูปรีวิวไม่ได้
  assert.equal(await code(() => svc.reviewOrder(buyer, o.id, { rating: 5, photos: [saveImage(PNG)] })), "image_not_found");

  const r = await svc.reviewOrder(buyer, o.id, { rating: 5, photos: photos.slice(0, 3) });
  assert.equal(r.photos.length, 3);
  const o2 = await buy(buyer, [{ productId: candle.id, qty: 1 }]);
  assert.equal(await code(() => svc.reviewOrder(buyer, o2.id, { rating: 5, photos: [photos[0]] })), "image_not_found");
  // แก้รีวิว: เอารูปออก 1 → ไฟล์ถูกลบ · ใส่รูปที่ 4 แทนได้
  const up = await REV.updateReview(buyer, r.id, { photos: [photos[1], photos[2], photos[3]] });
  assert.deepEqual(up.photos, [photos[1], photos[2], photos[3]]);
  assert.equal(imageExists(photos[0]), false);
  const sum = await REV.reviewSummary({ productId: candle.id });
  assert.ok(sum.withPhotos >= 1);
  const withPhotos = await REV.listReviews({ productId: candle.id }, { sort: "photos" });
  assert.ok(withPhotos.reviews.length >= 1 && withPhotos.reviews.every((x) => x.photos.length > 0));
  // ลบรีวิว → ไฟล์รูปถูกลบด้วย
  await REV.deleteReview(buyer, r.id);
  assert.equal(imageExists(photos[1]), false);
  // รูปที่อัปโหลดแล้วไม่ใช้ → ถูกเก็บกวาดหลัง 1 วัน
  assert.ok((await REV.sweepReviewUploads(Date.now() + 2 * 24 * 3600 * 1000)) >= 1);
  assert.equal(imageExists(other), false);
});

// ----------------------------------------------------------------- แก้ / ลบ
test("แก้ได้ภายใน 30 วัน (เฉพาะเจ้าของ) · ลบแล้วรีวิวซ้ำไม่ได้", async () => {
  assert.equal(await code(() => REV.updateReview(buyer2, review1.id, { rating: 1 })), "review_not_found");
  assert.equal(await code(() => REV.updateReview(buyer, review1.id, {})), "nothing_to_update");
  const up = await REV.updateReview(buyer, review1.id, { rating: 4, comment: "แก้แล้ว" });
  assert.equal(up.rating, 4);
  assert.ok(up.editedAt);
  await assertConsistent(amulet.id, shop.id);

  await db.q(`update reviews set created_at = now() - interval '31 days' where id = $1`, [review1.id]);
  assert.equal(await code(() => REV.updateReview(buyer, review1.id, { rating: 2 })), "edit_window_closed");
  assert.equal((await svc.getOrder(buyer, order1.id)).reviews[0].canEdit, false);

  assert.equal(await code(() => REV.deleteReview(buyer2, review1.id)), "review_not_found");
  await REV.deleteReview(buyer, review1.id);
  assert.equal(await code(() => REV.deleteReview(buyer, review1.id)), "review_not_found");
  assert.equal(await code(() => svc.reviewOrder(buyer, order1.id, { rating: 5 })), "already_reviewed");
  assert.ok(!(await svc.getProductView(amulet.id)).reviews.some((r) => r.id === review1.id));
  await assertConsistent(amulet.id, shop.id);
});

// ----------------------------------------------------------------- ผู้ขายตอบ
test("ผู้ขายตอบได้เฉพาะรีวิวของร้านตัวเอง · 1 คำตอบ (แก้ทับ/ลบได้)", async () => {
  const o = await buy(buyer2, [{ productId: amulet.id, qty: 1 }]);
  const r = await svc.reviewOrder(buyer2, o.id, { rating: 3, comment: "พอใช้" });
  assert.equal(await code(() => REV.replyToReview(seller2, r.id, "ขอบคุณ")), "review_not_found");
  assert.equal(await code(() => REV.replyToReview(buyer2, r.id, "ตอบเอง")), "review_not_found");
  assert.equal(await code(() => REV.replyToReview(admin, r.id, "แอดมิน")), "review_not_found");
  assert.equal(await code(() => REV.replyToReview(seller, r.id, "   ")), "reply_length");
  assert.equal(await code(() => REV.replyToReview(seller, r.id, "x".repeat(1001))), "reply_length");
  const a = await REV.replyToReview(seller, r.id, "ขอบคุณค่ะ <i>ครั้งหน้า</i>จะดีกว่านี้");
  assert.equal(a.reply.text, "ขอบคุณค่ะ ครั้งหน้า จะดีกว่านี้");
  const b = await REV.replyToReview(seller, r.id, "แก้คำตอบ");
  assert.equal(b.reply.text, "แก้คำตอบ");
  assert.equal((await REV.listReviews({ productId: amulet.id })).reviews.find((x) => x.id === r.id).reply.text, "แก้คำตอบ");
  const mine = await REV.listShopReviews(shop, { filter: "unreplied" });
  assert.ok(!mine.reviews.some((x) => x.id === r.id));
  await REV.deleteReply(seller, r.id);
  assert.equal(await code(() => REV.deleteReply(seller, r.id)), "no_reply");
  assert.ok((await REV.listShopReviews(shop, { filter: "unreplied" })).reviews.some((x) => x.id === r.id));
});

// ----------------------------------------------------------------- รายงาน + แอดมิน
test("รายงานรีวิว → แอดมินซ่อน (ต้องมีเหตุผล, audit) → คะแนนรวมไม่นับ → คืนได้", async () => {
  const o = await buy(stranger, [{ productId: candle.id, qty: 1 }]);
  const r = await svc.reviewOrder(stranger, o.id, { rating: 1, comment: "สแปม โทรหาเบอร์นี้" });
  const before = await prod(candle.id);

  assert.equal(await code(() => REV.reportReview(stranger, r.id, { reason: "spam" })), "own_review");
  assert.equal(await code(() => REV.reportReview(buyer, r.id, { reason: "nope" })), "bad_reason");
  await REV.reportReview(buyer, r.id, { reason: "spam", detail: "โฆษณา" });
  assert.equal(await code(() => REV.reportReview(buyer, r.id, { reason: "spam" })), "already_reported");
  await REV.reportReview(seller, r.id, { reason: "fake" }); // เจ้าของร้านรายงานได้
  const queue = await REV.adminListReviews({ queue: "open" });
  const q = queue.find((x) => x.id === r.id);
  assert.equal(q.reports.length, 2);
  assert.equal(q.buyerEmail, stranger.email); // แอดมินเห็นอีเมล
  assert.equal(await REV.openReviewReports(), queue.length);

  assert.equal(await code(() => REV.moderateReview(admin, r.id, "hide", "")), "reason_required");
  assert.equal(await code(() => REV.moderateReview(admin, r.id, "nuke", "x")), "bad_action");
  const hidden = await REV.moderateReview(admin, r.id, "hide", "สแปม/ข้อมูลติดต่อ");
  assert.equal(hidden.status, "hidden");
  const p = await prod(candle.id);
  assert.equal(p.ratingCount, before.ratingCount - 1);
  await assertConsistent(candle.id, shop.id);
  assert.ok(!(await REV.listReviews({ productId: candle.id })).reviews.some((x) => x.id === r.id));
  assert.ok(!(await REV.adminListReviews({ queue: "open" })).some((x) => x.id === r.id));
  assert.ok((await REV.adminListReviews({ queue: "hidden" })).some((x) => x.id === r.id));
  // คนเขียนยังเห็นรีวิวตัวเองว่าถูกซ่อน · แก้ไม่ได้ · คนอื่นรายงานไม่ได้แล้ว
  const own = (await svc.getOrder(stranger, o.id)).reviews[0];
  assert.equal(own.status, "hidden");
  assert.equal(await code(() => REV.updateReview(stranger, r.id, { rating: 5 })), "review_hidden");
  assert.equal(await code(() => REV.reportReview(buyer2, r.id, { reason: "spam" })), "review_not_found");
  const aud = await db.one(`select * from audit where action = 'review.hide' and target = $1`, [r.id]);
  assert.equal(aud.actor, admin.email);
  assert.equal(aud.detail.reason, "สแปม/ข้อมูลติดต่อ");

  assert.equal(await code(() => REV.moderateReview(admin, r.id, "hide", "ซ้ำ")), "bad_review_status");
  assert.equal(await code(() => REV.moderateReview(admin, r.id, "restore", "")), "reason_required");
  await REV.moderateReview(admin, r.id, "restore", "ตรวจแล้วไม่ผิด");
  assert.equal((await prod(candle.id)).ratingCount, before.ratingCount);
  await assertConsistent(candle.id, shop.id);
  assert.ok(await db.one(`select 1 from audit where action = 'review.restore' and target = $1`, [r.id]));

  // ปิดเรื่องโดยไม่ซ่อน
  await REV.reportReview(buyer2, r.id, { reason: "offensive" });
  await REV.moderateReview(admin, r.id, "dismiss");
  assert.equal(await code(() => REV.moderateReview(admin, r.id, "dismiss")), "no_open_reports");
  assert.equal((await REV.listReviews({ productId: candle.id })).reviews.some((x) => x.id === r.id), true);
});

test("แอดมินตัดสินรีวิวในร้านของตัวเองไม่ได้ (เมื่อมีแอดมินคนอื่น)", async () => {
  let ashop = await svc.applyShop(admin, { name: "Admin Shop", category: "other" });
  ashop = await svc.moderateShop(admin2, ashop.id, "approve");
  const p = await svc.createProductFor(ashop, { type: "product", title: "Admin item", category: "other", price: 10, stock: 10, status: "active" }, opts);
  OWNERS.set(ashop.id, admin);
  const o = await buy(buyer2, [{ productId: p.id, qty: 1 }], ashop);
  const r = await svc.reviewOrder(buyer2, o.id, { rating: 1 });
  await REV.reportReview(stranger, r.id, { reason: "spam" });
  assert.equal(await code(() => REV.moderateReview(admin, r.id, "hide", "ไม่ชอบ")), "conflict_of_interest");
  await REV.moderateReview(admin2, r.id, "hide", "สแปม");
});

// ----------------------------------------------------------------- เรียง / แบ่งหน้า
test("รายการรีวิว: เรียงใหม่สุด/สูงสุด/ต่ำสุด/มีรูป และแบ่งหน้า", async () => {
  const all = await REV.listReviews({ productId: crystal.id }, { limit: 100 });
  const hi = await REV.listReviews({ productId: crystal.id }, { sort: "highest", limit: 100 });
  const lo = await REV.listReviews({ productId: crystal.id }, { sort: "lowest", limit: 100 });
  assert.equal(hi.reviews.length, all.total);
  for (let i = 1; i < hi.reviews.length; i++) assert.ok(hi.reviews[i - 1].rating >= hi.reviews[i].rating);
  for (let i = 1; i < lo.reviews.length; i++) assert.ok(lo.reviews[i - 1].rating <= lo.reviews[i].rating);
  for (let i = 1; i < all.reviews.length; i++) assert.ok(all.reviews[i - 1].createdAt >= all.reviews[i].createdAt);
  const p1 = await REV.listReviews({ productId: crystal.id }, { limit: 4, page: 1 });
  const p2 = await REV.listReviews({ productId: crystal.id }, { limit: 4, page: 2 });
  assert.equal(p1.pages, Math.ceil(all.total / 4));
  assert.equal(new Set([...p1.reviews, ...p2.reviews].map((r) => r.id)).size, 8);
  const far = await REV.listReviews({ productId: crystal.id }, { limit: 4, page: 99 });
  assert.deepEqual([far.reviews.length, far.total], [0, all.total]);
  assert.equal((await REV.listReviews({ productId: crystal.id }, { sort: "'; drop table reviews; --" })).sort, "newest");
});

// ----------------------------------------------------------------- ผ่าน HTTP (router จริง, auth จำลอง)
const users = { buyer, buyer2, stranger, seller, seller2, admin };
const app = express();
app.use(express.json());
app.use(
  "/api/market",
  createMarketRouter({
    auth: (req, res, next) => {
      const u = users[String(req.get("authorization") || "").replace(/^Bearer /, "")];
      if (!u) return res.status(401).json({ error: "unauthorized" });
      req.user = u;
      next();
    },
    requireAdmin: (req, res, next) => (req.user?.role === "admin" ? next() : res.status(403).json({ error: "forbidden" })),
  })
);
const server = await new Promise((ok) => {
  const s = app.listen(0, "127.0.0.1", () => ok(s));
});
after(() => server.close());
const BASE = `http://127.0.0.1:${server.address().port}/api/market`;
async function call(method, path, { as, body, raw, type } = {}) {
  const headers = {};
  if (as) headers.authorization = `Bearer ${as}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  if (raw) headers["content-type"] = type;
  const res = await fetch(BASE + path, { method, headers, body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined) });
  return { status: res.status, data: await res.json().catch(() => null) };
}

test("API: อ่านรีวิวสาธารณะ / สิทธิ์ผู้ขาย-แอดมิน / อัปโหลดรูป / หน้าสาธารณะมีสรุปคะแนน", async () => {
  const pub = await call("GET", `/products/${amulet.id}/reviews?sort=highest&limit=5`);
  assert.equal(pub.status, 200);
  assert.deepEqual(Object.keys(pub.data.summary.histogram), ["1", "2", "3", "4", "5"]);
  assert.ok(pub.data.reviews.length > 0);
  assert.ok(!JSON.stringify(pub.data).includes("@"));
  assert.equal((await call("GET", `/products/prd_nope/reviews`)).status, 404);
  assert.equal((await call("GET", `/shops/${shop.slug}/reviews`)).status, 200);

  const page = await call("GET", `/public/products/${amulet.id}?rsort=lowest&rpage=1`);
  assert.equal(page.status, 200);
  assert.equal(page.data.reviewPaging.sort, "lowest");
  assert.equal(page.data.reviewSummary.count, (await prod(amulet.id)).ratingCount);
  assert.ok(!JSON.stringify(page.data).includes("@"));

  // เจ้าของร้านเท่านั้นดูรายการรีวิวของร้าน · แอดมินเท่านั้นดูคิว
  assert.equal((await call("GET", "/seller/reviews", { as: "buyer" })).status, 403);
  const sr = await call("GET", "/seller/reviews", { as: "seller" });
  assert.equal(sr.status, 200);
  assert.ok(sr.data.reviews.every((r) => r.productId === amulet.id || r.productId === candle.id));
  assert.equal((await call("GET", "/admin/reviews", { as: "seller" })).status, 403);
  assert.equal((await call("GET", "/admin/reviews", { as: "admin" })).status, 200);
  assert.equal((await call("POST", `/admin/reviews/${sr.data.reviews[0].id}/hide`, { as: "buyer", body: { reason: "x" } })).status, 403);

  // ตอบรีวิวของร้านอื่นไม่ได้ (404 ไม่บอกว่ามีอยู่)
  assert.equal((await call("PUT", `/reviews/${sr.data.reviews[0].id}/reply`, { as: "seller2", body: { text: "hi" } })).status, 404);
  assert.equal((await call("PUT", `/reviews/${sr.data.reviews[0].id}/reply`, { as: "seller", body: { text: "ขอบคุณครับ" } })).status, 200);

  // อัปโหลดรูปรีวิว: ไม่ล็อกอิน = 401 · ไฟล์ไม่ใช่รูป = 415 · สำเร็จ = path
  assert.equal((await call("POST", "/reviews/uploads", { raw: PNG, type: "image/png" })).status, 401);
  assert.equal((await call("POST", "/reviews/uploads", { as: "buyer", raw: Buffer.from("GIF89a....."), type: "image/png" })).status, 415);
  const up = await call("POST", "/reviews/uploads", { as: "buyer", raw: PNG, type: "image/png" });
  assert.equal(up.status, 201);
  assert.match(up.data.path, /^\/uploads\/[0-9a-f]{24}\.png$/);

  // รีวิวผ่าน API + รายงานผ่าน API
  const o = await buy(buyer, [{ productId: candle.id, qty: 1 }]);
  const created = await call("POST", `/orders/${o.id}/review`, { as: "buyer", body: { rating: 5, comment: "ดีมาก", photos: [up.data.path] } });
  assert.equal(created.status, 200, JSON.stringify(created.data));
  assert.equal(created.data.review.buyer, "ส***ย");
  assert.equal((await call("POST", `/reviews/${created.data.review.id}/report`, { as: "buyer2", body: { reason: "spam" } })).status, 201);
  assert.equal((await call("PUT", `/reviews/${created.data.review.id}`, { as: "buyer2", body: { rating: 1 } })).status, 404);
  assert.equal((await call("DELETE", `/reviews/${created.data.review.id}`, { as: "buyer2" })).status, 404);
});

test("API: จำกัดความถี่การรายงานรีวิว", async () => {
  process.env.MARKET_RATE_LIMIT = "on";
  try {
    const target = (await REV.listReviews({ productId: crystal.id }, { limit: 1 })).reviews[0].id;
    let last;
    for (let i = 0; i < 21; i++) last = await call("POST", `/reviews/${target}/report`, { as: "stranger", body: { reason: "spam" } });
    assert.equal(last.status, 429);
    assert.equal(last.data.error, "rate_limited");
  } finally {
    process.env.MARKET_RATE_LIMIT = "off";
  }
});
