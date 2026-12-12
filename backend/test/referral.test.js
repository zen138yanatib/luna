// ชวนเพื่อน: รางวัลหลัง "ยืนยันอีเมล + ซื้อครั้งแรก" เท่านั้น · ครั้งเดียวต่อเพื่อน (แม้ยิงพร้อมกัน) · เพดานรายเดือน
// ชวนตัวเอง / อีเมลแฝง (+tag, จุดใน gmail, googlemail) / เครือข่ายเดียวกัน = ไม่ได้รางวัล · แอดมินเพิกถอน (หักคืน) + audit · HTTP ครบวง
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { memoryDb, makeUser, balance, code } from "./helpers.js";

process.env.PAYMENT_PROVIDER = "mock";
process.env.MAIL_TRANSPORT = "json";
const db = await memoryDb();
const R = await import("../src/pg/repo.js");
const REF = await import("../src/referral.js");
const PAY = await import("../src/payments/service.js");
const { provider } = await import("../src/payments/providers.js");
const { REFERRAL } = await import("../src/billing.js");
const { setSettings, getSettings } = await import("../src/settings.js");
const { walletCheck } = await import("../src/adminTx.js");

const settings = async (patch) => {
  await getSettings();
  return db.tx((t) => setSettings(t, patch, "test"));
};
const refOf = (email) => db.one(`select * from referrals where referee_email = $1`, [email]);
const unverified = (email) => R.insert(db, "users", { email, name: email.split("@")[0], role: "user", verified: false, provider: "email" });
let seq = 0;
const paidRow = (email) =>
  db.q(`insert into payments (id, email, provider, method, package_id, amount_satang, tokens, status, paid_at) values ($1,$2,'mock','promptpay','starter',2000,20,'paid',now())`, [`pay_t${seq++}`, email]);
const RR = REFERRAL.referrerTokens;
const RE = REFERRAL.refereeTokens;

test("รหัสชวนเพื่อน: คงที่ต่อคน ไม่ซ้ำกัน · อีเมลมาตรฐาน (+tag / จุด gmail / googlemail) · ปิดบังอีเมล", async () => {
  const a = await makeUser(db, "codeA@x.com");
  const b = await makeUser(db, "codeB@x.com");
  const [c1, c2, c3] = await Promise.all([REF.codeFor(a.email), REF.codeFor(a.email), REF.codeFor(b.email)]);
  assert.equal(c1, c2);
  assert.notEqual(c1, c3);
  assert.match(c1, /^[A-Z2-9]{8}$/);
  assert.equal(REF.canonicalEmail("J.o.h.n+promo@GMail.com"), "john@gmail.com");
  assert.equal(REF.canonicalEmail("john@googlemail.com"), "john@gmail.com");
  assert.equal(REF.canonicalEmail("a.b+x@outlook.com"), "a.b@outlook.com", "จุดมีความหมายนอก gmail");
  assert.equal(REF.maskEmail("someone@example.com"), "s***@example.com");
});

test("ให้รางวัลหลังยืนยันอีเมล + ซื้อครั้งแรกเท่านั้น · ครั้งเดียวแม้เรียกพร้อมกันหลายทาง", async () => {
  const a = await makeUser(db, "ref-a@x.com");
  const b = await unverified("ref-b@x.com");
  const row = await REF.attachReferral(b.email, (await REF.codeFor(a.email)).toLowerCase(), { ip: "198.51.100.7" });
  assert.equal(row.status, "pending");
  const codeA0 = await REF.codeFor(a.email);
  assert.equal(await code(() => REF.attachReferral(b.email, codeA0)), "already_referred");

  assert.deepEqual(await REF.tryReward(b.email), { waiting: "verify" });
  await db.q(`update users set verified = true where email = $1`, [b.email]);
  assert.deepEqual(await REF.tryReward(b.email), { waiting: "purchase" });
  assert.equal(await balance(db, a.email), 0);

  // ซื้อครั้งแรกด้วยพร้อมเพย์ → ยืนยันการจ่ายหลายทางพร้อมกัน (applyCharge เรียกให้รางวัลเอง)
  const pay = await PAY.createTopup(b, { packageId: "regular", method: "promptpay" });
  provider().simulate(pay.providerRef, "paid");
  await Promise.all([
    PAY.refreshPayment(pay.id),
    PAY.handleWebhook({ data: { object: "charge", id: pay.providerRef } }),
    PAY.handleWebhook({ data: { object: "charge", id: pay.providerRef } }),
    REF.tryReward(b.email),
    REF.tryReward(b.email),
    REF.sweepReferrals(),
  ]);
  assert.equal((await refOf(b.email)).status, "rewarded");
  assert.equal(await balance(db, a.email), RR);
  assert.equal(await balance(db, b.email), 55 + RE);
  const rewards = await db.q(`select email, tokens, data from ledger where type = 'referral_reward' and data->>'referralId' = $1`, [row.id]);
  assert.equal(rewards.length, 2, "หนึ่งแถวต่อคน");
  assert.equal((await db.one(`select count(*)::int as n from audit where action = 'referral.reward' and target = $1`, [row.id])).n, 1);
  assert.deepEqual(await REF.tryReward(b.email), { skipped: "none" });
  assert.equal((await walletCheck()).ok, true);

  // ซื้อครั้งที่สอง → ไม่ได้รางวัลเพิ่ม
  const pay2 = await PAY.createTopup(b, { packageId: "starter", method: "card", cardToken: "tokn_mock_ok_9999" });
  assert.equal(pay2.status, "paid");
  assert.equal(await balance(db, a.email), RR);
});

test("ซื้อก่อนยืนยันอีเมล → ได้รางวัลตอนยืนยัน (ไม่ได้ก่อน)", async () => {
  const a = await makeUser(db, "early-a@x.com");
  const b = await unverified("early-b@x.com");
  await REF.attachReferral(b.email, await REF.codeFor(a.email));
  await paidRow(b.email);
  assert.deepEqual(await REF.tryReward(b.email), { waiting: "verify" });
  assert.equal(await REF.sweepReferrals(), 0, "งานตามเวลาก็ยังไม่ให้");
  await db.q(`update users set verified = true where email = $1`, [b.email]);
  assert.equal((await REF.tryReward(b.email)).rewarded, true);
  assert.equal(await balance(db, a.email), RR);
});

test("ชวนตัวเอง / อีเมลแฝง → ไม่ได้รางวัล · รหัสผิด/ผู้ชวนถูกระงับ → ผูกไม่ได้", async () => {
  const a = await makeUser(db, "john.smith@gmail.com");
  const codeA = await REF.codeFor(a.email);
  assert.equal(await code(() => REF.attachReferral(a.email, codeA)), "self_referral");
  for (const alias of ["johnsmith+free@gmail.com", "j.o.h.n.smith@googlemail.com"]) {
    const u = await makeUser(db, alias);
    const row = await REF.attachReferral(u.email, codeA);
    assert.deepEqual([row.status, row.reason], ["blocked", "alias"]);
    await paidRow(u.email);
    assert.deepEqual(await REF.tryReward(u.email), { skipped: "none" });
  }
  assert.equal(await balance(db, a.email), 0);
  assert.equal(await code(() => REF.attachReferral("johnsmith+free@gmail.com", "ZZZZZZZZ")), "bad_code");
  assert.equal(await code(() => REF.attachReferral("johnsmith+free@gmail.com", "x' or 1=1")), "bad_code");
  const s = await makeUser(db, "suspended@x.com");
  const cs = await REF.codeFor(s.email);
  await db.q(`update users set status = 'suspended' where email = $1`, [s.email]);
  const v = await makeUser(db, "victim@x.com");
  assert.equal(await code(() => REF.attachReferral(v.email, cs)), "bad_code");
  assert.ok((await db.one(`select count(*)::int as n from audit where action = 'referral.blocked'`)).n >= 2);
});

test("เครือข่ายเดียวกัน: IP ตอนสมัครตรงกับประวัติเข้าสู่ระบบของผู้ชวน · หรือทั้งคู่ล็อกอินจาก IP เดียวกัน → ไม่ได้รางวัล (ไม่เก็บ IP ดิบเพิ่ม)", async () => {
  const a = await makeUser(db, "net-a@x.com");
  const codeA = await REF.codeFor(a.email);
  await db.q(`insert into login_history (email, ok, ip) values ($1, true, '203.0.113.5')`, [a.email]);
  const b = await makeUser(db, "net-b@x.com");
  const row = await REF.attachReferral(b.email, codeA, { ip: "203.0.113.5" });
  assert.deepEqual([row.status, row.reason], ["blocked", "same_network"]);
  const stored = await refOf(b.email);
  assert.notEqual(stored.signup_net, "203.0.113.5");
  assert.equal(stored.signup_net, REF.netHash("203.0.113.5"), "เก็บแค่ค่า HMAC");

  const c = await makeUser(db, "net-c@x.com");
  assert.equal((await REF.attachReferral(c.email, codeA, { ip: "192.0.2.44" })).status, "pending");
  await db.q(`insert into login_history (email, ok, ip) values ($1, true, '203.0.113.5')`, [c.email]); // ภายหลังล็อกอินจากเครื่องเดียวกับผู้ชวน
  await paidRow(c.email);
  assert.deepEqual(await REF.tryReward(c.email), { blocked: "same_network" });
  assert.equal((await refOf(c.email)).status, "blocked");
  assert.equal(await balance(db, a.email), 0);

  // loopback (เรียกจากเครื่องตัวเอง) ไม่นับเป็นหลักฐาน
  assert.equal(REF.netHash("127.0.0.1"), null);
});

test("เพดานรายเดือน: เกินแล้วผู้ชวนไม่ได้ (เพื่อนยังได้) · ยิงพร้อมกันก็ไม่หลุดเพดาน", async () => {
  const a = await makeUser(db, "cap-a@x.com");
  const codeA = await REF.codeFor(a.email);
  const friends = [];
  for (let i = 0; i < REFERRAL.monthlyCap + 2; i++) {
    const f = await makeUser(db, `cap-f${i}@x.com`);
    await REF.attachReferral(f.email, codeA);
    await paidRow(f.email);
    friends.push(f.email);
  }
  await Promise.all(friends.map((e) => REF.tryReward(e)));
  assert.equal(await balance(db, a.email), REFERRAL.monthlyCap * RR);
  const rows = await db.q(`select * from referrals where referrer_email = $1`, [a.email]);
  assert.equal(rows.filter((r) => r.status === "rewarded").length, friends.length, "เพื่อนทุกคนได้ของตัวเอง");
  assert.equal(rows.filter((r) => r.reason === "cap_reached" && r.referrer_tokens === 0).length, 2);
  for (const e of friends) assert.equal(await balance(db, e), RE);
  const mine = await REF.myReferral(a.email);
  assert.equal(mine.stats.capLeft, 0);
  assert.equal(mine.stats.earnedThisMonth, REFERRAL.monthlyCap);
  assert.ok(mine.friends.every((f) => /^c\*\*\*@x\.com$/.test(f.email)), "อีเมลเพื่อนถูกปิดบัง");
  assert.equal((await walletCheck()).ok, true);
});

test("แอดมินเพิกถอน: หักคืนเท่าที่ยอดยังมี (ไม่ติดลบ) · audit · รอรางวัลอยู่ = ปิดไม่ให้ได้อีก", async () => {
  const a = await makeUser(db, "rv-a@x.com");
  const b = await makeUser(db, "rv-b@x.com");
  const row = await REF.attachReferral(b.email, await REF.codeFor(a.email));
  await paidRow(b.email);
  await REF.tryReward(b.email);
  await db.tx(async (t) => {
    await R.addToWallet(t, b.email, -10); // เพื่อนใช้ไปแล้ว 10 (เหลือ 5)
    await R.addLedger(t, { id: "txn_rv1", ts: Date.now(), email: b.email, type: "spend", status: "done", action: "tarot1", tokens: -10 });
  });
  assert.equal(await code(() => REF.adminRevoke("boss@x.com", row.id, "")), "reason_required");
  const out = await REF.adminRevoke("boss@x.com", row.id, "fake accounts");
  assert.deepEqual(out.clawed, { referee: RE - 10, referrer: RR });
  assert.equal(await balance(db, a.email), 0);
  assert.equal(await balance(db, b.email), 0);
  assert.equal((await refOf(b.email)).status, "revoked");
  const au = await db.one(`select * from audit where action = 'referral.revoke' and target = $1`, [row.id]);
  assert.deepEqual([au.actor, au.detail.reason, au.detail.was], ["boss@x.com", "fake accounts", "rewarded"]);
  assert.equal(await code(() => REF.adminRevoke("boss@x.com", row.id, "again")), "already_revoked");
  assert.equal((await walletCheck()).ok, true);

  const c = await makeUser(db, "rv-c@x.com");
  const r2 = await REF.attachReferral(c.email, await REF.codeFor(a.email));
  await REF.adminRevoke("boss@x.com", r2.id, "suspicious");
  await paidRow(c.email);
  assert.deepEqual(await REF.tryReward(c.email), { skipped: "none" });
  assert.equal(await balance(db, c.email), 0);
  const list = await REF.adminList({ status: "revoked" });
  assert.ok(list.rows.some((r) => r.id === r2.id && r.signupNet === undefined));
});

test("ผูกรหัสภายหลัง (OAuth ฯลฯ): ภายใน attachDays และยังไม่เคยซื้อ · ปิดระบบชวนเพื่อน = ผูก/ให้รางวัลไม่ได้", async () => {
  const a = await makeUser(db, "late-a@x.com");
  const codeA = await REF.codeFor(a.email);
  const old = await makeUser(db, "late-old@x.com");
  await db.q(`update users set created_at = now() - interval '30 days' where email = $1`, [old.email]);
  assert.equal(await code(() => REF.attachReferral(old.email, codeA, { late: true })), "too_late");
  const buyer = await makeUser(db, "late-buyer@x.com");
  await paidRow(buyer.email);
  assert.equal(await code(() => REF.attachReferral(buyer.email, codeA, { late: true })), "too_late");
  const fresh = await makeUser(db, "late-fresh@x.com");
  assert.equal((await REF.attachReferral(fresh.email, codeA, { late: true })).status, "pending");

  await settings({ referralEnabled: false });
  const off = await makeUser(db, "off@x.com");
  assert.equal(await code(() => REF.attachReferral(off.email, codeA)), "referral_disabled");
  await paidRow(fresh.email);
  assert.deepEqual(await REF.tryReward(fresh.email), { skipped: "disabled" });
  await settings({ referralEnabled: true });
  assert.equal((await REF.tryReward(fresh.email)).rewarded, true, "เปิดกลับมาแล้วรายการที่รออยู่ได้ตามปกติ");
});

// ---------------------------------------------------------------- HTTP ครบวง
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 20000 + Math.floor(Math.random() * 20000);
const BASE = `http://127.0.0.1:${PORT}`;
let server;
before(async () => {
  server = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: "", DATA_DIR: "memory", PORT: String(PORT), JWT_SECRET: "r".repeat(40), SEED_ADMIN: "on", SMTP_URL: "", MAIL_TRANSPORT: "json", MARKET_RATE_LIMIT: "off", PAYMENT_PROVIDER: "mock", ADMIN_EMAILS: "" },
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
after(() => server?.kill());
async function call(method, path, { token, body } = {}) {
  const h = { "Content-Type": "application/json" };
  if (token) h.Authorization = `Bearer ${token}`;
  const res = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  let data = null;
  try {
    data = await res.json();
  } catch {}
  return { status: res.status, data };
}
const login = async (email) => (await call("POST", "/api/auth/login", { body: { email, password: "Selene1234" } })).data.accessToken;
const register = (email, ref) => call("POST", "/api/auth/register", { body: { name: "Ref", email, password: "Selene1234", acceptTerms: true, ref } });

test("HTTP: สมัครด้วย ?ref → รอยืนยัน/ซื้อ → ได้รางวัล · ชวนอีเมลแฝงของตัวเอง = ไม่เข้าเงื่อนไข · แอดมินดู/เพิกถอน", async () => {
  const admin = (await call("POST", "/api/auth/login", { body: { email: "admin", password: "admin" } })).data.accessToken;
  const ra = await register("inviter@gmail.com");
  await call("POST", "/api/auth/verify", { body: { token: ra.data.verifyToken } });
  const ta = await login("inviter@gmail.com");
  const mine = (await call("GET", "/api/referral", { token: ta })).data;
  assert.equal(mine.enabled, true);
  assert.match(mine.link, new RegExp(`\\?ref=${mine.code}$`));
  assert.deepEqual(mine.rewards, { referrer: RR, referee: RE, monthlyCap: REFERRAL.monthlyCap });

  // รหัสผิดก็สมัครได้ตามปกติ (ไม่บอกว่ารหัสใช้ได้ไหม)
  const junk = await register("junk@x.test", "NOPE1234");
  assert.equal(junk.status, 200);

  const rf = await register("friend@x.test", mine.code);
  assert.equal(rf.status, 200);
  const alias = await register("in.viter+2@gmail.com", mine.code);
  assert.equal(alias.status, 200);
  let view = (await call("GET", "/api/referral", { token: ta })).data;
  assert.equal(view.friends.length, 2);
  const fr = view.friends.find((f) => f.email === "f***@x.test");
  assert.deepEqual([fr.status, fr.waiting], ["pending", "verify"]);
  assert.equal(view.friends.find((f) => f.email === "i***@gmail.com").status, "ineligible");

  await call("POST", "/api/auth/verify", { body: { token: rf.data.verifyToken } });
  const tf = await login("friend@x.test");
  view = (await call("GET", "/api/referral", { token: ta })).data;
  assert.equal(view.friends.find((f) => f.email === "f***@x.test").waiting, "purchase");
  assert.deepEqual((await call("GET", "/api/referral", { token: tf })).data.referredBy, { status: "pending", tokens: 0 });

  const p = await call("POST", "/api/payments", { token: tf, body: { packageId: "starter", method: "promptpay" } });
  await call("POST", `/api/payments/${p.data.payment.id}/simulate`, { token: tf, body: { outcome: "paid" } });
  view = (await call("GET", "/api/referral", { token: ta })).data;
  assert.equal(view.friends.find((f) => f.email === "f***@x.test").status, "earned");
  assert.equal(view.stats.tokensTotal, RR);
  assert.equal((await call("GET", "/api/wallet", { token: ta })).data.balance, RR);
  assert.equal((await call("GET", "/api/wallet", { token: tf })).data.balance, 20 + RE);

  // ผูกภายหลังด้วยรหัสของตัวเอง / ผูกซ้ำ
  assert.equal((await call("POST", "/api/referral/claim", { token: ta, body: { code: mine.code } })).data.error, "self_referral");
  assert.equal((await call("POST", "/api/referral/claim", { token: tf, body: { code: mine.code } })).status, 409);

  assert.equal((await call("GET", "/api/admin/referrals", { token: tf })).status, 403);
  const list = (await call("GET", "/api/admin/referrals", { token: admin })).data;
  assert.equal(list.stats.rewarded, 1);
  assert.equal(list.stats.blocked, 1);
  const rewarded = list.rows.find((r) => r.status === "rewarded");
  const rv = await call("POST", `/api/admin/referrals/${rewarded.id}/revoke`, { token: admin, body: { reason: "test revoke" } });
  assert.equal(rv.status, 200);
  assert.equal((await call("GET", "/api/wallet", { token: ta })).data.balance, 0);
  assert.ok((await call("GET", "/api/admin/wallet-check", { token: admin })).data.ok);
});
