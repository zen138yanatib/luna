// สมัครด้วยอีเมลที่อยู่ใน ADMIN_EMAILS ต้อง "ไม่" ได้สิทธิ์แอดมินจนกว่าจะยืนยันอีเมล
// และการสมัครซ้ำด้วยอีเมลที่มีบัญชีแล้ว (รวมบัญชีแอดมิน) ต้องตอบเหมือนสมัครใหม่ทุกประการ ไม่รั่วข้อมูลใด ๆ
import { test, after } from "node:test";
import assert from "node:assert/strict";

process.env.ADMIN_EMAILS = "boss@example.com,chief@example.com";
process.env.JWT_SECRET = "j".repeat(40);
process.env.MARKET_RATE_LIMIT = "off";
const { memoryDb, makeUser } = await import("./helpers.js");
const db = await memoryDb();
const express = (await import("express")).default;
const AUTH = await import("../src/routes/auth.js");
const R = await import("../src/pg/repo.js");

// มีผู้ใช้อยู่แล้ว 1 คน → กฎ "คนแรกที่สมัครเป็นแอดมิน" (เฉพาะตอนพัฒนา) ไม่เกี่ยว
await makeUser(db, "someone@x.com");

// เก็บ token ยืนยันไว้ฝั่งเทสต์ (เหมือนอีเมลที่ส่งถึงเจ้าของกล่องจดหมาย) — API ตอบแบบ production คือไม่คืน token
const inbox = new Map();
AUTH.setAuthHooks({
  onVerifyToken: async (user, token) => {
    inbox.set(user.email, token);
    return {};
  },
  onExistingSignup: async () => {},
});

const app = express();
app.use(express.json());
app.use("/api/auth", AUTH.createAuthRouter());
const server = app.listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const BASE = `http://127.0.0.1:${server.address().port}`;
after(() => server.close());

async function call(path, body) {
  const res = await fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, text: await res.text(), headers: res.headers };
}
const reg = (email, password = "Selene1234", name = "Member") => call("/api/auth/register", { name, email, password, acceptTerms: true });
const roleOf = async (email) => (await R.get(db, "users", email))?.role;

test("สมัครด้วยอีเมลใน ADMIN_EMAILS → เป็น user จนกว่าจะยืนยันอีเมล · ยืนยันแล้วล็อกอินจึงได้แอดมิน", async () => {
  const r = await reg("Boss@Example.com");
  assert.equal(r.status, 200);
  assert.equal(await roleOf("boss@example.com"), "user", "ห้ามได้แอดมินตอนสมัคร");

  // ยังไม่ยืนยัน: ล็อกอินไม่ได้ และสิทธิ์ไม่เปลี่ยน
  const l1 = await call("/api/auth/login", { email: "boss@example.com", password: "Selene1234" });
  assert.equal(l1.status, 403);
  assert.equal(JSON.parse(l1.text).error, "email_not_verified");
  assert.equal(await roleOf("boss@example.com"), "user");

  // resolveRole เองก็ไม่ยกสิทธิ์ให้บัญชีที่ยังไม่ยืนยัน (กันทางอื่นที่อาจเรียกในอนาคต)
  const u = await AUTH.resolveRole(await R.get(db, "users", "boss@example.com"));
  assert.equal(u.role, "user");
  assert.equal(await roleOf("boss@example.com"), "user");

  // เจ้าของอีเมลตัวจริงยืนยัน → ล็อกอิน → ได้แอดมิน
  assert.equal((await call("/api/auth/verify", { token: inbox.get("boss@example.com") })).status, 200);
  const l2 = await call("/api/auth/login", { email: "boss@example.com", password: "Selene1234" });
  assert.equal(l2.status, 200);
  assert.equal(JSON.parse(l2.text).user.role, "admin");
});

test("สมัครซ้ำด้วยอีเมลที่มีบัญชีแล้ว (รวมบัญชีแอดมิน) → คำตอบเหมือนสมัครใหม่ทุกไบต์ ไม่แตะบัญชีเดิม", async () => {
  const before = await R.get(db, "users", "boss@example.com");
  const dup = await reg("boss@example.com", "Attacker12345", "Mallory");
  const fresh = await reg("newbie@x.com");
  assert.equal(dup.status, fresh.status);
  assert.equal(dup.text, fresh.text, "body ต้องเหมือนกันทุกตัวอักษร");
  assert.equal(dup.headers.get("set-cookie"), fresh.headers.get("set-cookie"));
  assert.ok(!/role|admin|verified|exists/i.test(dup.text));

  const after_ = await R.get(db, "users", "boss@example.com");
  assert.deepEqual(
    { role: after_.role, name: after_.name, passHash: after_.passHash, verified: after_.verified },
    { role: before.role, name: before.name, passHash: before.passHash, verified: before.verified }
  );
  // รหัสของคนสมัครซ้ำใช้ไม่ได้ · ไม่มี token ยืนยันใหม่ส่งให้ใคร (บัญชียืนยันแล้ว)
  assert.equal((await call("/api/auth/login", { email: "boss@example.com", password: "Attacker12345" })).status, 401);
  assert.equal(await roleOf("newbie@x.com"), "user");
});

test("ผู้ไม่หวังดีสมัครอีเมลแอดมินก่อนเจ้าของตัวจริง → ยังเป็นแค่ user ที่ยืนยันไม่ได้", async () => {
  const r = await reg("chief@example.com", "Attacker12345");
  assert.equal(r.status, 200);
  // บัญชีที่สมัครมาไม่มีสิทธิ์แอดมินค้างอยู่ในฐานข้อมูล (ไม่มีจุดไหนเผลอเชื่อ role ของบัญชีนี้ได้)
  assert.equal(await roleOf("chief@example.com"), "user");
  // รหัสถูกแต่ยังไม่ยืนยัน → ล็อกอินไม่ได้ และไม่ถูกยกสิทธิ์
  const l = await call("/api/auth/login", { email: "chief@example.com", password: "Attacker12345" });
  assert.equal(l.status, 403);
  assert.equal(await roleOf("chief@example.com"), "user");
  const admins = (await db.q(`select email from users where role = 'admin' and verified = false`)).length;
  assert.equal(admins, 0, "ไม่มีแอดมินที่ยังไม่ยืนยันอีเมล");
});
