// หมวดวันเกิด / เบอร์โทร / บทสวด: ใช้งานจริงตั้งแต่กรอกจนเห็นผล
// วันเกิด: เลือกวันด้วยคีย์บอร์ดในปฏิทิน (+ ตัวเลือกปี/เดือน) · เบอร์โทร: เบอร์ผิด/ถูก · บทสวด: ค้นหา กาง/พับ คัดลอก
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { APP, openPage, closeBrowser, loginUI, makeUser, adminToken, call, gotoSection, axe } from "../lib.mjs";

// axe (serious/critical) บนหน้าผลลัพธ์ — 06-a11y ตรวจแค่หน้าว่าง
async function noAxe(page, where) {
  await page.mouse.wheel(0, 8000);
  await page.waitForTimeout(700);
  const v = await axe(page, { include: "main" });
  assert.deepEqual(v.map((x) => `${x.id}: ${x.nodes.map((n) => n.target + " " + n.summary).join(" | ")}`), [], where);
}

let user;
before(async () => {
  user = await makeUser("Flow", "flow");
  // ถ้าระบบคิดโทเคนเปิดอยู่ การดูดวงต้องมีโทเคน — เติมให้ก่อน
  const admin = await adminToken();
  await call("POST", "/api/admin/wallet/grant", { token: admin, body: { email: user.email, tokens: 100, note: "e2e" } });
});
after(closeBrowser);

test("วันเกิด: เลือกวันด้วยคีย์บอร์ด → ดูผล (iPhone)", async () => {
  const page = await openPage("iphone", { lang: "en" });
  await loginUI(page, user.email);
  await gotoSection(page, "birthday");

  const trigger = page.locator("main button[aria-haspopup=dialog]").first();
  // ยังไม่เลือกวัน → แจ้งเตือน
  await page.locator("main button[type=submit]").click();
  await page.locator("#birth-need").waitFor();

  await trigger.click();
  const dialog = page.getByRole("dialog", { name: /choose your date of birth/i });
  await dialog.waitFor();
  // เปิดมา = มกราคม 2000 โฟกัสวันที่ 1 → ขวา 2 ครั้ง ลง 1 ครั้ง = วันที่ 10
  await page.waitForFunction(() => document.activeElement?.dataset?.day === "1");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  assert.equal(await page.evaluate(() => document.activeElement?.dataset?.day), "10");
  // PageDown → กุมภาพันธ์ แล้ว PageUp กลับ
  await page.keyboard.press("PageDown");
  assert.match(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), /February 2000/);
  await page.keyboard.press("PageUp");
  await page.keyboard.press("Enter");
  await dialog.waitFor({ state: "detached" });
  assert.match(await trigger.textContent(), /10 January 2000/);
  // ปิดแล้วโฟกัสกลับที่ปุ่ม (คืนโฟกัสในเฟรมถัดไป — รอ)
  await page.waitForFunction(() => document.activeElement?.getAttribute("aria-haspopup") === "dialog", null, { timeout: 3000 });

  // ตัวเลือกปี → เดือน แล้ว Esc กลับไปหน้าวัน และ Esc อีกครั้งปิด
  await trigger.click();
  await dialog.locator("button[aria-expanded]").click();
  await dialog.locator("[data-year='1995']").click();
  await dialog.locator("[data-month='2']").click();
  await page.waitForFunction(() => document.activeElement?.dataset?.day);
  assert.match(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), /March 1995/);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.match(await trigger.textContent(), /10 January 2000/, "Esc ต้องไม่เปลี่ยนวันที่เลือก");

  await page.getByRole("button", { name: /^male$/i }).click();
  await page.locator("main button[type=submit]").click();
  await page.getByRole("heading", { name: /your three-digit code/i }).waitFor();
  // 10 ม.ค. 2000: หลักปี 5 · ม.ค. 3 · จันทร์ 2 → 532 (lib/birthday.js computeCode)
  assert.equal(await page.locator("main [role=img][aria-label='532']").count(), 1);
  await page.getByRole("heading", { name: /which days suit you/i }).waitFor();
  await page.getByRole("heading", { name: /the eight animals/i }).waitFor();
  await noAxe(page, "birthday");
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("เบอร์โทร: เบอร์ผิดขึ้นเตือน · เบอร์ถูกจัดรูปแบบตอนพิมพ์และได้คะแนน (iPhone)", async () => {
  const page = await openPage("iphone", { lang: "en", theme: "dark" });
  await loginUI(page, user.email);
  await gotoSection(page, "phone");

  const input = page.locator("#phone-input");
  assert.equal(await input.getAttribute("inputmode"), "tel");
  await input.fill("12345");
  await page.locator("main button[type=submit]").click();
  await page.locator("#phone-invalid").waitFor();
  assert.equal(await input.getAttribute("aria-invalid"), "true");
  assert.equal(await page.locator("#phone-score-title").count(), 0);

  await page.getByRole("button", { name: /^clear$/i }).click();
  assert.equal(await input.inputValue(), "");
  await input.pressSequentially("0812345678");
  assert.equal(await input.inputValue(), "081-234-5678");
  assert.equal(await page.locator("#phone-invalid").count(), 0, "พิมพ์ใหม่แล้วคำเตือนต้องหาย");
  await page.locator("main button[type=submit]").click();
  await page.locator("#phone-score-title").waitFor();
  assert.equal((await page.locator("#phone-score-title").textContent()).trim(), "081-234-5678");
  const gauge = page.getByRole("img", { name: /number score: \d+ out of 100/i });
  await gauge.waitFor();
  // 8 คู่ (81 12 23 34 45 56 67 78) แต่ละคู่มีป้ายระดับ
  assert.equal(await page.locator("#phone-pairs").locator("xpath=ancestor::section[1]").locator("li").count(), 8);

  // +66 ใช้ได้เหมือนกัน
  await input.fill("");
  await input.pressSequentially("+66812345678");
  assert.equal(await input.inputValue(), "+66 81-234-5678");
  await page.locator("main button[type=submit]").click();
  await page.waitForTimeout(400);
  assert.equal(await page.locator("#phone-invalid").count(), 0);
  await noAxe(page, "phone");
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("บทสวด: ค้นหา · กางอ่าน · คัดลอก · พับ (desktop)", async () => {
  const page = await openPage("desktop", { lang: "en" });
  await page.ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(APP).origin });
  await loginUI(page, user.email);
  await gotoSection(page, "prayer");

  // ชิปหมวดมีไอคอน + จำนวน
  const wealth = page.getByRole("button", { name: /wealth & fortune/i }).first();
  await wealth.click();
  assert.equal(await wealth.getAttribute("aria-pressed"), "true");
  await page.getByRole("button", { name: /^all/i }).first().click();

  // ค้นหาไม่เจอ → กรอบว่าง แล้วล้าง
  const search = page.getByRole("searchbox", { name: /search chants/i });
  await search.fill("zzzz");
  await page.getByText(/no chants match/i).waitFor();
  await page.getByRole("button", { name: /clear search/i }).first().click();
  await search.fill("prolong");

  const head = page.getByRole("button", { name: /chant for prolonging life/i });
  assert.equal(await head.getAttribute("aria-expanded"), "false");
  const body = page.locator("#" + (await head.getAttribute("aria-controls")));
  assert.equal(await body.evaluate((el) => getComputedStyle(el).visibility), "hidden");
  await head.click();
  assert.equal(await head.getAttribute("aria-expanded"), "true");
  await page.waitForTimeout(450);
  assert.equal(await body.evaluate((el) => getComputedStyle(el).visibility), "visible");
  assert.equal(await body.locator("[data-verse]").getAttribute("lang"), "th");

  await body.getByRole("button", { name: /^copy$/i }).click();
  await body.getByRole("button", { name: /^copied$/i }).waitFor();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(clip, /Chant for Prolonging Life/);
  assert.match(clip, /อินทะชาตา/);

  await head.click();
  assert.equal(await head.getAttribute("aria-expanded"), "false");
  await page.waitForTimeout(450);
  assert.equal(await body.evaluate((el) => getComputedStyle(el).visibility), "hidden");
  await noAxe(page, "prayer");
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});
