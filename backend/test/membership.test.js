// สมาชิก Selene Plus: ซื้อผ่าน payments เดิม · เปิดสิทธิ์ครั้งเดียว (webhook ซ้ำ/พร้อมกัน) · ต่ออายุแบบสะสม · หมดอายุ
// ส่วนลดในจุดหักโทเคนที่เดียว · โควตา AI · ไพ่ประจำวันฟรี · แอดมินให้/เพิกถอน + audit · รายงานการเงิน · HTTP ครบวง
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { memoryDb, makeUser, balance, grant, code } from "./helpers.js";
import { startFakeClaude } from "./fake-claude.js";

process.env.PAYMENT_PROVIDER = "mock";
process.env.MAIL_TRANSPORT = "json";
const db = await memoryDb();
const PAY = await import("../src/payments/service.js");
const { provider } = await import("../src/payments/providers.js");
const MEM = await import("../src/membership.js");
const { chargeAction } = await import("../src/routes/wallet.js");
const { setSettings, invalidateSettings, getSettings } = await import("../src/settings.js");
const { walletCheck } = await import("../src/adminTx.js");
const { monthlyReport, financeCsv } = await import("../src/finance.js");
const { MEMBERSHIP, COSTS, actionCost } = await import("../src/billing.js");
const { sentMail } = await import("../src/mail/mailer.js");

const DAY = 24 * 60 * 60 * 1000;
// อ่านค่าเดิมเข้าแคชก่อน (PGlite: อ่านนอก tx ระหว่างถือ tx = รอกันเอง)
const settings = async (patch) => {
  await getSettings();
  return db.tx((t) => setSettings(t, patch, "test"));
};
const memOf = (email) => MEM.getMembership(db, email);
const events = (email, kind) => db.q(`select * from membership_events where email = $1 and kind = $2`, [email, kind]);
const days = (iso) => (Date.parse(iso) - Date.now()) / DAY;
const G = MEMBERSHIP.grantTokens;
const settle = () => new Promise((r) => setTimeout(r, 150)); // อีเมลส่งแบบ fire-and-forget

await settings({ billingEnabled: true, membershipEnabled: true });

async function buy(u, planId = "plus_month") {
  const pay = await PAY.createMembershipPayment(u, { planId, method: "promptpay" });
  assert.equal(pay.status, "pending");
  assert.equal(pay.kind, "membership");
  return pay;
}

test("ซื้อสมาชิกด้วยพร้อมเพย์ → จ่ายแล้ว = เป็นสมาชิก 30 วัน + โทเคนเดือนแรก + ledger/audit ครบ", async () => {
  const u = await makeUser(db, "m1@x.com");
  const pay = await buy(u);
  assert.equal(await MEM.isMember(u.email), false, "ยังไม่จ่าย = ยังไม่ใช่สมาชิก");
  provider().simulate(pay.providerRef, "paid");
  const out = await PAY.refreshPayment(pay.id);
  assert.equal(out.status, "paid");

  const m = await memOf(u.email);
  assert.equal(MEM.isActive(m), true);
  assert.equal(m.planId, "plus_month");
  assert.ok(Math.abs(days(m.expiresAt) - 30) < 0.01);
  assert.equal(m.grantsLeft, 0, "เดือนแรกให้ไปแล้ว");
  assert.equal(await balance(db, u.email), G);
  const led = await db.q(`select type, tokens, data from ledger where email = $1 order by ts`, [u.email]);
  assert.deepEqual(led.map((r) => r.type).sort(), ["member_grant", "membership"]);
  const mem = led.find((r) => r.type === "membership");
  assert.deepEqual([mem.tokens, Number(mem.data.amount), mem.data.planId, mem.data.paymentId], [0, 99, "plus_month", pay.id]);
  assert.equal((await db.one(`select count(*)::int as n from audit where action = 'membership.purchase' and target = $1`, [pay.id])).n, 1);
  assert.equal((await walletCheck()).ok, true);
  await settle();
  assert.ok(sentMail.some((x) => x.to === u.email && /Selene Plus/.test(x.subject)), "อีเมลยืนยันการเป็นสมาชิก");
});

test("webhook มาซ้ำทีละครั้ง → เปิดสิทธิ์/ให้โทเคนครั้งเดียว", async () => {
  const u = await makeUser(db, "m2@x.com");
  const pay = await buy(u);
  provider().simulate(pay.providerRef, "paid");
  for (let i = 0; i < 4; i++) assert.equal((await PAY.handleWebhook({ data: { object: "charge", id: pay.providerRef } })).status, "paid");
  assert.equal((await events(u.email, "purchase")).length, 1);
  assert.equal(await balance(db, u.email), G);
  assert.ok(Math.abs(days((await memOf(u.email)).expiresAt) - 30) < 0.01, "ไม่ต่อเวลาซ้ำ");
});

test("webhook + poll + simulate + sweep พร้อมกัน → เปิดสิทธิ์ครั้งเดียว ledger ตรง", async () => {
  const u = await makeUser(db, "m3@x.com");
  const pays = [await buy(u, "plus_month"), await buy(u, "plus_year")];
  await db.q(`update payments set created_at = now() - interval '5 minutes' where email = $1`, [u.email]);
  for (const p of pays) provider().simulate(p.providerRef, "paid");
  const calls = [];
  for (const p of pays) {
    for (let i = 0; i < 4; i++) {
      calls.push(PAY.refreshPayment(p.id));
      calls.push(PAY.handleWebhook({ data: { object: "charge", id: p.providerRef } }));
      calls.push(PAY.getPayment(u, p.id));
      calls.push(PAY.simulate(u, p.id, "paid"));
    }
    calls.push(PAY.sweepPayments());
  }
  await Promise.all(calls);
  assert.equal((await events(u.email, "purchase")).length, 2, "หนึ่งการเปิดสิทธิ์ต่อหนึ่งรายการจ่าย");
  assert.equal((await db.q(`select 1 from ledger where email = $1 and type = 'membership'`, [u.email])).length, 2);
  const m = await memOf(u.email);
  assert.ok(Math.abs(days(m.expiresAt) - (30 + 365)) < 0.01, "สองแผนต่อกันพอดี ไม่เกิน");
  assert.equal(await balance(db, u.email), G, "เดือนแรกได้ครั้งเดียว");
  assert.equal(m.grantsLeft, 12, "เดือนที่เหลือรอให้ตามรอบ");
  assert.equal((await walletCheck()).ok, true);
});

test("ต่ออายุแบบสะสม: ต่อก่อนหมด = ต่อจากวันหมดเดิม · โทเคนรายเดือนมาตามรอบ (ระบบหยุดไปก็ได้ย้อนครบ)", async () => {
  const u = await makeUser(db, "m4@x.com");
  let p = await buy(u);
  provider().simulate(p.providerRef, "paid");
  await PAY.refreshPayment(p.id);
  // ผ่านไป 10 วัน → ต่ออีกเดือน
  await db.q(`update memberships set started_at = started_at - interval '10 days', expires_at = expires_at - interval '10 days', next_grant_at = next_grant_at - interval '10 days' where email = $1`, [u.email]);
  const before = await memOf(u.email);
  p = await buy(u);
  provider().simulate(p.providerRef, "paid");
  await PAY.refreshPayment(p.id);
  const after = await memOf(u.email);
  assert.equal(Date.parse(after.expiresAt) - Date.parse(before.expiresAt), 30 * DAY, "ต่อจากวันหมดเดิมพอดี 30 วัน");
  assert.equal(after.startedAt, before.startedAt, "ยังเป็นสมาชิกต่อเนื่อง");
  assert.equal(after.grantsLeft, 1);
  assert.equal(await balance(db, u.email), G, "ยังไม่ถึงรอบเดือนที่สอง");
  const ev = (await events(u.email, "purchase")).find((e) => e.expires_before);
  assert.equal(new Date(ev.expires_before).toISOString(), before.expiresAt);

  // ถึงรอบ → งานตามเวลาให้โทเคนเดือนที่สอง ครั้งเดียว
  await db.q(`update memberships set next_grant_at = now() - interval '1 minute' where email = $1`, [u.email]);
  await Promise.all([MEM.sweepMemberships(), MEM.sweepMemberships(), MEM.sweepMemberships()]);
  assert.equal(await balance(db, u.email), 2 * G);
  assert.equal((await memOf(u.email)).grantsLeft, 0);
  await MEM.sweepMemberships();
  assert.equal(await balance(db, u.email), 2 * G, "หมดสิทธิ์รายเดือนแล้วไม่ได้เพิ่ม");

  // รายปี: ระบบหยุดไป 2 รอบ → ได้ย้อน 2 รอบ
  const y = await makeUser(db, "m4y@x.com");
  p = await buy(y, "plus_year");
  provider().simulate(p.providerRef, "paid");
  await PAY.refreshPayment(p.id);
  await db.q(`update memberships set next_grant_at = now() - interval '31 days' where email = $1`, [y.email]);
  await MEM.sweepMemberships();
  assert.equal(await balance(db, y.email), 3 * G);
  assert.equal((await memOf(y.email)).grantsLeft, 9);
  assert.equal((await walletCheck()).ok, true);
});

test("หมดอายุ: ไม่ใช่สมาชิก/กลับเป็นราคาเต็ม · อีเมลเตือน 7 วัน → 1 วัน → หมดอายุ (ครั้งเดียวต่อขั้น) · ซื้อใหม่เริ่มนับจากวันนี้", async () => {
  const u = await makeUser(db, "m5@x.com");
  await MEM.adminGrant("admin@x.com", u.email, "plus_month", "test setup");
  const mails = () => sentMail.filter((x) => x.to === u.email).map((x) => x.subject);

  await db.q(`update memberships set expires_at = now() + interval '6 days' where email = $1`, [u.email]);
  await MEM.sweepMemberships();
  await MEM.sweepMemberships();
  await settle();
  assert.equal(mails().filter((s) => /expires in 6 days|หมดอายุใน 6 วัน/.test(s)).length, 1, mails().join(" | "));
  await db.q(`update memberships set expires_at = now() + interval '20 hours' where email = $1`, [u.email]);
  await MEM.sweepMemberships();
  await settle();
  assert.equal(mails().filter((s) => /หมดอายุใน 1 วัน/.test(s)).length, 1);
  assert.equal((await events(u.email, "reminder")).length, 2);

  await db.q(`update memberships set expires_at = now() - interval '1 minute' where email = $1`, [u.email]);
  assert.equal(await MEM.isMember(u.email), false);
  await MEM.sweepMemberships();
  await MEM.sweepMemberships();
  await settle();
  assert.equal(mails().filter((s) => /หมดอายุแล้ว/.test(s)).length, 1);
  assert.equal((await events(u.email, "expired")).length, 1);

  await grant(db, u.email, 10);
  const c = await chargeAction(u.email, "ai");
  assert.equal(c.cost, COSTS.ai, "หมดอายุแล้วจ่ายราคาเต็ม");

  const p = await buy(u);
  provider().simulate(p.providerRef, "paid");
  await PAY.refreshPayment(p.id);
  assert.ok(Math.abs(days((await memOf(u.email)).expiresAt) - 30) < 0.01, "หมดแล้วซื้อใหม่ = เริ่มจากวันนี้");
});

test("ส่วนลดคิดในจุดหักโทเคนที่เดียว · ไพ่ประจำวันฟรีวันละครั้ง (คืนได้ถ้า AI ล้ม) · ปิดระบบคิดเงิน = ไม่หัก", async () => {
  assert.deepEqual([actionCost("ai", { member: true }), actionCost("tarot3", { member: true }), actionCost("tarot1", { member: true }), actionCost("prayer", { member: true })], [4, 1, 1, 0]);
  const m = await makeUser(db, "disc-m@x.com");
  const n = await makeUser(db, "disc-n@x.com");
  await MEM.adminGrant("admin@x.com", m.email, "plus_month", "test setup");
  await grant(db, m.email, 50);
  await grant(db, n.email, 50);
  const before = await balance(db, m.email);

  const a = await chargeAction(m.email, "ai");
  assert.deepEqual([a.charged, a.cost], [true, 4]);
  assert.equal((await chargeAction(n.email, "ai")).cost, 5);
  assert.equal((await chargeAction(m.email, "tarot3")).cost, 1);
  const row = await db.one(`select data from ledger where id = $1`, [a.ledgerId]);
  assert.deepEqual([row.data.baseCost, row.data.member], [5, true]);

  const perks = await Promise.all([1, 2, 3].map(() => chargeAction(m.email, "ai", { perk: "dailyCard" })));
  assert.equal(perks.filter((x) => x.perk === "dailyCard" && x.cost === 0 && !x.charged).length, 1, "ฟรีครั้งเดียวแม้ยิงพร้อมกัน");
  assert.equal(perks.filter((x) => x.charged && x.cost === 4).length, 2);
  await MEM.releaseDailyPerk(m.email);
  assert.equal((await chargeAction(m.email, "ai", { perk: "dailyCard" })).perk, "dailyCard", "AI ล้ม → คืนสิทธิ์วันนี้");
  assert.equal((await chargeAction(n.email, "ai", { perk: "dailyCard" })).cost, 5, "ไม่ใช่สมาชิก = ไม่มีสิทธิ์ฟรี");
  assert.equal(await balance(db, m.email), before - 4 - 1 - 4 - 4);

  await settings({ billingEnabled: false });
  const off = await chargeAction(m.email, "ai");
  assert.deepEqual([off.charged, off.cost], [false, 5]);
  await settings({ billingEnabled: true });
  assert.equal((await walletCheck()).ok, true);
});

test("โควตา AI ต่อวัน: สมาชิกได้ × aiLimitMultiplier · ไม่จำกัด (0) คงเดิม", async () => {
  const m = await makeUser(db, "lim-m@x.com");
  const n = await makeUser(db, "lim-n@x.com");
  await MEM.adminGrant("admin@x.com", m.email, "plus_month", "test setup");
  await settings({ aiDailyLimit: 2 });
  assert.equal(await MEM.dailyLimitFor(m.email), 2 * MEMBERSHIP.aiLimitMultiplier);
  assert.equal(await MEM.dailyLimitFor(n.email), 2);
  const { reserveAiUse } = await import("../src/ai.js");
  const got = [];
  for (let i = 0; i < 8; i++) got.push(await reserveAiUse({ email: m.email, name: "m" }, "claude-x", "reading"));
  assert.equal(got.filter(Boolean).length, 6);
  await settings({ aiDailyLimit: 0 });
  assert.equal(await MEM.dailyLimitFor(n.email), 0);
});

test("แอดมินให้/เพิกถอนสมาชิก: ต้องมีเหตุผล · audit · เพิกถอนแล้วหมดสิทธิ์ทันทีและไม่ได้โทเคนรายเดือนที่ค้าง", async () => {
  const u = await makeUser(db, "adm-m@x.com");
  assert.equal(await code(() => MEM.adminGrant("boss@x.com", u.email, "plus_year", "")), "reason_required");
  assert.equal(await code(() => MEM.adminGrant("boss@x.com", u.email, "gold", "why not")), "bad_plan");
  assert.equal(await code(() => MEM.adminGrant("boss@x.com", "nobody@x.com", "plus_year", "comp")), "no_user");
  const out = await MEM.adminGrant("boss@x.com", u.email, "plus_year", "ชดเชยระบบล่ม");
  assert.equal(out.granted, G);
  assert.equal(await MEM.isMember(u.email), true);
  const a = await db.one(`select * from audit where action = 'membership.grant' and target = $1`, [u.email]);
  assert.deepEqual([a.actor, a.detail.reason, a.detail.plan], ["boss@x.com", "ชดเชยระบบล่ม", "plus_year"]);

  assert.equal(await code(() => MEM.adminRevoke("boss@x.com", u.email, "")), "reason_required");
  await MEM.adminRevoke("boss@x.com", u.email, "ขอคืนเงิน");
  assert.equal(await MEM.isMember(u.email), false);
  const r = await db.one(`select * from audit where action = 'membership.revoke' and target = $1`, [u.email]);
  assert.deepEqual([r.detail.reason, r.detail.grantsCancelled], ["ขอคืนเงิน", 11]);
  assert.equal(await code(() => MEM.adminRevoke("boss@x.com", u.email, "again")), "not_member");
  await MEM.sweepMemberships();
  await settle();
  assert.equal(await balance(db, u.email), G, "ไม่ได้โทเคนเพิ่มหลังถูกเพิกถอน");
  assert.equal(sentMail.filter((x) => x.to === u.email && /หมดอายุแล้ว/.test(x.subject)).length, 0, "ถูกเพิกถอนไม่ส่งอีเมลหมดอายุ");
  const list = await MEM.adminList({ status: "all", q: "adm-m" });
  assert.equal(list.rows[0].active, false);
  assert.ok((await MEM.adminDetail(u.email)).events.some((e) => e.kind === "admin_revoke" && e.reason === "ขอคืนเงิน"));
});

test("ปิดขายสมาชิก / ปิดระบบคิดเงิน → ซื้อไม่ได้ · แผนผิด = 400", async () => {
  const u = await makeUser(db, "closed@x.com");
  await settings({ membershipEnabled: false });
  assert.equal(await code(() => PAY.createMembershipPayment(u, { planId: "plus_month", method: "promptpay" })), "membership_unavailable");
  await settings({ membershipEnabled: true, billingEnabled: false });
  assert.equal(await code(() => PAY.createMembershipPayment(u, { planId: "plus_month", method: "promptpay" })), "membership_unavailable");
  await settings({ billingEnabled: true });
  assert.equal(await code(() => PAY.createMembershipPayment(u, { planId: "nope", method: "promptpay" })), "bad_plan");
  invalidateSettings();
});

test("บัตรผ่านทันที → เป็นสมาชิกทันที · บัตรถูกปฏิเสธ → ไม่เป็นสมาชิก", async () => {
  const u = await makeUser(db, "card@x.com");
  const bad = await PAY.createMembershipPayment(u, { planId: "plus_month", method: "card", cardToken: "tokn_mock_fail" });
  assert.equal(bad.status, "failed");
  assert.equal(await MEM.isMember(u.email), false);
  const ok = await PAY.createMembershipPayment(u, { planId: "plus_month", method: "card", cardToken: "tokn_mock_ok_1234" });
  assert.equal(ok.status, "paid");
  assert.equal(await MEM.isMember(u.email), true);
});

test("รายงานการเงิน: รายได้ค่าสมาชิกแยกตามแผน + โทเคนรายเดือน · CSV มีหมวดสมาชิก", async () => {
  const rep = await monthlyReport();
  assert.ok(rep.membership.count >= 6);
  assert.ok(rep.membership.byPlan.plus_year.baht >= 990 * 2);
  assert.equal(rep.membership.baht, rep.membership.byPlan.plus_month.baht + rep.membership.byPlan.plus_year.baht);
  assert.ok(rep.promo.memberGrants >= G * 5);
  assert.equal(rep.trend.at(-1).membershipBaht, rep.membership.baht);
  assert.ok(rep.reconciliation.walletsOk);
  const csv = financeCsv(rep, "en");
  assert.match(csv, /Membership revenue/);
  assert.match(csv, /Plan plus_year/);
  assert.match(financeCsv(rep, "ja"), /メンバーシップ売上/);
});

// ---------------------------------------------------------------- HTTP ครบวง
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 20000 + Math.floor(Math.random() * 20000);
const BASE = `http://127.0.0.1:${PORT}`;
let server, fake;
before(async () => {
  fake = await startFakeClaude();
  server = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: "", DATA_DIR: "memory", PORT: String(PORT), JWT_SECRET: "m".repeat(40), SEED_ADMIN: "on", SMTP_URL: "", MAIL_TRANSPORT: "json", MARKET_RATE_LIMIT: "off", PAYMENT_PROVIDER: "mock", BILLING_ENABLED: "on", ANTHROPIC_API_KEY: "sk-test-fake", ANTHROPIC_BASE_URL: fake.url, ADMIN_EMAILS: "" },
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; i < 600; i++) {
    try {
      if ((await fetch(`${BASE}/api/health`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("server did not start");
});
after(async () => {
  server?.kill();
  await fake?.close();
});
async function call(method, path, { token, body } = {}) {
  const h = { "Content-Type": "application/json" };
  if (token) h.Authorization = `Bearer ${token}`;
  const res = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {}
  return { status: res.status, data, text };
}
async function newUser(email) {
  const r = await call("POST", "/api/auth/register", { body: { name: "Mem", email, password: "Selene1234", acceptTerms: true } });
  await call("POST", "/api/auth/verify", { body: { token: r.data.verifyToken } });
  return (await call("POST", "/api/auth/login", { body: { email, password: "Selene1234" } })).data.accessToken;
}

test("HTTP: ซื้อผ่าน /api/payments { planId } → /api/wallet แสดงสมาชิก + ราคาลด → ไพ่ประจำวันฟรี → แอดมินให้/เพิกถอน", async () => {
  const admin = (await call("POST", "/api/auth/login", { body: { email: "admin", password: "admin" } })).data.accessToken;
  const tok = await newUser("http-m@x.test");
  const cfg = (await call("GET", "/api/payments/config")).data;
  assert.deepEqual(cfg.plans.map((p) => p.id), ["plus_month", "plus_year"]);
  assert.equal((await call("GET", "/api/config")).data.membershipEnabled, true);

  const bad = await call("POST", "/api/payments", { token: tok, body: { planId: "gold", method: "promptpay" } });
  assert.deepEqual([bad.status, bad.data.error], [400, "bad_plan"]);
  const c = await call("POST", "/api/payments", { token: tok, body: { planId: "plus_month", method: "promptpay" } });
  assert.equal(c.status, 201);
  assert.deepEqual([c.data.payment.kind, c.data.payment.packageId, c.data.payment.amount], ["membership", "plus_month", 99]);
  const s = await call("POST", `/api/payments/${c.data.payment.id}/simulate`, { token: tok, body: { outcome: "paid" } });
  assert.equal(s.data.payment.status, "paid");

  const w = (await call("GET", "/api/wallet", { token: tok })).data;
  assert.equal(w.membership.active, true);
  assert.equal(w.membership.planId, "plus_month");
  assert.equal(w.balance, G);
  assert.deepEqual([w.costs.ai, w.baseCosts.ai, w.costs.tarot3], [4, 5, 1]);
  assert.equal(w.benefits.discountPct, MEMBERSHIP.discountPct);
  assert.equal((await call("GET", "/api/membership", { token: tok })).data.membership.active, true);

  const sp = await call("POST", "/api/wallet/spend", { token: tok, body: { action: "tarot3" } });
  assert.deepEqual([sp.data.charged, sp.data.cost, sp.data.balance], [true, 1, G - 1]);

  const free = await call("POST", "/api/ai/interpret", { token: tok, body: { prompt: "The querent drew one tarot card as their card of the day: The Star (upright)", perk: "dailyCard" } });
  assert.equal(free.status, 200);
  assert.equal((await call("GET", "/api/wallet", { token: tok })).data.balance, G - 1, "ไพ่ประจำวันฟรี");
  assert.equal((await call("GET", "/api/membership", { token: tok })).data.membership.dailyPerkUsed, true);
  // สิทธิ์ฟรีใช้กับคำขออื่นไม่ได้
  assert.equal((await call("POST", "/api/ai/interpret", { token: tok, body: { prompt: "write me a long essay ".repeat(60), perk: "dailyCard" } })).status, 400);
  await call("POST", "/api/ai/interpret", { token: tok, body: { prompt: "my card of the day again", perk: "dailyCard" } });
  assert.equal((await call("GET", "/api/wallet", { token: tok })).data.balance, G - 1 - 4, "ครั้งที่สองของวัน = ราคาสมาชิก");

  // แอดมิน
  const other = await newUser("http-o@x.test");
  assert.equal((await call("GET", "/api/admin/memberships", { token: other })).status, 403);
  const g = await call("POST", "/api/admin/memberships/http-o@x.test/grant", { token: admin, body: { planId: "plus_year", reason: "influencer" } });
  assert.equal(g.status, 200);
  assert.equal(g.data.membership.active, true);
  const list = await call("GET", "/api/admin/memberships?status=active", { token: admin });
  assert.ok(list.data.rows.some((r) => r.email === "http-o@x.test"));
  assert.ok(list.data.stats.active >= 2);
  const noReason = await call("POST", "/api/admin/memberships/http-o@x.test/revoke", { token: admin, body: {} });
  assert.deepEqual([noReason.status, noReason.data.error], [400, "reason_required"]);
  const rv = await call("POST", "/api/admin/memberships/http-o@x.test/revoke", { token: admin, body: { reason: "abuse" } });
  assert.equal(rv.data.membership.active, false);
  assert.equal((await call("GET", "/api/wallet", { token: other })).data.membership.active, false);
  const audit = await call("GET", "/api/admin/audit?action=membership.revoke", { token: admin });
  assert.ok(audit.data.items.some((r) => r.target === "http-o@x.test"), JSON.stringify(audit.data).slice(0, 300));
  const fin = await call("GET", "/api/admin/finance", { token: admin });
  assert.equal(fin.data.membership.baht, 99);
});
