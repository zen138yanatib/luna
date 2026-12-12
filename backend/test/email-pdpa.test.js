// Lab 13: อีเมลจริง + PDPA (ความยินยอม, ขอข้อมูล, ลบบัญชี)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// ---------------------------------------------------------------- เทมเพลต / mailer (ในโปรเซส)
test("เทมเพลต: ข้อความจากผู้ใช้ถูก escape (กัน HTML injection ในอีเมล)", async () => {
  const { render } = await import("../src/mail/templates.js");
  const m = render("newOrderSeller", { lang: "th", shopName: "<b>ร้าน</b>", orderShort: "ABC", total: 10, items: [{ title: '<img src=x onerror=alert(1)>', qty: 1 }] });
  assert.ok(!m.html.includes("<img src=x"));
  assert.ok(m.html.includes("&lt;img src=x"));
  assert.ok(!m.html.includes("<b>ร้าน</b>"));
  const v = render("verify", { lang: "en", name: "Nok", token: "abc123" });
  assert.match(v.html, /\?verify=abc123/);
  assert.equal(v.subject, "Confirm your email for Selene");
});

test("mailer: โหมด json เก็บอีเมลที่ส่ง + ส่งไม่สำเร็จไม่ throw", async () => {
  process.env.MAIL_TRANSPORT = "json";
  const { sendMail, sentMail, mailMode } = await import("../src/mail/mailer.js");
  assert.equal(mailMode(), "json");
  assert.equal(await sendMail({ to: "a@x.com", subject: "s", text: "t", html: "<p>h</p>" }), true);
  assert.equal(sentMail.at(-1).to, "a@x.com");
  delete process.env.MAIL_TRANSPORT;
});

// ---------------------------------------------------------------- HTTP
async function boot(extraEnv) {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const proc = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: { ...process.env, DATA_DIR: "memory", PORT: String(port), JWT_SECRET: "pdpa", SEED_ADMIN: "on", MARKET_RATE_LIMIT: "off", ANTHROPIC_API_KEY: "", ...extraEnv },
    stdio: ["ignore", "ignore", "inherit"],
  });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 600; i++) {
    try {
      if ((await fetch(base + "/api/health")).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const call = async (method, path, { token, body } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json().catch(() => null), headers: res.headers };
  };
  return { proc, call };
}

let demo, smtp;
before(async () => {
  [demo, smtp] = await Promise.all([boot({ SMTP_URL: "" }), boot({ SMTP_URL: "smtp://127.0.0.1:1" })]); // พอร์ต 1 = ส่งไม่ได้ (ทดสอบว่าไม่รั่ว token)
});
after(() => {
  demo?.proc.kill();
  smtp?.proc.kill();
});

const pw = "Selene1234";
let T;

test("สมัคร: ต้องยอมรับข้อกำหนด/นโยบายก่อน · บันทึกความยินยอมพร้อมเวอร์ชัน", async () => {
  const no = await demo.call("POST", "/api/auth/register", { body: { name: "Nok", email: "nok@x.com", password: pw } });
  assert.deepEqual([no.status, no.data.error], [400, "terms_required"]);
  const r = await demo.call("POST", "/api/auth/register", { body: { name: "Nok", email: "nok@x.com", password: pw, acceptTerms: true, lang: "en" } });
  assert.equal(r.status, 200);
  assert.ok(r.data.verifyToken, "โหมดสาธิตยังคืน token ให้หน้าเว็บแสดงลิงก์");
  await demo.call("POST", "/api/auth/verify", { body: { token: r.data.verifyToken } });
  T = (await demo.call("POST", "/api/auth/login", { body: { email: "nok@x.com", password: pw } })).data.accessToken;
  const legal = await demo.call("GET", "/api/legal");
  const ex = await demo.call("GET", "/api/me/export", { token: T });
  assert.deepEqual(ex.data.consents.map((c) => [c.kind, c.granted, c.version]), [
    ["terms", true, legal.data.termsVersion],
    ["privacy", true, legal.data.privacyVersion],
    ["marketing", false, legal.data.privacyVersion],
  ]);
  assert.equal(ex.data.account.lang, "en");
  assert.match(ex.headers.get("content-disposition"), /selene-my-data-/);
});

test("ตั้ง SMTP แล้ว: token ยืนยัน/รีเซ็ต ต้องไม่อยู่ในคำตอบ API (ไปทางอีเมลเท่านั้น)", async () => {
  const r = await smtp.call("POST", "/api/auth/register", { body: { name: "Dao", email: "dao@x.com", password: pw, acceptTerms: true } });
  assert.equal(r.status, 200);
  assert.equal(r.data.verifyToken, undefined);
  const rs = await smtp.call("POST", "/api/auth/resend-verify", { body: { email: "dao@x.com" } });
  assert.equal(rs.data.verifyToken, undefined);
  const rr = await smtp.call("POST", "/api/auth/request-reset", { body: { email: "admin" } });
  assert.deepEqual(rr.data, { ok: true });
});

test("เปลี่ยนความยินยอมการตลาด → บันทึกประวัติทุกครั้ง", async () => {
  const on = await demo.call("PUT", "/api/me/preferences", { token: T, body: { marketingOptIn: true, lang: "th" } });
  assert.deepEqual([on.data.user.marketingOptIn, on.data.user.lang], [true, "th"]);
  await demo.call("PUT", "/api/me/preferences", { token: T, body: { marketingOptIn: false } });
  const ex = await demo.call("GET", "/api/me/export", { token: T });
  assert.deepEqual(ex.data.consents.filter((c) => c.kind === "marketing").map((c) => c.granted), [false, true, false]);
});

test("ลบบัญชี: ต้องยืนยันรหัสผ่าน + พิมพ์ DELETE · มียอดเงินต้องยอมสละก่อน · ลบแล้วล็อกอินไม่ได้", async () => {
  const admin = (await demo.call("POST", "/api/auth/login", { body: { email: "admin", password: "admin" } })).data.accessToken;
  await demo.call("POST", "/api/admin/wallet/grant", { token: admin, body: { email: "nok@x.com", tokens: 50, note: "ทดสอบระบบ" } });
  await demo.call("POST", "/api/market/addresses", { token: T, body: { name: "นก", phone: "0812345678", address: "99 ถนนทดสอบ กรุงเทพฯ", postcode: "10110" } });

  assert.equal((await demo.call("POST", "/api/me/delete", { token: T, body: { password: pw } })).data.error, "confirm_required");
  assert.equal((await demo.call("POST", "/api/me/delete", { token: T, body: { password: "wrong", confirm: "DELETE" } })).status, 401);
  const blocked = await demo.call("POST", "/api/me/delete", { token: T, body: { password: pw, confirm: "DELETE" } });
  assert.deepEqual([blocked.status, blocked.data.blockers, blocked.data.walletBalance], [409, ["wallet_balance"], 50]);

  const ok = await demo.call("POST", "/api/me/delete", { token: T, body: { password: pw, confirm: "DELETE", forfeitBalance: true } });
  assert.deepEqual(ok.data, { ok: true });
  assert.equal((await demo.call("POST", "/api/auth/login", { body: { email: "nok@x.com", password: pw } })).status, 401);
  assert.equal((await demo.call("GET", "/api/me/export", { token: T })).status, 401); // token เดิมใช้ไม่ได้

  // ประวัติการเงินยังอยู่ (ภายใต้นามแฝง) และยอดทั้งระบบยังตรง
  const users = (await demo.call("GET", "/api/admin/users", { token: admin })).data.users;
  assert.ok(!users.some((u) => u.email === "nok@x.com"));
  const ghost = users.find((u) => /@deleted\.invalid$/.test(u.email));
  assert.equal(ghost.name, "ผู้ใช้ที่ลบบัญชีแล้ว");
  assert.equal(ghost.granted, 50);
  assert.equal((await demo.call("GET", "/api/admin/wallet-check", { token: admin })).data.ok, true);

  // อีเมลเดิมสมัครใหม่ได้
  const again = await demo.call("POST", "/api/auth/register", { body: { name: "Nok2", email: "nok@x.com", password: pw, acceptTerms: true } });
  assert.equal(again.status, 200);
});

test("แอดมินคนสุดท้ายลบบัญชีตัวเองไม่ได้", async () => {
  const admin = (await demo.call("POST", "/api/auth/login", { body: { email: "admin", password: "admin" } })).data.accessToken;
  const r = await demo.call("POST", "/api/me/delete", { token: admin, body: { password: "admin", confirm: "DELETE" } });
  assert.ok(r.data.blockers.includes("last_admin"));
});
