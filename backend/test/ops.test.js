// งานดูแลระบบ: ปิดบังข้อมูลใน log, request id, ที่เก็บ rate limit (memory / pg),
// รายงาน error จากหน้าเว็บ + backend 5xx, ส่งต่อ Sentry, อีเมลแจ้งเตือนแอดมิน (กันท่วม)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { memoryDb, makeUser } from "./helpers.js";

process.env.MAIL_TRANSPORT = "json";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const STRONG_SECRET = "s".repeat(24) + "-0123456789abcdef-strong";
const pw = "Selene1234";
const db = await memoryDb();
const L = await import("../src/ops/log.js");
const E = await import("../src/ops/errors.js");
const A = await import("../src/ops/alerts.js");
const RL = await import("../src/market/ratelimit.js");
const { sentMail } = await import("../src/mail/mailer.js");

const withEnv = async (vars, fn) => {
  const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  Object.entries(vars).forEach(([k, v]) => (v === undefined ? delete process.env[k] : (process.env[k] = v)));
  try {
    return await fn();
  } finally {
    Object.entries(saved).forEach(([k, v]) => (v === undefined ? delete process.env[k] : (process.env[k] = v)));
  }
};

// ---------------------------------------------------------------- ปิดบังข้อมูล
test("mask: อีเมล / JWT / Bearer / token hex / รหัสใน URL / query ลับ ถูกปิดบัง", () => {
  assert.equal(L.maskEmail("somchai.j@example.co.th"), "s***@example.co.th");
  const s = L.scrubText(
    "user somchai@example.com sent Bearer abc.def.ghijklmnop token=deadbeef1234 " +
      "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4QHkuY29tIn0.c2lnbmF0dXJlLXZhbHVl " +
      "postgres://selene:hunter2@db:5432/selene reset " + "a".repeat(48) + " sk-ant-api03-SECRETSECRET"
  );
  for (const leak of ["somchai@", "abc.def", "deadbeef1234", "eyJhbGci", "hunter2", "a".repeat(48), "SECRETSECRET"]) {
    assert.ok(!s.includes(leak), `ยังเห็น ${leak}: ${s}`);
  }
  assert.match(s, /s\*\*\*@example\.com/);
  assert.match(s, /postgres:\/\/\[redacted\]@db/);
});

test("redact: key ที่ดูเป็นความลับ → [redacted] ทั้งชั้นลึก · ค่าอื่นยังอ่านได้", () => {
  const out = L.redact({ email: "a@b.co", password: "x", nested: { refreshToken: "y", Authorization: "z", ok: 1 }, list: ["c@d.co"] });
  assert.equal(out.password, "[redacted]");
  assert.equal(out.nested.refreshToken, "[redacted]");
  assert.equal(out.nested.Authorization, "[redacted]");
  assert.equal(out.nested.ok, 1);
  assert.equal(out.email, "a***@b.co");
  assert.deepEqual(out.list, ["c***@d.co"]);
});

test("normPath: ตัด query + แทน id/อีเมล/ตัวเลขด้วย :id", () => {
  assert.equal(L.normPath("/api/admin/users/a%40b.com/role?x=1"), "/api/admin/users/:id/role");
  assert.equal(L.normPath("/api/market/orders/ord_12ab/ship"), "/api/market/orders/:id/ship");
  assert.equal(L.normPath("/api/health"), "/api/health");
});

// ---------------------------------------------------------------- ที่เก็บ rate limit
test("rate limit (memory): นับต่อเนื่อง · หมดช่วงแล้วเริ่มใหม่ · แยก key · เต็มแล้วไล่ตัวเก่าออก", async () => {
  const m = RL.createMemoryStore({ maxKeys: 3 });
  const t = 1_000_000;
  assert.equal((await m.hit("a", 1000, t)).count, 1);
  assert.equal((await m.hit("a", 1000, t + 5)).count, 2);
  assert.equal((await m.hit("b", 1000, t + 5)).count, 1);
  const later = await m.hit("a", 1000, t + 1000);
  assert.equal(later.count, 1);
  assert.equal(later.reset, t + 2000);
  await m.hit("c", 1000, t + 1001);
  await m.hit("d", 1000, t + 1001);
  await m.hit("e", 1000, t + 1001);
  assert.ok(m.size() <= 3, "ไม่เกินจำนวน key ที่กำหนด");
  const rs = await Promise.all(Array.from({ length: 20 }, () => m.hit("burst", 60_000, t)));
  assert.equal(Math.max(...rs.map((r) => r.count)), 20);
});

test("rate limit: RATE_LIMIT_STORE เลือกที่เก็บ — ค่าเริ่มต้น pg (เขียนลงตาราง rate_limits) · memory ไม่แตะฐานข้อมูล", async () => {
  assert.equal(RL.storeKind(undefined), "pg");
  assert.equal(RL.storeKind("PG"), "pg");
  assert.equal(RL.storeKind("Memory"), "memory");
  assert.equal(RL.storeKind("redis"), "pg");
  const rows = async (k) => (await db.q(`select count from rate_limits where key = $1`, [k])).length;
  await withEnv({ RATE_LIMIT_STORE: "memory" }, () => RL.hit("store-test-mem", 60_000));
  assert.equal(await rows("store-test-mem"), 0, "memory ไม่แตะฐานข้อมูล");
  await withEnv({ RATE_LIMIT_STORE: undefined }, () => RL.hit("store-test-pg", 60_000));
  assert.equal(await rows("store-test-pg"), 1);
});

test("rate limit middleware: ทั้งสองที่เก็บตอบ 429 + Retry-After เมื่อเกิน", async () => {
  for (const store of ["memory", "pg"]) {
    await withEnv({ RATE_LIMIT_STORE: store, MARKET_RATE_LIMIT: "on" }, async () => {
      const mw = RL.rateLimit({ name: `mw-${store}-${Date.now()}`, windowMs: 60_000, max: 2, key: () => "ip" });
      const results = [];
      for (let i = 0; i < 3; i++) {
        const res = { headers: {}, code: 200, set(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json() { return this; } };
        let passed = false;
        await mw({}, res, () => (passed = true));
        results.push(passed ? 200 : res.code);
        if (!passed) assert.ok(Number(res.headers["Retry-After"]) >= 1);
      }
      assert.deepEqual(results, [200, 200, 429], store);
    });
  }
});

// ---------------------------------------------------------------- error ของหน้าเว็บ / backend
test("รายงานจากหน้าเว็บ: ทำความสะอาด + ตัดความยาว + ไม่รับฟิลด์อื่น", () => {
  const r = E.cleanClientReport({
    message: "Cannot read x of me@mail.com\nsecond line",
    stack: Array.from({ length: 40 }, (_, i) => `at f${i} (https://site/app.js?token=abc:${i}:2)`).join("\n"),
    route: "/market/orders/ord_99?x=me@mail.com",
    lang: "xx",
    version: "1.0.0<script>",
    userEmail: "me@mail.com",
  });
  assert.equal(r.message, "Cannot read x of m***@mail.com second line");
  assert.equal(r.stack.split("\n").length, E.LIMITS.stackLines);
  assert.ok(!r.stack.includes("token"));
  assert.equal(r.route, "/market/orders/:id");
  assert.equal(r.lang, null);
  assert.equal(r.version, "1.0.0script");
  assert.equal(r.userEmail, undefined);
  assert.equal(E.cleanClientReport({ message: "   " }), null);
  assert.ok(E.cleanClientReport({ message: "x".repeat(5000) }).message.length <= E.LIMITS.message);
});

test("dedupe: error เดียวกัน (ต่างแค่ตัวเลข/บรรทัด) รวมเป็นแถวเดียวและนับครั้ง", async () => {
  const base = { source: "client", route: "/", stack: "TypeError: boom\n    at render (app.js:10:5)" };
  const a = await E.recordError({ ...base, message: "boom 12" });
  const b = await E.recordError({ ...base, message: "boom 99", stack: "TypeError: boom\n    at render (app.js:11:7)" });
  assert.equal(a.fingerprint, b.fingerprint);
  assert.equal(b.count, 2);
  const c = await E.recordError({ ...base, message: "other" });
  assert.notEqual(c.fingerprint, a.fingerprint);
  const list = await E.listErrors({ source: "client" });
  assert.equal(list.items.find((x) => x.fingerprint === a.fingerprint).count, 2);
  assert.ok(await E.resolveError(a.fingerprint));
  assert.ok(!(await E.listErrors()).items.some((x) => x.fingerprint === a.fingerprint));
});

test("backend 5xx: เก็บพร้อม request id + route แบบรวมกลุ่ม · ไม่นับซ้ำ · 503 ไม่นับ", async () => {
  const req = { method: "POST", originalUrl: "/api/market/orders/ord_123/ship?token=zzz", id: "rid-0123456789" };
  const res = { statusCode: 200, locals: {} };
  E.noteServerError(req, res, new Error("db down for a@b.com"));
  E.noteServerError(req, res, new Error("again")); // คำขอเดียวกัน → ไม่นับซ้ำ
  E.noteServerError({ ...req, id: "rid-maint-000" }, { statusCode: 503, locals: {} }, null);
  let item;
  for (let i = 0; i < 50 && !item; i++) {
    await new Promise((r) => setTimeout(r, 20));
    item = (await E.listErrors({ source: "server" })).items.find((x) => x.requestId === "rid-0123456789");
  }
  assert.ok(item, "ต้องเห็น error ของ backend");
  assert.equal(item.route, "POST /api/market/orders/:id/ship");
  assert.equal(item.status, 500);
  assert.equal(item.count, 1);
  assert.match(item.message, /a\*\*\*@b\.com/);
  assert.ok(!(await E.listErrors({ source: "server" })).items.some((x) => x.requestId === "rid-maint-000"));
});

// ---------------------------------------------------------------- Sentry
test("Sentry: แปลง DSN · ส่ง envelope ด้วย HTTP POST · error เดิมไม่ส่งซ้ำใน 10 นาที", async () => {
  assert.equal(E.parseDsn("not a url"), null);
  assert.deepEqual(
    { ...E.parseDsn("https://pub123@o1.ingest.sentry.io/4567") },
    { key: "pub123", projectId: "4567", url: "https://o1.ingest.sentry.io/api/4567/envelope/", dsn: "https://pub123@o1.ingest.sentry.io/4567" }
  );
  const got = [];
  const srv = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      got.push({ url: req.url, auth: req.headers["x-sentry-auth"], body });
      res.end("{}");
    });
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  try {
    await withEnv({ SENTRY_DSN: `http://pubkey@127.0.0.1:${srv.address().port}/42` }, async () => {
      E._resetSentry();
      const e = { source: "client", message: "TypeError: x is undefined", route: "/", fingerprint: "fp1", count: 1, version: "1.2.3" };
      const out = E.forwardToSentry(e, 1_000_000);
      assert.equal(await out.done, true);
      assert.equal(E.forwardToSentry(e, 1_000_000 + 60_000), null, "ภายใน 10 นาทีไม่ส่งซ้ำ");
    });
  } finally {
    srv.close();
  }
  assert.equal(got.length, 1);
  assert.equal(got[0].url, "/api/42/envelope/");
  assert.match(got[0].auth, /sentry_key=pubkey/);
  const [head, item, event] = got[0].body.trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(item.type, "event");
  assert.equal(head.event_id, event.event_id);
  assert.equal(event.exception.values[0].type, "TypeError");
  assert.equal(event.release, "1.2.3");
  assert.deepEqual(event.fingerprint, ["fp1"]);
});

// ---------------------------------------------------------------- แจ้งเตือนแอดมิน
test("แจ้งเตือน: ส่งถึง ALERT_EMAILS · ประเภทเดียวกันพัก 15 นาที · ฉบับถัดไปบอกจำนวนที่พักไว้", async () => {
  sentMail.length = 0;
  await withEnv({ ALERT_EMAILS: "ops@example.com, sec@example.com", ALERT_THROTTLE_MIN: undefined }, async () => {
    const t = Date.now();
    const first = await A.alert("refresh_reuse", { user: "a***@b.com", ip: "203.0.113.9" }, { now: t });
    assert.deepEqual(first, { sent: 2, throttled: false });
    assert.equal((await A.alert("refresh_reuse", { user: "x", ip: "1" }, { now: t + 60_000 })).throttled, true);
    assert.equal((await A.alert("refresh_reuse", { user: "x", ip: "1" }, { now: t + 14 * 60_000 })).throttled, true);
    // ประเภทอื่นไม่ถูกพักไปด้วย
    assert.equal((await A.alert("error_spike", { count: 30, minutes: 5 }, { now: t + 60_000 })).sent, 2);
    const again = await A.alert("refresh_reuse", { user: "x", ip: "1" }, { now: t + 16 * 60_000 });
    assert.equal(again.sent, 2);
  });
  assert.equal(sentMail.length, 6);
  assert.deepEqual(sentMail.slice(0, 2).map((m) => m.to).sort(), ["ops@example.com", "sec@example.com"]);
  assert.match(sentMail[0].subject, /Selene/);
  assert.match(sentMail[0].text, /203\.0\.113\.9/);
  assert.match(sentMail[5].text, /อีก 2 ครั้ง/, "บอกว่ามีอีก 2 ครั้งที่ถูกพักไว้ (ผู้รับไม่มีบัญชี → ภาษาไทย)");
});

test("แจ้งเตือน: ไม่ตั้ง ALERT_EMAILS → ส่งถึงแอดมินที่ใช้งานอยู่ (ภาษาของบัญชี) · off = ปิด", async () => {
  await makeUser(db, "boss@example.com", "admin");
  await db.q(`update users set lang = 'ja' where email = 'boss@example.com'`);
  await makeUser(db, "member@example.com", "user");
  await withEnv({ ALERT_EMAILS: undefined }, async () => {
    const r = await A.recipients();
    assert.deepEqual(r, [{ email: "boss@example.com", lang: "ja" }]);
    sentMail.length = 0;
    await A.alert("admin_role", { actor: "a***@x.com", target: "m***@x.com", from: "user", to: "admin" });
    assert.equal(sentMail.length, 1);
    assert.match(sentMail[0].subject, /アラート/);
  });
  await withEnv({ ALERT_EMAILS: "off" }, async () => {
    assert.deepEqual(await A.recipients(), []);
    assert.deepEqual(await A.alert("large_payout", { shop: "s", amount: 1, threshold: 1, user: "u" }), { sent: 0, throttled: false });
  });
});

test("แจ้งเตือน: ทุกภาษา (th/en/zh/ja) ทุกประเภทแสดงผลได้ · ค่า HTML ถูก escape", async () => {
  const { renderAlert, ALERT_KINDS } = await import("../src/mail/alertTemplates.js");
  const data = { user: "<b>x</b>", ip: "1.2.3.4", count: 3, minutes: 10, shop: "s", amount: 5, threshold: 1, actor: "a", target: "t", from: "user", to: "admin" };
  for (const lang of ["th", "en", "zh", "ja"]) {
    for (const k of ALERT_KINDS) {
      const m = renderAlert(k, { lang, data, suppressed: 1 });
      assert.ok(m.subject && m.text && m.html);
      assert.ok(!m.html.includes("<b>x</b>"), "ต้อง escape");
      if (lang === "zh" || lang === "ja") assert.ok(!/[฀-฾เ-๿]/.test(m.subject + m.text), `${lang} ${k} มีอักษรไทย`);
    }
  }
});

test("แจ้งเตือน: กรอกรหัสผิดจาก IP เดียวครบเกณฑ์ → แจ้งครั้งเดียว · ถอนเงินเกินเกณฑ์ · 5xx ถี่", async () => {
  await withEnv({ ALERT_LOGIN_FAILS: "3", ALERT_EMAILS: "ops@example.com" }, async () => {
    const t = 5_000_000_000;
    const r = [];
    for (let i = 0; i < 5; i++) r.push(await A.noteLoginFail("198.51.100.7", t + i));
    assert.deepEqual(r, [false, false, true, false, false]);
  });
  await withEnv({ ALERT_PAYOUT_MIN: "1000" }, () => {
    assert.equal(A.payoutRequested({ shopId: "shp_1", amount: 999 }, { email: "s@x.com" }), false);
    assert.equal(A.payoutRequested({ shopId: "shp_1", amount: 1000 }, { email: "s@x.com" }), true);
  });
  await withEnv({ ALERT_PAYOUT_MIN: "0" }, () => assert.equal(A.payoutRequested({ shopId: "shp_1", amount: 10 ** 9 }, {}), false));
  await withEnv({ ALERT_5XX_THRESHOLD: "3" }, () => {
    E._resetSpike();
    const t = 9_000_000;
    assert.deepEqual([E.checkSpike(t), E.checkSpike(t + 1), E.checkSpike(t + 2)], [false, false, true]);
    E._resetSpike();
    assert.deepEqual([E.checkSpike(t), E.checkSpike(t + 1), E.checkSpike(t + 6 * 60_000)], [false, false, false], "นอกช่วง 5 นาทีไม่นับรวม");
  });
});

// ---------------------------------------------------------------- HTTP (เซิร์ฟเวอร์จริง)
const procs = [];
after(() => procs.forEach((p) => p.kill()));

async function boot(env) {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const proc = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: { ...process.env, DATA_DIR: "memory", PORT: String(port), ANTHROPIC_API_KEY: "", NODE_ENV: "", JWT_SECRET: STRONG_SECRET, SMTP_URL: "", ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  proc.stdout.on("data", (d) => (output += d));
  proc.stderr.on("data", (d) => (output += d));
  procs.push(proc);
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 600; i++) {
    try {
      if ((await fetch(base + "/api/health")).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const call = async (method, path, { body, token, headers = {}, raw } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
      body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json().catch(() => null), headers: res.headers };
  };
  return { proc, call, output: () => output };
}

test("HTTP: X-Request-Id ทุกคำตอบ · รับ id จาก proxy ถ้ารูปแบบปลอดภัย · ไม่มี proxy = ไม่รับ id จากผู้ใช้", async () => {
  const direct = await boot({ SEED_ADMIN: "off", MARKET_RATE_LIMIT: "off" });
  const d = await direct.call("GET", "/api/health", { headers: { "X-Request-Id": "edge-req-12345678" } });
  assert.match(d.headers.get("x-request-id"), /^[0-9a-f-]{36}$/, "ไม่ได้ตั้ง TRUST_PROXY → สุ่มเอง");
  direct.proc.kill();

  const s = await boot({ SEED_ADMIN: "off", MARKET_RATE_LIMIT: "off", TRUST_PROXY: "1" });
  const a = await s.call("GET", "/api/health");
  assert.match(a.headers.get("x-request-id"), /^[0-9a-f-]{36}$/);
  const b = await s.call("GET", "/api/health", { headers: { "X-Request-Id": "edge-req-12345678" } });
  assert.equal(b.headers.get("x-request-id"), "edge-req-12345678");
  const c = await s.call("GET", "/api/health", { headers: { "X-Request-Id": "bad id\" <x>" } });
  assert.notEqual(c.headers.get("x-request-id"), "bad id\" <x>");
  const nf = await s.call("GET", "/api/nope");
  assert.equal(nf.status, 404);
  assert.ok(nf.headers.get("x-request-id"));
  s.proc.kill();
});

test("HTTP: POST /api/client-errors — 204 · text/plain ได้ · เกิน 8 KB = 413 · ไม่มีข้อความ = 400 · เกิน 10/นาที = 429 · แอดมินเห็นแบบรวมแถว", async () => {
  const s = await boot({ SEED_ADMIN: "on", SEED_ADMIN_PASSWORD: "admin", MARKET_RATE_LIMIT: "on" });
  const report = { message: "TypeError: boom for me@mail.com", stack: "TypeError: boom\n  at X (app.js:1:2)", route: "/?verify=abc", lang: "th", version: "1.0.0", kind: "page" };
  assert.equal((await s.call("POST", "/api/client-errors", { body: report })).status, 204);
  assert.equal((await s.call("POST", "/api/client-errors", { raw: JSON.stringify(report), headers: { "Content-Type": "text/plain;charset=UTF-8" } })).status, 204);
  assert.equal((await s.call("POST", "/api/client-errors", { body: { ...report, stack: "x".repeat(9000) } })).status, 413);
  assert.equal((await s.call("POST", "/api/client-errors", { body: { stack: "only" } })).status, 400);
  const statuses = [];
  for (let i = 0; i < 8; i++) statuses.push((await s.call("POST", "/api/client-errors", { body: report })).status);
  // 413 ถูกตัดตั้งแต่ตัวอ่าน body (ไม่นับ) → นับแล้ว 3 ครั้ง + 8 = ครั้งที่ 11 ถูกจำกัด
  assert.deepEqual(statuses, [204, 204, 204, 204, 204, 204, 204, 429]);

  assert.equal((await s.call("GET", "/api/admin/ops/errors")).status, 401);
  const login = await s.call("POST", "/api/auth/login", { body: { email: "admin", password: "admin" } });
  const list = await s.call("GET", "/api/admin/ops/errors?source=client", { token: login.data.accessToken });
  assert.equal(list.status, 200);
  assert.equal(list.data.items.length, 1, "รายงานเดียวกันรวมเป็นแถวเดียว");
  const it = list.data.items[0];
  assert.equal(it.count, 9);
  assert.equal(it.route, "/");
  assert.ok(!it.message.includes("me@mail.com"));
  assert.equal(list.data.info.rateLimitStore, "pg");
  assert.equal(list.data.info.sentry, false);
  const resolved = await s.call("POST", `/api/admin/ops/errors/${it.fingerprint}/resolve`, { token: login.data.accessToken });
  assert.equal(resolved.status, 200);
  s.proc.kill();
});

test("HTTP: LOG_FORMAT=json → log เป็น JSON ทีละบรรทัด ไม่มีรหัสผ่าน/อีเมลเต็ม/token", async () => {
  const s = await boot({ SEED_ADMIN: "off", MARKET_RATE_LIMIT: "off", LOG_FORMAT: "json", RATE_LIMIT_STORE: "pg" });
  const reg = await s.call("POST", "/api/auth/register", { body: { name: "Member", email: "member.secret@x.com", password: pw, acceptTerms: true } });
  await s.call("POST", "/api/auth/verify", { body: { token: reg.data.verifyToken } });
  const login = await s.call("POST", "/api/auth/login", { body: { email: "member.secret@x.com", password: pw } });
  await s.call("GET", "/api/auth/me", { token: login.data.accessToken });
  await s.call("POST", "/api/auth/login", { body: { email: "member.secret@x.com", password: "Wrong-" + pw } });
  await new Promise((r) => setTimeout(r, 200));
  s.proc.kill();
  const lines = s.output().split("\n").filter((l) => l.trim());
  const parsed = lines.map((l) => {
    try {
      return JSON.parse(l);
    } catch {
      return null;
    }
  });
  assert.ok(parsed.every(Boolean), `ทุกบรรทัดต้องเป็น JSON:\n${lines.filter((l, i) => !parsed[i]).join("\n")}`);
  const me = parsed.find((p) => p.msg === "request" && p.path === "/api/auth/me");
  assert.ok(me && me.rid && me.status === 200 && me.user === "m***@x.com", JSON.stringify(me));
  const out = s.output();
  for (const leak of ["member.secret@", pw, login.data.accessToken, reg.data.verifyToken]) assert.ok(!out.includes(leak), `log รั่ว: ${leak}`);
});
