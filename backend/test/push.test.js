// แจ้งเตือน Web Push (src/push/) — ส่งจริงถูกแทนด้วยตัวปลอม (setPushSender)
//   ค่าตั้ง VAPID · ตรวจ endpoint/คีย์/ค่าที่เลือก · สมัคร/อ่าน/แก้/ยกเลิก (เฉพาะของตัวเอง) · ส่งทดสอบ
//   404/410 → ลบการสมัคร · ตัวตั้งเวลาไม่ส่งซ้ำ (รีสตาร์ต/หลายเครื่อง) · วันพระ/คืนก่อนวันพระ · ภาษา · rate limit
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import webpush from "web-push";
import { memoryDb, makeUser } from "./helpers.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const VAPID = webpush.generateVAPIDKeys();
Object.assign(process.env, {
  JWT_SECRET: "p".repeat(40),
  VAPID_PUBLIC_KEY: VAPID.publicKey,
  VAPID_PRIVATE_KEY: VAPID.privateKey,
  VAPID_SUBJECT: "mailto:ops@example.com",
  MARKET_RATE_LIMIT: "on",
  RATE_LIMIT_STORE: "memory",
});
delete process.env.PUSH_ENDPOINT_HOSTS;

let db, S, base, server, tokA, tokB, limiter;
const sent = []; // { endpoint, payload, options }
let nextStatus = []; // คิวผลลัพธ์ของตัวส่งปลอม: undefined = สำเร็จ, ตัวเลข = statusCode ที่ throw

const keys = () => {
  // คีย์เบราว์เซอร์ที่ถูกรูปแบบ (65 ไบต์ / 16 ไบต์ เป็น base64url)
  const ecdh = Buffer.alloc(65, 4);
  ecdh[0] = 4;
  return { p256dh: ecdh.toString("base64url"), auth: Buffer.alloc(16, 7).toString("base64url") };
};
let n = 0;
const fcm = () => ({ endpoint: `https://fcm.googleapis.com/fcm/send/dev-${++n}-${"x".repeat(40)}`, keys: keys() });

before(async () => {
  db = await memoryDb();
  S = await import("../src/push/service.js");
  const { createPushRouter } = await import("../src/push/routes.js");
  const { signAccessToken } = await import("../src/auth.js");
  const { memoryStore } = await import("../src/market/ratelimit.js");
  limiter = memoryStore;
  const express = (await import("express")).default;
  const a = await makeUser(db, "a@example.com");
  const b = await makeUser(db, "b@example.com");
  tokA = signAccessToken(a);
  tokB = signAccessToken(b);
  S.setPushSender(async (sub, payload, options) => {
    const st = nextStatus.shift();
    if (st) {
      const err = new Error(`push service said ${st}`);
      err.statusCode = st;
      throw err;
    }
    sent.push({ endpoint: sub.endpoint, keys: sub.keys, payload: JSON.parse(payload), options });
    return { statusCode: 201 };
  });
  const app = express();
  app.use(express.json());
  app.use("/api/push", createPushRouter());
  await new Promise((r) => (server = app.listen(0, "127.0.0.1", r)));
  base = `http://127.0.0.1:${server.address().port}`;
});
// ตัวนับ rate limit เริ่มใหม่ทุกเทสต์ (แต่ละเทสต์ยิงหลายครั้ง) — เทสต์ rate limit นับเองในเทสต์เดียว
beforeEach(() => limiter?.clear());
after(async () => {
  S?.setPushSender(null);
  server?.close();
  await db?.closeDb();
});

const call = async (method, path, body, token = tokA) => {
  const res = await fetch(base + "/api/push" + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
};
const subscribe = (sub, extra = {}, token) => call("POST", "/subscribe", { subscription: sub, lang: "th", tz: "Asia/Bangkok", ...extra }, token);

test("pushConfig: ต้องตั้งครบและถูกรูปแบบ · public key เท่านั้นที่ออกสู่หน้าเว็บ", () => {
  assert.equal(S.pushConfig().enabled, true);
  assert.deepEqual(S.pushPublicConfig(), { publicKey: VAPID.publicKey });
  const saved = process.env.VAPID_SUBJECT;
  try {
    process.env.VAPID_SUBJECT = "ops@example.com"; // ไม่มี mailto:
    assert.equal(S.pushConfig().enabled, false);
    assert.equal(S.pushPublicConfig(), null);
    process.env.VAPID_SUBJECT = "https://selene.example.com";
    assert.equal(S.pushConfig().enabled, true);
  } finally {
    process.env.VAPID_SUBJECT = saved;
  }
});

test("ไม่ตั้ง VAPID → ทุก route ตอบ 503 push_disabled · ไม่ล็อกอิน → 401", async () => {
  const saved = process.env.VAPID_PRIVATE_KEY;
  process.env.VAPID_PRIVATE_KEY = "";
  try {
    assert.equal((await subscribe(fcm())).status, 503);
    assert.equal((await call("POST", "/test", { endpoint: "https://fcm.googleapis.com/x" })).data.error, "push_disabled");
  } finally {
    process.env.VAPID_PRIVATE_KEY = saved;
  }
  assert.equal((await subscribe(fcm(), {}, null)).status, 401);
  assert.equal((await call("POST", "/status", { endpoint: "https://fcm.googleapis.com/x" }, "bogus")).status, 401);
});

test("ตรวจ endpoint: https เท่านั้น · บริการ push ที่รู้จัก · ไม่มี IP/พอร์ต/รหัสผ่าน · จำกัดความยาว · คีย์ถูกรูปแบบ", async () => {
  const bad = [
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://evil.example.com/collect",
    "https://127.0.0.1/x",
    "https://fcm.googleapis.com:8443/x",
    "https://user:pw@fcm.googleapis.com/x",
    "https://notify.windows.com.evil.com/x",
    "https://fcm.googleapis.com/" + "a".repeat(1600),
    "javascript:alert(1)",
    "",
  ];
  for (const endpoint of bad) {
    const r = await subscribe({ endpoint, keys: keys() });
    assert.equal(r.status, 400, endpoint.slice(0, 60));
    assert.equal(r.data.error, "bad_endpoint");
  }
  const good = ["https://wns2-par02p.notify.windows.com/w/?token=abc", "https://updates.push.services.mozilla.com/wpush/v2/abc", "https://web.push.apple.com/QGx"];
  for (const endpoint of good) assert.equal((await subscribe({ endpoint, keys: keys() })).status, 200, endpoint);
  for (const endpoint of good) await call("POST", "/unsubscribe", { endpoint });

  const ep = fcm().endpoint;
  assert.equal((await subscribe({ endpoint: ep, keys: { p256dh: "short", auth: keys().auth } })).data.error, "bad_keys");
  assert.equal((await subscribe({ endpoint: ep, keys: { p256dh: keys().p256dh, auth: "<script>alert(1)</script>" } })).data.error, "bad_keys");
  assert.equal((await subscribe({ endpoint: ep })).data.error, "bad_keys");
  // ค่าที่เลือก: คีย์แปลก / ชนิดผิด / เวลาผิดรูปแบบ
  assert.equal((await subscribe(fcm(), { prefs: { admin: true } })).data.error, "bad_prefs");
  assert.equal((await subscribe(fcm(), { prefs: { daily: "yes" } })).data.error, "bad_prefs");
  assert.equal((await subscribe(fcm(), { prefs: { dailyTime: "25:00" } })).data.error, "bad_time");
  assert.equal((await subscribe(fcm(), { prefs: { dailyTime: "8:00" } })).data.error, "bad_time");
  // ภาษา/เขตเวลาที่ไม่รู้จัก → ค่าเริ่มต้น (ไม่ error)
  const s = fcm();
  const r = await subscribe(s, { lang: "xx", tz: "Mars/Olympus" });
  assert.equal(r.status, 200);
  assert.equal(r.data.prefs.lang, "th");
  assert.equal(r.data.prefs.tz, "Asia/Bangkok");
  await call("POST", "/unsubscribe", { endpoint: s.endpoint });
});

test("สมัคร → สถานะ → แก้ค่าที่เลือก → ยกเลิก · เห็น/แก้ได้เฉพาะของตัวเอง · เก็บเฉพาะที่จำเป็น", async () => {
  const s = fcm();
  let r = await subscribe(s, { lang: "ja", tz: "Asia/Tokyo", prefs: { dailyTime: "07:30", holyEve: true } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.prefs, { daily: true, dailyTime: "07:30", holy: true, holyEve: true, orders: true, lang: "ja", tz: "Asia/Tokyo", lastSuccessAt: null });

  r = await call("POST", "/status", { endpoint: s.endpoint });
  assert.equal(r.data.subscribed, true);
  assert.equal(r.data.prefs.dailyTime, "07:30");
  // บัญชีอื่นไม่เห็น / แก้ไม่ได้ / ส่งทดสอบไม่ได้ / ลบไม่ได้
  assert.equal((await call("POST", "/status", { endpoint: s.endpoint }, tokB)).data.subscribed, false);
  assert.equal((await call("PUT", "/prefs", { endpoint: s.endpoint, prefs: { daily: false } }, tokB)).status, 404);
  assert.equal((await call("POST", "/test", { endpoint: s.endpoint }, tokB)).status, 404);
  await call("POST", "/unsubscribe", { endpoint: s.endpoint }, tokB);
  assert.equal((await call("POST", "/status", { endpoint: s.endpoint })).data.subscribed, true);

  r = await call("PUT", "/prefs", { endpoint: s.endpoint, prefs: { daily: false, dailyTime: "21:15" }, lang: "zh" });
  assert.equal(r.status, 200);
  assert.equal(r.data.prefs.daily, false);
  assert.equal(r.data.prefs.dailyTime, "21:15");
  assert.equal(r.data.prefs.lang, "zh");
  assert.equal((await call("PUT", "/prefs", { endpoint: s.endpoint, prefs: { dailyTime: "noon" } })).status, 400);

  // แถวในฐานข้อมูลมีแค่ endpoint + คีย์ + เจ้าของ + ค่าที่เลือก/เวลา
  const row = await db.one(`select * from push_subscriptions where endpoint = $1`, [s.endpoint]);
  assert.deepEqual(Object.keys(row).sort(), ["auth", "created_at", "daily", "daily_time", "email", "endpoint", "failures", "holy", "holy_eve", "id", "lang", "last_success_at", "orders", "p256dh", "tz"]);

  // สมัครซ้ำ endpoint เดิม = อัปเดต ไม่ใช่แถวใหม่
  await subscribe(s, { lang: "en" });
  assert.equal((await db.one(`select count(*)::int as n from push_subscriptions where endpoint = $1`, [s.endpoint])).n, 1);
  // เครื่องเดิมเปลี่ยนบัญชี → ย้ายเป็นของบัญชีใหม่
  await subscribe(s, {}, tokB);
  assert.equal((await db.one(`select email from push_subscriptions where endpoint = $1`, [s.endpoint])).email, "b@example.com");
  assert.equal((await call("POST", "/status", { endpoint: s.endpoint })).data.subscribed, false);

  r = await call("POST", "/unsubscribe", { endpoint: s.endpoint }, tokB);
  assert.equal(r.status, 200);
  assert.equal((await call("POST", "/status", { endpoint: s.endpoint }, tokB)).data.subscribed, false);
});

test("เพดานอุปกรณ์ต่อบัญชี: เกิน 10 → ลบตัวที่เก่าที่สุด", async () => {
  await db.q(`delete from push_subscriptions`);
  const subs = [];
  for (let i = 0; i < 12; i++) {
    const s = fcm();
    subs.push(s);
    await S.upsertSubscription("a@example.com", { endpoint: s.endpoint, ...s.keys }, {}, 1000 + i);
  }
  const rows = await db.q(`select endpoint from push_subscriptions where email = 'a@example.com'`);
  assert.equal(rows.length, S.MAX_SUBS_PER_USER);
  assert.ok(!rows.some((r) => r.endpoint === subs[0].endpoint || r.endpoint === subs[1].endpoint));
  await db.q(`delete from push_subscriptions`);
});

test("ส่งทดสอบ: ข้อความตามภาษา · VAPID + TTL · 410 → ลบการสมัครทันที", async () => {
  const s = fcm();
  await subscribe(s, { lang: "en" });
  sent.length = 0;
  let r = await call("POST", "/test", { endpoint: s.endpoint });
  assert.equal(r.status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].endpoint, s.endpoint);
  assert.deepEqual(sent[0].keys, s.keys);
  assert.match(sent[0].payload.title, /Notifications are on/);
  assert.equal(sent[0].payload.url, "/?section=today");
  assert.equal(sent[0].options.vapidDetails.publicKey, VAPID.publicKey);
  assert.equal(sent[0].options.vapidDetails.subject, "mailto:ops@example.com");
  assert.ok(sent[0].options.TTL > 0);
  assert.ok((await db.one(`select last_success_at from push_subscriptions where endpoint = $1`, [s.endpoint])).last_success_at > 0);

  nextStatus = [500];
  r = await call("POST", "/test", { endpoint: s.endpoint });
  assert.equal(r.status, 502);
  assert.equal((await call("POST", "/status", { endpoint: s.endpoint })).data.subscribed, true, "5xx ชั่วคราว ไม่ลบ");

  nextStatus = [410];
  r = await call("POST", "/test", { endpoint: s.endpoint });
  assert.equal(r.status, 410);
  assert.equal((await call("POST", "/status", { endpoint: s.endpoint })).data.subscribed, false, "410 Gone → ลบแล้ว");

  const s2 = fcm();
  await subscribe(s2);
  nextStatus = [404];
  assert.equal(await S.sendTo(await db.one(`select * from push_subscriptions where endpoint = $1`, [s2.endpoint]), "daily"), "gone");
  assert.equal(await db.one(`select 1 from push_subscriptions where endpoint = $1`, [s2.endpoint]), null);
});

test("rate limit: ส่งทดสอบได้ 5 ครั้ง / 10 นาที", async () => {
  const s = fcm();
  await subscribe(s, {}, tokB);
  const codes = [];
  for (let i = 0; i < 7; i++) codes.push((await call("POST", "/test", { endpoint: s.endpoint }, tokB)).status);
  assert.ok(codes.includes(429), codes.join(","));
  assert.ok(codes.filter((c) => c === 200).length <= 5);
  await call("POST", "/unsubscribe", { endpoint: s.endpoint }, tokB);
});

// ---------------------------------------------------------------- ตัวตั้งเวลา
const bkk = (iso) => Date.parse(iso + "+07:00"); // เวลาไทย → ms

test("dueFor: ไพ่ประจำวันตามเวลาที่ตั้ง (ในหน้าต่าง 3 ชม.) · วันพระแทนข้อความปกติ · คืนก่อนวันพระ 19:00", () => {
  const row = { tz: "Asia/Bangkok", daily: true, daily_time: "08:00", holy: true, holy_eve: true };
  // 12 ธ.ค. 2569 = ขึ้น 3 ค่ำ เดือนอ้าย (ไม่ใช่วันพระ)
  assert.deepEqual(S.dueFor(row, bkk("2026-12-12T07:59:00")), []);
  assert.deepEqual(S.dueFor(row, bkk("2026-12-12T08:00:00")).map((j) => j.kind), ["daily"]);
  assert.equal(S.dueFor(row, bkk("2026-12-12T08:00:00"))[0].day, "2026-12-12");
  assert.deepEqual(S.dueFor(row, bkk("2026-12-12T10:59:00")).map((j) => j.kind), ["daily"]);
  assert.deepEqual(S.dueFor(row, bkk("2026-12-12T11:00:00")), [], "เลยหน้าต่างแล้วไม่ส่ง");
  // 17 ธ.ค. 2569 = ขึ้น 8 ค่ำ เดือนอ้าย (วันพระ) → ข้อความวันพระแทน
  const holy = S.dueFor(row, bkk("2026-12-17T08:30:00"));
  assert.deepEqual(holy.map((j) => j.kind), ["holy"]);
  assert.equal(holy[0].data.lunar.day, 8);
  // คืนวันที่ 16 = คืนก่อนวันพระ
  const eve = S.dueFor(row, bkk("2026-12-16T19:05:00"));
  assert.deepEqual(eve.map((j) => j.kind), ["holyEve"]);
  assert.equal(eve[0].data.lunar.day, 8);
  // ปิดวันพระ → วันพระได้ข้อความไพ่ปกติ · ปิดทุกอย่าง → ไม่มี
  assert.deepEqual(S.dueFor({ ...row, holy: false }, bkk("2026-12-17T08:30:00")).map((j) => j.kind), ["daily"]);
  assert.deepEqual(S.dueFor({ ...row, daily: false, holy: false, holy_eve: false }, bkk("2026-12-16T19:05:00")), []);
  // เขตเวลาของผู้ใช้: 08:00 ที่โตเกียว = 06:00 ที่ไทย
  assert.deepEqual(S.dueFor({ ...row, tz: "Asia/Tokyo" }, bkk("2026-12-12T06:10:00")).map((j) => j.kind), ["daily"]);
  // วันมาฆบูชา 2569 (3 มี.ค.) → ใส่ชื่อวันสำคัญ
  const makha = S.dueFor(row, bkk("2026-03-03T08:00:00"));
  assert.equal(makha[0].kind, "holy");
  assert.equal(makha[0].data.holiday, "makha");
});

test("pushTick: ส่งครั้งเดียวต่ออุปกรณ์ต่อวัน แม้รันซ้ำ/พร้อมกันหลายเครื่อง · ล้มชั่วคราว = ลองใหม่รอบหน้า · 410 = ลบ", async () => {
  await db.q(`delete from push_subscriptions`);
  const s1 = fcm();
  const s2 = fcm();
  await S.upsertSubscription("a@example.com", { endpoint: s1.endpoint, ...s1.keys }, { lang: "th", tz: "Asia/Bangkok", prefs: { dailyTime: "08:00" } });
  await S.upsertSubscription("b@example.com", { endpoint: s2.endpoint, ...s2.keys }, { lang: "en", tz: "Asia/Bangkok", prefs: { dailyTime: "09:00" } });
  sent.length = 0;

  let t = bkk("2026-12-17T08:05:00"); // วันพระ
  // สองเครื่อง (หรือรีสตาร์ตกลางรอบ) รันพร้อมกัน → ส่งได้ครั้งเดียว
  const [r1, r2] = await Promise.all([S.pushTick(t), S.pushTick(t)]);
  assert.equal(r1.sent + r2.sent, 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].endpoint, s1.endpoint);
  assert.equal(sent[0].payload.kind, "holy");
  assert.match(sent[0].payload.title, /วันพระ/);
  assert.match(sent[0].payload.body, /ขึ้น 8 ค่ำ เดือนอ้าย/);
  assert.equal((await S.pushTick(t + 60_000)).sent, 0, "รอบถัดไปไม่ส่งซ้ำ");

  // b ตั้งไว้ 09:00 — ภาษาอังกฤษ · บริการ push ล้มชั่วคราว (503) → ไม่นับว่าส่งแล้ว ลองใหม่รอบหน้า
  t = bkk("2026-12-17T09:01:00");
  nextStatus = [503];
  assert.equal((await S.pushTick(t)).sent, 0);
  assert.equal(await db.one(`select 1 from push_sent where kind = 'holy' and day = '2026-12-17' and sub_id = (select id from push_subscriptions where endpoint = $1)`, [s2.endpoint]), null);
  assert.equal((await S.pushTick(t + 60_000)).sent, 1);
  assert.match(sent.at(-1).payload.title, /Buddhist holy day/);
  assert.equal((await S.pushTick(t + 120_000)).sent, 0);

  // วันถัดไป (ไม่ใช่วันพระ) → ไพ่ประจำวัน · การสมัครหมดอายุ (410) → ลบ
  t = bkk("2026-12-18T08:10:00");
  nextStatus = [410];
  const r = await S.pushTick(t);
  assert.equal(r.gone, 1);
  assert.equal(await db.one(`select 1 from push_subscriptions where endpoint = $1`, [s1.endpoint]), null);
  assert.equal((await S.pushTick(t + 60_000)).sent, 0);

  // บัญชีถูกระงับ → ไม่ส่ง
  await db.q(`update users set status = 'suspended' where email = 'b@example.com'`);
  assert.equal((await S.pushTick(bkk("2026-12-18T09:10:00"))).sent, 0);
  await db.q(`update users set status = 'active' where email = 'b@example.com'`);
  assert.equal((await S.pushTick(bkk("2026-12-18T09:11:00"))).sent, 1);
  assert.equal(sent.at(-1).payload.kind, "daily");
});

test("ไม่ตั้ง VAPID → ตัวตั้งเวลาไม่ทำอะไร", async () => {
  const saved = process.env.VAPID_PUBLIC_KEY;
  process.env.VAPID_PUBLIC_KEY = "";
  try {
    assert.deepEqual(await S.pushTick(bkk("2026-12-19T09:30:00")), { checked: 0, sent: 0, gone: 0 });
  } finally {
    process.env.VAPID_PUBLIC_KEY = saved;
  }
});

test("แจ้งเตือนออเดอร์ (pushToUser) ส่งเฉพาะอุปกรณ์ที่เปิดหมวดออเดอร์ · ลบบัญชี = ลบการสมัครด้วย", async () => {
  await db.q(`delete from push_subscriptions`);
  const on = fcm();
  const off = fcm();
  await S.upsertSubscription("a@example.com", { endpoint: on.endpoint, ...on.keys }, { lang: "zh" });
  await S.upsertSubscription("a@example.com", { endpoint: off.endpoint, ...off.keys }, { prefs: { orders: false } });
  sent.length = 0;
  assert.equal(await S.pushToUser("a@example.com", "orderShipped", { order: "AB12CD34" }), 1);
  assert.equal(sent[0].endpoint, on.endpoint);
  assert.match(sent[0].payload.body, /AB12CD34/);
  assert.match(sent[0].payload.title, /发货/);
  assert.equal(sent[0].payload.url, "/?section=market");

  const R = await import("../src/pg/repo.js");
  await R.insert(db, "users", { email: "c@example.com", name: "c", role: "user", verified: true, provider: "email" });
  const c = fcm();
  await S.upsertSubscription("c@example.com", { endpoint: c.endpoint, ...c.keys }, {});
  await db.q(`delete from users where email = 'c@example.com'`);
  assert.equal(await db.one(`select 1 from push_subscriptions where endpoint = $1`, [c.endpoint]), null);
});

test("ข้อความครบ 4 ภาษา ทุกชนิด", async () => {
  const { message } = await import("../src/push/texts.js");
  const lunar = { month: 8, second: true, waxing: true, day: 15 };
  for (const lang of ["th", "en", "zh", "ja"]) {
    for (const kind of ["daily", "holy", "holyEve", "test", "orderNew", "orderShipped"]) {
      const m = message(kind, lang, { lunar, holiday: "asalha", order: "X1" });
      assert.ok(m.title && m.body, `${lang}/${kind}`);
      if (lang !== "th") assert.ok(!/[฀-๿]/.test(m.title + m.body), `${lang}/${kind} ไม่มีอักษรไทย`);
    }
  }
  assert.match(message("holy", "th", { lunar, holiday: "asalha" }).title, /อาสาฬหบูชา/);
  assert.match(message("holy", "th", { lunar }).body, /ขึ้น 15 ค่ำ เดือน 8 หลัง/);
});

test("/api/config: เปิดเผย push.publicKey เมื่อตั้ง VAPID (และไม่มี private key)", async () => {
  const PORT = 20000 + Math.floor(Math.random() * 20000);
  const proc = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: "", DATA_DIR: "memory", PORT: String(PORT), SEED_ADMIN: "off", SMTP_URL: "" },
    stdio: ["ignore", "ignore", "inherit"],
  });
  try {
    let cfg = null;
    for (let i = 0; i < 600 && !cfg; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${PORT}/api/config`);
        if (r.ok) cfg = await r.json();
      } catch {}
      if (!cfg) await new Promise((r) => setTimeout(r, 100));
    }
    assert.deepEqual(cfg.push, { publicKey: VAPID.publicKey });
    assert.ok(!JSON.stringify(cfg).includes(VAPID.privateKey));
    const r = await fetch(`http://127.0.0.1:${PORT}/api/push/status`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    assert.equal(r.status, 401);
  } finally {
    proc.kill();
  }
});
