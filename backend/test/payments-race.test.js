// เติมเงินพร้อมกันหลายทาง (webhook / หน้าเว็บถามซ้ำ / แอดมินกดเช็ค / งานตามเวลา) → เครดิตครั้งเดียวเท่านั้น
// และเพดานรายการรอจ่ายต่อคน ต้องไม่หลุดเมื่อสร้างรายการพร้อมกัน
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryDb, makeUser, balance } from "./helpers.js";

process.env.PAYMENT_PROVIDER = "mock";
const db = await memoryDb();
const PAY = await import("../src/payments/service.js");
const { provider } = await import("../src/payments/providers.js");
const tx = await import("../src/adminTx.js");
const { creditTopup } = await import("../src/routes/wallet.js");
const R = await import("../src/pg/repo.js");

const topups = (email) => db.q(`select * from ledger where type = 'topup' and email = $1`, [email]);

test("ยืนยันการจ่ายพร้อมกันทุกทาง (webhook + poll + simulate + recheck + sweep) → เครดิตครั้งเดียว ledger ตรง", async () => {
  const u = await makeUser(db, "race1@x.com");
  const pays = [];
  for (let i = 0; i < 3; i++) pays.push(await PAY.createTopup(u, { packageId: "regular", method: "promptpay" }));
  // ให้งานตามเวลาเห็นรายการ (เลือกเฉพาะที่ค้างเกิน 1 นาที)
  await db.q(`update payments set created_at = now() - interval '5 minutes' where email = $1`, [u.email]);
  for (const p of pays) provider().simulate(p.providerRef, "paid");

  const calls = [];
  for (const p of pays) {
    for (let i = 0; i < 4; i++) {
      calls.push(PAY.refreshPayment(p.id)); // แอดมิน "เช็คกับ gateway" ใช้ฟังก์ชันนี้
      calls.push(PAY.handleWebhook({ data: { object: "charge", id: p.providerRef } }));
      calls.push(PAY.getPayment(u, p.id)); // หน้าเว็บถามซ้ำ
      calls.push(PAY.simulate(u, p.id, "paid"));
    }
    calls.push(PAY.sweepPayments());
  }
  await Promise.all(calls);

  assert.equal(await balance(db, u.email), 3 * 55);
  const rows = await topups(u.email);
  assert.equal(rows.length, 3, "หนึ่งแถว ledger ต่อหนึ่งรายการจ่าย");
  assert.deepEqual(new Set(rows.map((r) => r.data.paymentId)), new Set(pays.map((p) => p.id)));
  const paid = await db.q(`select status from payments where email = $1`, [u.email]);
  assert.ok(paid.every((p) => p.status === "paid"));
  const audits = await db.one(`select count(*)::int as n from audit where action = 'payment.paid' and actor = $1`, [u.email]);
  assert.equal(audits.n, 3);
  assert.equal((await tx.walletCheck()).ok, true);
});

test("สร้างคำสั่งเติมเงินพร้อมกัน 8 รายการ → รอจ่ายได้ไม่เกิน 3 (ไม่หลุดเพดาน)", async () => {
  const u = await makeUser(db, "race2@x.com");
  const results = await Promise.allSettled(Array.from({ length: 8 }, () => PAY.createTopup(u, { packageId: "starter", method: "promptpay" })));
  const ok = results.filter((r) => r.status === "fulfilled");
  const rejected = results.filter((r) => r.status === "rejected");
  assert.equal(ok.length, 3);
  assert.ok(rejected.every((r) => r.reason.code === "too_many_pending"));
  const n = (await db.one(`select count(*)::int as n from payments where email = $1 and status = 'pending'`, [u.email])).n;
  assert.equal(n, 3);
  // ทุกรายการที่สร้างสำเร็จมีเลข charge ของ gateway (ไม่ค้างเป็นรายการว่าง)
  const blank = (await db.one(`select count(*)::int as n from payments where email = $1 and provider_ref is null`, [u.email])).n;
  assert.equal(blank, 0);
});

test("บัตรผ่านทันทีขณะที่หน้าเว็บ/งานตามเวลาก็ถามสถานะพร้อมกัน → เครดิตครั้งเดียว", async () => {
  const u = await makeUser(db, "race3@x.com");
  const pay = await PAY.createTopup(u, { packageId: "value", method: "card", cardToken: "tokn_mock_ok_1234" });
  assert.equal(pay.status, "paid");
  await Promise.all([PAY.refreshPayment(pay.id), PAY.getPayment(u, pay.id), PAY.handleWebhook({ data: { id: pay.providerRef } }), PAY.sweepPayments()]);
  assert.equal(await balance(db, u.email), 120);
  assert.equal((await topups(u.email)).length, 1);
});

test("แอดมินยืนยันคำสั่งเติมเงินแบบโอนนอกระบบซ้อนกัน → เครดิตครั้งเดียว", async () => {
  const u = await makeUser(db, "race4@x.com");
  await R.addLedger(db, { id: "top_manual1", ts: Date.now(), email: u.email, type: "topup", status: "pending", tokens: 40 });
  const out = await Promise.all(Array.from({ length: 6 }, () => db.tx((t) => creditTopup(t, "top_manual1"))));
  assert.equal(out.filter(Boolean).length, 1);
  assert.equal(await balance(db, u.email), 40);
  assert.equal((await tx.walletCheck()).ok, true);
});

test("gateway ล่มตอนสร้างรายการ → ไม่เหลือรายการรอจ่ายค้าง (ไม่กินโควตารอจ่าย)", async () => {
  const u = await makeUser(db, "race5@x.com");
  // จำลอง gateway ใช้ไม่ได้: omise ที่ไม่มี key → สร้าง charge ไม่สำเร็จ
  process.env.PAYMENT_PROVIDER = "omise";
  delete process.env.OMISE_SECRET_KEY;
  await assert.rejects(() => PAY.createTopup(u, { packageId: "starter", method: "promptpay" }));
  process.env.PAYMENT_PROVIDER = "mock";
  const n = (await db.one(`select count(*)::int as n from payments where email = $1 and status = 'pending'`, [u.email])).n;
  assert.equal(n, 0);
});
