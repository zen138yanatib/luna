// ภาษา: เปลี่ยนด้วยปุ่มลูกโลก · <html lang> ถูกต้อง · จำค่าไว้ · ภาษาอื่นไม่มีอักษรไทยหลุด · เดาภาษาจากเครื่องได้
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { APP, THAI, openPage, closeBrowser, loginUI, makeUser, sectionButtons, getBrowser, DEVICES } from "../lib.mjs";

const HTML_LANG = { th: "th", en: "en", zh: "zh-Hans", ja: "ja" };
const LABEL = { th: "ไทย", en: "English", zh: "简体中文", ja: "日本語" };

let user;
before(async () => {
  user = await makeUser("Mika", "i18n");
});
after(closeBrowser);

// ข้อความไทยที่มองเห็นได้ (ยกเว้นบทสวดภาษาบาลีที่ตั้งใจแสดงเป็นอักษรไทย)
async function visibleThai(page) {
  return page.evaluate((src) => {
    const re = new RegExp(src);
    const out = new Set();
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = n.textContent.trim();
      const el = n.parentElement;
      if (!t || !re.test(t) || el.closest("[lang=th],[data-verse],script,style")) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(el).visibility === "hidden") continue;
      out.add(t.slice(0, 60));
    }
    return [...out].slice(0, 15);
  }, THAI.source);
}

for (const lang of ["en", "zh", "ja"]) {
  test(`${lang}: ทุกหมวดไม่มีอักษรไทยหลุด และ <html lang> ถูกต้อง`, async () => {
    const page = await openPage("desktop", { lang, theme: "dark" });
    await page.goto(APP, { waitUntil: "networkidle" });
    assert.equal(await page.getAttribute("html", "lang"), HTML_LANG[lang]);
    assert.deepEqual(await visibleThai(page), [], "หน้าล็อกอิน");
    await loginUI(page, user.email);
    const leaks = [];
    for (const b of await sectionButtons(page)) {
      await b.click();
      await page.waitForTimeout(900);
      const t = await visibleThai(page);
      if (t.length) leaks.push(`${(await b.innerText()).trim()}: ${t.join(" | ")}`);
    }
    assert.deepEqual(leaks, []);
    assert.deepEqual(page.problems, []);
    await page.ctx.close();
  });
}

test("เปลี่ยนภาษาด้วยปุ่มลูกโลก (คีย์บอร์ดล้วน) แล้วจำไว้หลังรีโหลด", async () => {
  const page = await openPage("desktop", { lang: "th" });
  await loginUI(page, user.email);
  for (const lang of ["ja", "zh", "en", "th"]) {
    const sw = page.locator("button[aria-haspopup=listbox]").first();
    await sw.focus();
    await page.keyboard.press("Enter");
    const opt = page.getByRole("option", { name: LABEL[lang] });
    await opt.waitFor();
    await opt.click();
    await page.waitForFunction((l) => document.documentElement.lang === l, HTML_LANG[lang]);
  }
  await page.locator("button[aria-haspopup=listbox]").first().click();
  await page.getByRole("option", { name: LABEL.ja }).click();
  // เทสต์นี้ตั้งภาษาเริ่มต้นด้วย init script ทุกครั้งที่โหลดหน้า → เปิดหน้าใหม่ใน context ใหม่ที่ไม่มี script
  // แต่ใช้ localStorage เดิม: ตรวจว่าค่าถูกจำไว้จริง แล้วโหลดหน้าโดยไม่มีอะไรมาทับ
  assert.equal(await page.evaluate(() => localStorage.getItem("tarot_lang")), "ja");
  const state = await page.ctx.storageState();
  const fresh = await (await getBrowser()).newContext({ ...DEVICES.desktop, storageState: state });
  const p2 = await fresh.newPage();
  await p2.goto(APP, { waitUntil: "networkidle" });
  assert.equal(await p2.getAttribute("html", "lang"), "ja");
  await fresh.close();
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("ครั้งแรกที่เปิด: เดาภาษาจากเครื่อง (ญี่ปุ่น/จีน)", async () => {
  const b = await getBrowser();
  for (const [locale, expect] of [["ja-JP", "ja"], ["zh-CN", "zh-Hans"], ["de-DE", "th"]]) {
    const ctx = await b.newContext({ ...DEVICES.iphone, locale });
    const p = await ctx.newPage();
    await p.goto(APP, { waitUntil: "networkidle" });
    assert.equal(await p.getAttribute("html", "lang"), expect, locale);
    await ctx.close();
  }
});
