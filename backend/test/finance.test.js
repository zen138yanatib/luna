// รายงานการเงินรายเดือน: เติมเงินแยกช่องทาง · ใช้โทเคน AI/ดูดวง · GMV · ค่าคอม · คืนเงิน · จ่ายถอน · หนี้สินคงค้าง · ตรวจยอด · CSV
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { memoryDb, makeUser, balance } from "./helpers.js";

process.env.UPLOAD_DIR = join(mkdtempSync(join(tmpdir(), "selene-fin-")), "uploads");
process.env.MARKET_COMMISSION_RATE = "0.10";
process.env.FREE_SHIPPING_MIN = "1"; // ส่งฟรี — ตัวเลขตรงไปตรงมา
process.env.BILLING_ENABLED = "on"; // ให้ chargeAction หักโทเคนจริง
const db = await memoryDb();
const R = await import("../src/pg/repo.js");
const svc = await import("../src/market/service.js");
const AO = await import("../src/market/adminOrders.js");
const { chargeAction, refundCharge, creditTopup } = await import("../src/routes/wallet.js");
const F = await import("../src/finance.js");

const id = (p) => `${p}_${randomBytes(6).toString("hex")}`;
const admin = await makeUser(db, "admin@x.com", "admin");
const seller = await makeUser(db, "seller@x.com");
const buyer = await makeUser(db, "buyer@x.com");
const addr = { name: "ผู้ซื้อ", phone: "0812345678", address: "1 ถนนทดสอบ กรุงเทพฯ 10100" };

const now = new Date();
const thisMonth = F.monthKey(now);
const twoAgo = new Date(now.getFullYear(), now.getMonth() - 2, 15, 12);
const twoAgoKey = F.monthKey(twoAgo);

// เติมเงินแบบเดียวกับ payments/service.js (ยอด + ledger ใน tx เดียว)
async function topup(email, baht, tokens, provider, ts = Date.now()) {
  await db.tx(async (t) => {
    await R.addToWallet(t, email, tokens);
    await R.addLedger(t, { id: id("top"), ts, email, type: "topup", status: "paid", tokens, amount: baht, ...(provider ? { provider } : {}) });
  });
}

test("ฉากทดสอบ: เติมเงิน 3 ช่องทาง + ค้าง 1 · ใช้ AI/แชท/ดูดวง + คืนเงิน AI · ขาย 2 ออเดอร์ (จบ 1 ยกเลิก 1) · ถอนเงิน", async () => {
  // เดือนก่อน ๆ: เติม 30 บาทผ่าน mock (ต้องไปอยู่ในแนวโน้ม ไม่ใช่เดือนนี้)
  await topup(buyer.email, 30, 30, "mock", twoAgo.getTime());

  await topup(buyer.email, 100, 120, "mock");
  await topup(buyer.email, 50, 55, "omise");
  // โอนนอกระบบ: สร้างคำสั่งค้าง แล้วแอดมินยืนยัน (creditTopup) → ช่องทาง manual
  const pendingId = id("ord");
  await R.addLedger(db, { id: pendingId, email: buyer.email, type: "topup", status: "pending", tokens: 2000, amount: 2000, ts: Date.now() });
  await db.tx((t) => creditTopup(t, pendingId));
  // ค้างจ่าย ไม่นับ
  await R.addLedger(db, { id: id("ord"), email: buyer.email, type: "topup", status: "pending", tokens: 999, amount: 999, ts: Date.now() });

  // AI 2 ครั้ง (5+5) คืน 1 ครั้ง · แชท 1 · ไพ่ 1
  const a1 = await chargeAction(buyer.email, "ai");
  await chargeAction(buyer.email, "ai");
  await refundCharge(buyer.email, a1.ledgerId, "ai_failed");
  await chargeAction(buyer.email, "chat");
  await R.addLedger(db, { id: id("txn"), email: buyer.email, type: "spend", status: "done", action: "tarot1", tokens: -1, ts: Date.now() });
  await db.tx(async (t) => R.addToWallet(t, buyer.email, -1));
  await db.q(`insert into events (email, name, type, ts) values ($1, 'b', 'ai', $2), ($1, 'b', 'ai', $2)`, [buyer.email, Date.now()]);

  let shop = await svc.applyShop(seller, { name: "ร้านรายงาน", category: "amulet" });
  shop = await svc.moderateShop(admin, shop.id, "approve");
  shop = await svc.updateOwnShop(await R.get(db, "shops", shop.id), { payoutInfo: { bankName: "KBank", accountName: "ผู้ขาย", accountNo: "1234567890" } });
  const p = await svc.createProductFor(shop, { type: "product", title: "พระผง", category: "amulet", price: 500, stock: 10, status: "active" });

  await svc.setCart(buyer, [{ productId: p.id, qty: 2 }]);
  const o1 = (await svc.checkout(buyer, { shopId: shop.id, shipping: addr, idempotencyKey: "fin-key-1-xxxx" })).order;
  for (const a of ["accept", "ship", "deliver"]) await svc.actOnOrder(seller, o1.id, a, { carrier: "flash", trackingNo: "TH123456789" });
  await svc.actOnOrder(buyer, o1.id, "complete");

  await svc.setCart(buyer, [{ productId: p.id, qty: 1 }]);
  const o2 = (await svc.checkout(buyer, { shopId: shop.id, shipping: addr, idempotencyKey: "fin-key-2-xxxx" })).order;
  await AO.adminCancelOrder(admin, o2.id, { reason: "ทดสอบรายงาน" });

  const po = await svc.requestPayout(await R.get(db, "shops", shop.id), seller, 400);
  await svc.processPayout(admin, po.id, "paid", "โอนแล้ว");
  // ถอนที่ยังรอโอน → หนี้สินคงค้าง
  await svc.requestPayout(await R.get(db, "shops", shop.id), seller, 100);
});

test("ตัวเลขเดือนนี้ตรงกับฉากทดสอบทุกตัว", async () => {
  const rep = await F.monthlyReport(thisMonth);
  assert.equal(rep.month, thisMonth);
  assert.equal(rep.current, true);
  // เติมเงิน: 100 + 50 + 2000 (manual) — ไม่นับค้างจ่าย และไม่นับเดือนก่อน
  assert.equal(rep.topups.baht, 2150);
  assert.equal(rep.topups.count, 3);
  assert.equal(rep.topups.tokens, 2175);
  assert.deepEqual(rep.topups.byProvider, {
    mock: { baht: 100, tokens: 120, count: 1 },
    omise: { baht: 50, tokens: 55, count: 1 },
    manual: { baht: 2000, tokens: 2000, count: 1 },
  });
  // ใช้โทเคน: AI = 5+5−5 + แชท 1 = 6 · ดูดวงอื่น 1 · เรียก AI 2 ครั้ง
  assert.equal(rep.spend.ai, 6);
  assert.equal(rep.spend.readings, 1);
  assert.equal(rep.spend.aiCalls, 2);
  assert.deepEqual(rep.spend.byAction, { ai: 5, chat: 1, tarot1: 1 });
  // ตลาด: จ่ายเข้า escrow 1000 + 500 · ค่าคอม 100 · คืน 500 · ร้านได้ 900
  assert.deepEqual(rep.market, { gmv: 1500, orders: 2, refunds: 500, released: 900, commission: 100 });
  assert.deepEqual(rep.payouts, { paid: 400, count: 1 });
  // หนี้สิน: กระเป๋าผู้ใช้ = ยอดจริง · ร้าน 900 − 400 − 100 = 400 · escrow 0 · รอโอน 100
  const walletsNow = (await db.one(`select coalesce(sum(balance),0)::int as n from wallets`)).n;
  assert.equal(walletsNow, await balance(db, buyer.email));
  assert.deepEqual(rep.liabilities, { wallets: walletsNow, shops: 400, escrow: 0, payoutsPending: 100, total: walletsNow + 500 });
  assert.equal(rep.reconciliation.ok, true);
  assert.equal(rep.reconciliation.mismatches, 0);
});

test("แนวโน้ม 12 เดือน: เดือนสุดท้าย = เดือนที่เลือก · ยอดเดือนก่อนอยู่ถูกช่อง", async () => {
  const rep = await F.monthlyReport(thisMonth);
  assert.equal(rep.trend.length, 12);
  assert.equal(rep.trend[11].month, thisMonth);
  assert.equal(rep.trend[11].topupBaht, 2150);
  assert.equal(rep.trend[11].gmv, 1500);
  assert.equal(rep.trend[9].month, twoAgoKey);
  assert.equal(rep.trend[9].topupBaht, 30);
  assert.equal(rep.trend.reduce((s, x) => s + x.topupBaht, 0), 2180);

  // ดูย้อนหลังเดือนนั้น: มีแค่เติม 30 · หนี้สิน ณ สิ้นเดือนนั้น = 30 ในกระเป๋า
  const old = await F.monthlyReport(twoAgoKey);
  assert.equal(old.current, false);
  assert.equal(old.topups.baht, 30);
  assert.equal(old.market.gmv, 0);
  assert.deepEqual(old.liabilities, { wallets: 30, shops: 0, escrow: 0, payoutsPending: 0, total: 30 });
});

test("เดือนผิดรูป/อนาคต → เดือนปัจจุบัน", () => {
  assert.equal(F.parseMonth("2999-01").key, thisMonth);
  assert.equal(F.parseMonth("abc").key, thisMonth);
  assert.equal(F.parseMonth("2024-13").key, thisMonth);
  assert.equal(F.parseMonth("2024-02").key, "2024-02");
});

test("CSV: UTF-8 BOM + หัวข้อตามภาษา + กัน formula injection", async () => {
  const rep = await F.monthlyReport(thisMonth);
  const th = F.financeCsv(rep, "th");
  assert.ok(th.startsWith("﻿หมวด,รายการ,ค่า,หน่วย"));
  assert.match(th, /เติมเงิน,รายได้เติมเงินรวม,2150,บาท/);
  assert.match(th, /ตลาด,ค่าคอมมิชชัน,100,โทเคน/);
  assert.match(th, /ตรวจยอด,สถานะ,ตรงกันทั้งหมด/);
  assert.equal(th.split("\r\n").filter((l) => /^\d{4}-\d{2},/.test(l)).length, 12); // 12 แถวแนวโน้ม
  const en = F.financeCsv(rep, "en");
  assert.match(en, /Marketplace,GMV,1500,tokens/);
  const ja = F.financeCsv(rep, "ja");
  assert.ok(!/[฀-฾เ-๿]/.test(ja), "ภาษาญี่ปุ่นไม่มีอักษรไทย");
  const evil = F.financeCsv({ ...rep, topups: { ...rep.topups, byProvider: { "=cmd()": { baht: 1, tokens: 1, count: 1 } } } }, "en");
  assert.match(evil, /,Provider =cmd\(\),/); // ขึ้นต้นด้วยคำว่า Provider จึงไม่ใช่สูตร
});
