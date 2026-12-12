// เข้าสู่ระบบด้วย Google / Facebook / LINE — ผ่านผู้ให้บริการจำลองในเครื่อง (test/fake-oauth.js)
// state / PKCE / ลายเซ็น / aud / nonce · ล็อกอิน · สมัครใหม่ (ต้องยอมรับข้อกำหนด) · ผูกด้วยอีเมลที่ยืนยันแล้ว
// อีเมลที่ยังไม่ยืนยันไม่ถูกผูก · กันอีเมลแอดมิน · บัญชีถูกระงับ · 2FA · ผูก/ยกเลิกผูก · ตั้งรหัสผ่าน
import { test, after } from "node:test";
import assert from "node:assert/strict";

process.env.ADMIN_EMAILS = "boss@example.com";
process.env.JWT_SECRET = "o".repeat(40);
process.env.MARKET_RATE_LIMIT = "off";
process.env.FRONTEND_URL = "http://front.test";
const { startFakeProvider, fakeOAuthEnv, CLIENTS } = await import("./fake-oauth.js");
const fake = await startFakeProvider();
Object.assign(process.env, fakeOAuthEnv(fake.base));

const { memoryDb, makeUser } = await import("./helpers.js");
const db = await memoryDb();
const express = (await import("express")).default;
const AUTH = await import("../src/routes/auth.js");
const { createOAuthRouter } = await import("../src/routes/oauth.js");
const R = await import("../src/pg/repo.js");
const { hashPassword } = await import("../src/auth.js");
const M = await import("../src/mfa.js");
const MFA = await import("../src/mfaStore.js");
const { publicSettings, getSettings, invalidateSettings } = await import("../src/settings.js");
const { oauthConfigCheck, enabledProviders } = await import("../src/oauth/providers.js");
const { verifyIdToken } = await import("../src/oauth/idtoken.js");

AUTH.setAuthHooks({ onVerifyToken: async () => ({}), onExistingSignup: async () => {} });
const app = express();
app.use(express.json());
app.use("/api/auth", AUTH.createAuthRouter());
app.use("/api/auth/oauth", createOAuthRouter());
const server = app.listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const BASE = `http://127.0.0.1:${server.address().port}`;
process.env.API_PUBLIC_URL = BASE;
after(async () => {
  server.close();
  await fake.close();
});

const PW = "Selene1234";
const H = { "X-Selene-Auth": "1" };

// ---------- ตัวช่วย ----------
const cookieOf = (res, name) => (res.headers.getSetCookie?.() || []).find((c) => c.startsWith(name + "="))?.split(";")[0] || "";
const fragment = (loc) => Object.fromEntries(new URLSearchParams(String(loc).split("#")[1] || ""));

async function call(method, path, { token, body, cookie, headers = {} } = {}) {
  const h = { "Content-Type": "application/json", ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (cookie) h.Cookie = cookie;
  const res = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => null), rt: cookieOf(res, "selene_rt"), bind: cookieOf(res, "selene_oauth") };
}

// เริ่ม → หน้าผู้ให้บริการ (อนุมัติทันที) → callback · คืนผลจาก fragment + cookie ที่ได้
// hook(stage, ctx) ให้เทสต์แทรกการโจมตีระหว่างทางได้
async function oauth(p, profile, { tamper, startPath, hook, deny, cookie } = {}) {
  fake.next = { profile, tamper, deny };
  const start = await fetch(BASE + (startPath || `/api/auth/oauth/${p}/start?remember=1&lang=en`), { redirect: "manual", headers: cookie ? { Cookie: cookie } : {} });
  assert.equal(start.status, 302);
  const bind = cookieOf(start, "selene_oauth") || cookie || "";
  const authUrl = new URL(start.headers.get("location"));
  const auth = await fetch(authUrl, { redirect: "manual" });
  let cb = auth.headers.get("location");
  const ctx = { bind, cb, authUrl };
  if (hook) await hook("callback", ctx);
  const res = await fetch(ctx.cb, { redirect: "manual", headers: ctx.bind ? { Cookie: ctx.bind } : {} });
  assert.equal(res.status, 302);
  const loc = res.headers.get("location");
  assert.ok(loc.startsWith("http://front.test/#"), loc);
  return { ...fragment(loc), rt: cookieOf(res, "selene_rt"), authUrl, cbUrl: ctx.cb, bind };
}
const refresh = (rt) => call("POST", "/api/auth/refresh", { cookie: rt, headers: H });
const identities = (email) => db.q(`select provider, provider_user_id, email from oauth_identities where email = $1 order by provider`, [email]);

async function passwordUser(email, extra = {}) {
  return R.insert(db, "users", { email, name: "Member", role: "user", verified: true, provider: "email", passHash: await hashPassword(PW), ...extra });
}
async function signUp(p, profile, opts) {
  const r = await oauth(p, profile, opts);
  assert.equal(r.oauth, "consent", JSON.stringify(r));
  const c = await call("POST", "/api/auth/oauth/complete", { cookie: r.bind, body: { ticket: r.ticket, acceptTerms: true, lang: "en" } });
  assert.equal(c.status, 200, JSON.stringify(c.data));
  return c;
}

// ======================================================================
test("ค่าตั้ง: เปิดเฉพาะผู้ให้บริการที่ตั้ง id+secret ครบ · /api/config บอกหน้าเว็บ · production ไม่รับ endpoint ทดสอบ", async () => {
  assert.deepEqual(enabledProviders(), ["google", "facebook", "line"]);
  assert.deepEqual(publicSettings(await getSettings()).oauthProviders, ["google", "facebook", "line"]);
  const saved = process.env.LINE_CHANNEL_SECRET;
  delete process.env.LINE_CHANNEL_SECRET;
  try {
    assert.deepEqual(enabledProviders(), ["google", "facebook"]);
    assert.ok(oauthConfigCheck().warnings.some((w) => /LINE_CHANNEL_SECRET/.test(w)));
    // ปิดอยู่ → start พากลับหน้าเว็บพร้อม error (ไม่ไปหาผู้ให้บริการ)
    const s = await fetch(BASE + "/api/auth/oauth/line/start", { redirect: "manual" });
    assert.equal(fragment(s.headers.get("location")).code, "oauth_unavailable");
  } finally {
    process.env.LINE_CHANNEL_SECRET = saved;
  }
  const n = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const savedApi = process.env.API_PUBLIC_URL;
  delete process.env.API_PUBLIC_URL;
  try {
    const { errors } = oauthConfigCheck();
    assert.ok(errors.some((e) => /OAUTH_GOOGLE_\* endpoint overrides/.test(e)));
    assert.ok(errors.some((e) => /API_PUBLIC_URL/.test(e)));
  } finally {
    process.env.NODE_ENV = n || "";
    if (!n) delete process.env.NODE_ENV;
    process.env.API_PUBLIC_URL = savedApi;
  }
});

test("หน้าผู้ให้บริการได้ PKCE S256 + state + nonce + redirect_uri ของ backend", async () => {
  const r = await oauth("google", { sub: "g-shape", email: "shape@x.com", name: "Shape" });
  const q = r.authUrl.searchParams;
  assert.equal(q.get("response_type"), "code");
  assert.equal(q.get("client_id"), CLIENTS.google.id);
  assert.equal(q.get("redirect_uri"), `${BASE}/api/auth/oauth/google/callback`);
  assert.equal(q.get("code_challenge_method"), "S256");
  assert.match(q.get("code_challenge"), /^[A-Za-z0-9_-]{43}$/);
  assert.ok(q.get("state").length >= 40 && q.get("nonce").length >= 30);
  assert.match(r.bind, /^selene_oauth=/);
  // ฐานข้อมูลเก็บ state แบบ hash เท่านั้น
  assert.equal((await db.q(`select 1 from oauth_flows where state_hash = $1`, [q.get("state")])).length, 0);
});

test("state: ไม่มี cookie ของเบราว์เซอร์ที่เริ่ม / state ปลอม / ใช้ซ้ำ → ปฏิเสธ", async () => {
  // ลิงก์ callback ถูกเปิดในเบราว์เซอร์อื่น (ไม่มี cookie selene_oauth) — login CSRF
  const r1 = await oauth("google", { sub: "g-csrf", email: "csrf@x.com" }, { hook: (s, ctx) => void (ctx.bind = "") });
  assert.deepEqual([r1.oauth, r1.code], ["error", "oauth_state"]);
  // cookie ของอีก flow หนึ่ง
  const r2 = await oauth("google", { sub: "g-csrf", email: "csrf@x.com" }, { hook: (s, ctx) => void (ctx.bind = "selene_oauth=" + "A".repeat(43)) });
  assert.equal(r2.code, "oauth_state");
  // state ที่แก้เอง
  const r3 = await oauth("google", { sub: "g-csrf", email: "csrf@x.com" }, {
    hook: (s, ctx) => {
      const u = new URL(ctx.cb);
      u.searchParams.set("state", "forged-state");
      ctx.cb = u.toString();
    },
  });
  assert.equal(r3.code, "oauth_state");
  // ใช้ callback เดิมซ้ำ (state ใช้ได้ครั้งเดียว)
  const ok = await oauth("google", { sub: "g-replay", email: "replay@x.com" });
  assert.equal(ok.oauth, "consent");
  const again = await fetch(ok.cbUrl, { redirect: "manual", headers: { Cookie: ok.bind } });
  assert.equal(fragment(again.headers.get("location")).code, "oauth_state");
  // callback ของ provider อื่นกับ state นี้
  const r4 = await oauth("google", { sub: "g-x", email: "x@x.com" }, { hook: (s, ctx) => void (ctx.cb = ctx.cb.replace("/google/callback", "/line/callback")) });
  assert.equal(r4.code, "oauth_state");
  assert.equal((await identities("csrf@x.com")).length, 0);
});

test("PKCE: code ที่ถูกฉีดมาจาก flow อื่น (code_verifier ไม่ตรง) → ผู้ให้บริการไม่แลกให้ → ล้มเหลว", async () => {
  const r = await oauth("google", { sub: "g-pkce", email: "pkce@x.com" }, {
    hook: async () => {
      await db.q(`update oauth_flows set code_verifier = $1`, ["x".repeat(64)]);
    },
  });
  assert.deepEqual([r.oauth, r.code], ["error", "oauth_failed"]);
  const denied = await oauth("google", { sub: "g-deny" }, { deny: true });
  assert.equal(denied.code, "oauth_cancelled");
});

test("ID token ปลอม: ลายเซ็นผิด / aud ผิด / nonce ผิด / iss ผิด / หมดอายุ / alg none / alg สลับเป็น HS256 → ปฏิเสธ", async () => {
  const cases = [
    ["google", { badSig: true }],
    ["google", { aud: "someone-elses-client" }],
    ["google", { nonce: "replayed-nonce" }],
    ["google", { iss: "https://evil.example" }],
    ["google", { exp: Math.floor(Date.now() / 1000) - 3600 }],
    ["google", { alg: "none" }],
    ["google", { alg: "HS256" }],
    ["line", { badSig: true }],
    ["line", { aud: "9999" }],
    ["line", { nonce: "nope" }],
  ];
  for (const [p, tamper] of cases) {
    const r = await oauth(p, { sub: `bad-${p}`, email: "bad@x.com", name: "Bad" }, { tamper });
    assert.deepEqual([r.oauth, r.code], ["error", "oauth_bad_token"], `${p} ${JSON.stringify(tamper)}`);
    assert.equal(r.rt, "");
  }
  assert.equal((await db.q(`select 1 from oauth_identities where provider_user_id like 'bad-%'`)).length, 0);
  // ตัวตรวจเองก็ไม่รับ token ที่ไม่มี sub/รูปผิด
  await assert.rejects(verifyIdToken("a.b", { algs: ["RS256"], issuers: [], audience: "x" }), /malformed/);
});

test("สมัครใหม่ด้วย Google (อีเมลยืนยันแล้ว): ต้องยอมรับข้อกำหนด → ได้ token + บันทึกความยินยอม · ครั้งต่อไปล็อกอินด้วย refresh cookie", async () => {
  const r = await oauth("google", { sub: "g-new-1", email: "New.User@Gmail.com", name: "นิว ยูสเซอร์" });
  assert.equal(r.oauth, "consent");
  assert.equal(r.rt, "", "ยังไม่ออก session ก่อนยอมรับข้อกำหนด");
  const no = await call("POST", "/api/auth/oauth/complete", { cookie: r.bind, body: { ticket: r.ticket } });
  assert.deepEqual([no.status, no.data.error], [400, "terms_required"]);
  const c = await call("POST", "/api/auth/oauth/complete", { cookie: r.bind, body: { ticket: r.ticket, acceptTerms: true, marketingOptIn: true, lang: "th" } });
  assert.equal(c.status, 200);
  assert.ok(c.data.accessToken && c.rt);
  assert.deepEqual([c.data.user.email, c.data.user.role, c.data.user.provider, c.data.user.hasPassword, c.data.user.lang], ["new.user@gmail.com", "user", "google", false, "th"]);
  const consents = await db.q(`select kind, granted from consents where email = $1 order by kind`, ["new.user@gmail.com"]);
  assert.deepEqual(consents.map((x) => `${x.kind}:${x.granted}`), ["marketing:true", "privacy:true", "terms:true"]);
  // ตั๋วสมัครใช้ได้ครั้งเดียว
  assert.equal((await call("POST", "/api/auth/oauth/complete", { cookie: r.bind, body: { ticket: r.ticket, acceptTerms: true } })).data.error, "oauth_expired");

  const again = await oauth("google", { sub: "g-new-1", email: "new.user@gmail.com", name: "x" });
  assert.equal(again.oauth, "ok");
  assert.ok(again.rt, "callback ตั้ง refresh cookie");
  const rf = await refresh(again.rt);
  assert.equal(rf.status, 200);
  assert.equal(rf.data.user.email, "new.user@gmail.com");
  const hist = await db.one(`select ok, reason from login_history where email = $1 order by at desc limit 1`, ["new.user@gmail.com"]);
  assert.deepEqual([hist.ok, hist.reason], [true, "oauth_google"]);
});

test("Facebook (Graph /me + appsecret_proof) และ LINE (HS256) สมัคร/ล็อกอินได้ · LINE ไม่มีอีเมล → ใช้อีเมลแทน", async () => {
  const fb = await signUp("facebook", { sub: "fb-1001", email: "fbuser@x.com", name: "FB User" });
  assert.equal(fb.data.user.email, "fbuser@x.com");
  assert.equal((await oauth("facebook", { sub: "fb-1001", email: "fbuser@x.com" })).oauth, "ok");

  const line = await signUp("line", { sub: "U1234567890abcdef", name: "ไลน์" });
  assert.match(line.data.user.email, /^line-[0-9a-f]{16}@users\.oauth\.invalid$/);
  assert.equal(line.data.user.name, "ไลน์");
  const l2 = await oauth("line", { sub: "U1234567890abcdef", name: "ไลน์" });
  assert.equal(l2.oauth, "ok");
  const idrow = await db.one(`select email from oauth_identities where provider = 'line' and provider_user_id = 'U1234567890abcdef'`);
  assert.equal(idrow.email, line.data.user.email);
});

test("อีเมลยืนยันแล้วตรงกับบัญชีเดิม → ผูกกับบัญชีนั้นอัตโนมัติ (ไม่สร้างบัญชีใหม่)", async () => {
  await passwordUser("linkme@x.com");
  const r = await oauth("google", { sub: "g-linkme", email: "LinkMe@x.com", name: "L" });
  assert.equal(r.oauth, "ok");
  assert.equal((await refresh(r.rt)).data.user.email, "linkme@x.com");
  assert.deepEqual((await identities("linkme@x.com")).map((x) => x.provider_user_id), ["g-linkme"]);
  const a = await db.one(`select action, detail from audit where actor = $1 and action = 'auth.oauth_link'`, ["linkme@x.com"]);
  assert.equal(a.detail.via, "verified_email");
  // รหัสผ่านเดิมยังใช้ได้
  assert.equal((await call("POST", "/api/auth/login", { body: { email: "linkme@x.com", password: PW } })).status, 200);
  // LINE ส่งอีเมลมา = ยืนยันแล้ว → ผูกได้เหมือนกัน
  const l = await oauth("line", { sub: "U-linkme", email: "linkme@x.com" });
  assert.equal(l.oauth, "ok");
  assert.deepEqual((await identities("linkme@x.com")).map((x) => x.provider), ["google", "line"]);
});

test("อีเมลที่ผู้ให้บริการยังไม่ยืนยัน → ไม่ผูกกับบัญชีเดิม · ไม่มีบัญชีเดิม → สมัครด้วยอีเมลแทน (ไม่ยึดอีเมลนั้น)", async () => {
  await passwordUser("victim@x.com");
  const r = await oauth("google", { sub: "g-attacker", email: "victim@x.com", emailVerified: false, name: "Mallory" });
  assert.deepEqual([r.oauth, r.code], ["error", "oauth_email_unverified"]);
  assert.equal(r.rt, "");
  assert.equal((await identities("victim@x.com")).length, 0);

  const s = await signUp("google", { sub: "g-unverified-new", email: "unclaimed@x.com", emailVerified: false, name: "Un" });
  assert.notEqual(s.data.user.email, "unclaimed@x.com");
  assert.match(s.data.user.email, /@users\.oauth\.invalid$/);
  assert.equal(await AUTH.findUser("unclaimed@x.com"), null, "อีเมลที่ยังไม่ยืนยันยังว่างให้เจ้าของตัวจริงสมัคร");
});

test("บัญชีที่ยังไม่ยืนยันอีเมล (อาจถูกสมัครดักไว้) → ผูกได้แต่รหัสผ่านของผู้สมัครดักถูกล้าง", async () => {
  await R.insert(db, "users", { email: "squat@x.com", name: "Squatter", role: "user", verified: false, provider: "email", passHash: await hashPassword("Squatter123") });
  const r = await oauth("google", { sub: "g-real-owner", email: "squat@x.com", name: "Owner" });
  assert.equal(r.oauth, "ok");
  const u = await AUTH.findUser("squat@x.com");
  assert.equal(u.passHash, null);
  assert.equal(u.verified, true);
  assert.equal((await call("POST", "/api/auth/login", { body: { email: "squat@x.com", password: "Squatter123" } })).status, 401);
});

test("อีเมลแอดมิน: สมัครด้วยอีเมลใน ADMIN_EMAILS ไม่ได้ · บัญชีแอดมินไม่ถูกผูกอัตโนมัติ · ไม่มีทางได้ role admin", async () => {
  const r = await oauth("google", { sub: "g-boss", email: "boss@example.com", name: "Boss?" });
  assert.deepEqual([r.oauth, r.code], ["error", "oauth_admin_email"]);
  assert.equal(await AUTH.findUser("boss@example.com"), null);

  await passwordUser("root@x.com", { role: "admin" });
  const a = await oauth("google", { sub: "g-root", email: "root@x.com", name: "Root" });
  assert.deepEqual([a.oauth, a.code], ["error", "oauth_link_admin"]);
  assert.equal((await identities("root@x.com")).length, 0);

  // ADMIN_EMAILS ที่สมัครไว้ด้วยรหัสผ่าน (ยังเป็น user) ก็ไม่ผูกอัตโนมัติเช่นกัน
  await passwordUser("boss@example.com");
  const b = await oauth("facebook", { sub: "fb-boss", email: "boss@example.com" });
  assert.equal(b.code, "oauth_link_admin");
  assert.equal((await AUTH.findUser("boss@example.com")).role, "user");
  assert.equal((await db.q(`select 1 from users where role = 'admin' and provider <> 'email'`)).length, 0);
});

test("บัญชีถูกระงับ → ไม่ได้ session", async () => {
  await signUp("google", { sub: "g-susp", email: "susp@x.com", name: "Sus" });
  await db.q(`update users set status = 'suspended', status_reason = 'spam' where email = $1`, ["susp@x.com"]);
  const r = await oauth("google", { sub: "g-susp", email: "susp@x.com" });
  assert.deepEqual([r.oauth, r.code, r.rt], ["error", "account_suspended", ""]);
  // ผูกผ่านอีเมลกับบัญชีที่ถูกระงับก็ไม่ได้
  await passwordUser("susp2@x.com", { status: "suspended" });
  const r2 = await oauth("line", { sub: "U-susp2", email: "susp2@x.com" });
  assert.equal(r2.code, "account_suspended");
});

test("เปิด 2FA ไว้ → ได้ mfaToken (ยังไม่มี session) → /login/mfa ด้วยรหัสจากแอปจึงได้ token", async () => {
  await passwordUser("mfa@x.com");
  const setup = await MFA.startSetup("mfa@x.com");
  const secret = M.base32Decode(setup.secret);
  const step = M.timeStep();
  assert.notEqual(await MFA.useTotp(db, "mfa@x.com", M.hotp(secret, step), { enabled: false }), null);
  await MFA.enableMfa(db, "mfa@x.com");

  const r = await oauth("google", { sub: "g-mfa", email: "mfa@x.com" });
  assert.equal(r.oauth, "mfa");
  assert.equal(r.rt, "", "ห้ามออก session ก่อนผ่าน 2FA");
  assert.ok(r.mfaToken);
  const bad = await call("POST", "/api/auth/login/mfa", { body: { mfaToken: r.mfaToken, code: "000000" } });
  assert.equal(bad.status, 400);
  const ok = await call("POST", "/api/auth/login/mfa", { body: { mfaToken: r.mfaToken, code: M.hotp(secret, step + 1) } });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.ok(ok.data.accessToken && ok.rt);
});

test("ผูกจากหน้าตั้งค่า: ต้องใส่รหัสผ่าน · ตัวตนที่ผูกกับคนอื่นแล้วผูกซ้ำไม่ได้ · ยกเลิกผูกได้ถ้ายังมีทางเข้าอื่น", async () => {
  await passwordUser("settings@x.com");
  const token = (await call("POST", "/api/auth/login", { body: { email: "settings@x.com", password: PW } })).data.accessToken;
  assert.equal((await call("POST", "/api/auth/oauth/line/intent", { token, body: { intent: "link", password: PW } })).status, 403, "ต้องมี header กัน CSRF");
  assert.equal((await call("POST", "/api/auth/oauth/line/intent", { token, headers: H, body: { intent: "link", password: "wrong" } })).status, 401);
  const it = await call("POST", "/api/auth/oauth/line/intent", { token, headers: H, body: { intent: "link", password: PW } });
  assert.equal(it.status, 200);
  assert.match(it.data.path, /^\/api\/auth\/oauth\/line\/start\?ticket=/);
  const linked = await oauth("line", { sub: "U-settings", name: "S" }, { startPath: it.data.path, cookie: it.bind });
  assert.deepEqual([linked.oauth, linked.provider], ["linked", "line"]);
  assert.equal(linked.rt, "", "ผูกบัญชีไม่เปลี่ยน session");
  // ticket ใช้ได้ครั้งเดียว
  const reuse = await fetch(BASE + it.data.path, { redirect: "manual" });
  assert.equal(fragment(reuse.headers.get("location")).code, "oauth_expired");

  const list = await call("GET", "/api/auth/oauth/identities", { token });
  assert.deepEqual(list.data.identities.map((x) => x.provider), ["line"]);
  assert.equal(list.data.hasPassword, true);
  assert.deepEqual(list.data.providers, ["google", "facebook", "line"]);

  // ตัวตน Google ที่เป็นของบัญชีอื่นอยู่แล้ว
  const it2 = await call("POST", "/api/auth/oauth/google/intent", { token, headers: H, body: { intent: "link", password: PW } });
  const taken = await oauth("google", { sub: "g-new-1", email: "new.user@gmail.com" }, { startPath: it2.data.path, cookie: it2.bind });
  assert.equal(taken.code, "oauth_already_linked");

  // มีรหัสผ่าน → ยกเลิกผูกบัญชีสุดท้ายได้
  assert.equal((await call("DELETE", "/api/auth/oauth/identities/line", { token })).status, 403);
  assert.equal((await call("DELETE", "/api/auth/oauth/identities/line", { token, headers: H })).status, 200);
  assert.equal((await call("DELETE", "/api/auth/oauth/identities/line", { token, headers: H })).data.error, "oauth_not_linked");
});

test("บัญชีที่ไม่มีรหัสผ่าน: ยกเลิกผูกวิธีสุดท้ายไม่ได้ · ยืนยันตัวตนซ้ำกับผู้ให้บริการแล้วตั้งรหัสผ่านได้", async () => {
  const s = await signUp("line", { sub: "U-only", email: "lineonly@x.com", name: "Only" });
  const token = s.data.accessToken;
  const last = await call("DELETE", "/api/auth/oauth/identities/line", { token, headers: H });
  assert.deepEqual([last.status, last.data.error], [409, "last_sign_in_method"]);
  assert.equal((await identities("lineonly@x.com")).length, 1);

  // ตั้งรหัสผ่านต้องมีตั๋วยืนยันตัวตนซ้ำ
  assert.equal((await call("POST", "/api/auth/oauth/set-password", { token, headers: H, body: { newPassword: "NewPass123", ticket: "nope" } })).data.error, "reauth_required");
  // ยืนยันซ้ำด้วยบัญชี LINE คนละคน → ไม่ผ่าน
  const it0 = await call("POST", "/api/auth/oauth/line/intent", { token, headers: H, body: { intent: "reauth" } });
  const wrong = await oauth("line", { sub: "U-someone-else" }, { startPath: it0.data.path, cookie: it0.bind });
  assert.equal(wrong.code, "oauth_reauth_mismatch");
  assert.equal(new URL(wrong.authUrl).searchParams.get("max_age"), "0", "ขอให้ผู้ให้บริการถามรหัสใหม่");

  const it = await call("POST", "/api/auth/oauth/line/intent", { token, headers: H, body: { intent: "reauth" } });
  const re = await oauth("line", { sub: "U-only" }, { startPath: it.data.path, cookie: it.bind });
  assert.equal(re.oauth, "reauth");
  const weak = await call("POST", "/api/auth/oauth/set-password", { token, headers: H, body: { newPassword: "short", ticket: re.ticket } });
  assert.equal(weak.data.error, "pw_short");
  const set = await call("POST", "/api/auth/oauth/set-password", { token, headers: H, body: { newPassword: "NewPass123", ticket: re.ticket } });
  assert.equal(set.status, 200, JSON.stringify(set.data));
  assert.equal(set.data.user.hasPassword, true);
  // token เดิมถูกเพิกถอน (session_epoch เพิ่ม) · token ใหม่ใช้ได้
  assert.equal((await call("GET", "/api/auth/me", { token })).status, 401);
  assert.equal((await call("GET", "/api/auth/me", { token: set.data.accessToken })).status, 200);
  assert.equal((await call("POST", "/api/auth/login", { body: { email: "lineonly@x.com", password: "NewPass123" } })).status, 200);
  // มีรหัสผ่านแล้ว → ยกเลิกผูก LINE ได้
  assert.equal((await call("DELETE", "/api/auth/oauth/identities/line", { token: set.data.accessToken, headers: H })).status, 200);
  assert.equal((await call("POST", "/api/auth/oauth/set-password", { token: set.data.accessToken, headers: H, body: { newPassword: "Another123", ticket: "x" } })).data.error, "password_exists");
});

test("ปิดรับสมัคร / ปิดปรับปรุง → สมัครใหม่ผ่านผู้ให้บริการไม่ได้ (ผู้ใช้เดิมยังล็อกอินได้)", async () => {
  await db.q(`insert into settings (key, value, updated_by) values ('signupsOpen', 'false', 'test')`);
  invalidateSettings();
  try {
    const r = await oauth("google", { sub: "g-closed", email: "closed@x.com" });
    assert.equal(r.code, "signups_closed");
    assert.equal((await oauth("facebook", { sub: "fb-1001", email: "fbuser@x.com" })).oauth, "ok");
  } finally {
    await db.q(`delete from settings where key = 'signupsOpen'`);
    invalidateSettings();
  }
});

test("ลบบัญชี (cascade) ลบตัวตนที่ผูกไว้ด้วย", async () => {
  const s = await signUp("google", { sub: "g-gone", email: "gone@x.com", name: "Gone" });
  await db.q(`delete from users where email = $1`, [s.data.user.email]);
  assert.equal((await db.q(`select 1 from oauth_identities where provider_user_id = 'g-gone'`)).length, 0);
  void makeUser;
});

// ======================================================================
test("กัน CSRF: ลิงก์สมัคร/ลิงก์ผูกบัญชีของคนอื่นใช้ในเบราว์เซอร์เราไม่ได้", async () => {
  // 1) ผู้โจมตีล็อกอินผู้ให้บริการจนถึงขั้นยอมรับข้อกำหนด แล้วส่ง ticket ให้เหยื่อกด → เบราว์เซอร์เหยื่อไม่มี cookie ผูก flow
  const r = await oauth("google", { sub: "g-csrf-1", email: "attacker.csrf@gmail.com", email_verified: true });
  assert.equal(r.oauth, "consent");
  const victim = await call("POST", "/api/auth/oauth/complete", { body: { ticket: r.ticket, acceptTerms: true } });
  assert.equal(victim.status, 400);
  assert.equal(victim.data.error, "oauth_expired");
  assert.equal(victim.rt, "", "เหยื่อต้องไม่ได้ session ของบัญชีผู้โจมตี");
  // cookie ของเบราว์เซอร์อื่นก็ไม่ผ่าน
  const r2 = await oauth("google", { sub: "g-csrf-2", email: "attacker.csrf2@gmail.com", email_verified: true });
  const other = await oauth("google", { sub: "g-csrf-3", email: "someone.else@gmail.com", email_verified: true });
  assert.equal((await call("POST", "/api/auth/oauth/complete", { cookie: other.bind === r2.bind ? "selene_oauth=" + "x".repeat(40) : other.bind, body: { ticket: r2.ticket, acceptTerms: true } })).status, 400);

  // 2) ผู้โจมตีขอลิงก์ผูกบัญชีของตัวเอง แล้วส่งให้เหยื่อเปิด → ไม่มี cookie จาก /intent = ไม่เริ่ม flow
  await passwordUser("attacker.link@x.com");
  const token = (await call("POST", "/api/auth/login", { body: { email: "attacker.link@x.com", password: PW } })).data.accessToken;
  const it = await call("POST", "/api/auth/oauth/google/intent", { token, headers: H, body: { intent: "link", password: PW } });
  assert.equal(it.status, 200);
  assert.ok(it.bind, "/intent ต้องตั้ง cookie ผูกเบราว์เซอร์");
  const opened = await fetch(BASE + it.data.path, { redirect: "manual" });
  assert.equal(opened.status, 302);
  assert.equal(fragment(opened.headers.get("location")).code, "oauth_expired");
  assert.deepEqual(await identities("attacker.link@x.com"), []);
});
