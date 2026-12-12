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

// ---------------------------------------------------------------- เข้าสู่ระบบด้วย LINE / Google (ผู้ให้บริการจำลอง — run.mjs)
// run.mjs ตั้งค่า LINE + Google ไว้ · Facebook ไม่ได้ตั้ง → ปุ่ม Facebook ต้องไม่แสดง
const OAUTH = process.env.E2E_OAUTH;
const APP_SAME_SITE = process.env.E2E_APP_SAME_SITE || APP;
const nextProfile = (profile) => fetch(OAUTH + "/__next", { method: "POST", body: JSON.stringify({ profile }) });

test("ปุ่มผู้ให้บริการ: แสดงเฉพาะที่ตั้งค่า (LINE + Google) · Facebook ซ่อน · ปุ่ม LINE สีตามแบรนด์", async () => {
  const cfg = await call("GET", "/api/config");
  assert.deepEqual(cfg.data.oauthProviders, ["google", "line"]);
  const page = await openPage("desktop", { lang: "th" });
  await page.goto(APP, { waitUntil: "networkidle" });
  const box = page.getByTestId("oauth-providers");
  await box.waitFor();
  assert.deepEqual(await box.locator("button[data-provider]").evaluateAll((els) => els.map((e) => e.dataset.provider)), ["line", "google"]);
  assert.equal(await page.locator('[data-provider="facebook"]').count(), 0, "Facebook ไม่ได้ตั้งค่า ต้องไม่แสดง");
  const line = box.locator('[data-provider="line"]');
  assert.match(await line.innerText(), /LINE/);
  assert.equal(await line.evaluate((el) => getComputedStyle(el).backgroundColor), "rgb(6, 199, 85)");
  assert.equal(await line.locator("svg").count(), 1, "โลโก้ LINE");
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("สมัครด้วย LINE → ยอมรับข้อกำหนด → เข้าแอป · ออกแล้วกด LINE อีกครั้ง → เข้าบัญชีเดิมทันที", async () => {
  assert.ok(OAUTH, "run.mjs ต้องส่ง E2E_OAUTH");
  const sub = "U" + Date.now().toString(16);
  const email = uniqueEmail("line");
  const page = await openPage("iphone", { lang: "en" });
  await page.goto(APP_SAME_SITE, { waitUntil: "networkidle" });
  await nextProfile({ sub, name: "Somchai", email });
  await page.locator('[data-provider="line"]').click();
  // กลับมาที่ขั้นยอมรับข้อกำหนด (ยังไม่ได้เข้าแอป)
  await page.locator("#oauthTerms").waitFor({ timeout: 15_000 });
  assert.equal(new URL(page.url()).hash, "", "ตั๋วใน fragment ต้องถูกลบออกจาก URL");
  await page.getByRole("button", { name: /create account/i }).click();
  assert.equal(await page.locator("#oauthTerms").getAttribute("aria-invalid"), "true", "ต้องยอมรับข้อกำหนดก่อน");
  await page.locator("#oauthTerms").check();
  await page.getByRole("button", { name: /create account/i }).click();
  const menu = page.getByRole("button", { name: /account menu/i }).first();
  await menu.waitFor({ timeout: 15_000 });

  // หน้าตั้งค่าแสดง LINE ว่าเชื่อมแล้ว และรหัสผ่านยังไม่ได้ตั้ง
  await menu.click();
  await page.getByRole("menuitem", { name: /settings/i }).click();
  const linked = page.getByTestId("linked-accounts");
  await linked.waitFor();
  assert.match(await linked.locator('[data-provider="line"]').innerText(), /Linked/);
  assert.match(await linked.innerText(), /Not set/);
  await page.keyboard.press("Escape");

  await menu.click();
  await page.getByRole("menuitem", { name: /log out/i }).click();
  await page.locator("#loginEmail").waitFor({ timeout: 10_000 });

  // ครั้งที่สอง: ตัวตนเดิม → callback ตั้ง refresh cookie → หน้าเว็บต่ออายุเองแล้วเข้าแอปเลย
  await nextProfile({ sub, name: "Somchai", email });
  await page.locator('[data-provider="line"]').click();
  await menu.waitFor({ timeout: 15_000 });
  assert.equal(new URL(page.url()).hash, "");
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("ยกเลิกที่หน้าผู้ให้บริการ → กลับมาหน้าล็อกอินพร้อมข้อความ", async () => {
  const page = await openPage("desktop", { lang: "en" });
  await page.goto(APP_SAME_SITE, { waitUntil: "networkidle" });
  await fetch(OAUTH + "/__next", { method: "POST", body: JSON.stringify({ deny: true }) });
  await page.locator('[data-provider="google"]').click();
  await page.getByRole("alert").filter({ hasText: /cancelled/i }).first().waitFor({ timeout: 15_000 });
  assert.ok(await page.locator("#loginEmail").isVisible());
  await page.ctx.close();
});
