// Accessibility (axe-core, WCAG 2.1 AA): ไม่มีปัญหาระดับ serious/critical ในหน้าหลัก ทั้งสองธีม
// + ใช้งานด้วยคีย์บอร์ดล้วน: Tab ไปถึงทุกปุ่มสำคัญ มีกรอบโฟกัสให้เห็น · Esc ปิดหน้าต่างแล้วโฟกัสกลับที่เดิม
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { APP, openPage, closeBrowser, loginUI, makeUser, sectionButtons, axe } from "../lib.mjs";

let user;
before(async () => {
  user = await makeUser("Access", "a11y");
});
after(closeBrowser);

const fmt = (vs) => vs.map((v) => `${v.impact} ${v.id} ×${v.count}: ${v.help}\n    ${v.nodes.map((n) => n.target + " — " + n.summary).join("\n    ")}`).join("\n");

for (const theme of ["light", "dark"]) {
  test(`axe: หน้าล็อกอิน + ทุกหมวด (${theme})`, async () => {
    const page = await openPage("desktop", { lang: "en", theme });
    await page.goto(APP, { waitUntil: "networkidle" });
    const found = [];
    const check = async (where, inc) => {
      await page.waitForTimeout(600);
      for (const v of await axe(page, { include: inc })) found.push({ ...v, where });
    };
    await check("login");
    await loginUI(page, user.email);
    for (const b of await sectionButtons(page)) {
      await b.click();
      await page.mouse.wheel(0, 6000);
      await page.waitForTimeout(500);
      await page.mouse.wheel(0, -12000);
      await check((await b.innerText()).trim());
    }
    await page.getByRole("button", { name: /account menu/i }).first().click();
    await page.getByRole("menuitem", { name: /settings/i }).click();
    await check("settings", "[role=dialog]");
    // รวมปัญหาเดียวกันจากหลายหน้า
    const byId = new Map();
    for (const v of found) {
      const k = v.id + "|" + v.nodes[0]?.target;
      if (!byId.has(k)) byId.set(k, { ...v, where: [v.where] });
      else byId.get(k).where.push(v.where);
    }
    const list = [...byId.values()];
    assert.equal(list.length, 0, "\n" + list.map((v) => `[${v.where.join(", ")}] ` + fmt([v])).join("\n"));
    await page.ctx.close();
  });
}

test("คีย์บอร์ด: Tab มีกรอบโฟกัสที่มองเห็น · Esc ปิดหน้าต่างและคืนโฟกัส", async () => {
  const page = await openPage("desktop", { lang: "en" });
  await loginUI(page, user.email);
  const noRing = [];
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      const ring = (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || /rgb|#/.test(cs.boxShadow);
      return { ring, label: (el.getAttribute("aria-label") || el.textContent || el.tagName).trim().slice(0, 40) };
    });
    if (info && !info.ring) noRing.push(info.label);
  }
  assert.deepEqual([...new Set(noRing)], [], "องค์ประกอบที่โฟกัสแล้วไม่มีกรอบให้เห็น");
  const trigger = page.getByRole("button", { name: /account menu/i }).first();
  await trigger.click();
  await page.getByRole("menuitem", { name: /settings/i }).click();
  await page.getByRole("dialog").first().waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").first().waitFor({ state: "detached" });
  const back = await page.evaluate(() => document.activeElement?.getAttribute("aria-haspopup"));
  assert.equal(back, "menu", "โฟกัสต้องกลับไปที่ปุ่มเมนูบัญชี");
  await page.ctx.close();
});
