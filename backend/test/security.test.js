// ความปลอดภัยของการยืนยันตัวตน: ค่าตั้งค่าอันตรายใน production, สิทธิ์แอดมิน,
// token รีเซ็ต/ยืนยันห้ามรั่วใน API, และการจำกัดจำนวนครั้ง
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const STRONG_SECRET = "s".repeat(24) + "-0123456789abcdef-strong";
const pw = "Selene1234";

// ---------------------------------------------------------------- ตัวตรวจค่าตั้งค่า (ในโปรเซส)
test("JWT_SECRET: ว่าง / ค่าตัวอย่าง / สั้นเกิน = มีปัญหา", async () => {
  const { jwtSecretProblem } = await import("../src/security.js");
  assert.ok(jwtSecretProblem(""));
  assert.ok(jwtSecretProblem(undefined));
  assert.ok(jwtSecretProblem("dev-insecure-secret-change-me"));
  assert.ok(jwtSecretProblem("change-me-to-a-long-random-string"));
  assert.ok(jwtSecretProblem("short"));
  assert.equal(jwtSecretProblem(STRONG_SECRET), null);
});

test("SEED_ADMIN: production ปิดเป็นค่าเริ่มต้น · รหัสอ่อน/รหัสตั้งต้นไม่ผ่าน", async () => {
  const S = await import("../src/security.js");
  const saved = { NODE_ENV: process.env.NODE_ENV, SEED_ADMIN: process.env.SEED_ADMIN };
  try {
    delete process.env.SEED_ADMIN;
    process.env.NODE_ENV = "production";
    assert.equal(S.seedAdminEnabled(), false);
    process.env.SEED_ADMIN = "on";
    assert.equal(S.seedAdminEnabled(), true);
    delete process.env.NODE_ENV;
    delete process.env.SEED_ADMIN;
    assert.equal(S.seedAdminEnabled(), true, "ตอนพัฒนายังเปิดให้เหมือนเดิม");
  } finally {
    for (const [k, v] of Object.entries(saved)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  }
  assert.ok(S.seedAdminPasswordProblem("admin"));
  assert.ok(S.seedAdminPasswordProblem("Admin"));
  assert.ok(S.seedAdminPasswordProblem("short1A"));
  assert.ok(S.seedAdminPasswordProblem(""));
  assert.equal(S.seedAdminPasswordProblem("a-Long-Admin-Passphrase-42"), null);
});

test("แอดมิน: ต้องตรงกับอีเมลเต็มเท่านั้น (ชื่อที่แสดง/ส่วนหน้า @ ไม่นับ)", async () => {
  process.env.ADMIN_EMAILS = "yanatib,boss@example.com";
  const { isAdminIdentity } = await import(`../src/auth.js?admins=${Date.now()}`);
  assert.equal(isAdminIdentity("boss@example.com"), true);
  assert.equal(isAdminIdentity("BOSS@example.com"), true);
  assert.equal(isAdminIdentity("yanatib@evil.com"), false, "ส่วนหน้า @ ตรงกันไม่พอ");
  assert.equal(isAdminIdentity("someone@x.com", "yanatib"), false, "ตั้งชื่อเป็นแอดมินไม่ได้สิทธิ์");
  assert.equal(isAdminIdentity("boss@example.co"), false);
  delete process.env.ADMIN_EMAILS;
});

// ---------------------------------------------------------------- HTTP
const procs = [];
after(() => procs.forEach((p) => p.kill()));

function spawnServer(env) {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const proc = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: { ...process.env, DATA_DIR: "memory", PORT: String(port), ANTHROPIC_API_KEY: "", NODE_ENV: "", ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  proc.stdout.on("data", (d) => (output += d));
  proc.stderr.on("data", (d) => (output += d));
  procs.push(proc);
  return { proc, port, output: () => output };
}

async function boot(env) {
  const s = spawnServer(env);
  const base = `http://127.0.0.1:${s.port}`;
  for (let i = 0; i < 600; i++) {
    try {
      if ((await fetch(base + "/api/health")).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const call = async (method, path, body) => {
    const res = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json().catch(() => null), headers: res.headers };
  };
  return { ...s, call };
}

const exitCode = (proc) => new Promise((r) => proc.on("exit", (code) => r(code)));

test("config: production ห้าม mock payment / ปิด rate limit · โหมดพัฒนาห้ามเปิดรับจากเครือข่ายโดยไม่ยืนยัน", async () => {
  const S = await import("../src/security.js");
  const saved = { ...process.env };
  const errs = () => S.checkConfig().errors.join("\n");
  try {
    Object.assign(process.env, { NODE_ENV: "production", JWT_SECRET: STRONG_SECRET, SEED_ADMIN: "off", CORS_ORIGIN: "https://selene.example.com" });
    delete process.env.HOST;
    assert.equal(errs(), "");
    process.env.PAYMENT_PROVIDER = "mock";
    assert.match(errs(), /PAYMENT_PROVIDER=mock/);
    delete process.env.PAYMENT_PROVIDER;
    process.env.MARKET_RATE_LIMIT = "off";
    assert.match(errs(), /MARKET_RATE_LIMIT/);
    delete process.env.MARKET_RATE_LIMIT;
    process.env.TRUST_PROXY = "true";
    assert.match(errs(), /TRUST_PROXY=true/, "เชื่อ X-Forwarded-For ทุกค่า = ปลอม IP ได้ → ไม่ยอมเปิด");
    process.env.TRUST_PROXY = "1";
    assert.equal(errs(), "");
    process.env.INTERNAL_API_KEY = "short";
    assert.match(errs(), /INTERNAL_API_KEY is too short/);
    delete process.env.INTERNAL_API_KEY;
    assert.equal(S.listenHost(), "0.0.0.0");

    process.env.NODE_ENV = "development";
    assert.equal(S.listenHost(), "127.0.0.1", "โหมดพัฒนารับเฉพาะเครื่องตัวเอง");
    process.env.HOST = "0.0.0.0";
    assert.match(errs(), /exposes a development-mode server/);
    process.env.ALLOW_DEV_ON_NETWORK = "on";
    assert.doesNotMatch(errs(), /exposes/);
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  }
});

test("production: JWT_SECRET ไม่ได้ตั้ง/เป็นค่าตัวอย่าง → ไม่ยอมเปิดเซิร์ฟเวอร์", async () => {
  for (const secret of ["", "change-me-to-a-long-random-string"]) {
    const s = spawnServer({ NODE_ENV: "production", JWT_SECRET: secret, SEED_ADMIN: "off" });
    assert.equal(await exitCode(s.proc), 1);
    assert.match(s.output(), /JWT_SECRET/);
  }
});

test("production: SEED_ADMIN=on กับรหัส admin → ไม่ยอมเปิดเซิร์ฟเวอร์", async () => {
  const s = spawnServer({ NODE_ENV: "production", JWT_SECRET: STRONG_SECRET, SEED_ADMIN: "on", SEED_ADMIN_PASSWORD: "admin" });
  assert.equal(await exitCode(s.proc), 1);
  assert.match(s.output(), /SEED_ADMIN_PASSWORD/);
});

test("production: ไม่มี SMTP ก็ไม่คืน token ยืนยัน/รีเซ็ตใน API · คนแรกที่สมัครไม่ได้เป็นแอดมิน · ไม่มี admin/admin", async () => {
  const s = await boot({ NODE_ENV: "production", JWT_SECRET: STRONG_SECRET, SMTP_URL: "", MAIL_TRANSPORT: "json", CORS_ORIGIN: "https://selene.example.com" });
  const reg = await s.call("POST", "/api/auth/register", { name: "First", email: "first@x.com", password: pw, acceptTerms: true });
  assert.equal(reg.status, 200);
  assert.equal(reg.data.verifyToken, undefined, "ห้ามคืน token ยืนยันอีเมล");
  const rr = await s.call("POST", "/api/auth/request-reset", { email: "first@x.com" });
  assert.equal(rr.status, 200);
  assert.equal(rr.data.resetToken, undefined, "ห้ามคืน token รีเซ็ตรหัสผ่าน");
  const rv = await s.call("POST", "/api/auth/resend-verify", { email: "first@x.com" });
  assert.equal(rv.data.verifyToken, undefined);
  const seeded = await s.call("POST", "/api/auth/login", { email: "admin", password: "admin" });
  assert.equal(seeded.status, 401, "production ไม่ seed admin/admin");
  s.proc.kill();
});

test("ตอนพัฒนา: คนแรกที่สมัครยังได้เป็นแอดมิน · ตั้งชื่อเป็นชื่อแอดมินไม่ได้สิทธิ์", async () => {
  const s = await boot({ JWT_SECRET: STRONG_SECRET, SEED_ADMIN: "off", ADMIN_EMAILS: "yanatib", SMTP_URL: "", MARKET_RATE_LIMIT: "off" });
  const login = async (email) => {
    const r = await s.call("POST", "/api/auth/register", { name: email === "imposter@x.com" ? "yanatib" : "Member", email, password: pw, acceptTerms: true });
    await s.call("POST", "/api/auth/verify", { token: r.data.verifyToken });
    return (await s.call("POST", "/api/auth/login", { email, password: pw })).data.user;
  };
  assert.equal((await login("owner@x.com")).role, "admin");
  assert.equal((await login("imposter@x.com")).role, "user", "ชื่อที่แสดง = yanatib ไม่ได้สิทธิ์");
  assert.equal((await login("yanatib@evil.com")).role, "user", "ส่วนหน้า @ = yanatib ไม่ได้สิทธิ์");
  s.proc.kill();
});

test("สมัครด้วยอีเมลที่มีบัญชีแล้ว: ตอบเหมือนสมัครใหม่ (ไม่เปิดเผยว่ามีบัญชี) และไม่แตะบัญชีเดิม", async () => {
  const s = await boot({ JWT_SECRET: STRONG_SECRET, SEED_ADMIN: "off", SMTP_URL: "", MARKET_RATE_LIMIT: "off" });
  const body = (email, password) => ({ name: "Member", email, password, acceptTerms: true });
  const first = await s.call("POST", "/api/auth/register", body("taken@x.com", pw));
  await s.call("POST", "/api/auth/verify", { token: first.data.verifyToken });
  const dup = await s.call("POST", "/api/auth/register", body("taken@x.com", "Another12345"));
  const fresh = await s.call("POST", "/api/auth/register", body("fresh@x.com", pw));
  assert.equal(dup.status, 200);
  const shape = (d) => Object.keys(d).filter((k) => k !== "verifyToken").sort();
  assert.deepEqual(shape(dup.data), shape(fresh.data), "คำตอบต้องหน้าตาเหมือนกัน");
  assert.equal(dup.data.verifyToken, undefined, "ไม่มีลิงก์ยืนยันให้คนสมัครซ้ำ");
  assert.equal((await s.call("POST", "/api/auth/login", { email: "taken@x.com", password: pw })).status, 200, "รหัสเดิมยังใช้ได้");
  assert.equal((await s.call("POST", "/api/auth/login", { email: "taken@x.com", password: "Another12345" })).status, 401, "รหัสของคนสมัครซ้ำใช้ไม่ได้");
  s.proc.kill();
});

test("จำกัดจำนวนครั้ง: ขอรีเซ็ตรหัสอีเมลเดิมเกิน 3 ครั้ง/ชม. → 429 · กรอกรหัสผิด 5 ครั้ง → ล็อกพร้อมเวลารอ", async () => {
  const s = await boot({ JWT_SECRET: STRONG_SECRET, SEED_ADMIN: "on", SMTP_URL: "", MARKET_RATE_LIMIT: "on" });
  const statuses = [];
  for (let i = 0; i < 4; i++) statuses.push((await s.call("POST", "/api/auth/request-reset", { email: "victim@x.com" })).status);
  assert.deepEqual(statuses, [200, 200, 200, 429]);

  for (let i = 0; i < 5; i++) {
    const r = await s.call("POST", "/api/auth/login", { email: "admin", password: "wrong" });
    assert.equal(r.status, 401);
  }
  const locked = await s.call("POST", "/api/auth/login", { email: "admin", password: "admin" });
  assert.equal(locked.status, 423, "ถูกล็อกแม้รหัสถูก");
  assert.equal(locked.data.error, "account_locked");
  assert.ok(locked.data.retryAfter >= 50 && locked.data.retryAfter <= 60);
  assert.ok(Number(locked.headers.get("retry-after")) > 0);
  s.proc.kill();
});

test("X-Internal-Key: ตรงทุกตัวอักษรเท่านั้น · คีย์สั้นกว่า 16 ตัว = ปิดใช้ · ไม่ตั้ง = ไม่มีใครเป็นคำขอภายใน", async () => {
  const { internalCaller } = await import("../src/market/ratelimit.js");
  const req = (v) => ({ get: (h) => (h.toLowerCase() === "x-internal-key" ? v : undefined) });
  const saved = process.env.INTERNAL_API_KEY;
  try {
    delete process.env.INTERNAL_API_KEY;
    assert.equal(internalCaller(req("")), false);
    process.env.INTERNAL_API_KEY = "k".repeat(32);
    assert.equal(internalCaller(req("k".repeat(32))), true);
    assert.equal(internalCaller(req("k".repeat(31) + "x")), false);
    assert.equal(internalCaller(req("k".repeat(31))), false);
    assert.equal(internalCaller(req(undefined)), false);
    process.env.INTERNAL_API_KEY = "short";
    assert.equal(internalCaller(req("short")), false, "คีย์อ่อนเกิน = ไม่ใช้");
  } finally {
    saved === undefined ? delete process.env.INTERNAL_API_KEY : (process.env.INTERNAL_API_KEY = saved);
  }
});
