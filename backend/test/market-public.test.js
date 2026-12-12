// หน้าสาธารณะของตลาด (/api/market/public/*) — ใช้ทำหน้าแชร์ลิงก์ / SEO / sitemap
// ตรวจว่า: ไม่มีข้อมูลลับหลุด (payoutInfo / อีเมล / ยอดเงิน / สถานะภายใน)
//          ร้านที่ยังไม่อนุมัติ / ถูกระงับ และสินค้าที่ซ่อน / ร่าง = 404 เสมอ แม้แนบ token เจ้าของหรือแอดมินมา
//          มีตัวจำกัดความถี่ต่อ IP
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import { memoryDb, makeUser } from "./helpers.js";

process.env.UPLOAD_DIR = join(mkdtempSync(join(tmpdir(), "selene-pub-")), "uploads");
process.env.MARKET_RATE_LIMIT = "off"; // เปิดเฉพาะเทสต์ตัวจำกัดความถี่ (ท้ายไฟล์)
process.env.MARKET_PUBLIC_RATE_MAX = "5";
const db = await memoryDb();
const svc = await import("../src/market/service.js");
const { saveImage, imageExists } = await import("../src/market/uploads.js");
const { createMarketRouter } = await import("../src/market/routes.js");

const admin = await makeUser(db, "admin@x.com", "admin");
const seller = await makeUser(db, "seller@x.com");
const seller2 = await makeUser(db, "pending-owner@x.com");
const seller3 = await makeUser(db, "suspended-owner@x.com");
const opts = { imageExists };
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAYAAAD+Bd/7AAAAKUlEQVR4AczKoQ0AAAgDQdIFWYBh8KyKxhZbh+WTc4/2pKoYKtjRh2EBAAD//6VB+skAAAAGSURBVAMA1XUWZdSSqH4AAAAASUVORK5CYII=", "base64");

// ร้านที่อนุมัติแล้ว + ตั้งบัญชีรับเงินไว้ (ต้องไม่หลุดออกไปหน้าสาธารณะ)
let shop = await svc.applyShop(seller, { name: "ร้านจันทร์เพ็ญ", description: "ของมงคล", category: "amulet" });
shop = await svc.moderateShop(admin, shop.id, "approve");
shop = await svc.updateOwnShop(shop, { payoutInfo: { bankName: "KBank", accountName: "สมชาย ใจดี", accountNo: "123-4-56789-0" } });
const image = saveImage(png);
const active = await svc.createProductFor(shop, { type: "product", title: "พระจันทร์เสี้ยว", category: "amulet", price: 500, stock: 2, images: [image], status: "active" }, opts);
const hidden = await svc.createProductFor(shop, { type: "product", title: "ของซ่อน", category: "amulet", price: 50, status: "hidden" }, opts);
const draft = await svc.createProductFor(shop, { type: "product", title: "ร่าง", category: "other", price: 10 }, opts);

// ร้านที่ยังรออนุมัติ
const pending = await svc.applyShop(seller2, { name: "ร้านรออนุมัติ", category: "crystal" });

// ร้านที่เคยอนุมัติ มีสินค้า แล้วถูกระงับ
let suspended = await svc.applyShop(seller3, { name: "ร้านโดนระงับ", category: "ritual" });
suspended = await svc.moderateShop(admin, suspended.id, "approve");
const suspendedItem = await svc.createProductFor(suspended, { type: "service", title: "พิธีแก้ชง", category: "ritual", price: 300, status: "active" }, opts);
suspended = await svc.moderateShop(admin, suspended.id, "suspend", "ผิดกฎ");

// เซิร์ฟเวอร์จริงของ router ตลาด — auth จำลอง: header X-Test-User = อีเมลผู้ใช้ (แทน token)
const users = { [admin.email]: admin, [seller.email]: seller, [seller3.email]: seller3 };
const auth = (req, res, next) => {
  req.user = users[req.headers["x-test-user"]];
  return req.user ? next() : res.status(401).json({ error: "unauthorized" });
};
let server, BASE;
before(async () => {
  const app = express();
  app.use("/api/market", createMarketRouter({ auth, requireAdmin: (req, res, next) => next() }));
  await new Promise((r) => (server = app.listen(0, "127.0.0.1", r)));
  BASE = `http://127.0.0.1:${server.address().port}/api/market/public`;
});
after(() => server?.close());

async function get(path, as) {
  const res = await fetch(BASE + path, { headers: as ? { Authorization: "Bearer x", "X-Test-User": as } : {} });
  const text = await res.text();
  return { status: res.status, text, data: JSON.parse(text), cache: res.headers.get("cache-control") || "" };
}

// สิ่งที่ห้ามโผล่ในคำตอบสาธารณะเด็ดขาด
function assertNoLeak(text) {
  for (const bad of ["payoutInfo", "accountNo", "1234567890", "KBank", "balance", "ownerEmail", "owner_email", "statusReason", "@x.com", "ผิดกฎ", "isOwner"]) {
    assert.ok(!text.includes(bad), `response leaks "${bad}": ${text.slice(0, 300)}`);
  }
}

test("หน้าร้านสาธารณะ: ฟิลด์ตาม whitelist เท่านั้น + เฉพาะสินค้าที่เปิดขาย", async () => {
  const r = await get(`/shops/${encodeURIComponent(shop.slug)}`);
  assert.equal(r.status, 200);
  assertNoLeak(r.text);
  assert.match(r.cache, /public/);
  assert.deepEqual(Object.keys(r.data).sort(), ["products", "reviews", "shop"]);
  assert.deepEqual(Object.keys(r.data.shop).sort(), ["category", "createdAt", "description", "name", "ratingAvg", "ratingCount", "slug"]);
  assert.deepEqual(r.data.products.map((p) => p.id), [active.id]);
  const p = r.data.products[0];
  assert.deepEqual(
    Object.keys(p).sort(),
    ["category", "createdAt", "description", "hasVariants", "id", "images", "inStock", "price", "ratingAvg", "ratingCount", "soldCount", "title", "type"]
  );
  assert.equal(p.inStock, true);
  assert.deepEqual(p.images, [image]);
});

test("หน้าสินค้าสาธารณะ: สินค้า active ของร้านที่อนุมัติ", async () => {
  const r = await get(`/products/${active.id}`);
  assert.equal(r.status, 200);
  assertNoLeak(r.text);
  assert.equal(r.data.product.title, "พระจันทร์เสี้ยว");
  assert.equal(r.data.product.price, 500);
  assert.deepEqual(r.data.product.variants, []);
  assert.equal(r.data.shop.slug, shop.slug);
  assert.ok(!("shopId" in r.data.product) && !("stock" in r.data.product) && !("status" in r.data.product));
});

test("สินค้าที่ซ่อน / ร่าง = 404 แม้เจ้าของร้านหรือแอดมินแนบ token มา", async () => {
  for (const id of [hidden.id, draft.id]) {
    for (const as of [undefined, seller.email, admin.email]) {
      const r = await get(`/products/${id}`, as);
      assert.equal(r.status, 404, `${id} as ${as}`);
      assert.equal(r.data.error, "product_not_found");
      assert.ok(!/public/.test(r.cache), "404 must not be publicly cached");
      assert.ok(!r.text.includes("ของซ่อน") && !r.text.includes("ร่าง"));
    }
  }
  assert.equal((await get(`/products/prd_doesnotexist`)).status, 404);
});

test("ร้านที่รออนุมัติ / ถูกระงับ = 404 และสินค้าของร้านที่ถูกระงับก็ 404", async () => {
  for (const as of [undefined, seller3.email, admin.email]) {
    assert.equal((await get(`/shops/${encodeURIComponent(pending.slug)}`, as)).status, 404);
    const s = await get(`/shops/${encodeURIComponent(suspended.slug)}`, as);
    assert.equal(s.status, 404);
    assert.equal(s.data.error, "shop_not_found");
    assertNoLeak(s.text);
    assert.equal((await get(`/products/${suspendedItem.id}`, as)).status, 404);
  }
  assert.equal((await get(`/shops/no-such-shop`)).status, 404);
});

test("sitemap: เฉพาะร้านที่อนุมัติ + สินค้าที่เปิดขาย ไม่มีข้อมูลอื่น", async () => {
  const r = await get(`/sitemap`);
  assert.equal(r.status, 200);
  assertNoLeak(r.text);
  assert.deepEqual(r.data.shops.map((s) => s.slug), [shop.slug]);
  assert.deepEqual(r.data.products.map((p) => p.id), [active.id]);
  assert.deepEqual(Object.keys(r.data.shops[0]).sort(), ["slug", "updatedAt"]);
  assert.deepEqual(Object.keys(r.data.products[0]).sort(), ["id", "updatedAt"]);
});

test("จำกัดความถี่ต่อ IP (MARKET_PUBLIC_RATE_MAX)", async () => {
  process.env.MARKET_RATE_LIMIT = "on";
  try {
    const codes = [];
    for (let i = 0; i < 7; i++) codes.push((await get(`/products/${active.id}`)).status);
    assert.deepEqual(codes.slice(0, 5), [200, 200, 200, 200, 200]);
    assert.equal(codes[6], 429);
  } finally {
    process.env.MARKET_RATE_LIMIT = "off";
  }
});
