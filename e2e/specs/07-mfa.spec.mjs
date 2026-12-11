// 2FA ในเบราว์เซอร์จริง: เปิดใช้ (ผ่าน API) → ล็อกอินต้องผ่านขั้นที่สอง · รหัสผิดไม่หลุดเข้าแอป · รหัสกู้คืนใช้ได้ครั้งเดียว
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { APP, PW, openPage, closeBrowser, makeUser, call } from "../lib.mjs";

// TOTP (RFC 6238) ฝั่งเทสต์ — คำนวณเองจาก secret base32 เหมือนแอป authenticator
function base32Decode(s) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of s.replace(/=+$/, "").toUpperCase()) bits += A.indexOf(c).toString(2).padStart(5, "0");
  const out = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}
function totp(secret, step = Math.floor(Date.now() / 30000)) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", base32Decode(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}

let user, secret, recovery;
before(async () => {
  user = await makeUser("Two Step", "mfa");
  const s = await call("POST", "/api/auth/mfa/setup", { token: user.token, body: { password: PW } });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  secret = s.data.secret;
  // ใช้ช่วงเวลาก่อนหน้า (ยังอยู่ในหน้าต่าง ±1) เพื่อไม่ชนกับรหัสที่จะใช้ล็อกอินในหน้าเว็บ (กันใช้ซ้ำ)
  const en = await call("POST", "/api/auth/mfa/enable", { token: user.token, body: { code: totp(secret, Math.floor(Date.now() / 30000) - 1) } });
  assert.equal(en.status, 200, JSON.stringify(en.data));
  recovery = en.data.recoveryCodes;
  assert.equal(recovery.length, 10);
});
after(closeBrowser);

async function passwordStep(page) {
  await page.goto(APP, { waitUntil: "networkidle" });
  await page.locator("#loginEmail").fill(user.email);
  await page.locator("#loginPassword").fill(PW);
  await page.locator("#loginPassword").press("Enter");
  await page.locator("#mfaCode").waitFor({ timeout: 10_000 });
}

test("ล็อกอิน: รหัสผ่านถูกแล้วยังต้องใส่รหัสจากแอป · รหัสผิดไม่เข้า · รหัสถูกเข้าได้ (iPhone)", async () => {
  const page = await openPage("iphone", { lang: "en" });
  await passwordStep(page);
  assert.equal(await page.locator("#mfaCode").getAttribute("autocomplete"), "one-time-code");
  assert.equal(await page.locator("#mfaCode").getAttribute("inputmode"), "numeric");
  // ยังไม่ได้ token: เรียก API ที่ต้องล็อกอินไม่ได้
  await page.locator("#mfaCode").fill("000000");
  await page.getByRole("alert").first().waitFor({ timeout: 10_000 });
  assert.equal(await page.getByRole("button", { name: /account menu/i }).count(), 0);
  // รอขึ้นช่วงเวลาใหม่ถ้าใกล้หมด (กันรหัสหมดอายุระหว่างพิมพ์)
  if (Date.now() % 30000 > 25000) await page.waitForTimeout(30000 - (Date.now() % 30000) + 200);
  await page.locator("#mfaCode").fill("");
  await page.locator("#mfaCode").fill(totp(secret));
  await page.getByRole("button", { name: /account menu/i }).first().waitFor({ timeout: 10_000 });
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("รหัสกู้คืน: ใช้แทนรหัสจากแอปได้ และใช้ซ้ำไม่ได้", async () => {
  const code = recovery[0];
  for (const expectOk of [true, false]) {
    const page = await openPage("desktop", { lang: "en" });
    await passwordStep(page);
    await page.getByRole("button", { name: /recovery code/i }).click();
    await page.locator("#mfaRecovery").fill(code);
    await page.locator("#mfaRecovery").press("Enter");
    if (expectOk) await page.getByRole("button", { name: /account menu/i }).first().waitFor({ timeout: 10_000 });
    else {
      await page.getByRole("alert").first().waitFor({ timeout: 10_000 });
      assert.equal(await page.getByRole("button", { name: /account menu/i }).count(), 0, "รหัสกู้คืนที่ใช้แล้วต้องใช้ไม่ได้");
    }
    await page.ctx.close();
  }
});

test("API: ล็อกอินด้วยรหัสผ่านอย่างเดียวไม่ได้ token", async () => {
  const l = await call("POST", "/api/auth/login", { body: { email: user.email, password: PW } });
  assert.equal(l.status, 200);
  assert.equal(l.data.mfaRequired, true);
  assert.equal(l.data.accessToken, undefined);
});
