// กรอบแอป v2: หน้าต่างเป็นแผ่นล่างบน iPhone / กลางจอบนเดสก์ท็อป · Esc ปิดแล้วคืนโฟกัส · สลับธีม · toast
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, closeBrowser, loginUI, makeUser } from "../lib.mjs";

let user;
before(async () => {
  user = await makeUser("Chrome", "chrome");
});
after(closeBrowser);

async function openSettings(page) {
  await page.getByRole("button", { name: /account menu/i }).first().click();
  await page.getByRole("menuitem", { name: /settings/i }).click();
  const dlg = page.getByRole("dialog").first();
  await dlg.waitFor();
  await page.waitForTimeout(500); // ให้อนิเมชันเข้าจบ
  return dlg;
}

test("หน้าต่าง: แผ่นล่างบน iPhone · กลางจอบนเดสก์ท็อป · Esc ปิดและคืนโฟกัส", async () => {
  for (const device of ["iphone", "desktop"]) {
    const page = await openPage(device, { lang: "en" });
    await loginUI(page, user.email);
    const dlg = await openSettings(page);
    const box = await dlg.boundingBox();
    const vp = page.viewportSize();
    if (device === "iphone") {
      assert.ok(Math.abs(box.y + box.height - vp.height) <= 2, `แผ่นล่างต้องชิดขอบล่าง (${box.y + box.height} vs ${vp.height})`);
      assert.ok(box.width >= vp.width - 1, "แผ่นล่างต้องกว้างเต็มจอ");
      const radius = await dlg.evaluate((el) => [getComputedStyle(el).borderTopLeftRadius, getComputedStyle(el).borderBottomLeftRadius]);
      assert.notEqual(radius[0], "0px", "มุมบนต้องโค้ง");
      assert.equal(radius[1], "0px", "มุมล่างต้องไม่โค้ง");
    } else {
      assert.ok(box.x > 100 && vp.width - (box.x + box.width) > 100, "หน้าต่างต้องอยู่กลางจอ");
      assert.ok(vp.height - (box.y + box.height) > 8, "หน้าต่างต้องไม่ชิดขอบล่าง");
      assert.ok(Math.abs(box.x + box.width / 2 - vp.width / 2) < 4, "กึ่งกลางแนวนอน");
    }
    await page.keyboard.press("Escape");
    await dlg.waitFor({ state: "detached" });
    const back = await page.evaluate(() => document.activeElement?.getAttribute("aria-haspopup"));
    assert.equal(back, "menu", "โฟกัสต้องกลับไปที่ปุ่มเมนูบัญชี");
    assert.deepEqual(page.problems, []);
    await page.ctx.close();
  }
});

test("ปุ่มสลับธีมเปลี่ยน html.dark ไปมา", async () => {
  const page = await openPage("desktop", { lang: "en", theme: "light" });
  await loginUI(page, user.email);
  const isDark = () => page.evaluate(() => document.documentElement.classList.contains("dark"));
  assert.equal(await isDark(), false);
  const btn = page.getByRole("button", { name: /switch theme/i }).first();
  await btn.click();
  await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
  await btn.click();
  await page.waitForFunction(() => !document.documentElement.classList.contains("dark"));
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("toast: เปิด/ปิดรับข่าวสารแล้วขึ้นแจ้ง 'Saved' และหายเอง", async () => {
  const page = await openPage("iphone", { lang: "en" });
  await loginUI(page, user.email);
  const dlg = await openSettings(page);
  await dlg.getByRole("switch", { name: /news and offers/i }).click();
  const toast = page.locator("[data-toast-region] [data-toast]").filter({ hasText: /saved/i }).first();
  await toast.waitFor({ timeout: 10_000 });
  // มือถือ: อยู่ครึ่งล่างของจอ (เหนือแถบเมนูล่าง)
  const b = await toast.boundingBox();
  assert.ok(b.y > page.viewportSize().height / 2, "toast บนมือถือต้องอยู่ด้านล่าง");
  await toast.waitFor({ state: "detached", timeout: 10_000 });
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});
