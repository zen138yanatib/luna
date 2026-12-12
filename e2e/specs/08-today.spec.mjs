// หน้า "วันนี้": เปิดไพ่ประจำวัน · จำไว้หลังรีโหลด · คนเดิมวันเดิมได้ใบเดิม · ทางลัดพาไปหมวดที่ถูกต้อง
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, closeBrowser, loginUI, makeUser } from "../lib.mjs";

let user;
before(async () => {
  user = await makeUser("Dao Ratree", "today");
});
after(closeBrowser);

const cardName = (page) => page.locator("[data-today-card-name]").innerText();

test("เปิดไพ่ประจำวัน → ประกาศผล · จำไว้หลังรีโหลด · ได้ใบเดิมในเครื่องใหม่", async () => {
  const page = await openPage("iphone", { lang: "en" });
  await loginUI(page, user.email);
  // หน้าแรกหลังล็อกอิน = วันนี้ · มีคำทักทาย (h1) ชื่อผู้ใช้
  await page.locator('main [data-deck="today"]').waitFor();
  assert.match(await page.locator("#today-hello").innerText(), /Dao/);

  const btn = page.getByRole("button", { name: "Reveal today’s card" });
  await btn.click();
  const nameEl = page.locator("[data-today-card-name]");
  await nameEl.waitFor();
  const first = await cardName(page);
  assert.ok(first.length > 1);
  // ประกาศผ่าน aria-live
  await page.waitForFunction(() => /Today’s card:/.test(document.querySelector("[data-today-card] [aria-live]")?.textContent || ""));
  assert.equal(await btn.count(), 0, "ปุ่มเปิดไพ่ต้องหายไปหลังเปิด");

  await page.reload({ waitUntil: "networkidle" });
  // ในเทสต์ API กับหน้าเว็บคนละโดเมน (cookie refresh ข้ามไซต์ไม่ได้) → อาจต้องล็อกอินใหม่ · สถานะไพ่อยู่ในเครื่อง ไม่ขึ้นกับ session
  if (await page.locator("#loginEmail").isVisible()) await loginUI(page, user.email);
  await nameEl.waitFor({ timeout: 15_000 });
  assert.equal(await cardName(page), first, "หลังรีโหลดยังเปิดอยู่ ใบเดิม");
  assert.equal(await page.locator("[data-today-reveal]").count(), 0);
  assert.deepEqual(page.problems, []);
  await page.ctx.close();

  // เครื่องใหม่ (localStorage ว่าง) คนเดิมวันเดิม → คว่ำอยู่ แต่เปิดแล้วได้ใบเดิม
  const p2 = await openPage("desktop", { lang: "en" });
  await loginUI(p2, user.email);
  await p2.locator("[data-today-reveal]").click();
  await p2.locator("[data-today-card-name]").waitFor();
  assert.equal(await cardName(p2), first);
  // ไม่มีการตัดโทเคน (ไพ่ประจำวันฟรี)
  assert.deepEqual(p2.problems, []);
  await p2.ctx.close();
});

test("ทางลัดทุกศาสตร์พาไปหมวดที่ถูกต้อง + ปุ่มดูดวงเต็ม/บทสวด", async () => {
  const page = await openPage("desktop", { lang: "en" });
  await loginUI(page, user.email);
  const today = page.locator('main [data-deck="today"]');
  await today.waitFor();
  // แสดงวันต่อเนื่อง
  assert.match(await page.locator("[data-today-streak]").innerText(), /streak/i);
  const map = { cards: "tarot", chat: "chat", birthday: "birthday", phone: "phone", prayer: "prayer", market: "market" };
  for (const [tool, deck] of Object.entries(map)) {
    await page.locator(`[data-tool="${tool}"]`).click();
    await page.locator(`main [data-deck="${deck}"]`).waitFor({ timeout: 10_000 });
    await page.locator('[data-nav="today"]:visible').first().click();
    await today.waitFor();
  }
  await page.locator("[data-today-full]").click();
  await page.locator('main [data-deck="tarot"]').waitFor();
  await page.locator('[data-nav="today"]:visible').first().click();
  await page.locator("[data-today-prayer-open]").click();
  await page.locator('main [data-deck="prayer"]').waitFor();
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("ภาษาไทย: วันที่เป็นพุทธศักราช", async () => {
  const page = await openPage("iphone", { lang: "th" });
  await loginUI(page, user.email);
  const d = await page.locator("[data-today-date]").innerText();
  const be = String(new Date().getFullYear() + 543);
  assert.ok(d.includes(be), `${d} ต้องมีปี ${be}`);
  await page.ctx.close();
});
