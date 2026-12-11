// สมัครผ่านหน้าเว็บ → ยืนยันอีเมลด้วยลิงก์ → ล็อกอิน → ออกจากระบบ · รหัสผิด · สมัครซ้ำไม่เปิดเผยบัญชี
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { APP, PW, openPage, closeBrowser, uniqueEmail, loginUI, call, makeUser } from "../lib.mjs";

after(closeBrowser);

test("สมัคร → ยืนยันอีเมล → ล็อกอิน → ออกจากระบบ (iPhone)", async () => {
  const page = await openPage("iphone", { lang: "en" });
  const email = uniqueEmail("reg");
  await page.goto(APP, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^sign up$|create account|register/i }).first().click();
  await page.locator("#regName").fill("Mali");
  await page.locator("#regEmail").fill(email);
  await page.locator("#regPassword").fill(PW);
  await page.locator("#regConfirm").fill(PW);
  // ยังไม่ติ๊กยอมรับข้อกำหนด → ต้องสมัครไม่ได้
  await page.locator("#regConfirm").press("Enter");
  assert.equal(await page.locator("#regTerms").getAttribute("aria-invalid"), "true", "ต้องฟ้องให้ยอมรับข้อกำหนด");
  await page.locator("#regTerms").check();
  await page.locator("#regConfirm").press("Enter");
  // โหมดพัฒนาแสดงลิงก์ยืนยันในหน้า (production ส่งทางอีเมล)
  const link = page.locator('a[href*="?verify="]');
  await link.waitFor({ timeout: 10_000 });
  const href = await link.getAttribute("href");
  await page.goto(href, { waitUntil: "networkidle" });
  await page.locator("#loginEmail").waitFor();
  await loginUI(page, email);
  const menu = page.getByRole("button", { name: /account menu/i }).first();
  await menu.click();
  await page.getByRole("menuitem", { name: /log out/i }).click();
  await page.locator("#loginEmail").waitFor({ timeout: 10_000 });
  // รีโหลดแล้วต้องยังออกจากระบบอยู่
  await page.reload({ waitUntil: "networkidle" });
  assert.ok(await page.locator("#loginEmail").isVisible());
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("รหัสผ่านผิด: แจ้งข้อความ ไม่หลุดเข้าแอป", async () => {
  const u = await makeUser("Wrong", "wrong");
  const page = await openPage("desktop", { lang: "en" });
  await page.goto(APP, { waitUntil: "networkidle" });
  await page.locator("#loginEmail").fill(u.email);
  await page.locator("#loginPassword").fill("Nope12345678");
  await page.locator("#loginPassword").press("Enter");
  await page.getByRole("alert").filter({ hasText: /incorrect|invalid|wrong/i }).first().waitFor({ timeout: 10_000 });
  assert.ok(await page.locator("#loginEmail").isVisible());
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("สมัครด้วยอีเมลที่มีบัญชีแล้ว: คำตอบเหมือนสมัครใหม่", async () => {
  const u = await makeUser("Exists", "exists");
  const dup = await call("POST", "/api/auth/register", { body: { name: "Xavier", email: u.email, password: "Other123456", acceptTerms: true } });
  assert.equal(dup.status, 200);
  assert.equal(dup.data.verifyToken, undefined);
  assert.equal(dup.data.needVerify, true);
});
