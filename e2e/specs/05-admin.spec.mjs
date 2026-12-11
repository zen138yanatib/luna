// คอนโซลผู้ดูแล: เปิดได้จากเมนูบัญชี · ทุกแท็บโหลดได้ไม่มี error · คนทั่วไปเปิดไม่ได้
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, closeBrowser, loginUI, makeUser, call, horizontalOverflow, shot } from "../lib.mjs";

after(closeBrowser);

async function openConsole(page) {
  await page.getByRole("button", { name: /account menu/i }).first().click();
  await page.getByRole("menuitem", { name: /admin console/i }).click();
  await page.getByRole("dialog").first().waitFor();
}

for (const device of ["desktop", "iphone"]) {
  test(`แอดมิน: ทุกแท็บ (${device})`, async () => {
    const page = await openPage(device, { lang: "en", theme: "dark" });
    await loginUI(page, "admin", "admin");
    await openConsole(page);
    // เมนูซ้ายของคอนโซลเป็นปุ่มใน <nav> (aria-current="page" = หน้าที่เปิดอยู่)
    const tabs = page.getByRole("dialog").locator("nav button");
    const n = await tabs.count();
    assert.ok(n >= 8, `พบ ${n} แท็บ`);
    const issues = [];
    for (let i = 0; i < n; i++) {
      const t = tabs.nth(i);
      await t.scrollIntoViewIfNeeded();
      await t.click();
      await page.waitForTimeout(800);
      const label = (await t.innerText()).trim();
      if ((await t.getAttribute("aria-current")) !== "page") issues.push(`${label}: ไม่ถูกเลือก`);
      const ov = await horizontalOverflow(page);
      if (ov > 1) issues.push(`${label}: ล้นแนวนอน ${ov}px`);
      await shot(page, `admin-${device}-${i}`);
    }
    assert.deepEqual(issues, []);
    assert.deepEqual(page.problems, []);
    await page.ctx.close();
  });
}

test("ผู้ใช้ทั่วไป: ไม่มีเมนูคอนโซล และเรียก API แอดมินไม่ได้", async () => {
  const u = await makeUser("Normal", "normal");
  const page = await openPage("desktop", { lang: "en" });
  await loginUI(page, u.email);
  await page.getByRole("button", { name: /account menu/i }).first().click();
  assert.equal(await page.getByRole("menuitem", { name: /admin console/i }).count(), 0);
  for (const path of ["/api/admin/users", "/api/admin/settings", "/api/market/admin/orders"]) {
    assert.equal((await call("GET", path, { token: u.token })).status, 403, path);
  }
  await page.ctx.close();
});
