// เทสต์ระบบแอดมิน + ความปลอดภัยชุด 3:
//   คิดเงิน AI ฝั่ง server · ระงับบัญชี (มีผลทันที) · เปลี่ยนสิทธิ์ · เปลี่ยนรหัส/ออกทุกเครื่อง
//   จับ refresh token ที่ถูกขโมยไปใช้ซ้ำ · ค่าตั้งระบบ (ปิดสมัคร/ปิดปรับปรุง/ปิด AI) · audit · รูปมีเจ้าของ
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { startFakeClaude } from "./fake-claude.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "selene-adm-"));
const PORT = 20000 + Math.floor(Math.random() * 20000);
const BASE = `http://127.0.0.1:${PORT}`;
const PW = "Selene1234";
const GRACE_MS = 400;
let server, fake;

before(async () => {
  fake = await startFakeClaude();
  server = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_ENV: "",
      DATA_DIR: "memory",
      UPLOAD_DIR: join(dir, "uploads"),
      PORT: String(PORT),
      JWT_SECRET: "x".repeat(40),
      SEED_ADMIN: "on",
      SMTP_URL: "",
      MARKET_RATE_LIMIT: "off",
      ANTHROPIC_API_KEY: "sk-test-fake",
      ANTHROPIC_BASE_URL: fake.url,
      ADMIN_EMAILS: "",
      REFRESH_GRACE_MS: String(GRACE_MS),
    },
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
  rmSync(dir, { recursive: true, force: true });
});

async function call(method, path, { token, body, headers = {}, cookie } = {}) {
  const h = { "Content-Type": "application/json", ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (cookie) h.Cookie = cookie;
  const res = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {}
  const rt = (res.headers.getSetCookie?.() || []).find((c) => c.startsWith("selene_rt="));
  return { status: res.status, data, text, cookie: rt ? rt.split(";")[0] : null };
}
const login = (email, password = PW) => call("POST", "/api/auth/login", { body: { email, password } });
async function newUser(email, name = "Member") {
  const r = await call("POST", "/api/auth/register", { body: { name, email, password: PW, acceptTerms: true } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await call("POST", "/api/auth/verify", { body: { token: r.data.verifyToken } });
  const l = await login(email);
  assert.equal(l.status, 200);
  return l.data.accessToken;
}
const AUTH = { "X-Selene-Auth": "1" };
const T = {};

test("เตรียม: แอดมิน + ผู้ใช้ 2 คน", async () => {
  T.admin = (await login("admin", "admin")).data.accessToken;
  assert.ok(T.admin);
  T.alice = await newUser("alice@x.test", "Alice");
  T.bob = await newUser("bob@x.test", "Bob");
});

test("ค่าตั้งระบบ: ตรวจชนิดทั้งชุด · ผู้ใช้ทั่วไปแก้ไม่ได้ · /api/config สาธารณะไม่มีค่าภายใน", async () => {
  assert.equal((await call("PUT", "/api/admin/settings", { token: T.alice, body: { settings: { aiEnabled: false } } })).status, 403);
  const bad = await call("PUT", "/api/admin/settings", { token: T.admin, body: { settings: { aiEnabled: "no" } } });
  assert.deepEqual([bad.status, bad.data.error, bad.data.key], [400, "bad_setting_value", "aiEnabled"]);
  const unknown = await call("PUT", "/api/admin/settings", { token: T.admin, body: { settings: { isAdmin: true } } });
  assert.equal(unknown.data.error, "unknown_setting");
  const models = await call("PUT", "/api/admin/settings", { token: T.admin, body: { settings: { aiModels: ["gpt-4"] } } });
  assert.equal(models.status, 400);
  const empty = await call("PUT", "/api/admin/settings", { token: T.admin, body: { settings: { announcement: { active: true, th: "", en: "" } } } });
  assert.equal(empty.status, 400, "เปิดประกาศต้องมีข้อความ");

  const ok = await call("PUT", "/api/admin/settings", { token: T.admin, body: { settings: { announcement: { active: true, tone: "warn", th: "ปิดปรับปรุงคืนนี้ <b>", en: "Maintenance tonight" } } } });
  assert.equal(ok.status, 200);
  const cfg = (await call("GET", "/api/config")).data;
  assert.equal(cfg.announcement.th, "ปิดปรับปรุงคืนนี้ <b>");
  assert.equal(cfg.aiDailyLimit, undefined, "ไม่เปิดเผยค่าภายใน");
  assert.ok(Array.isArray(cfg.aiModels));
});

test("คิดเงิน AI ฝั่ง server: ไม่มีโทเคน = 402 · มี = หัก 5 · AI ล่ม = คืนเงิน · ยิงผ่าน /wallet/spend ไม่ได้", async () => {
  await call("PUT", "/api/admin/settings", { token: T.admin, body: { settings: { billingEnabled: true } } });
  const poor = await call("POST", "/api/ai/interpret", { token: T.alice, body: { prompt: "cards" } });
  assert.deepEqual([poor.status, poor.data.error, poor.data.cost], [402, "insufficient_tokens", 5]);

  const g = await call("POST", "/api/admin/wallet/grant", { token: T.admin, body: { email: "alice@x.test", tokens: 12, note: "ทดสอบ" } });
  assert.equal(g.status, 200);
  const r = await call("POST", "/api/ai/interpret", { token: T.alice, body: { prompt: "cards" } });
  assert.equal(r.status, 200);
  assert.equal(r.text, "ไพ่ของคุณบอกว่า... อนาคตสดใส");
  assert.equal((await call("GET", "/api/wallet", { token: T.alice })).data.balance, 7);

  fake.mode = "401"; // upstream ล่ม → ต้องคืนเงิน
  const fail = await call("POST", "/api/ai/chat", { token: T.alice, body: { messages: [{ role: "user", content: "hi" }] } });
  fake.mode = "ok";
  assert.equal(fail.data.error, "server_no_api_key");
  const w = (await call("GET", "/api/wallet", { token: T.alice })).data;
  assert.equal(w.balance, 7, "ได้โทเคนคืน");
  assert.ok(w.ledger.some((x) => x.type === "spend_refund" && x.tokens === 1));
  assert.equal((await call("GET", "/api/admin/wallet-check", { token: T.admin })).data.ok, true, "ledger ยังตรงกับกระเป๋า");

  const spend = await call("POST", "/api/wallet/spend", { token: T.alice, body: { action: "ai" } });
  assert.deepEqual([spend.status, spend.data.error], [400, "charged_by_server"]);
  await call("PUT", "/api/admin/settings", { token: T.admin, body: { settings: { billingEnabled: false } } });
});

test("ผู้ช่วยเลือกของในตลาดก็คิดเงินฝั่ง server · คำขอผิดรูปแบบได้เงินคืน", async () => {
  await call("PUT", "/api/admin/settings", { token: T.admin, body: { settings: { billingEnabled: true } } });
  const poor = await call("POST", "/api/market/ai/recommend", { token: T.bob, body: { question: "ของมงคลเสริมงาน" } });
  assert.deepEqual([poor.status, poor.data.error], [402, "insufficient_tokens"]);
  const before = (await call("GET", "/api/wallet", { token: T.alice })).data.balance;
  const bad = await call("POST", "/api/market/ai/recommend", { token: T.alice, body: {} });
  assert.equal(bad.status, 400);
  assert.equal((await call("GET", "/api/wallet", { token: T.alice })).data.balance, before, "ไม่โดนหักเมื่อคำขอผิด");
  await call("PUT", "/api/admin/settings", { token: T.admin, body: { settings: { billingEnabled: false } } });
});

test("โควตา AI รายวันจองก่อนเรียก: ยิงพร้อมกันก็เกินไม่ได้ · ปิด AI = 503", async () => {
  await call("PUT", "/api/admin/settings", { token: T.admin, body: { settings: { aiDailyLimit: 3 } } });
  const T2 = await newUser("quota@x.test");
  const rs = await Promise.all(Array.from({ length: 6 }, () => call("POST", "/api/ai/interpret", { token: T2, body: { prompt: "x" } })));
  assert.equal(rs.filter((r) => r.status === 200).length, 3, rs.map((r) => r.status).join(","));
  assert.ok(rs.filter((r) => r.status === 429).every((r) => r.data.error === "daily_limit_reached"));

  await call("PUT", "/api/admin/settings", { token: T.admin, body: { settings: { aiDailyLimit: 0, aiEnabled: false } } });
  const off = await call("POST", "/api/ai/interpret", { token: T.alice, body: { prompt: "x" } });
  assert.deepEqual([off.status, off.data.error], [503, "ai_disabled"]);
  await call("PUT", "/api/admin/settings", { token: T.admin, body: { settings: { aiEnabled: true } } });
});

test("สถิติปลอม: ส่ง type=ai มาเองไม่ได้ (นับเป็น tarot)", async () => {
  await call("POST", "/api/events", { token: T.bob, body: { type: "ai" } });
  const d = (await call("GET", "/api/admin/users/bob@x.test", { token: T.admin })).data;
  assert.equal(d.aiUsage.length, 0);
});

test("ระงับบัญชี: token เดิมใช้ไม่ได้ทันที · ล็อกอินไม่ได้ · ระงับตัวเอง/แอดมินไม่ได้ · ปลดแล้วกลับมาใช้ได้", async () => {
  const noReason = await call("POST", "/api/admin/users/bob@x.test/suspend", { token: T.admin, body: {} });
  assert.equal(noReason.data.error, "reason_required");
  const s = await call("POST", "/api/admin/users/bob@x.test/suspend", { token: T.admin, body: { reason: "spam" } });
  assert.equal(s.status, 200);
  const me = await call("GET", "/api/auth/me", { token: T.bob });
  assert.equal(me.status, 401, "access token เดิมถูกเพิกถอน (epoch เปลี่ยน)");
  const l = await login("bob@x.test");
  assert.deepEqual([l.status, l.data.error, l.data.reason], [403, "account_suspended", "spam"]);
  const wrongPw = await login("bob@x.test", "Wrong1234");
  assert.equal(wrongPw.data.error, "invalid_credentials", "คนเดารหัสไม่รู้ว่าบัญชีถูกระงับ");

  assert.equal((await call("POST", "/api/admin/users/admin/suspend", { token: T.admin, body: { reason: "x y z" } })).data.error, "cannot_target_self");

  assert.equal((await call("POST", "/api/admin/users/bob@x.test/unsuspend", { token: T.admin })).status, 200);
  const back = await login("bob@x.test");
  assert.equal(back.status, 200);
  T.bob = back.data.accessToken;

  const audit = (await call("GET", "/api/admin/audit?target=bob@x.test", { token: T.admin })).data;
  assert.deepEqual(audit.items.map((a) => a.action).slice(0, 2), ["user.unsuspend", "user.suspend"]);
  assert.equal(audit.items[1].detail.reason, "spam");
});

test("สิทธิ์: เลื่อน/ลดต้องมีเหตุผล · เปลี่ยนสิทธิ์ตัวเองไม่ได้ · ถูกเปลี่ยนสิทธิ์แล้วต้องล็อกอินใหม่ · มีแอดมิน 2 คนปรับยอดตัวเองไม่ได้", async () => {
  assert.equal((await call("POST", "/api/admin/users/alice@x.test/role", { token: T.admin, body: { role: "admin" } })).data.error, "reason_required");
  assert.equal((await call("POST", "/api/admin/users/alice@x.test/role", { token: T.admin, body: { role: "root", reason: "xx x" } })).data.error, "bad_role");
  const up = await call("POST", "/api/admin/users/alice@x.test/role", { token: T.admin, body: { role: "admin", reason: "ผู้ช่วยดูแล" } });
  assert.equal(up.status, 200);
  assert.equal((await call("GET", "/api/auth/me", { token: T.alice })).status, 401, "เปลี่ยนสิทธิ์ = session เดิมหมด");
  T.alice = (await login("alice@x.test")).data.accessToken;
  assert.equal((await call("GET", "/api/admin/overview", { token: T.alice })).status, 200);

  // มีแอดมิน 2 คนแล้ว: ปรับยอดตัวเองไม่ได้ (ต้องให้อีกคนทำ)
  const self = await call("POST", "/api/admin/wallet/grant", { token: T.alice, body: { email: "alice@x.test", tokens: 100, note: "ให้ตัวเอง" } });
  assert.deepEqual([self.status, self.data.error], [403, "conflict_of_interest"]);

  const down = await call("POST", "/api/admin/users/alice@x.test/role", { token: T.admin, body: { role: "user", reason: "ครบวาระ" } });
  assert.equal(down.status, 200);
  T.alice = (await login("alice@x.test")).data.accessToken;
  assert.equal((await call("POST", "/api/admin/users/admin/role", { token: T.admin, body: { role: "user", reason: "test" } })).data.error, "cannot_target_self");
});

test("เปลี่ยนรหัสผ่าน: ต้องรู้รหัสเดิม · เครื่องอื่นหลุดทั้งหมด · เครื่องนี้ได้ token ใหม่", async () => {
  const other = await login("bob@x.test"); // อีกเครื่อง
  const noHeader = await call("POST", "/api/auth/change-password", { token: T.bob, body: { currentPassword: PW, newPassword: "NewPass123" } });
  assert.equal(noHeader.status, 403, "ต้องมี header กัน CSRF");
  const wrong = await call("POST", "/api/auth/change-password", { token: T.bob, headers: AUTH, body: { currentPassword: "nope", newPassword: "NewPass123" } });
  assert.equal(wrong.status, 401);
  const weak = await call("POST", "/api/auth/change-password", { token: T.bob, headers: AUTH, body: { currentPassword: PW, newPassword: "short" } });
  assert.equal(weak.data.error, "pw_short");
  const same = await call("POST", "/api/auth/change-password", { token: T.bob, headers: AUTH, body: { currentPassword: PW, newPassword: PW } });
  assert.equal(same.data.error, "same_password");

  const ok = await call("POST", "/api/auth/change-password", { token: T.bob, headers: AUTH, body: { currentPassword: PW, newPassword: "NewPass123" } });
  assert.equal(ok.status, 200);
  assert.ok(ok.data.accessToken);
  assert.equal((await call("GET", "/api/auth/me", { token: T.bob })).status, 401, "token เดิมเครื่องนี้ใช้ไม่ได้");
  assert.equal((await call("GET", "/api/auth/me", { token: ok.data.accessToken })).status, 200, "token ใหม่ใช้ได้");
  assert.equal((await call("POST", "/api/auth/refresh", { headers: AUTH, cookie: other.cookie })).status, 401, "เครื่องอื่นต่ออายุไม่ได้");
  T.bob = ok.data.accessToken;
});

test("refresh token ถูกขโมย: ตัวที่หมุนไปแล้วถูกใช้ซ้ำหลังช่วงผ่อนผัน → ตัดทั้งสาย", async () => {
  const l = await login("bob@x.test", "NewPass123");
  const stolen = l.cookie;
  const r1 = await call("POST", "/api/auth/refresh", { headers: AUTH, cookie: stolen });
  assert.equal(r1.status, 200);
  const current = r1.cookie;
  await new Promise((r) => setTimeout(r, GRACE_MS + 200));
  const replay = await call("POST", "/api/auth/refresh", { headers: AUTH, cookie: stolen });
  assert.equal(replay.status, 401, "ตัวเก่าใช้ซ้ำไม่ได้");
  const victim = await call("POST", "/api/auth/refresh", { headers: AUTH, cookie: current });
  assert.equal(victim.status, 401, "ทั้งสายถูกเพิกถอน (ต้องล็อกอินใหม่)");
  const audit = (await call("GET", "/api/admin/audit?action=auth.refresh_reuse", { token: T.admin })).data;
  assert.ok(audit.items.length >= 1);
});

test("ออกทุกเครื่อง + รายการ session", async () => {
  const a = await login("bob@x.test", "NewPass123");
  await login("bob@x.test", "NewPass123");
  const list = await call("GET", "/api/auth/sessions", { token: a.data.accessToken });
  assert.ok(list.data.sessions.length >= 2);
  const out = await call("POST", "/api/auth/logout-all", { token: a.data.accessToken, headers: AUTH });
  assert.equal(out.status, 200);
  assert.equal((await call("GET", "/api/auth/me", { token: a.data.accessToken })).status, 401);
  assert.equal((await call("POST", "/api/auth/refresh", { headers: AUTH, cookie: a.cookie })).status, 401);
  T.bob = (await login("bob@x.test", "NewPass123")).data.accessToken;
});

test("ปิดรับสมัคร / ปิดปรับปรุง: ผู้ใช้ทั่วไปได้ 503 แต่แอดมินยังใช้ได้", async () => {
  await call("PUT", "/api/admin/settings", { token: T.admin, body: { settings: { signupsOpen: false } } });
  const reg = await call("POST", "/api/auth/register", { body: { name: "Late", email: "late@x.test", password: PW, acceptTerms: true } });
  assert.deepEqual([reg.status, reg.data.error], [403, "signups_closed"]);

  await call("PUT", "/api/admin/settings", { token: T.admin, body: { settings: { signupsOpen: true, maintenance: true } } });
  const u = await call("GET", "/api/wallet", { token: T.bob });
  assert.deepEqual([u.status, u.data.error], [503, "maintenance"]);
  assert.equal((await call("GET", "/api/config")).data.maintenance, true);
  assert.equal((await login("bob@x.test", "NewPass123")).status, 200, "ล็อกอินยังได้ (เพื่อเห็นข้อความปิดปรับปรุง)");
  assert.equal((await call("GET", "/api/admin/system", { token: T.admin })).status, 200, "แอดมินใช้ได้ปกติ");
  await call("PUT", "/api/admin/settings", { token: T.admin, body: { settings: { maintenance: false } } });
  assert.equal((await call("GET", "/api/wallet", { token: T.bob })).status, 200);
});

test("แอดมิน: ค้นหาผู้ใช้แบบแบ่งหน้า + ตัวกรอง · รายละเอียดครบ · ภาพรวม · ระบบ", async () => {
  const p = (await call("GET", "/api/admin/users?page=1&limit=2&sort=newest", { token: T.admin })).data;
  assert.equal(p.items.length, 2);
  assert.ok(p.total >= 4);
  const admins = (await call("GET", "/api/admin/users?role=admin", { token: T.admin })).data;
  assert.ok(admins.items.every((u) => u.role === "admin"));

  const d = (await call("GET", "/api/admin/users/bob@x.test", { token: T.admin })).data;
  assert.equal(d.user.email, "bob@x.test");
  assert.ok(Array.isArray(d.sessions) && Array.isArray(d.logins) && Array.isArray(d.consents));
  assert.ok(d.logins.some((x) => x.ok === false && x.reason === "bad_password"), "เห็นประวัติกรอกรหัสผิด");
  assert.ok(d.audit.some((a) => a.action === "user.suspend"));

  const o = (await call("GET", "/api/admin/overview", { token: T.admin })).data;
  assert.equal(o.series.ai.length, 14);
  assert.ok(o.kpi.users >= 4);
  assert.ok(o.kpi.aiToday >= 1);
  const sys = (await call("GET", "/api/admin/system", { token: T.admin })).data;
  assert.ok(sys.db.migrations.includes("008_admin_controls"));
  assert.deepEqual(sys.db.pendingMigrations, []);
  const ai = (await call("GET", "/api/admin/ai-usage?days=7", { token: T.admin })).data;
  assert.equal(ai.calls.length, 7);
  assert.ok(ai.topUsers.length >= 1);
  const logins = (await call("GET", "/api/admin/logins?ok=no", { token: T.admin })).data;
  assert.ok(logins.items.every((x) => !x.ok));
  const pays = (await call("GET", "/api/admin/payments", { token: T.admin })).data;
  assert.ok(Array.isArray(pays.items));

  const health = (await call("GET", "/api/health")).data;
  assert.equal(health.hasApiKey, undefined, "health สาธารณะไม่เปิดเผยรายละเอียดระบบ");
});

test("ปรับยอด: ต้องมีเหตุผล · มีเพดาน · ชนิดผิดไม่ทำให้ 500", async () => {
  const grant = (body) => call("POST", "/api/admin/wallet/grant", { token: T.admin, body });
  assert.equal((await grant({ email: "bob@x.test", tokens: 10 })).data.error, "reason_required");
  assert.equal((await grant({ email: "bob@x.test", tokens: 10_000_001, note: "too much" })).data.error, "bad_tokens");
  assert.equal((await grant({ email: "bob@x.test", tokens: 1.5, note: "frac" })).data.error, "bad_tokens");
  assert.equal((await grant({ email: ["bob@x.test"], tokens: 5, note: "arr" })).status, 404);
  const login500 = await call("POST", "/api/auth/login", { body: { email: 12345, password: ["x"] } });
  assert.equal(login500.status, 400);
});

test("export CSV ถูกบันทึกใน audit", async () => {
  const r = await fetch(`${BASE}/api/admin/audit.csv`, { headers: { Authorization: `Bearer ${T.admin}` } });
  assert.equal(r.status, 200);
  const buf = Buffer.from(await r.arrayBuffer());
  assert.deepEqual([...buf.subarray(0, 3)], [0xef, 0xbb, 0xbf], "มี BOM ให้ Excel อ่านภาษาไทยถูก");
  assert.match(buf.toString("utf8"), /at,actor,action/);
  const a = (await call("GET", "/api/admin/audit?action=export.", { token: T.admin })).data;
  assert.ok(a.items.some((x) => x.action === "export.audit"));
});
