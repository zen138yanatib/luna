// ทุกหมวด × ทุกอุปกรณ์ × ทั้งสองธีม: ไม่มี error · ไม่ล้นแนวนอน · ปุ่มบนแถบกดได้
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, closeBrowser, loginUI, makeUser, eachSection, horizontalOverflow, shot } from "../lib.mjs";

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
      const issues = [];
      await eachSection(page, async (id) => {
        // เมนูของหมวดนี้ต้องบอกว่า "อยู่หน้านี้" (aria-current) — ยกเว้นหมวดในแผ่น "เพิ่มเติม" บนมือถือ
        const navId = id === "tarot" || id === "poker" ? "cards" : id;
        const navBtn = page.locator(`[data-nav="${navId}"]:visible`).first();
        if (await navBtn.count()) assert.equal(await navBtn.getAttribute("aria-current"), "page", `${id} ต้องถูกเลือก`);
        // เลื่อนลงสุดแล้วกลับ ให้ทุกบล็อกโผล่ (AutoReveal) แล้วตรวจล้นแนวนอน
        await page.mouse.wheel(0, 6000);
        await page.waitForTimeout(400);
        const ov = await horizontalOverflow(page);
        if (ov > 1) issues.push(`${id}: ล้นแนวนอน ${ov}px`);
        await page.mouse.wheel(0, -12000);
        if (theme === "dark") await shot(page, `sections-${device}-${id}`);
      });
      assert.deepEqual(issues, []);
      assert.deepEqual(page.problems, []);
      await page.ctx.close();
    });
  }
}

test("ปุ่มบนแถบด้านบนและแถบเมนูล่างมีพื้นที่แตะอย่างน้อย 40×40 บน iPhone", async () => {
  const page = await openPage("iphone", { lang: "en" });
  await loginUI(page, user.email);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("header button, [data-top-controls] button, button[aria-haspopup], nav button")]
      .filter((b) => b.offsetParent)
      .map((b) => ({ label: b.getAttribute("aria-label") || b.textContent.trim(), w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height }))
      .filter((r) => r.w < 40 || r.h < 40),
  );
  assert.deepEqual(small, []);
  await page.ctx.close();
});
