// ทุกหมวด × ทุกอุปกรณ์ × ทั้งสองธีม: ไม่มี error · ไม่ล้นแนวนอน · ปุ่มบนแถบกดได้
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, closeBrowser, loginUI, makeUser, sectionButtons, horizontalOverflow, shot } from "../lib.mjs";

let user;
before(async () => {
  user = await makeUser("Ploy", "sections");
});
after(closeBrowser);

for (const device of ["iphone", "ipad", "ipadLandscape", "desktop"]) {
  for (const theme of ["light", "dark"]) {
    test(`ทุกหมวด: ${device} · ${theme}`, async () => {
      const page = await openPage(device, { lang: "en", theme });
      await loginUI(page, user.email);
      const buttons = await sectionButtons(page);
      assert.ok(buttons.length >= 5, `พบปุ่มหมวด ${buttons.length} ปุ่ม`);
      const issues = [];
      for (let i = 0; i < buttons.length; i++) {
        const b = buttons[i];
        const label = (await b.innerText()).trim().replace(/\s+/g, " ");
        await b.scrollIntoViewIfNeeded();
        await b.click();
        await page.waitForTimeout(900);
        assert.equal(await b.getAttribute("aria-pressed"), "true", `${label} ต้องถูกเลือก`);
        // เลื่อนลงสุดแล้วกลับ ให้ทุกบล็อกโผล่ (AutoReveal) แล้วตรวจล้นแนวนอน
        await page.mouse.wheel(0, 6000);
        await page.waitForTimeout(400);
        const ov = await horizontalOverflow(page);
        if (ov > 1) issues.push(`${label}: ล้นแนวนอน ${ov}px`);
        await page.mouse.wheel(0, -12000);
        if (theme === "dark") await shot(page, `sections-${device}-${i}`);
      }
      assert.deepEqual(issues, []);
      assert.deepEqual(page.problems, []);
      await page.ctx.close();
    });
  }
}

test("ปุ่มบนแถบด้านบนมีพื้นที่แตะอย่างน้อย 40×40 บน iPhone", async () => {
  const page = await openPage("iphone", { lang: "en" });
  await loginUI(page, user.email);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("header button, [data-top-controls] button, button[aria-haspopup]")]
      .filter((b) => b.offsetParent)
      .map((b) => ({ label: b.getAttribute("aria-label") || b.textContent.trim(), w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height }))
      .filter((r) => r.w < 40 || r.h < 40),
  );
  assert.deepEqual(small, []);
  await page.ctx.close();
});
