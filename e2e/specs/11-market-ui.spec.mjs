// ตลาด UI v2: แถบค้นหาติดบน · แผ่นตัวกรอง (Esc ปิด + โฟกัสกลับ) · โครงการ์ดระหว่างโหลด · ย้อนกลับแล้วตัวกรองยังอยู่
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, closeBrowser, loginUI, makeUser, gotoSection, axe, adminToken, call, PNG } from "../lib.mjs";

let buyer;
// ร้าน + สินค้าของสเปกนี้เอง (ชื่อไม่ซ้ำกับสเปกอื่น)
before(async () => {
  const admin = await adminToken();
  const seller = await makeUser("Seller", "uiseller");
  const a = await call("POST", "/api/market/shops", { token: seller.token, body: { name: `Lunar Stones ${Date.now().toString(36)}`, category: "crystal" } });
  await call("POST", `/api/market/admin/shops/${a.data.shop.id}/approve`, { token: admin });
  const up = await call("POST", "/api/market/seller/uploads", { token: seller.token, raw: PNG, headers: { "Content-Type": "image/png" } });
  const p = await call("POST", "/api/market/seller/products", {
    token: seller.token,
    body: { type: "product", title: "Moonstone Pendant", category: "crystal", price: 40, stock: 5, images: [up.data.path], status: "active" },
  });
  assert.equal(p.status, 201, JSON.stringify(p.data));
  buyer = await makeUser("Shopper", "shopper");
});
after(closeBrowser);

test("ตลาด (iPhone): แถบติดบน · โครงการ์ด → สินค้า · แผ่นตัวกรอง · ย้อนกลับแล้วตัวกรองยังอยู่", async () => {
  const page = await openPage("iphone", { lang: "en" });
  await loginUI(page, buyer.email);

  // หน่วงรายการสินค้าให้เห็นโครงการ์ดก่อน
  await page.route(/\/api\/market\/products(\?|$)/, async (route) => {
    await new Promise((r) => setTimeout(r, 700));
    await route.continue();
  });
  await gotoSection(page, "market");
  await page.locator("[data-market-skeleton]").waitFor({ state: "visible", timeout: 10_000 });
  await page.locator("[data-market-grid]").waitFor({ state: "visible", timeout: 10_000 });
  assert.equal(await page.locator("[data-market-skeleton]").count(), 0, "skeleton should be gone once products load");
  await page.unroute(/\/api\/market\/products(\?|$)/);

  // แถบค้นหา/ตัวกรองติดบน
  const bar = page.locator("[data-market-bar]").first();
  assert.equal(await bar.evaluate((el) => getComputedStyle(el).position), "sticky");
  await page.mouse.wheel(0, 600);
  // รอให้อนิเมชันเข้าหน้าจบ แล้วแถบต้องติดขอบบน
  const stuck = await page
    .waitForFunction((el) => Math.abs(el.getBoundingClientRect().top) <= 2, await bar.elementHandle(), { timeout: 3000 })
    .then(() => true, () => false);
  const top = await bar.evaluate((el) => el.getBoundingClientRect().top);
  assert.ok(stuck, `sticky bar should stay at the top, got ${top}`);
  await page.evaluate(() => window.scrollTo(0, 0));

  // แผ่นตัวกรอง: เปิด → เลือก "Product" → Esc ปิด → โฟกัสกลับปุ่มเดิม
  const filtersBtn = page.locator("[data-market-filters]");
  await filtersBtn.click();
  const dialog = page.getByRole("dialog", { name: /filter/i });
  await dialog.waitFor({ state: "visible" });
  assert.deepEqual(await axe(page, { include: "[role=dialog]" }), []);
  await dialog.getByRole("button", { name: /^product$/i }).click();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.ok(await page.evaluate(() => document.activeElement?.hasAttribute("data-market-filters")), "focus should return to the Filters button");
  assert.match((await filtersBtn.textContent()) || "", /1/);

  // ค้นหา → เปิดสินค้า → ย้อนกลับ: คำค้น + ตัวกรองยังอยู่
  await page.getByRole("searchbox").fill("Moonstone");
  const card = page.getByText("Moonstone Pendant").first();
  await card.waitFor({ timeout: 10_000 });
  await card.click();
  await page.getByRole("button", { name: /add to cart/i }).first().waitFor({ timeout: 10_000 });
  await page.getByRole("button", { name: /^back$/i }).click();
  await page.locator("[data-market-grid]").waitFor({ timeout: 10_000 });
  assert.equal(await page.getByRole("searchbox").inputValue(), "Moonstone");
  assert.match((await page.locator("[data-market-filters]").textContent()) || "", /1/);
  await page.getByText("Moonstone Pendant").first().waitFor({ timeout: 5_000 });

  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("ตลาด (desktop): ตัวกรองอยู่ในแถบ ไม่มีปุ่มแผ่นตัวกรอง · แผงซื้อติดข้าง", async () => {
  const page = await openPage("desktop", { lang: "en" });
  await loginUI(page, buyer.email);
  await gotoSection(page, "market");
  await page.locator("[data-market-grid]").waitFor({ timeout: 10_000 });
  assert.equal(await page.locator("[data-market-filters]").isVisible(), false);
  await page.getByRole("group", { name: /type/i }).first().waitFor({ state: "visible" });
  await page.getByText("Moonstone Pendant").first().click();
  const buy = page.locator("[data-market-buybar]");
  await buy.waitFor({ timeout: 10_000 });
  assert.equal(await buy.evaluate((el) => getComputedStyle(el).position), "static");
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});
