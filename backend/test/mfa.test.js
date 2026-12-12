// ยืนยันตัวตนสองชั้น (TOTP, RFC 6238): ตั้งค่า/ยืนยัน · ล็อกอินสองขั้น · รหัสผิด/ล็อก · กันใช้รหัสซ้ำ
// รหัสกู้คืนใช้ได้ครั้งเดียว · ปิด 2FA · บังคับแอดมินใช้ 2FA · แอดมินล้าง 2FA ให้ผู้ใช้
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import * as M from "../src/mfa.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PW = "Selene1234";
const AUTH = { "X-Selene-Auth": "1" };

// ---------------------------------------------------------------- ในโปรเซส (ไม่ต้องเปิดเซิร์ฟเวอร์)
test("TOTP: ตรงกับชุดทดสอบของ RFC 6238 (SHA-1) · ช่วง ±1 · กันใช้ซ้ำด้วย lastStep", () => {
  const key = Buffer.from("12345678901234567890");
  const vectors = [[59, "94287082"], [1111111109, "07081804"], [1111111111, "14050471"], [1234567890, "89005924"], [2000000000, "69279037"], [20000000000, "65353130"]];
  for (const [t, want] of vectors) assert.equal(M.hotp(key, Math.floor(t / 30), 8), want, `T=${t}`);
  assert.equal(M.hotp(key, 1), "287082");

  const s = M.newSecret();
  const now = 1_700_000_000_000;
  const step = M.timeStep(now);
  assert.equal(M.verifyTotp(s, M.hotp(s, step), { ms: now }), step);
  assert.equal(M.verifyTotp(s, M.hotp(s, step - 1), { ms: now }), step - 1, "ช่วงก่อนหน้ายังรับ");
  assert.equal(M.verifyTotp(s, M.hotp(s, step + 1), { ms: now }), step + 1, "ช่วงถัดไปยังรับ");
  assert.equal(M.verifyTotp(s, M.hotp(s, step - 2), { ms: now }), null, "เกิน ±1 ไม่รับ");
  assert.equal(M.verifyTotp(s, M.hotp(s, step), { ms: now, lastStep: step }), null, "ช่วงที่ใช้ไปแล้วไม่รับ");
  assert.equal(M.verifyTotp(s, "12345", { ms: now }), null);
  assert.equal(M.verifyTotp(s, "abcdef", { ms: now }), null);
  assert.equal(M.base32Encode(Buffer.from("foobar")), "MZXW6YTBOI");
  assert.equal(M.base32Decode("mzxw 6ytb-oi").toString(), "foobar");
});

test("secret เข้ารหัส AES-256-GCM ผูกกับอีเมล · แก้ข้อมูล/ย้ายแถวแล้วถอดไม่ได้ · คีย์จาก MFA_ENC_KEY หรือ JWT_SECRET", () => {
  const saved = { k: process.env.MFA_ENC_KEY, j: process.env.JWT_SECRET };
  try {
    delete process.env.MFA_ENC_KEY;
    process.env.JWT_SECRET = "j".repeat(40);
    assert.equal(M.encKey().source, "JWT_SECRET");
    const s = M.newSecret();
    const enc = M.encryptSecret(s, "a@x.com");
    assert.ok(!enc.includes(M.base32Encode(s)) && !enc.includes(s.toString("hex")));
    assert.ok(M.decryptSecret(enc, "a@x.com").equals(s));
    assert.throws(() => M.decryptSecret(enc, "b@x.com"), "ผูกกับอีเมล");
    const parts = enc.split(".");
    parts[3] = Buffer.from("x".repeat(20)).toString("base64url");
    assert.throws(() => M.decryptSecret(parts.join("."), "a@x.com"), "แก้ข้อมูลแล้วไม่ผ่าน tag");

    process.env.MFA_ENC_KEY = "ab".repeat(32);
    assert.equal(M.encKey().source, "MFA_ENC_KEY");
    assert.throws(() => M.decryptSecret(enc, "a@x.com"), "คนละคีย์ถอดไม่ได้");
    assert.equal(M.mfaKeyProblem("short"), "MFA_ENC_KEY must be 32 bytes (64 hex characters or base64)");
    assert.equal(M.mfaKeyProblem(Buffer.alloc(32, 7).toString("base64")), null);
  } finally {
    saved.k === undefined ? delete process.env.MFA_ENC_KEY : (process.env.MFA_ENC_KEY = saved.k);
    saved.j === undefined ? delete process.env.JWT_SECRET : (process.env.JWT_SECRET = saved.j);
  }
});

test("ADMIN_REQUIRE_MFA: ค่าเริ่มต้นเปิดใน production ปิดตอนพัฒนา · ตั้งเองได้", () => {
  const saved = { n: process.env.NODE_ENV, a: process.env.ADMIN_REQUIRE_MFA };
  try {
    delete process.env.ADMIN_REQUIRE_MFA;
    process.env.NODE_ENV = "production";
    assert.equal(M.adminRequireMfa(), true);
    process.env.NODE_ENV = "development";
    assert.equal(M.adminRequireMfa(), false);
    process.env.ADMIN_REQUIRE_MFA = "on";
    assert.equal(M.adminRequireMfa(), true);
    process.env.NODE_ENV = "production";
    process.env.ADMIN_REQUIRE_MFA = "off";
    assert.equal(M.adminRequireMfa(), false);
  } finally {
    saved.n === undefined ? delete process.env.NODE_ENV : (process.env.NODE_ENV = saved.n);
    saved.a === undefined ? delete process.env.ADMIN_REQUIRE_MFA : (process.env.ADMIN_REQUIRE_MFA = saved.a);
  }
  const codes = M.newRecoveryCodes();
  assert.equal(codes.length, 10);
  assert.equal(new Set(codes).size, 10);
  for (const c of codes) assert.match(c, /^[a-z2-7]{5}-[a-z2-7]{5}$/);
  assert.equal(M.hashRecovery(codes[0].toUpperCase().replace("-", " ")), M.hashRecovery(codes[0]), "พิมพ์ตัวใหญ่/เว้นวรรคได้");
});

// ---------------------------------------------------------------- HTTP
const procs = [];
after(() => procs.forEach((p) => p.kill()));

async function boot(env = {}) {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const proc = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_ENV: "",
      DATA_DIR: "memory",
      PORT: String(port),
      JWT_SECRET: "m".repeat(40),
      MFA_ENC_KEY: "",
      SEED_ADMIN: "on",
      SMTP_URL: "",
      MARKET_RATE_LIMIT: "off",
      ANTHROPIC_API_KEY: "",
      ADMIN_EMAILS: "",
      ADMIN_REQUIRE_MFA: "off",
      ...env,
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  procs.push(proc);
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 600; i++) {
    try {
      if ((await fetch(base + "/api/health")).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const call = async (method, path, { token, body, headers = {}, cookie } = {}) => {
    const h = { "Content-Type": "application/json", ...headers };
    if (token) h.Authorization = `Bearer ${token}`;
    if (cookie) h.Cookie = cookie;
    const res = await fetch(base + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => null);
    const rt = (res.headers.getSetCookie?.() || []).find((c) => c.startsWith("selene_rt="));
    return { status: res.status, data, setCookie: rt || null };
  };
  const login = (email, password = PW, extra = {}) => call("POST", "/api/auth/login", { body: { email, password, ...extra } });
  async function newUser(email) {
    const r = await call("POST", "/api/auth/register", { body: { name: "Member", email, password: PW, acceptTerms: true } });
    await call("POST", "/api/auth/verify", { body: { token: r.data.verifyToken } });
    const l = await login(email);
    assert.equal(l.status, 200);
    return l.data.accessToken;
  }
  return { proc, call, login, newUser };
}

// รหัสจากแอปของผู้ใช้หนึ่งคน — ให้รหัสของ "ช่วงถัดไปที่ยังไม่ได้ใช้" (ภายใน ±1 ช่วง) ไม่ต้องรอ 30 วิทุกครั้ง
function authenticator(secretB32) {
  const secret = M.base32Decode(secretB32);
  let last = 0;
  return {
    secret,
    async next() {
      for (;;) {
        const now = M.timeStep();
        const step = Math.max(last + 1, now - 1);
        if (step <= now + 1) {
          last = step;
          return M.hotp(secret, step);
        }
        await new Promise((r) => setTimeout(r, 1000)); // ใช้ครบทั้ง 3 ช่วงแล้ว — รอช่วงใหม่
      }
    },
    get lastCode() {
      return M.hotp(secret, last);
    },
  };
}

// ตั้งค่า + เปิดใช้ 2FA → { app, codes, token }
async function enroll(s, token, password = PW) {
  const setup = await s.call("POST", "/api/auth/mfa/setup", { token, headers: AUTH, body: { password } });
  assert.equal(setup.status, 200, JSON.stringify(setup.data));
  const app = authenticator(setup.data.secret);
  const en = await s.call("POST", "/api/auth/mfa/enable", { token, headers: AUTH, body: { code: await app.next() } });
  assert.equal(en.status, 200, JSON.stringify(en.data));
  return { app, codes: en.data.recoveryCodes, token: en.data.accessToken, setup: setup.data };
}

let S; // เซิร์ฟเวอร์หลัก (ไม่บังคับแอดมินใช้ 2FA)
let adminToken;
before(async () => {
  S = await boot();
  adminToken = (await S.login("admin", "admin")).data.accessToken;
});

test("ตั้งค่า: ต้องใส่รหัสผ่าน · ได้ secret + otpauth URI · ยืนยันด้วยรหัสผิดไม่เปิด · ถูกแล้วได้รหัสกู้คืน 10 ชุดและเครื่องอื่นออกจากระบบ", async () => {
  const token = await S.newUser("enroll@x.com");
  assert.equal((await S.call("POST", "/api/auth/mfa/setup", { token, headers: AUTH, body: { password: "wrong-pass" } })).status, 401);
  assert.equal((await S.call("POST", "/api/auth/mfa/setup", { token, body: { password: PW } })).status, 403, "ต้องมี header กัน CSRF");
  assert.equal((await S.call("POST", "/api/auth/mfa/enable", { token, headers: AUTH, body: { code: "123456" } })).data.error, "mfa_not_started");

  const setup = await S.call("POST", "/api/auth/mfa/setup", { token, headers: AUTH, body: { password: PW } });
  assert.equal(setup.status, 200);
  assert.match(setup.data.secret, /^[A-Z2-7]{32}$/);
  assert.match(setup.data.otpauthUri, /^otpauth:\/\/totp\/Selene%3Aenroll%40x\.com\?secret=[A-Z2-7]{32}&issuer=Selene&algorithm=SHA1&digits=6&period=30$/);
  assert.ok(setup.data.otpauthUri.includes(setup.data.secret));
  const pending = await S.call("GET", "/api/auth/mfa", { token });
  assert.deepEqual([pending.data.enabled, pending.data.pending], [false, true]);

  const app = authenticator(setup.data.secret);
  const wrong = String((Number(M.hotp(app.secret, M.timeStep())) + 1) % 1e6).padStart(6, "0");
  const bad = await S.call("POST", "/api/auth/mfa/enable", { token, headers: AUTH, body: { code: wrong } });
  assert.deepEqual([bad.status, bad.data.error], [400, "invalid_code"]);
  assert.equal((await S.login("enroll@x.com")).data.accessToken !== undefined, true, "ยังไม่ยืนยัน = ยังไม่บังคับ 2FA");

  const en = await S.call("POST", "/api/auth/mfa/enable", { token, headers: AUTH, body: { code: await app.next() } });
  assert.equal(en.status, 200);
  assert.equal(en.data.recoveryCodes.length, 10);
  assert.ok(en.data.accessToken, "เครื่องนี้ได้ token ใหม่ต่อเลย");
  assert.ok(en.setCookie);
  assert.equal((await S.call("GET", "/api/auth/me", { token })).status, 401, "token เดิมใช้ไม่ได้แล้ว (เริ่ม session ใหม่)");
  const st = await S.call("GET", "/api/auth/mfa", { token: en.data.accessToken });
  assert.deepEqual([st.data.enabled, st.data.recoveryRemaining], [true, 10]);
  assert.equal((await S.call("POST", "/api/auth/mfa/setup", { token: en.data.accessToken, headers: AUTH, body: { password: PW } })).data.error, "mfa_already_enabled");

  // แอดมินเห็นสถานะ + ทุกขั้นถูกบันทึก audit
  const d = await S.call("GET", "/api/admin/users/enroll@x.com", { token: adminToken });
  assert.deepEqual([d.data.mfa.enabled, d.data.mfa.recoveryRemaining], [true, 10]);
  assert.equal(JSON.stringify(d.data).includes(setup.data.secret), false, "ไม่มี secret หลุดในหน้าแอดมิน");
  const actions = (await S.call("GET", "/api/admin/audit?target=enroll@x.com", { token: adminToken })).data.items.map((a) => a.action);
  assert.ok(actions.includes("auth.mfa_setup") && actions.includes("auth.mfa_enable"), actions.join(","));
});

test("ล็อกอิน: รหัสผ่านถูกยังไม่ได้ token (ได้ mfaToken) · ขั้นที่สองผ่านแล้วจึงได้ token · จำฉัน/ไม่จำตามขั้นแรก · mfaToken ใช้ซ้ำไม่ได้", async () => {
  const { app } = await enroll(S, await S.newUser("two@x.com"));

  const step1 = await S.login("two@x.com");
  assert.equal(step1.status, 200);
  assert.equal(step1.data.mfaRequired, true);
  assert.ok(step1.data.mfaToken);
  assert.equal(step1.data.accessToken, undefined, "ห้ามออก access token ก่อนผ่านขั้นที่สอง");
  assert.equal(step1.setCookie, null, "ห้ามตั้ง refresh cookie ก่อนผ่านขั้นที่สอง");
  assert.equal(step1.data.user, undefined);

  const ok = await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: step1.data.mfaToken, code: await app.next() } });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.ok(ok.data.accessToken);
  assert.equal(ok.data.user.email, "two@x.com");
  assert.match(ok.setCookie, /HttpOnly/);
  assert.match(ok.setCookie, /Max-Age=2592000/);
  assert.equal((await S.call("GET", "/api/auth/me", { token: ok.data.accessToken })).status, 200);

  const again = await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: step1.data.mfaToken, code: await app.next() } });
  assert.deepEqual([again.status, again.data.error], [400, "mfa_expired"], "mfaToken ใช้ได้ครั้งเดียว");
  assert.equal((await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: "made-up", code: "123456" } })).data.error, "mfa_expired");

  const noRemember = await S.login("two@x.com", PW, { remember: false });
  const ok2 = await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: noRemember.data.mfaToken, code: await app.next() } });
  assert.equal(ok2.status, 200);
  assert.doesNotMatch(ok2.setCookie, /Max-Age/, "ไม่ติ๊กจำฉัน = cookie หายเมื่อปิดเบราว์เซอร์");

  // ประวัติล็อกอิน: สำเร็จหลังผ่านขั้นที่สองเท่านั้น
  const logins = (await S.call("GET", "/api/admin/logins?email=two@x.com", { token: adminToken })).data.items;
  assert.equal(logins.filter((l) => l.ok).length, 3, "enroll ล็อกอินครั้งแรก + สองครั้งที่ผ่าน 2FA");
});

test("รหัสผิด → 400 invalid_code · ใช้รหัสเดิมซ้ำไม่ได้ (replay) · ยิงรหัสเดียวกันพร้อมกันผ่านได้คำขอเดียว", async () => {
  const { app } = await enroll(S, await S.newUser("replay@x.com"));
  const ch = (await S.login("replay@x.com")).data.mfaToken;
  const bad = await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: ch, code: "000000" === app.lastCode ? "111111" : "000000" } });
  assert.deepEqual([bad.status, bad.data.error], [400, "invalid_code"]);
  assert.equal(bad.data.attemptsLeft, 4);

  const code = await app.next();
  assert.equal((await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: ch, code } })).status, 200);
  const ch2 = (await S.login("replay@x.com")).data.mfaToken;
  const replay = await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: ch2, code } });
  assert.deepEqual([replay.status, replay.data.error], [400, "invalid_code"], "รหัสที่ใช้ไปแล้วใช้ซ้ำไม่ได้");
  // รหัสที่ใช้ไปแล้วใช้ปิด 2FA / สร้างรหัสกู้คืนใหม่ก็ไม่ได้
  const t = (await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: ch2, code: await app.next() } })).data.accessToken;
  assert.ok(t);
  assert.equal((await S.call("POST", "/api/auth/mfa/disable", { token: t, headers: AUTH, body: { password: PW, code: app.lastCode } })).data.error, "invalid_code");

  // สองคำขอพร้อมกัน (คนละ mfaToken) ด้วยรหัสเดียวกัน → ผ่านได้แค่คำขอเดียว
  const [a, b] = [(await S.login("replay@x.com")).data.mfaToken, (await S.login("replay@x.com")).data.mfaToken];
  const fresh = await app.next();
  const results = await Promise.all([a, b].map((m) => S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: m, code: fresh } })));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
});

test("รหัสผิดนับเข้าการล็อกบัญชีเดิม: ผิด 5 ครั้ง → 423 แม้รหัสถูก · ขั้นรหัสผ่านก็ถูกล็อกด้วย · แอดมินปลดล็อกได้", async () => {
  const { app } = await enroll(S, await S.newUser("lock@x.com"));
  const ch = (await S.login("lock@x.com")).data.mfaToken;
  for (let i = 0; i < 5; i++) {
    const r = await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: ch, code: "abc123" } });
    assert.equal(r.status, 400);
  }
  const exhausted = await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: ch, code: await app.next() } });
  assert.equal(exhausted.data.error, "mfa_expired", "ลองครบ 5 ครั้งต่อ mfaToken แล้วต้องเริ่มใหม่");
  const pw = await S.login("lock@x.com");
  assert.equal(pw.status, 423, "ถูกล็อกตั้งแต่ขั้นรหัสผ่าน");
  assert.equal(pw.data.error, "account_locked");

  assert.equal((await S.call("POST", "/api/admin/users/lock@x.com/unlock", { token: adminToken })).status, 200);
  const ch2 = (await S.login("lock@x.com")).data.mfaToken;
  assert.equal((await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: ch2, code: await app.next() } })).status, 200);
});

test("เดารหัสพร้อมกันหลายคำขอ (หลาย mfaToken): ตัวนับต่อบัญชีจองก่อนตรวจรหัส → เกิน 5 ครั้งล็อกทันที แม้รหัสถูก", async () => {
  const { app } = await enroll(S, await S.newUser("burst@x.com"));
  const tokens = [];
  for (let i = 0; i < 3; i++) tokens.push((await S.login("burst@x.com")).data.mfaToken);
  assert.ok(tokens.every(Boolean));
  const burst = await Promise.all(
    tokens.flatMap((mfaToken) => Array.from({ length: 4 }, () => S.call("POST", "/api/auth/login/mfa", { body: { mfaToken, code: "000000" } })))
  );
  assert.ok(burst.some((r) => r.status === 423), "บางคำขอในชุดต้องถูกล็อกไปแล้ว");
  assert.ok(burst.filter((r) => r.status === 400).length <= 5, "ได้ลองรหัสจริงไม่เกิน 5 ครั้ง");
  const fresh = (await S.login("burst@x.com")).data;
  const r = fresh.mfaToken ? await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: fresh.mfaToken, code: await app.next() } }) : { status: 423 };
  assert.equal(r.status, 423, "ล็อกทั้งบัญชี รหัสถูกก็ยังไม่ผ่าน");
  assert.equal((await S.call("POST", "/api/admin/users/burst@x.com/unlock", { token: adminToken })).status, 200);
  const again = (await S.login("burst@x.com")).data.mfaToken;
  assert.equal((await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: again, code: await app.next() } })).status, 200, "แอดมินปลดล็อกแล้วใช้ได้");
});

test("รหัสกู้คืน: ล็อกอินแทนรหัสจากแอปได้ · ใช้ได้ครั้งเดียว · สร้างชุดใหม่ต้องใช้รหัสผ่าน + รหัสจากแอป · ชุดเก่าใช้ไม่ได้", async () => {
  const { app, codes } = await enroll(S, await S.newUser("recover@x.com"));
  const ch = (await S.login("recover@x.com")).data.mfaToken;
  const r1 = await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: ch, recoveryCode: codes[0].toUpperCase() } });
  assert.equal(r1.status, 200, JSON.stringify(r1.data));
  assert.equal(r1.data.recoveryUsed, true);
  const token = r1.data.accessToken;

  const ch2 = (await S.login("recover@x.com")).data.mfaToken;
  const reuse = await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: ch2, recoveryCode: codes[0] } });
  assert.deepEqual([reuse.status, reuse.data.error], [400, "invalid_code"], "รหัสกู้คืนใช้ได้ครั้งเดียว");
  assert.equal((await S.call("GET", "/api/auth/mfa", { token })).data.recoveryRemaining, 9);

  // สร้างชุดใหม่: ต้องมีทั้งรหัสผ่านและรหัสจากแอป (รหัสกู้คืนใช้แทนไม่ได้)
  assert.equal((await S.call("POST", "/api/auth/mfa/recovery-codes", { token, headers: AUTH, body: { password: "nope-nope", code: await app.next() } })).status, 401);
  assert.equal((await S.call("POST", "/api/auth/mfa/recovery-codes", { token, headers: AUTH, body: { password: PW, code: codes[1] } })).data.error, "invalid_code");
  const regen = await S.call("POST", "/api/auth/mfa/recovery-codes", { token, headers: AUTH, body: { password: PW, code: await app.next() } });
  assert.equal(regen.status, 200);
  assert.equal(regen.data.recoveryCodes.length, 10);
  assert.ok(!regen.data.recoveryCodes.includes(codes[1]));

  const ch3 = (await S.login("recover@x.com")).data.mfaToken;
  assert.equal((await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: ch3, recoveryCode: codes[1] } })).data.error, "invalid_code", "ชุดเก่าใช้ไม่ได้แล้ว");
  assert.equal((await S.call("POST", "/api/auth/login/mfa", { body: { mfaToken: ch3, recoveryCode: regen.data.recoveryCodes[5] } })).status, 200);

  const actions = (await S.call("GET", "/api/admin/audit?target=recover@x.com", { token: adminToken })).data.items.map((a) => a.action);
  assert.ok(actions.includes("auth.mfa_recovery_used") && actions.includes("auth.mfa_recovery_regenerate"), actions.join(","));
});

test("ปิด 2FA: ต้องใช้รหัสผ่าน + รหัส (จากแอปหรือรหัสกู้คืน) · ปิดแล้วล็อกอินขั้นเดียวเหมือนเดิม", async () => {
  const { app, token } = await enroll(S, await S.newUser("off@x.com"));
  assert.equal((await S.call("POST", "/api/auth/mfa/disable", { token, headers: AUTH, body: { password: "wrong-pass", code: await app.next() } })).status, 401);
  const bad = await S.call("POST", "/api/auth/mfa/disable", { token, headers: AUTH, body: { password: PW, code: "999999" === app.lastCode ? "888888" : "999999" } });
  assert.deepEqual([bad.status, bad.data.error], [400, "invalid_code"]);
  assert.equal((await S.call("GET", "/api/auth/mfa", { token })).data.enabled, true);

  const off = await S.call("POST", "/api/auth/mfa/disable", { token, headers: AUTH, body: { password: PW, code: await app.next() } });
  assert.equal(off.status, 200);
  const l = await S.login("off@x.com");
  assert.ok(l.data.accessToken);
  assert.equal(l.data.mfaRequired, undefined);
  assert.equal((await S.call("POST", "/api/auth/mfa/disable", { token, headers: AUTH, body: { password: PW, code: "123456" } })).data.error, "mfa_not_enabled");
  const actions = (await S.call("GET", "/api/admin/audit?target=off@x.com", { token: adminToken })).data.items.map((a) => a.action);
  assert.ok(actions.includes("auth.mfa_disable"));
});

test("แอดมินล้าง 2FA ให้ผู้ใช้: ต้องมีเหตุผล · ผู้ใช้ถูกออกจากระบบทุกเครื่อง · ล็อกอินได้โดยไม่ต้องใช้รหัส · บันทึก audit", async () => {
  const { token } = await enroll(S, await S.newUser("lost@x.com"));
  assert.equal((await S.call("POST", "/api/admin/users/lost@x.com/mfa-reset", { token: adminToken, body: {} })).data.error, "reason_required");
  assert.equal((await S.call("POST", "/api/admin/users/lost@x.com/mfa-reset", { token, body: { reason: "ทำมือถือหาย" } })).status, 403, "ผู้ใช้ทั่วไปเรียกไม่ได้");
  assert.equal((await S.call("POST", "/api/admin/users/admin/mfa-reset", { token: adminToken, body: { reason: "self" } })).data.error, "cannot_target_self");

  const r = await S.call("POST", "/api/admin/users/lost@x.com/mfa-reset", { token: adminToken, body: { reason: "ทำมือถือหาย ยืนยันตัวตนทางโทรศัพท์แล้ว" } });
  assert.equal(r.status, 200);
  assert.equal((await S.call("GET", "/api/auth/me", { token })).status, 401, "session เดิมถูกตัด");
  const l = await S.login("lost@x.com");
  assert.ok(l.data.accessToken, "ล็อกอินขั้นเดียวได้แล้ว");
  assert.equal((await S.call("GET", "/api/admin/users/lost@x.com", { token: adminToken })).data.mfa.enabled, false);
  assert.equal((await S.call("POST", "/api/admin/users/lost@x.com/mfa-reset", { token: adminToken, body: { reason: "again" } })).data.error, "mfa_not_enabled");
  const audit = (await S.call("GET", "/api/admin/audit?target=lost@x.com&action=user.mfa_reset", { token: adminToken })).data.items;
  assert.equal(audit.length, 1);
  assert.equal(audit[0].actor, "admin");
  assert.match(audit[0].detail.reason, /มือถือหาย/);
});

test("ADMIN_REQUIRE_MFA=on: แอดมินที่ยังไม่เปิด 2FA → 403 mfa_setup_required ทุก API แอดมิน · ตั้งค่า 2FA ได้ · เปิดแล้วใช้ได้", async () => {
  const s = await boot({ ADMIN_REQUIRE_MFA: "on" });
  const t0 = (await s.login("admin", "admin")).data.accessToken;
  for (const [method, path] of [["GET", "/api/admin/overview"], ["GET", "/api/admin/users"], ["POST", "/api/admin/wallet/grant"], ["GET", "/api/market/admin/disputes"]]) {
    const r = await s.call(method, path, { token: t0, body: method === "POST" ? {} : undefined });
    assert.deepEqual([r.status, r.data?.error], [403, "mfa_setup_required"], `${method} ${path}`);
  }
  const st = await s.call("GET", "/api/auth/mfa", { token: t0 });
  assert.deepEqual([st.status, st.data.enabled, st.data.adminRequired], [200, false, true]);

  // ผู้ใช้ทั่วไปยังได้ forbidden ตามเดิม (ไม่บอกว่าต้องตั้ง 2FA)
  const userToken = await s.newUser("plain@x.com");
  assert.equal((await s.call("GET", "/api/admin/overview", { token: userToken })).data.error, "forbidden");

  // เส้นทางผู้ใช้ของตลาดก็ต้องไม่ให้สิทธิ์แอดมิน (เห็นร้านที่ยังไม่อนุมัติ) จนกว่าจะเปิด 2FA
  const pendingShop = (await s.call("POST", "/api/market/shops", { token: userToken, body: { name: "Pending Moon", category: "crystal" } })).data.shop;
  assert.ok(pendingShop?.slug);
  assert.equal((await s.call("GET", `/api/market/shops/${pendingShop.slug}`, { token: t0 })).status, 404, "แอดมินที่ยังไม่มี 2FA เห็นแบบผู้ใช้ทั่วไป");

  const { app, token } = await enroll(s, t0, "admin");
  assert.equal((await s.call("GET", "/api/admin/overview", { token })).status, 200);
  assert.equal((await s.call("GET", `/api/market/shops/${pendingShop.slug}`, { token })).status, 200, "เปิด 2FA แล้วได้สิทธิ์แอดมินคืน");
  // ล็อกอินใหม่ต้องผ่านสองขั้น
  const step1 = await s.login("admin", "admin");
  assert.equal(step1.data.mfaRequired, true);
  const ok = await s.call("POST", "/api/auth/login/mfa", { body: { mfaToken: step1.data.mfaToken, code: await app.next() } });
  assert.equal((await s.call("GET", "/api/admin/users", { token: ok.data.accessToken })).status, 200);
  s.proc.kill();
});
