// Lab 12: เติมเงินผ่าน payment gateway — โหมดจำลอง + Omise (เซิร์ฟเวอร์ Omise จำลอง)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { memoryDb, makeUser, balance, code } from "./helpers.js";

const db = await memoryDb();
const PAY = await import("../src/payments/service.js");
const { provider } = await import("../src/payments/providers.js");
const tx = await import("../src/adminTx.js");

const buyer = await makeUser(db, "buyer@x.com");
const other = await makeUser(db, "other@x.com");

// ---------------------------------------------------------------- โหมดจำลอง
test("mock: พร้อมเพย์ → ได้ QR, จ่ายแล้วเครดิตโทเคน + ledger, เรียกซ้ำไม่เครดิตซ้ำ", async () => {
  process.env.PAYMENT_PROVIDER = "mock";
  const pay = await PAY.createTopup(buyer, { packageId: "regular", method: "promptpay" });
  const pub = PAY.publicPayment(pay);
  assert.deepEqual([pub.status, pub.amount, pub.tokens], ["pending", 50, 55]);
  assert.match(pub.qrUrl, /^data:image\/svg\+xml/);
  assert.equal(await balance(db, buyer.email), 0);

  // คนอื่นดู/จำลองแทนไม่ได้
  assert.equal(await code(() => PAY.getPayment(other, pay.id)), "payment_not_found");
  assert.equal(await code(() => PAY.simulate(other, pay.id, "paid")), "payment_not_found");

  const paid = await PAY.simulate(buyer, pay.id, "paid");
  assert.equal(paid.status, "paid");
  assert.equal(await balance(db, buyer.email), 55);
  for (let i = 0; i < 3; i++) await PAY.refreshPayment(pay.id); // webhook/poll ซ้ำ
  await PAY.handleWebhook({ data: { object: "charge", id: pay.providerRef } });
  assert.equal(await balance(db, buyer.email), 55);
  const rows = await db.q(`select * from ledger where type = 'topup' and email = $1`, [buyer.email]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "paid");
  assert.equal(PAY.publicPayment(paid).qrUrl, null); // จ่ายแล้วไม่โชว์ QR อีก
  assert.equal((await tx.walletCheck()).ok, true);
});

test("mock: จ่ายไม่สำเร็จ / QR หมดอายุ → ไม่เครดิต", async () => {
  const a = await PAY.createTopup(buyer, { packageId: "starter", method: "promptpay" });
  assert.equal((await PAY.simulate(buyer, a.id, "failed")).status, "failed");
  const b = await PAY.createTopup(buyer, { packageId: "starter", method: "promptpay" });
  assert.equal((await PAY.simulate(buyer, b.id, "expired")).status, "expired");
  assert.equal(await balance(db, buyer.email), 55);
  // จ่ายหลังหมดอายุ (สถานะจบไปแล้ว) ก็ไม่เครดิต
  assert.equal((await PAY.simulate(buyer, b.id, "paid")).status, "expired");
  assert.equal(await balance(db, buyer.email), 55);
});

test("mock: บัตร → ผ่านทันที / บัตรถูกปฏิเสธ", async () => {
  const ok = await PAY.createTopup(buyer, { packageId: "value", method: "card", cardToken: "tokn_mock_ok_1234" });
  assert.equal(ok.status, "paid");
  assert.equal(await balance(db, buyer.email), 55 + 120);
  const bad = await PAY.createTopup(buyer, { packageId: "value", method: "card", cardToken: "tokn_mock_fail" });
  assert.equal(bad.status, "failed");
  assert.equal(await balance(db, buyer.email), 175);
});

test("ตรวจ input: แพ็กเกจ / วิธีจ่าย / token บัตร / รอจ่ายค้างเกิน 3", async () => {
  assert.equal(await code(() => PAY.createTopup(buyer, { packageId: "gold-bar", method: "promptpay" })), "bad_package");
  assert.equal(await code(() => PAY.createTopup(buyer, { packageId: "starter", method: "cash" })), "bad_method");
  assert.equal(await code(() => PAY.createTopup(buyer, { packageId: "starter", method: "card", cardToken: "<script>" })), "bad_card_token");
  for (let i = 0; i < 3; i++) await PAY.createTopup(other, { packageId: "starter", method: "promptpay" });
  assert.equal(await code(() => PAY.createTopup(other, { packageId: "starter", method: "promptpay" })), "too_many_pending");
});

test("ปิดการเติมเงิน (ไม่ตั้ง provider) → payment_not_configured", async () => {
  delete process.env.PAYMENT_PROVIDER;
  assert.equal(provider(), null);
  assert.equal(await code(() => PAY.createTopup(buyer, { packageId: "starter", method: "promptpay" })), "payment_not_configured");
});

// ---------------------------------------------------------------- Omise (เซิร์ฟเวอร์จำลอง)
const omise = { charges: new Map(), requests: [] };
const fake = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    omise.requests.push({ method: req.method, url: req.url, auth: req.headers.authorization, body: raw ? JSON.parse(raw) : null });
    const send = (code, obj) => {
      res.writeHead(code, { "content-type": "application/json" });
      res.end(JSON.stringify(obj));
    };
    if (req.headers.authorization !== "Basic " + Buffer.from("skey_test_fake:").toString("base64")) {
      return send(401, { object: "error", code: "authentication_failure", message: "authentication failed" });
    }
    if (req.method === "POST" && req.url === "/charges") {
      const b = JSON.parse(raw);
      const id = "chrg_test_" + (omise.charges.size + 1);
      const c = {
        object: "charge",
        id,
        amount: b.amount,
        currency: b.currency,
        status: "pending",
        paid: false,
        expires_at: "2099-01-01T00:00:00Z",
        authorize_uri: b.card ? "https://bank.example/3ds/" + id : null,
        source: b.source ? { type: b.source.type, scannable_code: { image: { download_uri: "https://api.example/qr/" + id + ".png" } } } : null,
      };
      omise.charges.set(id, c);
      return send(200, c);
    }
    const m = req.url.match(/^\/charges\/([\w]+)$/);
    if (req.method === "GET" && m && omise.charges.has(m[1])) return send(200, omise.charges.get(m[1]));
    send(404, { object: "error", code: "not_found", message: "not found" });
  });
});
await new Promise((r) => fake.listen(0, "127.0.0.1", r));
after(() => fake.close());

test("omise: ส่งคำขอถูกรูปแบบ (Basic auth, สตางค์, source promptpay) และได้ QR", async () => {
  process.env.PAYMENT_PROVIDER = "omise";
  process.env.OMISE_SECRET_KEY = "skey_test_fake";
  process.env.OMISE_API_BASE = `http://127.0.0.1:${fake.address().port}`;
  const pay = await PAY.createTopup(buyer, { packageId: "regular", method: "promptpay" });
  const req = omise.requests.at(-1);
  assert.equal(req.method, "POST");
  assert.equal(req.url, "/charges");
  assert.deepEqual(req.body.source, { type: "promptpay", amount: 5000, currency: "thb" });
  assert.equal(req.body.amount, 5000); // 50 บาท = 5000 สตางค์
  assert.equal(req.body.metadata.paymentId, pay.id);
  assert.equal(PAY.publicPayment(pay).qrUrl, `https://api.example/qr/${pay.providerRef}.png`);
});

test("omise: webhook ปลอม (อ้างว่าจ่ายแล้ว) ไม่เครดิต — ระบบเช็คสถานะจริงกับ Omise เอง", async () => {
  const pay = (await db.one(`select provider_ref, id from payments where provider = 'omise' order by created_at desc limit 1`));
  const before = await balance(db, buyer.email);
  await PAY.handleWebhook({ key: "charge.complete", data: { object: "charge", id: pay.provider_ref, status: "successful", paid: true } });
  assert.equal(await balance(db, buyer.email), before); // Omise ยังบอก pending
  assert.equal((await db.one(`select status from payments where id = $1`, [pay.id])).status, "pending");
  await PAY.handleWebhook({ data: { object: "charge", id: "chrg_not_ours" } }); // ไม่ใช่ของเรา → เมิน

  // Omise ยืนยันว่าจ่ายแล้วจริง → webhook ครั้งถัดไปเครดิต (ครั้งเดียว)
  Object.assign(omise.charges.get(pay.provider_ref), { status: "successful", paid: true });
  await PAY.handleWebhook({ data: { object: "charge", id: pay.provider_ref } });
  await PAY.handleWebhook({ data: { object: "charge", id: pay.provider_ref } });
  assert.equal(await balance(db, buyer.email), before + 55);
  assert.equal((await tx.walletCheck()).ok, true);
});

test("omise: บัตรที่ต้องยืนยัน 3-D Secure → ได้ authorizeUri, return_uri กลับมาหน้าเว็บพร้อมเลขรายการ", async () => {
  process.env.FRONTEND_URL = "http://localhost:3000";
  const pay = await PAY.createTopup(buyer, { packageId: "starter", method: "card", cardToken: "tokn_test_abc123" });
  const req = omise.requests.at(-1);
  assert.equal(req.body.card, "tokn_test_abc123");
  assert.equal(req.body.return_uri, `http://localhost:3000/?payment=${pay.id}`);
  assert.equal(PAY.publicPayment(pay).authorizeUri, `https://bank.example/3ds/${pay.providerRef}`);
  // ยืนยันไม่ผ่าน
  Object.assign(omise.charges.get(pay.providerRef), { status: "failed", failure_message: "payment_rejected" });
  const out = await PAY.refreshPayment(pay.id);
  assert.deepEqual([out.status, out.failure], ["failed", "payment_rejected"]);
});

test("omise: key ผิด → payment_not_configured (ไม่บอกรายละเอียดภายใน)", async () => {
  process.env.OMISE_SECRET_KEY = "skey_test_wrong";
  assert.equal(await code(() => PAY.createTopup(buyer, { packageId: "starter", method: "promptpay" })), "payment_not_configured");
});
