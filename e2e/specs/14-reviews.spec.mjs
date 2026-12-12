// รีวิวสินค้า: ออเดอร์สำเร็จ → ผู้ซื้อเขียนรีวิว (ดาว + ข้อความ + รูป) จากหน้าคำสั่งซื้อ
// → ดาวขึ้นบนการ์ด/หน้าสินค้า + หน้าสาธารณะ (JSON-LD) → ผู้ขายตอบกลับจากแดชบอร์ด → คำตอบขึ้นใต้รีวิว
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { APP, PNG, openPage, closeBrowser, loginUI, makeUser, gotoSection, axe, call, seedShop } from "../lib.mjs";

const COMMENT = "Beautiful stone, arrived well packed.";
const REPLY = "Thank you so much for your kind words!";
let S, buyer, order;
const TITLE = `Review Stone ${Date.now().toString(36)}`;

// เปิดหน้าสินค้าในแอปแบบผู้ใช้จริง: ค้นหา → กดการ์ด
async function openProduct(page) {
  await gotoSection(page, "market");
  const browse = page.getByRole("button", { name: /^browse$/i }).first();
  if (await browse.count()) await browse.click();
  await page.getByRole("searchbox").fill(TITLE);
  const card = page.getByText(TITLE).first();
  await card.waitFor({ timeout: 10_000 });
  await card.click();
}

before(async () => {
  S = await seedShop();
  const ren = await call("PUT", `/api/market/seller/products/${S.product.id}`, { token: S.seller.token, body: { title: TITLE } });
  assert.equal(ren.status, 200, JSON.stringify(ren.data));
  buyer = await makeUser("Rin Reviewer", "reviewer");
  await call("POST", "/api/admin/wallet/grant", { token: S.admin, body: { email: buyer.email, tokens: 100, note: "e2e" } });
  await call("POST", "/api/market/cart/items", { token: buyer.token, body: { productId: S.product.id, qty: 1 } });
  const ship = { name: "Rin Reviewer", phone: "0899999999", address: "1 Test Road, Pathum Wan, Bangkok 10330" };
  const c = await call("POST", "/api/market/orders/checkout", { token: buyer.token, body: { shopId: S.shop.id, shipping: ship, idempotencyKey: `rev-${Date.now()}` } });
  assert.equal(c.status, 201, JSON.stringify(c.data));
  order = c.data.order;
  // ยังไม่จบ → รีวิวไม่ได้
  assert.equal((await call("POST", `/api/market/orders/${order.id}/review`, { token: buyer.token, body: { rating: 5 } })).data.error, "order_not_completed");
  for (const a of ["accept", "ship", "deliver"]) {
    const r = await call("POST", `/api/market/orders/${order.id}/${a}`, { token: S.seller.token, body: { carrier: "kex", trackingNo: "E2EREV123" } });
    assert.equal(r.status, 200, `${a}: ${JSON.stringify(r.data)}`);
  }
  const done = await call("POST", `/api/market/orders/${order.id}/complete`, { token: buyer.token });
  assert.equal(done.data.order.status, "completed");
});
after(closeBrowser);

test("ผู้ซื้อเขียนรีวิวจากหน้าคำสั่งซื้อ → ดาวขึ้นบนหน้าสินค้า", async () => {
  const page = await openPage("desktop", { lang: "en" });
  await loginUI(page, buyer.email);
  await gotoSection(page, "market");
  await page.getByRole("button", { name: /my orders/i }).first().click();
  // รายการคำสั่งซื้อบอกว่ายังรีวิวได้
  const row = page.getByRole("button", { name: /write a review/i }).first();
  await row.waitFor({ timeout: 10_000 });
  await row.click();

  const form = page.locator("[data-review-form]").first();
  await form.waitFor({ timeout: 10_000 });
  assert.deepEqual(await axe(page, { include: "[data-order-reviews]" }), []);
  await form.getByRole("radio", { name: /5 stars/i }).click();
  await form.getByLabel(/your review/i).fill(COMMENT);
  await form.locator("input[type=file]").setInputFiles({ name: "stone.png", mimeType: "image/png", buffer: PNG });
  await form.getByRole("img", { name: /review photo 1/i }).waitFor({ timeout: 10_000 });
  await form.getByRole("button", { name: /post review/i }).click();
  await page.getByText(/thanks for your review/i).waitFor({ timeout: 10_000 });
  // หลังส่ง: เห็นรีวิวของตัวเอง แก้ไขได้ (ภายใน 30 วัน)
  await page.getByRole("button", { name: /^edit$/i }).waitFor({ timeout: 10_000 });
  await page.getByText(COMMENT).first().waitFor();

  // หน้าสินค้าในแอป: สรุปคะแนน 5.0 + รีวิวพร้อมรูป ชื่อปิดบัง
  await openProduct(page);
  const reviews = page.locator("[data-product-reviews]");
  await reviews.waitFor({ timeout: 15_000 });
  await reviews.locator("[data-review-summary]").waitFor();
  assert.match(await reviews.locator("[data-review-summary]").innerText(), /5\.0/);
  await reviews.getByText(COMMENT).waitFor();
  assert.match(await reviews.locator("[data-review-id]").first().innerText(), /R\*\*\*r/);
  assert.equal(await reviews.getByRole("button", { name: /view photo 1 larger/i }).count(), 1);
  assert.ok(!(await reviews.innerText()).includes("@"), "no email shown");
  assert.deepEqual(await axe(page, { include: "[data-product-reviews]" }), []);

  // การ์ดในแคตตาล็อกมีดาว
  await page.getByRole("button", { name: /^back$/i }).first().click();
  await page.getByRole("searchbox").fill(TITLE);
  const card = page.locator("[data-card-rating]").first();
  await card.waitFor({ timeout: 10_000 });
  assert.match((await card.getAttribute("aria-label")) || "", /5\.0 out of 5 from 1 review/);

  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("หน้าสาธารณะ: สรุปคะแนน + รีวิว + JSON-LD aggregateRating/review", async () => {
  const page = await openPage("iphone", { lang: "en" });
  await page.goto(`${APP}/product/${encodeURIComponent(S.product.id)}?lang=en`);
  await page.locator("#reviews").getByText(COMMENT).waitFor({ timeout: 15_000 });
  const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').first().textContent());
  assert.equal(ld.aggregateRating.ratingValue, 5);
  assert.equal(ld.aggregateRating.reviewCount, 1);
  assert.equal(ld.review.length, 1);
  assert.equal(ld.review[0].reviewRating.ratingValue, 5);
  assert.match(ld.review[0].author.name, /^R\*\*\*r$/);
  assert.deepEqual(await axe(page, { include: "#reviews" }), []);
  await page.ctx.close();
});

test("ผู้ขายตอบรีวิวจากแดชบอร์ด → คำตอบขึ้นใต้รีวิวบนหน้าสินค้า", async () => {
  const page = await openPage("iphone", { lang: "en", theme: "dark" });
  await loginUI(page, S.seller.email);
  await gotoSection(page, "market");
  await page.getByRole("button", { name: /my shop/i }).first().click();
  await page.getByRole("button", { name: /^reviews/i }).first().click();
  const list = page.locator("[data-seller-reviews]");
  await list.getByText(COMMENT).waitFor({ timeout: 10_000 });
  await list.getByRole("button", { name: /^reply$/i }).first().click();
  await list.getByLabel(/public reply/i).fill(REPLY);
  await list.locator("[data-reply-box]").getByRole("button", { name: /^reply$/i }).click();
  await list.getByText(REPLY).waitFor({ timeout: 10_000 });
  assert.deepEqual(await axe(page, { include: "[data-seller-reviews]" }), []);

  await openProduct(page);
  const reviews = page.locator("[data-product-reviews]");
  await reviews.getByText(REPLY).waitFor({ timeout: 15_000 });
  await reviews.getByText(/reply from the shop/i).waitFor();
  // เจ้าของร้านไม่เห็นปุ่มรายงานรีวิวในสินค้าของตัวเอง
  assert.equal(await reviews.getByRole("button", { name: /report this review/i }).count(), 0);

  const api = await call("GET", `/api/market/products/${S.product.id}/reviews`);
  assert.equal(api.data.reviews[0].reply.text, REPLY);
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});
