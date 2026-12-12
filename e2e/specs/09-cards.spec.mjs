// หน้าดูไพ่ (ทาโรต์ + ไพ่ป๊อก): สับไพ่ → เลือกไพ่จากพัด (คีย์บอร์ด / คลิก / แตะ) → ไพ่เปิดเห็นชื่อ → สับใหม่
// + หักโทเคนตามราคา (tarot1/tarot3/poker1/poker3) เมื่อเปิดระบบคิดเงิน · โทเคนไม่พอ → แจ้งเติมโทเคน · axe ตอนเปิดผล
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, closeBrowser, loginUI, makeUser, adminToken, call, gotoSection, horizontalOverflow, axe, THAI } from "../lib.mjs";

const COST = { tarot1: 1, tarot3: 2, poker1: 1, poker3: 2 };
const S = {};

before(async () => {
  S.admin = await adminToken();
  // เปิดระบบคิดเงินชั่วคราว (ปิดคืนตอนจบ) — ต้องเปิดก่อนผู้ใช้ล็อกอิน หน้าเว็บจะรู้ว่าต้องหักโทเคน
  const r = await call("PUT", "/api/admin/settings", { token: S.admin, body: { settings: { billingEnabled: true } } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  S.user = await makeUser("Cards", "cards");
  const g = await call("POST", "/api/admin/wallet/grant", { token: S.admin, body: { email: S.user.email, tokens: 60, note: "e2e cards" } });
  assert.equal(g.status, 200, JSON.stringify(g.data));
});
after(async () => {
  await call("PUT", "/api/admin/settings", { token: S.admin, body: { settings: { billingEnabled: false } } });
  await closeBrowser();
});

const balanceOf = async (token) => (await call("GET", "/api/wallet", { token })).data.balance;
const fmt = (vs) => vs.map((v) => `${v.impact} ${v.id} ×${v.count}: ${v.help}\n    ${v.nodes.map((n) => n.target + " — " + n.summary).join("\n    ")}`).join("\n");

// เลือกจำนวนไพ่ (กลุ่มที่สองใน main — กลุ่มแรกคือตัวเลือกสำรับบนหัวหน้า)
async function chooseSpread(page, n) {
  const btn = page.locator("main").getByRole("group").nth(1).locator("button").nth(n === 1 ? 0 : 1);
  await btn.click();
  assert.equal(await btn.getAttribute("aria-pressed"), "true");
}

// เลือกไพ่ n ใบจากพัด
async function pickCards(page, n, via) {
  await page.locator("[data-fan-card]").first().waitFor({ timeout: 10_000 });
  await page.waitForTimeout(500); // ให้พัดกางเสร็จ
  if (via === "keys") {
    // Tab เข้าพัดได้ใบเดียว (roving tabindex) → ลูกศรเลื่อน → Enter/Space เลือก
    assert.equal(await page.locator('[data-fan-card][tabindex="0"]').count(), 1);
    await page.locator('[data-fan-card][tabindex="0"]').focus();
    for (let i = 0; i < n; i++) {
      const before = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
      const key = i % 2 ? "ArrowLeft" : "ArrowRight";
      await page.keyboard.press(key);
      await page.keyboard.press(key);
      const now = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
      assert.notEqual(now, before, "ลูกศรต้องย้ายโฟกัสไปใบอื่น");
      await page.keyboard.press(i === 1 ? "Space" : "Enter");
      await page.waitForTimeout(250);
      if (i < n - 1) {
        // โฟกัสต้องย้ายไปใบที่ยังหยิบได้ (ไม่หลุดไป body)
        const ok = await page.evaluate(() => document.activeElement?.matches("[data-fan-card]:not([disabled])"));
        assert.ok(ok, "หลังเลือกด้วยคีย์บอร์ด โฟกัสต้องอยู่ที่ไพ่ใบถัดไป");
      }
    }
  } else if (via === "tap") {
    // จอสัมผัส: ปัดผ่านพัดแล้วแตะใบกลาง (ใบที่ยกขึ้น)
    for (let i = 0; i < n; i++) {
      const sc = page.locator('.fan2-scroll[data-mode="scroll"]');
      await sc.evaluate((el) => el.scrollBy({ left: 46 * 3 }));
      await page.waitForTimeout(350);
      const center = page.locator("[data-fan-card][data-center]");
      assert.equal(await center.count(), 1, "ต้องมีไพ่ใบกลางที่ยกขึ้น");
      await center.tap();
      await page.waitForTimeout(700);
    }
  } else {
    // เมาส์: ใบขวาสุดไม่มีใบอื่นทับ คลิกตรงกลางได้เลย
    for (let i = 0; i < n; i++) {
      await page.mouse.move(2, 2);
      await page.locator("[data-fan-card]:not([disabled])").last().click();
      await page.waitForTimeout(700);
    }
  }
}

const CASES = [
  { device: "desktop", lang: "en", theme: "light", deck: "tarot", n: 3, via: "keys" },
  { device: "desktop", lang: "en", theme: "dark", deck: "tarot", n: 1, via: "click" },
  { device: "desktop", lang: "th", theme: "light", deck: "poker", n: 3, via: "click" },
  { device: "desktop", lang: "zh", theme: "dark", deck: "poker", n: 1, via: "keys" },
  { device: "iphone", lang: "th", theme: "light", deck: "tarot", n: 3, via: "tap" },
  { device: "iphone", lang: "en", theme: "dark", deck: "poker", n: 3, via: "tap" },
];

for (const k of CASES) {
  test(`ไพ่ ${k.deck} ${k.n} ใบ · ${k.via} · ${k.device} ${k.lang} ${k.theme}`, async () => {
    const page = await openPage(k.device, { lang: k.lang, theme: k.theme });
    await loginUI(page, S.user.email);
    await gotoSection(page, k.deck);
    await chooseSpread(page, k.n);

    const shuffle = page.locator("[data-shuffle]");
    if (k.lang === "th") assert.match(await shuffle.innerText(), /สับไพ่/);
    const b0 = await balanceOf(S.user.token);
    await shuffle.click();
    await pickCards(page, k.n, k.via);

    // หักโทเคนตามราคาของสำรับ × จำนวนไพ่ (ครั้งเดียวต่อรอบ)
    assert.equal(await balanceOf(S.user.token), b0 - COST[k.deck + k.n], "ต้องหักโทเคนตามราคา");

    // ไพ่เปิดครบ: ชื่อไพ่เห็นได้และตรงกับรูป
    const results = page.locator('[data-reading-card="revealed"]');
    if (k.device === "iphone" && k.n === 3) {
      // มือถือ: ผล 3 ใบเป็นแถวปัดได้ — ใบถัดไปเปิดเมื่อปัด/กดชิปไปถึง
      await results.first().waitFor({ timeout: 10_000 });
      const chips = page.locator("main section[aria-label] button[aria-pressed]");
      assert.equal(await chips.count(), 3);
      await chips.nth(1).click();
      await page.waitForTimeout(700);
      await chips.nth(2).click();
      await page.waitForTimeout(700);
    }
    await page.waitForFunction((n) => document.querySelectorAll('[data-reading-card="revealed"]').length === n, k.n, { timeout: 15_000 });
    await page.waitForTimeout(800);
    for (let i = 0; i < k.n; i++) {
      const card = results.nth(i);
      const name = (await card.locator("h3").innerText()).trim();
      assert.ok(name.length > 0, "ต้องเห็นชื่อไพ่");
      // หน้าไพ่ (ทาโรต์ = <img alt> · ไพ่ป๊อก = <svg role=img aria-label>) ต้องมีชื่อเดียวกับหัวข้อ
      assert.equal(await card.getByRole("img").first().getAttribute(k.deck === "poker" ? "aria-label" : "alt"), name);
      if (k.lang === "zh") assert.doesNotMatch(name, THAI);
    }
    if (k.device === "desktop") {
      await results.first().locator("h3").scrollIntoViewIfNeeded();
      assert.ok(await results.first().locator("h3").isVisible());
    }

    // ปุ่ม AI พร้อมใช้ (ไม่กดจริง — ไม่มี AI ในเทสต์)
    const ai = page.locator("[data-ai-button]");
    assert.ok(await ai.isVisible());
    if (k.lang === "th") assert.match(await ai.innerText(), /ให้ AI ทำนาย/);

    assert.equal(await horizontalOverflow(page), 0, "หน้าต้องไม่ล้นแนวนอน");
    const v = await axe(page);
    assert.equal(v.length, 0, fmt(v));

    // สับใหม่ → กลับไปเริ่มต้น โฟกัสที่ปุ่มสับไพ่ ไม่หักโทเคนเพิ่ม
    const b1 = await balanceOf(S.user.token);
    await page.locator("[data-reset]").click();
    await page.waitForTimeout(400);
    assert.equal(await results.count(), 0);
    assert.equal(await page.locator("[data-fan-card]").count(), 0);
    assert.ok(await page.evaluate(() => document.activeElement?.hasAttribute("data-shuffle")), "โฟกัสกลับไปที่ปุ่มสับไพ่");
    assert.equal(await balanceOf(S.user.token), b1);

    assert.deepEqual(page.problems, []);
    await page.ctx.close();
  });
}

test("iPhone: ช่องวางไพ่ + พัดไพ่ + ปุ่มสับไพ่อยู่ในจอเดียว ไม่ล้นแนวนอน", async () => {
  const page = await openPage("iphone", { lang: "th", theme: "light" });
  await loginUI(page, S.user.email);
  await gotoSection(page, "tarot");
  await chooseSpread(page, 3);
  await page.locator("[data-shuffle]").click();
  await page.locator("[data-fan-card]").first().waitFor({ timeout: 10_000 });
  await page.waitForTimeout(600);
  const vh = await page.evaluate(() => innerHeight);
  const box = async (sel) => page.locator(sel).first().boundingBox();
  const btn = await box("[data-shuffle]");
  const slots = await box("main ol");
  const fan = await box(".fan2-scroll");
  assert.ok(btn.y >= 0, "ปุ่มสับไพ่ต้องอยู่ในจอ");
  assert.ok(slots.y + slots.height <= vh, "ช่องวางไพ่ต้องอยู่ในจอ");
  assert.ok(fan.y + fan.height * 0.8 <= vh, "พัดไพ่ต้องอยู่ในจอ");
  assert.equal(await horizontalOverflow(page), 0);
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("โทเคนไม่พอ → ไม่เปิดพัด และแสดงปุ่มเติมโทเคน", async () => {
  const broke = await makeUser("Broke", "broke");
  const page = await openPage("desktop", { lang: "en" });
  await loginUI(page, broke.email);
  await gotoSection(page, "poker");
  await page.locator("[data-shuffle]").click();
  await page.getByRole("alert").filter({ hasText: /top up|token/i }).first().waitFor({ timeout: 10_000 });
  assert.equal(await page.locator("[data-fan-card]").count(), 0);
  assert.equal(await balanceOf(broke.token), 0);
  await page.ctx.close();
});
