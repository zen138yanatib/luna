// หมวด "ดวงดาว": ดวงตามราศี (วัน/สัปดาห์/เดือน) · ผังดาวเกิด (วงล้อ SVG + ตาราง + สลับนิรายนะ) · ดูดวงคู่ (เกจคะแนน + บันทึกคน)
// + ลิงก์ ?section=astro · iPhone ไม่ล้นแนวนอน · axe บนหน้าผลลัพธ์
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { APP, openPage, closeBrowser, loginUI, makeUser, adminToken, call, gotoSection, axe, horizontalOverflow, shot } from "../lib.mjs";

let user;
before(async () => {
  user = await makeUser("Stella", "astro");
  const admin = await adminToken();
  await call("POST", "/api/admin/wallet/grant", { token: admin, body: { email: user.email, tokens: 100, note: "e2e" } });
});
after(closeBrowser);

async function noAxe(page, where) {
  await page.mouse.wheel(0, 8000);
  await page.waitForTimeout(700);
  const v = await axe(page, { include: "main" });
  assert.deepEqual(v.map((x) => `${x.id}: ${x.nodes.map((n) => n.target + " " + n.summary).join(" | ")}`), [], where);
}

// ปฏิทินวันเกิดเปิดมาที่ 1 ม.ค. 2000 → ขวา n ครั้งแล้ว Enter = วันที่ 1+n
async function pickDate(page, trigger, right = 0) {
  await trigger.click();
  await page.getByRole("dialog").last().waitFor();
  await page.waitForFunction(() => document.activeElement?.dataset?.day === "1");
  for (let i = 0; i < right; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.getByRole("dialog").first().waitFor({ state: "detached" });
}

const tab = (page, name) => page.locator("main").getByRole("group", { name: /astrology tools/i }).getByRole("button", { name });

test("ดวงตามราศี: เลือกราศี → รายวัน/สัปดาห์/เดือน + เลื่อนช่วงเวลา (desktop)", async () => {
  const page = await openPage("desktop", { lang: "en" });
  await loginUI(page, user.email);
  await gotoSection(page, "astro");
  await page.locator('main [data-sign="4"]').click(); // สิงห์
  assert.equal(await page.locator('main [data-sign="4"]').getAttribute("aria-pressed"), "true");
  const result = page.locator("main [data-astro-horoscope]");
  await result.waitFor();
  assert.match(await result.innerText(), /Leo/);
  assert.equal(await result.locator("[data-area]").count(), 4);
  assert.equal(await page.getByRole("img", { name: /^love: \d out of 5$/i }).count(), 1);
  await result.getByRole("heading", { name: /mood of the day/i }).waitFor();

  const range = page.locator("main [data-astro-range]");
  const day = await range.innerText();
  await page.getByRole("button", { name: /^next$/i }).click();
  await page.waitForFunction((d) => document.querySelector("main [data-astro-range]")?.textContent !== d, day);
  await page.getByRole("button", { name: /back to now/i }).click();
  await page.waitForFunction((d) => document.querySelector("main [data-astro-range]")?.textContent === d, day);

  await page.getByRole("button", { name: /^this week$/i }).click();
  await page.waitForFunction(() => /–/.test(document.querySelector("main [data-astro-range]")?.textContent || ""));
  await result.getByRole("heading", { name: /main theme/i }).waitFor();
  await page.getByRole("button", { name: /^this month$/i }).click();
  await page.waitForFunction(() => /\d{4}$/.test(document.querySelector("main [data-astro-range]")?.textContent?.trim() || "") && !/–/.test(document.querySelector("main [data-astro-range]").textContent));
  await result.getByRole("heading", { name: /sky events/i }).waitFor();
  assert.ok((await result.locator("ol li").count()) >= 2, "รายเดือนต้องมีจันทร์ดับ/เพ็ญ");
  await page.locator("main [data-ai-button]").waitFor();
  // ราศีที่เลือกถูกจำไว้
  assert.equal(await page.evaluate(() => localStorage.getItem("selene_astro_sign")), "4");
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("ผังดาวเกิด: ต้องเลือกวัน → วงล้อ + ตาราง + มุม · สลับนิรายนะ (desktop dark)", async () => {
  const page = await openPage("desktop", { lang: "en", theme: "dark" });
  await loginUI(page, user.email);
  await gotoSection(page, "astro");
  await tab(page, /birth chart/i).click();
  await page.locator("main [data-astro-calc]").click();
  await page.getByText(/please choose your date of birth/i).waitFor();

  await pickDate(page, page.locator("main button[aria-haspopup=dialog]").first(), 0); // 1 ม.ค. 2000
  await page.locator('main input[type="time"]').fill("13:30");
  await page.locator("main [data-astro-calc]").click();
  const wheel = page.locator("main svg[data-astro-wheel]");
  await wheel.waitFor();
  assert.equal(await wheel.getAttribute("role"), "img");
  assert.match(await page.getByRole("img", { name: /your birth chart/i }).first().getAttribute("aria-labelledby"), /-t /);
  const table = page.locator("main [data-astro-table]");
  assert.equal(await table.locator("tbody tr").count(), 13); // 11 ดาว + ลัคนา + MC
  const sunRow = () => table.locator("tbody tr").first().innerText();
  assert.match(await sunRow(), /Sun\s+.*Capricorn/s);
  assert.ok((await page.locator("main [data-astro-aspects] li").count()) >= 3);
  await shot(page, "astro-natal-desktop-dark");

  await page.getByRole("button", { name: /thai \(sidereal/i }).click();
  await page.waitForFunction(() => /Sagittarius/.test(document.querySelector("main [data-astro-table] tbody tr")?.textContent || ""));
  await page.getByText(/lahiri ayanamsa 23\.8\d°/i).waitFor();
  await page.getByRole("button", { name: /whole sign/i }).click();
  await page.locator('main input[type="checkbox"]').first().check(); // ไม่ทราบเวลา — ใช้ตอนวาดครั้งถัดไป
  await page.locator("main [data-astro-calc]").click();
  await page.waitForFunction(() => document.querySelectorAll("main [data-astro-table] tbody tr").length === 11);
  await noAxe(page, "natal");
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("ดูดวงคู่: เกจคะแนน + การ์ดแยกศาสตร์ + บันทึกคน (iPhone)", async () => {
  const page = await openPage("iphone", { lang: "en" });
  await loginUI(page, user.email);
  await gotoSection(page, "astro");
  await tab(page, /compatibility/i).click();
  await page.locator("main [data-astro-match]").click();
  await page.getByText(/please choose both birth dates/i).waitFor();

  const a = page.locator('main [data-person="a"]');
  const b = page.locator('main [data-person="b"]');
  await a.locator("input").first().fill("Ploy");
  await pickDate(page, a.locator("button[aria-haspopup=dialog]"), 14); // 15 ม.ค. 2000
  await b.locator("input").first().fill("Nat");
  await pickDate(page, b.locator("button[aria-haspopup=dialog]"), 3); // 4 ม.ค. 2000
  await a.locator('input[type="tel"]').fill("0812345678");
  await b.locator('input[type="tel"]').fill("0899999999");
  await a.getByRole("button", { name: /save person/i }).click();
  await page.locator("main [data-astro-people] li").first().waitFor();

  await page.locator("main [data-astro-match]").click();
  const gauge = page.getByRole("img", { name: /compatibility score \d+ out of 100/i });
  await gauge.waitFor();
  const score = Number(await page.locator("main [data-astro-gauge]").getAttribute("data-astro-gauge"));
  assert.ok(score >= 0 && score <= 100);
  for (const p of ["western", "thai", "chinese", "phone"]) await page.locator(`main [data-part="${p}"]`).waitFor();
  // ผลเดิมทุกครั้ง (ไม่สุ่ม)
  await page.locator("main [data-astro-match]").click();
  await page.waitForTimeout(400);
  assert.equal(Number(await page.locator("main [data-astro-gauge]").getAttribute("data-astro-gauge")), score);
  // คนที่บันทึกไว้ยังอยู่หลังรีโหลด
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("selene_astro_people") || "[]"));
  assert.equal(saved[0].name, "Ploy");
  assert.ok((await horizontalOverflow(page)) <= 1, "ห้ามล้นแนวนอนบน iPhone");
  await shot(page, "astro-compat-iphone");
  await noAxe(page, "compat");
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("ลิงก์ ?section=astro เปิดหมวดดวงดาวหลังล็อกอิน · อยู่ในแผ่น 'เพิ่มเติม' บน iPhone", async () => {
  const page = await openPage("iphone", { lang: "th" });
  await page.goto(APP + "/?section=astro", { waitUntil: "networkidle" });
  await page.locator("#loginEmail").fill(user.email);
  await page.locator("#loginPassword").fill("Selene1234");
  await page.locator("#loginPassword").press("Enter");
  await page.locator('main [data-deck="astro"]').waitFor({ timeout: 15_000 });
  await page.getByRole("heading", { name: "ดวงดาว" }).waitFor();
  await page.locator('[data-nav="more"]:visible').first().click();
  await page.locator('[role="dialog"] [data-nav="astro"]').waitFor();
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});
