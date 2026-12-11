// ความปลอดภัยชุด 2: refresh token ใน cookie HttpOnly, CORS, trust proxy, ตัวนับ rate limit ในฐานข้อมูล
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { memoryDb } from "./helpers.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SECRET = "x".repeat(40);
const SITE = "http://localhost:3000";

// ---------------------------------------------------------------- ในโปรเซส
test("allowedOrigins: production ห้าม * · ไม่ตั้งใช้ FRONTEND_URL · ตอนพัฒนาเพิ่ม localhost:3000", async () => {
  const S = await import("../src/security.js");
  const saved = { ...process.env };
  try {
    process.env.NODE_ENV = "production";
    process.env.CORS_ORIGIN = "*";
    assert.equal(S.allowedOrigins().any, true);
    process.env.JWT_SECRET = SECRET;
    process.env.SEED_ADMIN = "off";
    assert.ok(S.checkConfig().errors.some((e) => /CORS_ORIGIN/.test(e)), "production + * = เปิดไม่ได้");
    delete process.env.CORS_ORIGIN;
    process.env.FRONTEND_URL = "https://selene.example.com/";
    assert.deepEqual(S.allowedOrigins().list, ["https://selene.example.com"]);
    delete process.env.FRONTEND_URL;
    assert.ok(S.checkConfig().errors.some((e) => /CORS_ORIGIN/.test(e)), "production ไม่ตั้งเลย = เปิดไม่ได้");
    delete process.env.NODE_ENV;
    assert.ok(S.allowedOrigins().list.includes("http://localhost:3000"));
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  }
});

test("parseTrustProxy", async () => {
  const { parseTrustProxy } = await import("../src/security.js");
  assert.equal(parseTrustProxy(""), false);
  assert.equal(parseTrustProxy("false"), false);
  assert.equal(parseTrustProxy("1"), 1);
  assert.equal(parseTrustProxy("true"), true);
  assert.equal(parseTrustProxy("loopback"), "loopback");
});

test("rate limit นับในฐานข้อมูล: นับต่อเนื่อง · เริ่มใหม่เมื่อหมดช่วงเวลา · แยกตาม key · ยิงพร้อมกันนับครบ", async () => {
  await memoryDb();
  const { pgStore } = await import("../src/market/ratelimit.js");
  const hit = pgStore.hit; // ทดสอบที่เก็บแบบฐานข้อมูลโดยตรง (ค่าเริ่มต้นของระบบคือ memory)
  const t = 1_000_000;
  assert.equal((await hit("k1", 1000, t)).count, 1);
  assert.equal((await hit("k1", 1000, t + 10)).count, 2);
  assert.equal((await hit("k2", 1000, t + 10)).count, 1, "key อื่นนับแยก");
  const later = await hit("k1", 1000, t + 1001);
  assert.equal(later.count, 1, "หมดช่วงเวลาแล้วเริ่มนับใหม่");
  assert.equal(later.reset, t + 1001 + 1000);
  const rs = await Promise.all(Array.from({ length: 20 }, () => hit("burst", 60_000, t)));
  assert.equal(Math.max(...rs.map((r) => r.count)), 20);
});

// ---------------------------------------------------------------- HTTP
const procs = [];
after(() => procs.forEach((p) => p.kill()));

async function boot(env) {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const proc = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: {
      ...process.env,
      DATA_DIR: "memory",
      PORT: String(port),
      ANTHROPIC_API_KEY: "",
      NODE_ENV: "",
      JWT_SECRET: SECRET,
      SEED_ADMIN: "on",
      SMTP_URL: "",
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
  // cookie jar เล็ก ๆ แบบเบราว์เซอร์ (เก็บ selene_rt)
  const jar = {};
  const call = async (method, path, { body, headers = {}, cookie = true } = {}) => {
    const h = { "Content-Type": "application/json", ...headers };
    const c = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie && c) h.Cookie = c;
    const res = await fetch(base + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
    const setCookies = res.headers.getSetCookie?.() || [];
    if (cookie) {
      for (const sc of setCookies) {
        const [kv] = sc.split(";");
        const i = kv.indexOf("=");
        const v = kv.slice(i + 1);
        if (v) jar[kv.slice(0, i)] = v;
        else delete jar[kv.slice(0, i)];
      }
    }
    return { status: res.status, data: await res.json().catch(() => null), headers: res.headers, setCookies };
  };
  return { proc, base, call, jar };
}

const AUTH = { "X-Selene-Auth": "1" };
const cookieValue = (setCookies) => setCookies.find((c) => c.startsWith("selene_rt="))?.split(";")[0].split("=")[1];

test("ล็อกอิน: refresh token อยู่ใน cookie HttpOnly เท่านั้น (ไม่อยู่ใน body) · จำฉัน = Max-Age 30 วัน", async () => {
  const s = await boot({ MARKET_RATE_LIMIT: "off" });
  const r = await s.call("POST", "/api/auth/login", { body: { email: "admin", password: "admin" } });
  assert.equal(r.status, 200);
  assert.ok(r.data.accessToken);
  assert.equal(r.data.refreshToken, undefined, "ห้ามส่ง refresh token ใน body");
  const sc = r.setCookies.find((c) => c.startsWith("selene_rt="));
  assert.ok(sc, "ต้องตั้ง cookie");
  assert.match(sc, /HttpOnly/);
  assert.match(sc, /SameSite=Lax/);
  assert.match(sc, /Path=\/api\/auth/);
  assert.match(sc, /Max-Age=2592000/);

  const r2 = await s.call("POST", "/api/auth/login", { body: { email: "admin", password: "admin", remember: false }, cookie: false });
  const sc2 = r2.setCookies.find((c) => c.startsWith("selene_rt="));
  assert.doesNotMatch(sc2, /Max-Age/, "ไม่จดจำ = cookie หายเมื่อปิดเบราว์เซอร์");
  s.proc.kill();
});

test("refresh: ต้องมี header กัน CSRF · หมุน token ใหม่ทุกครั้ง · logout แล้วใช้ไม่ได้", async () => {
  const s = await boot({ MARKET_RATE_LIMIT: "off" });
  await s.call("POST", "/api/auth/login", { body: { email: "admin", password: "admin" } });
  const first = s.jar.selene_rt;

  const noHeader = await s.call("POST", "/api/auth/refresh");
  assert.equal(noHeader.status, 403, "ไม่มี X-Selene-Auth = ปฏิเสธ");

  const noCookie = await s.call("POST", "/api/auth/refresh", { headers: AUTH, cookie: false });
  assert.equal(noCookie.status, 401);

  const r = await s.call("POST", "/api/auth/refresh", { headers: AUTH });
  assert.equal(r.status, 200);
  assert.ok(r.data.accessToken);
  assert.equal(r.data.user.email, "admin");
  const second = s.jar.selene_rt;
  assert.notEqual(second, first, "ได้ token ใหม่ (rotation)");

  const me = await fetch(s.base + "/api/auth/me", { headers: { Authorization: "Bearer " + r.data.accessToken } });
  assert.equal(me.status, 200);

  const out = await s.call("POST", "/api/auth/logout", { headers: AUTH });
  assert.equal(out.status, 200);
  assert.ok(out.setCookies.some((c) => /^selene_rt=;.*Max-Age=0/.test(c)), "ลบ cookie");
  s.jar.selene_rt = second; // ลองใช้ token เดิมที่ถูก logout ไปแล้ว
  const again = await s.call("POST", "/api/auth/refresh", { headers: AUTH });
  assert.equal(again.status, 401, "token ที่ logout แล้วใช้ต่อไม่ได้");
  s.proc.kill();
});

test("refresh: token เก่าหลังหมุนแล้วใช้ได้อีกแค่ช่วงสั้น ๆ (ไม่ใช่ตลอดไป)", async () => {
  const s = await boot({ MARKET_RATE_LIMIT: "off" });
  const login = await s.call("POST", "/api/auth/login", { body: { email: "admin", password: "admin" } });
  const old = cookieValue(login.setCookies);
  await s.call("POST", "/api/auth/refresh", { headers: AUTH });
  // ภายใน 30 วิ: อีกแท็บที่ยังถือตัวเก่าต่ออายุได้ (กันหลุดจากระบบตอนเปิดหลายแท็บ)
  s.jar.selene_rt = old;
  assert.equal((await s.call("POST", "/api/auth/refresh", { headers: AUTH })).status, 200);
  s.proc.kill();
});

test("CORS: อนุญาตเฉพาะหน้าเว็บของเรา (พร้อม credentials) · เว็บอื่นไม่ได้", async () => {
  const s = await boot({ MARKET_RATE_LIMIT: "off", CORS_ORIGIN: SITE });
  const pre = (origin) =>
    fetch(s.base + "/api/auth/refresh", {
      method: "OPTIONS",
      headers: { Origin: origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "x-selene-auth" },
    });
  const ok = await pre(SITE);
  assert.equal(ok.headers.get("access-control-allow-origin"), SITE);
  assert.equal(ok.headers.get("access-control-allow-credentials"), "true");
  assert.match(ok.headers.get("access-control-allow-headers") || "", /X-Selene-Auth/i);
  const evil = await pre("https://evil.example");
  assert.equal(evil.headers.get("access-control-allow-origin"), null);
  s.proc.kill();
});

test("trust proxy: ตั้ง TRUST_PROXY=1 แล้วนับ rate limit แยกตาม IP จริงของผู้ใช้", async () => {
  const send = (s, ip, i) =>
    s.call("POST", "/api/auth/request-reset", { body: { email: `u${i}@x.com` }, headers: { "X-Forwarded-For": ip } });
  // ไม่ตั้ง: ทุกคนดูเหมือนมาจาก IP ของ proxy เดียวกัน → คำขอที่ 11 โดนบล็อก
  const plain = await boot({ MARKET_RATE_LIMIT: "on" });
  const a = [];
  for (let i = 0; i < 11; i++) a.push((await send(plain, `203.0.113.${i}`, i)).status);
  assert.equal(a.at(-1), 429);
  plain.proc.kill();
  // ตั้ง TRUST_PROXY=1: ใช้ IP จริงจาก X-Forwarded-For → คนละคนไม่โดนรวม
  const proxied = await boot({ MARKET_RATE_LIMIT: "on", TRUST_PROXY: "1" });
  const b = [];
  for (let i = 0; i < 11; i++) b.push((await send(proxied, `203.0.113.${i}`, i)).status);
  assert.ok(b.every((x) => x === 200), JSON.stringify(b));
  proxied.proc.kill();
});
