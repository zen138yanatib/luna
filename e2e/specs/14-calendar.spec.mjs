// ปฏิทินมงคลไทย (หน้า "วันนี้"): การ์ดของวันนี้ · เปิดปฏิทินทั้งเดือน · เลื่อนเดือน · วันพระ/วันสำคัญ · คีย์บอร์ด · Esc
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, closeBrowser, loginUI, makeUser, horizontalOverflow } from "../lib.mjs";

let user;
before(async () => {
  user = await makeUser("Kanya Moon", "cal");
});
after(closeBrowser);

// กดเลื่อนเดือนจากเดือนปัจจุบันไปจนถึง (y, m)
async function gotoMonth(page, y, m) {
  const now = new Date();
  const diff = (y - now.getFullYear()) * 12 + (m - (now.getMonth() + 1));
  const btn = page.locator(diff < 0 ? "[data-cal-prev]" : "[data-cal-next]");
  for (let i = 0; i < Math.abs(diff); i++) await btn.click();
}

test("การ์ดปฏิทินมงคล → ปฏิทินทั้งเดือน: เลื่อนเดือน · ก.ค. 2026 มีวันพระ 7/14/22/29 · อาสาฬหบูชาในเดือน 8 หลัง", async () => {
  const page = await openPage("iphone", { lang: "en" });
  await loginUI(page, user.email);
  const card = page.locator("[data-today-calendar]");
  await card.waitFor();
  // การ์ดมีวันจันทรคติ + สีมงคล 5 ช่อง + คะแนนฤกษ์
  assert.match(await card.locator("#today-cal-title").innerText(), /(Waxing|Waning) day \d+ · lunar month \d+/);
  assert.equal(await card.locator("[data-cal-colors] li").count(), 5);
  assert.ok(Number(await card.locator("[data-cal-rating]").getAttribute("data-cal-rating")) >= 1);

  await page.locator("[data-today-calendar-open]").click();
  const modal = page.locator("[data-cal-modal]");
  await modal.waitFor();
  const month0 = await page.locator("[data-cal-month]").innerText();
  // เดือนไหนก็ตามมีวันพระ 4–5 วัน
  const holy0 = await page.locator("[data-cal-grid] [data-holy]").count();
  assert.ok(holy0 >= 3 && holy0 <= 5, `holy days this month: ${holy0}`);

  await page.locator("[data-cal-next]").click();
  assert.notEqual(await page.locator("[data-cal-month]").innerText(), month0);
  await page.locator("[data-cal-prev]").click();
  assert.equal(await page.locator("[data-cal-month]").innerText(), month0);

  await gotoMonth(page, 2026, 7);
  assert.match(await page.locator("[data-cal-month]").innerText(), /July 2026/);
  const holyDays = await page.locator("[data-cal-grid] [data-holy]").evaluateAll((els) => els.map((e) => Number(e.dataset.calDay)));
  assert.deepEqual(holyDays, [7, 14, 22, 29]);

  await page.locator('[data-cal-day="29"]').click();
  const detail = page.locator("[data-cal-detail]");
  assert.match(await page.locator("[data-cal-lunar]").innerText(), /Waxing day 15 · lunar month 8 \(second\)/);
  assert.match(await detail.innerText(), /Asalha Bucha Day/);
  await detail.locator("[data-cal-holy-badge]").waitFor();
  assert.match(await detail.innerText(), /Extra-month year/);

  // ไม่มีอะไรล้นจอแนวนอนบน iPhone
  assert.ok((await horizontalOverflow(page)) <= 1);
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("ภาษาไทย ธีมมืด: คีย์บอร์ดเลื่อนวัน/ข้ามเดือน · Esc ปิดแล้วโฟกัสกลับปุ่มเปิด", async () => {
  const page = await openPage("desktop", { lang: "th", theme: "dark" });
  await loginUI(page, user.email);
  const open = page.locator("[data-today-calendar-open]");
  await open.waitFor();
  assert.match(await page.locator("#today-cal-title").innerText(), /(ขึ้น|แรม) \d+ ค่ำ (เดือน)/);
  await open.click();
  await page.locator("[data-cal-modal]").waitFor();

  await gotoMonth(page, 2026, 3);
  await page.locator('[data-cal-day="3"]').click();
  assert.match(await page.locator("[data-cal-detail]").innerText(), /วันมาฆบูชา/);
  assert.match(await page.locator("[data-cal-lunar]").innerText(), /ขึ้น 15 ค่ำ เดือน 4/);

  // ← จากวันที่ 1 ข้ามไปเดือนก่อน (28 ก.พ.) · โฟกัสตามไปที่วันที่เลือก
  await page.locator('[data-cal-day="1"]').click();
  await page.keyboard.press("ArrowLeft");
  assert.match(await page.locator("[data-cal-month]").innerText(), /กุมภาพันธ์/);
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.calDay), "28");
  await page.keyboard.press("ArrowDown");
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.calDay), "7");
  assert.match(await page.locator("[data-cal-month]").innerText(), /มีนาคม/);

  await page.keyboard.press("Escape");
  await page.locator("[data-cal-modal]").waitFor({ state: "detached" });
  assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute("data-today-calendar-open")), true);
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});
