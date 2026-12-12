// E2E (Lab 10): เปิดเซิร์ฟเวอร์จริง แล้วเดินครบ flow ผ่าน HTTP
// สมัครขาย → อนุมัติ → อัปโหลดรูป → ลงสินค้า → ซื้อ → ส่ง → รับ → รีวิว → ถอนเงิน
// พร้อมเช็คช่องโหว่ IDOR (เปลี่ยน id เพื่อเข้าถึงของคนอื่น) ทุกกลุ่ม route
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "selene-e2e-"));
const PORT = 20000 + Math.floor(Math.random() * 20000);
const BASE = `http://127.0.0.1:${PORT}`;
let server;

before(async () => {
  server = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: {
      ...process.env,
      DATA_DIR: "memory", // PostgreSQL ในหน่วยความจำ (เร็วกว่า ไม่ทิ้งไฟล์)
      UPLOAD_DIR: join(dir, "uploads"),
      PORT: String(PORT),
      JWT_SECRET: "e2e-secret",
      SEED_ADMIN: "on",
      SEED_ADMIN_EMAIL: "admin",
      SEED_ADMIN_PASSWORD: "admin",
      MARKET_RATE_LIMIT: "off",
      MARKET_COMMISSION_RATE: "0.10",
      FREE_SHIPPING_MIN: "1",
      ANTHROPIC_API_KEY: "",
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; i < 600; i++) { // PGlite เริ่มครั้งแรก ~5–10 วิ (นานขึ้นเมื่อหลายเทสต์เปิดพร้อมกัน)
    try {
      if ((await fetch(`${BASE}/api/health`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("server did not start");
});
after(() => {
  server?.kill();
  rmSync(dir, { recursive: true, force: true });
});

async function call(method, path, { token, body, headers = {}, raw } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(raw ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {}
  return { status: res.status, data };
}

async function login(email, password) {
  const r = await call("POST", "/api/auth/login", { body: { email, password } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return r.data.accessToken;
}
async function signup(name, email) {
  const pw = "Selene1234";
  const r = await call("POST", "/api/auth/register", { body: { name, email, password: pw, acceptTerms: true } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await call("POST", "/api/auth/verify", { body: { token: r.data.verifyToken } });
  return login(email, pw);
}

const T = {};
const S = {};
const ship = { name: "ผู้ซื้อ อีทูอี", phone: "0899999999", address: "1 ถนนทดสอบ แขวงทดสอบ กรุงเทพฯ" };
// รูป PNG จริงขนาด 8×6 — เซิร์ฟเวอร์ตรวจโครงสร้างไฟล์ทั้งไฟล์ (ตอนลบ metadata) จึงใช้ไฟล์ปลอมที่มีแค่หัวไฟล์ไม่ได้แล้ว
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAYAAAD+Bd/7AAAAKUlEQVR4AczKoQ0AAAgDQdIFWYBh8KyKxhZbh+WTc4/2pKoYKtjRh2EBAAD//6VB+skAAAAGSURBVAMA1XUWZdSSqH4AAAAASUVORK5CYII=", "base64");

test("เตรียมผู้ใช้: แอดมิน, ผู้ขาย, ผู้ซื้อ, คนนอก", async () => {
  T.admin = await login("admin", "admin");
  T.seller = await signup("Seller", "seller@e2e.test");
  T.buyer = await signup("Buyer", "buyer@e2e.test");
  T.stranger = await signup("Stranger", "stranger@e2e.test");
  const g = await call("POST", "/api/admin/wallet/grant", { token: T.admin, body: { email: "buyer@e2e.test", tokens: 2000, note: "seed test balance" } });
  assert.equal(g.status, 200);
});

test("Lab 2: สมัครร้าน → ยังขายไม่ได้จนกว่าแอดมินอนุมัติ", async () => {
  const a = await call("POST", "/api/market/shops", { token: T.seller, body: { name: "E2E Lucky", category: "crystal" } });
  assert.equal(a.status, 200);
  S.shop = a.data.shop;
  const blocked = await call("POST", "/api/market/seller/products", { token: T.seller, body: {} });
  assert.deepEqual([blocked.status, blocked.data.error], [403, "shop_pending"]);

  assert.equal((await call("POST", `/api/market/admin/shops/${S.shop.id}/approve`, { token: T.seller })).status, 403);
  const ok = await call("POST", `/api/market/admin/shops/${S.shop.id}/approve`, { token: T.admin });
  assert.equal(ok.data.shop.status, "approved");
  const me = await call("GET", "/api/market/me", { token: T.seller });
  assert.equal(me.data.isSeller, true);
});

test("Lab 3: อัปโหลดรูป (ตรวจไฟล์จริง) + ลงสินค้า", async () => {
  const fake = await call("POST", "/api/market/seller/uploads", { token: T.seller, raw: Buffer.from("<svg onload=alert(1)>"), headers: { "Content-Type": "image/png" } });
  assert.deepEqual([fake.status, fake.data.error], [415, "bad_image_type"]);
  const up = await call("POST", "/api/market/seller/uploads", { token: T.seller, raw: PNG, headers: { "Content-Type": "image/png" } });
  assert.equal(up.status, 201);
  const img = await fetch(BASE + up.data.path);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get("x-content-type-options"), "nosniff");
  // path traversal ต้องไม่ได้ไฟล์ (express.static ตอบ 403/404 — ขอแค่ไม่ใช่ 200)
  for (const p of ["/uploads/..%2Fdb.json", "/uploads/%2e%2e/%2e%2e/data/db.json", "/uploads/.env"]) {
    const r = await fetch(BASE + p);
    assert.ok([403, 404].includes(r.status), `${p} → ${r.status}`);
    assert.ok(!(await r.text()).includes("passHash"));
  }

  const p = await call("POST", "/api/market/seller/products", {
    token: T.seller,
    body: { type: "product", title: "หินโรสควอตซ์", category: "crystal", price: 250, stock: 3, images: [up.data.path], status: "active" },
  });
  assert.equal(p.status, 201, JSON.stringify(p.data));
  S.product = p.data.product;
});

test("Lab 3 IDOR: คนอื่นแก้/ลบสินค้าของร้านนี้ไม่ได้", async () => {
  await call("POST", "/api/market/shops", { token: T.stranger, body: { name: "Stranger Shop", category: "other" } });
  const st = (await call("GET", "/api/market/admin/shops?status=pending", { token: T.admin })).data.shops[0];
  await call("POST", `/api/market/admin/shops/${st.id}/approve`, { token: T.admin });
  const put = await call("PUT", `/api/market/seller/products/${S.product.id}`, { token: T.stranger, body: { price: 1 } });
  assert.equal(put.status, 404);
  const del = await call("DELETE", `/api/market/seller/products/${S.product.id}`, { token: T.stranger });
  assert.equal(del.status, 404);
});

test("รูปมีเจ้าของ: ร้านอื่นเอารูปของเราไปใส่สินค้าตัวเองไม่ได้ (จึงสั่งลบรูปเราไม่ได้ด้วย)", async () => {
  const stolen = S.product.images[0];
  const p = await call("POST", "/api/market/seller/products", {
    token: T.stranger,
    body: { type: "product", title: "ของขโมยรูป", category: "other", price: 10, images: [stolen], status: "draft" },
  });
  assert.deepEqual([p.status, p.data.error], [400, "image_not_found"]);
  assert.equal((await fetch(BASE + stolen)).status, 200, "รูปของร้านเดิมยังอยู่");
});

test("Lab 4: แคตตาล็อกสาธารณะ ไม่ต้องล็อกอิน และไม่เปิดเผยข้อมูลลับ", async () => {
  const list = await call("GET", "/api/market/products?q=โรส&sort=price_asc");
  assert.equal(list.status, 200);
  assert.equal(list.data.total, 1);
  const view = await call("GET", `/api/market/shops/${encodeURIComponent(S.shop.slug)}`);
  assert.equal(view.data.products.length, 1);
  assert.equal(view.data.shop.ownerEmail, undefined);
  assert.equal(view.data.shop.balance, undefined);
});

test("Lab 5–6: ตะกร้า → checkout (ซ้ำด้วย key เดิมไม่ตัดเงินซ้ำ)", async () => {
  const add = await call("POST", "/api/market/cart/items", { token: T.buyer, body: { productId: S.product.id, qty: 2 } });
  assert.equal(add.data.total, 500);
  const bad = await call("POST", "/api/market/orders/checkout", { token: T.buyer, body: { shopId: S.shop.id, shipping: ship } });
  assert.equal(bad.data.error, "idempotency_key_required");

  const headers = { "Idempotency-Key": "e2e-checkout-0001" };
  const c1 = await call("POST", "/api/market/orders/checkout", { token: T.buyer, headers, body: { shopId: S.shop.id, shipping: ship } });
  assert.equal(c1.status, 201, JSON.stringify(c1.data));
  const c2 = await call("POST", "/api/market/orders/checkout", { token: T.buyer, headers, body: { shopId: S.shop.id, shipping: ship } });
  assert.equal(c2.status, 200);
  assert.equal(c2.data.replay, true);
  assert.equal(c2.data.order.id, c1.data.order.id);
  S.order = c1.data.order;

  const w = await call("GET", "/api/wallet", { token: T.buyer });
  assert.equal(w.data.balance, 1500);
  assert.equal((await call("GET", "/api/market/cart", { token: T.buyer })).data.count, 0);
});

test("Lab 7 IDOR: คนนอกดู/สั่งงานออเดอร์ไม่ได้", async () => {
  assert.equal((await call("GET", `/api/market/orders/${S.order.id}`, { token: T.stranger })).status, 404);
  assert.equal((await call("POST", `/api/market/orders/${S.order.id}/accept`, { token: T.stranger })).status, 404);
  assert.equal((await call("POST", `/api/market/orders/${S.order.id}/accept`, { token: T.buyer })).status, 403);
  assert.equal((await call("POST", `/api/market/orders/${S.order.id}/review`, { token: T.stranger, body: { rating: 1 } })).status, 404);
  assert.equal((await call("GET", "/api/market/admin/orders", { token: T.buyer })).status, 403);
});

test("Lab 7: ผู้ขายรับ → ส่ง → ส่งมอบ → ผู้ซื้อยืนยัน", async () => {
  const seen = await call("GET", "/api/market/seller/orders", { token: T.seller });
  assert.equal(seen.data.orders[0].shipping.name, ship.name);
  for (const a of ["accept", "ship", "deliver"]) {
    const r = await call("POST", `/api/market/orders/${S.order.id}/${a}`, { token: T.seller, body: { carrier: "kex", trackingNo: "E2E123456" } });
    assert.equal(r.status, 200, `${a}: ${JSON.stringify(r.data)}`);
  }
  const done = await call("POST", `/api/market/orders/${S.order.id}/complete`, { token: T.buyer });
  assert.equal(done.data.order.status, "completed");
  assert.ok(done.data.order.actions.includes("review"));
});

test("Lab 8–9: รีวิว → ยอดร้าน → ถอนเงิน → แอดมินจ่าย", async () => {
  const rv = await call("POST", `/api/market/orders/${S.order.id}/review`, { token: T.buyer, body: { rating: 5, comment: "สวยมาก" } });
  assert.equal(rv.status, 200);

  const sum = await call("GET", "/api/market/seller/summary", { token: T.seller });
  assert.equal(sum.data.shop.balance, 450); // 500 - ค่าคอม 10%
  assert.equal(sum.data.shop.ratingAvg, 5);

  const noInfo = await call("POST", "/api/market/seller/payouts", { token: T.seller, body: { amount: 200 } });
  assert.equal(noInfo.data.error, "payout_info_required");
  // เปลี่ยนบัญชีรับเงินต้องยืนยันรหัสผ่าน: ไม่ใส่ / ผิด → 403 และบัญชีไม่ถูกเปลี่ยน
  const bank = { bankName: "SCB", accountName: "Seller E2E", accountNo: "1112223334" };
  const noPw = await call("PUT", "/api/market/shops/me", { token: T.seller, body: { payoutInfo: bank } });
  assert.deepEqual([noPw.status, noPw.data.error], [403, "password_required"]);
  const badPw = await call("PUT", "/api/market/shops/me", { token: T.seller, body: { payoutInfo: bank, currentPassword: "Wrong12345" } });
  assert.deepEqual([badPw.status, badPw.data.error], [403, "password_incorrect"]);
  assert.equal((await call("GET", "/api/market/seller/summary", { token: T.seller })).data.shop.payoutInfo, null);
  const okPw = await call("PUT", "/api/market/shops/me", { token: T.seller, body: { payoutInfo: bank, currentPassword: "Selene1234" } });
  assert.equal(okPw.data.shop.payoutInfo.accountNo, "1112223334");
  const req = await call("POST", "/api/market/seller/payouts", { token: T.seller, body: { amount: 450 } });
  assert.equal(req.status, 201);
  const paid = await call("POST", `/api/market/admin/payouts/${req.data.payout.id}/paid`, { token: T.admin, body: { note: "โอนแล้ว" } });
  assert.equal(paid.data.payout.status, "paid");
});

test("Lab 10: สถิติแอดมิน ยอดเงินสมดุล + audit log", async () => {
  const st = await call("GET", "/api/market/admin/stats", { token: T.admin });
  assert.equal(st.data.gmv, 500);
  assert.equal(st.data.fees, 50);
  assert.equal(st.data.money.balanced, true);
  const au = await call("GET", "/api/market/admin/audit", { token: T.admin });
  assert.ok(au.data.audit.some((a) => a.action === "payout.paid"));
});

test("Lab 10: input แปลก ๆ ไม่ทำให้เซิร์ฟเวอร์ล่ม", async () => {
  const cases = [
    ["POST", "/api/market/cart/items", { productId: { $ne: 1 }, qty: "9" }],
    ["PUT", "/api/market/cart", { items: "x" }],
    ["POST", "/api/market/orders/checkout", null],
    ["POST", `/api/market/products/${S.product.id}/report`, { reason: ["scam"] }],
  ];
  for (const [m, p, body] of cases) {
    const r = await call(m, p, { token: T.buyer, body, headers: { "Idempotency-Key": "weird-input-01" } });
    assert.ok(r.status >= 400 && r.status < 500, `${m} ${p} → ${r.status}`);
  }
  assert.equal((await call("GET", "/api/health")).status, 200);
});

test("แอดมิน: หักเกินยอด → ledger บันทึกยอดที่หักจริง และยอดทั้งระบบยังตรง", async () => {
  const g = await call("POST", "/api/admin/wallet/grant", { token: T.admin, body: { email: "stranger@e2e.test", tokens: -999, note: "test clamp at zero" } });
  assert.equal(g.data.balance, 0);
  const t = await call("GET", "/api/admin/transactions?email=stranger@e2e.test&type=grant", { token: T.admin });
  assert.equal(t.data.items[0].tokens, 0);
  const c = await call("GET", "/api/admin/wallet-check", { token: T.admin });
  assert.equal(c.data.ok, true, JSON.stringify(c.data.mismatches));
});

test("แอดมิน: route ธุรกรรม/ผู้ใช้ใช้ได้เฉพาะแอดมิน + ดาวน์โหลด CSV ได้", async () => {
  for (const p of ["/api/admin/transactions", "/api/admin/users", "/api/admin/users/buyer@e2e.test", "/api/admin/wallet-check", "/api/admin/transactions.csv"]) {
    assert.equal((await call("GET", p, { token: T.buyer })).status, 403, p);
    assert.equal((await call("GET", p)).status, 401, p);
  }
  const res = await fetch(`${BASE}/api/admin/transactions.csv`, { headers: { Authorization: `Bearer ${T.admin}` } });
  assert.match(res.headers.get("content-type"), /text\/csv/);
  assert.match(res.headers.get("content-disposition"), /selene-transactions-/);
  assert.ok((await res.text()).includes("market_hold"));
  const u = await call("GET", "/api/admin/users/buyer@e2e.test", { token: T.admin });
  assert.equal(u.data.orders.length, 1);
});
