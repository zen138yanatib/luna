// เทสต์มุมมองแอดมิน: ธุรกรรมทั้งหมด, ตรวจยอดเงิน, CSV, ข้อมูลผู้ใช้ (PostgreSQL)
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { memoryDb, makeUser, grant } from "./helpers.js";

process.env.UPLOAD_DIR = join(mkdtempSync(join(tmpdir(), "selene-admin-")), "uploads");
process.env.MARKET_COMMISSION_RATE = "0.10";
// เทสต์ชุดนี้ไม่ได้ทดสอบค่าส่ง → ส่งธรรมดาฟรี ตัวเลขเงินจะได้ตรงไปตรงมา (ค่าส่งทดสอบใน shipping.test.js)
process.env.FREE_SHIPPING_MIN = "1";
const db = await memoryDb();
const R = await import("../src/pg/repo.js");
const svc = await import("../src/market/service.js");
const tx = await import("../src/adminTx.js");

let k = 0;
const key = () => `admin-key-${++k}-xxxxxxxx`;
const admin = await makeUser(db, "admin@x.com", "admin");
const seller = await makeUser(db, "seller@x.com");
const buyer = await makeUser(db, "buyer@x.com");
const ship = { name: "ผู้ซื้อ", phone: "0812345678", address: "1 ถนนทดสอบ กรุงเทพฯ 10100" };
let shop, product, order;

test("เตรียมข้อมูล: ร้าน, สินค้า, เติมเงิน, ซื้อ-ขายครบวงจร, ถอนเงินถูกปฏิเสธ 1 ครั้ง", async () => {
  shop = await svc.applyShop(seller, { name: "ร้านแอดมินทดสอบ", category: "amulet" });
  await svc.moderateShop(admin, shop.id, "approve");
  shop = await svc.updateOwnShop(await R.get(db, "shops", shop.id), { payoutInfo: { bankName: "KBank", accountName: "ผู้ขาย", accountNo: "1234567890" } });
  product = await svc.createProductFor(shop, { type: "product", title: "พระผง", category: "amulet", price: 500, stock: 10, status: "active" });

  await grant(db, buyer.email, 2000);
  await R.addLedger(db, { id: "ord_pending", email: buyer.email, type: "topup", status: "pending", tokens: 100, amount: 100, ts: Date.now() });

  await svc.setCart(buyer, [{ productId: product.id, qty: 2 }]);
  order = (await svc.checkout(buyer, { shopId: shop.id, shipping: ship, idempotencyKey: key() })).order;
  for (const a of ["accept", "ship", "deliver"]) await svc.actOnOrder(seller, order.id, a, { carrier: "flash", trackingNo: "TH123456789" });
  await svc.actOnOrder(buyer, order.id, "complete");

  const p = await svc.requestPayout(await R.get(db, "shops", shop.id), seller, 300);
  await svc.processPayout(admin, p.id, "reject", "เลขบัญชีผิด");
  const p2 = await svc.requestPayout(await R.get(db, "shops", shop.id), seller, 400);
  await svc.processPayout(admin, p2.id, "paid", "โอนแล้ว");
  assert.equal((await R.get(db, "shops", shop.id)).balance, 500);
});

test("ตรวจยอด: ทุกกระเป๋าและทุกร้านตรงกับ ledger (รวมกรณีถอนเงินถูกปฏิเสธ)", async () => {
  const c = await tx.walletCheck();
  assert.equal(c.ok, true, JSON.stringify(c.mismatches));
  assert.equal(c.totals.platformFees, 100);
  assert.equal(c.totals.pendingTopups, 1);
});

test("ตรวจยอด: จับได้เมื่อยอดถูกแก้นอกระบบ", async () => {
  await db.q(`update wallets set balance = balance + 777 where email = $1`, [buyer.email]); // จำลองคนแก้ฐานข้อมูลตรง ๆ
  const c = await tx.walletCheck();
  assert.equal(c.ok, false);
  assert.deepEqual(c.mismatches.map((m) => [m.account, m.diff]), [[`user:${buyer.email}`, 777]]);
  await db.q(`update wallets set balance = balance - 777 where email = $1`, [buyer.email]);
  assert.equal((await tx.walletCheck()).ok, true);
});

test("ธุรกรรม: เห็นครบทุกชนิด + กรองตามชนิด/ผู้ใช้/ออเดอร์/ทิศทาง + ยอดรวม", async () => {
  const all = await tx.listTransactions({ limit: 200 });
  const types = new Set(all.items.map((r) => r.type));
  for (const t of ["grant", "topup", "market_hold", "market_release", "market_fee", "market_payout"]) assert.ok(types.has(t), t);

  const byOrder = await tx.listTransactions({ orderId: order.id });
  assert.deepEqual(byOrder.items.map((r) => r.type).sort(), ["market_fee", "market_hold", "market_release"]);
  assert.equal(byOrder.summary.net, 0); // จ่าย 1000 = ร้าน 900 + ค่าคอม 100

  const mine = await tx.listTransactions({ email: buyer.email });
  assert.ok(mine.items.every((r) => r.email === buyer.email));
  assert.ok(mine.items.find((r) => r.type === "topup" && r.settled === false));
  assert.equal(mine.summary.in, 2000); // ไม่นับ topup ที่ยังไม่จ่าย

  assert.ok((await tx.listTransactions({ direction: "out" })).items.every((r) => r.tokens < 0));
  assert.ok((await tx.listTransactions({ type: "market" })).items.every((r) => r.group === "market"));
  assert.ok((await tx.listTransactions({ q: "ร้านแอดมิน" })).items.every((r) => r.shopId === shop.id));
  assert.ok((await tx.listTransactions({ q: "buyer" })).items.length > 0); // ค้นจากชื่อ/อีเมลผู้ใช้
  const p2 = await tx.listTransactions({ limit: 2, page: 2 });
  assert.equal(p2.items.length, 2);
  assert.equal(p2.pages, Math.ceil(all.summary.count / 2));
});

test("ธุรกรรม: กรองตามวันที่ (เวลาท้องถิ่น)", async () => {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  assert.ok((await tx.listTransactions({ from: today, to: today })).summary.count > 0);
  assert.equal((await tx.listTransactions({ to: "2000-01-01" })).summary.count, 0);
});

test("CSV: มี BOM ให้ Excel อ่านไทย + กัน formula injection", async () => {
  await R.addLedger(db, { id: "grn_evil", email: buyer.email, type: "grant", status: "done", tokens: 0, note: '=HYPERLINK("http://evil")', ts: Date.now() });
  const csv = await tx.transactionsCsv({});
  assert.ok(csv.startsWith("﻿id,time,type"));
  const evil = csv.split("\r\n").find((l) => l.startsWith("grn_evil"));
  assert.match(evil, /"'=HYPERLINK\(""http:\/\/evil""\)"/);
  assert.ok(!/,=HYPERLINK/.test(csv));
  assert.match(csv, /,-1000,/);
});

test("ผู้ใช้: รายชื่อพร้อมยอด + รายละเอียดรายคน", async () => {
  const list = await tx.listUsers({});
  const b = list.find((u) => u.email === buyer.email);
  assert.deepEqual([b.balance, b.granted, b.marketSpent, b.orders], [1000, 2000, 1000, 1]);
  assert.equal(list.find((u) => u.email === seller.email).shop.balance, 500);
  assert.equal((await tx.listUsers({ q: "sell" })).length, 1);

  const d = await tx.userDetail(buyer.email);
  assert.equal(d.orders.length, 1);
  assert.equal(d.orders[0].buyerEmail, buyer.email);
  assert.ok(d.transactions.length >= 2);
  const s = await tx.userDetail(seller.email);
  assert.equal(s.shop.payoutInfo.accountNo, "1234567890");
  assert.ok(s.shopTransactions.some((r) => r.type === "market_payout"));
  assert.equal(await tx.userDetail("nobody@x.com"), null);
});
