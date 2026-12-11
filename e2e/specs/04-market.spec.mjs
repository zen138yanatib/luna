// ตลาด: ผู้ซื้อหาสินค้า → ใส่ตะกร้า → สั่งซื้อผ่านหน้าเว็บ · ผู้ขายเห็นออเดอร์ · ยอดเงินถูกตัดถูกต้อง
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, closeBrowser, loginUI, makeUser, seedShop, call, sectionButtons } from "../lib.mjs";

let S, buyer;
before(async () => {
  S = await seedShop();
  buyer = await makeUser("Buyer", "buyer");
  await call("POST", "/api/admin/wallet/grant", { token: S.admin, body: { email: buyer.email, tokens: 100, note: "e2e" } });
});
after(closeBrowser);

test("ผู้ซื้อ: ค้นหา → ดูสินค้า → ตะกร้า → สั่งซื้อ (iPhone)", async () => {
  const page = await openPage("iphone", { lang: "en" });
  await loginUI(page, buyer.email);
  const market = (await sectionButtons(page)).at(-1);
  await market.click();
  await page.getByRole("searchbox").or(page.getByPlaceholder(/search/i)).first().fill("Rose");
  const card = page.getByText("Rose Quartz").first();
  await card.waitFor({ timeout: 10_000 });
  await card.click();
  await page.getByRole("button", { name: /add to cart/i }).first().click();
  await page.getByRole("button", { name: /^cart|cart \(/i }).first().click();
  await page.getByRole("button", { name: /checkout this shop/i }).first().click();
  // ยังไม่มีสมุดที่อยู่ → ฟอร์มที่อยู่ใหม่เปิดให้เอง
  const form = page.locator("fieldset").first();
  await form.locator("input[autocomplete=name]").fill("Buyer E2E");
  await form.locator("input[autocomplete=tel]").fill("0899999999");
  await form.locator("textarea[autocomplete=street-address]").fill("1 Test Road, Pathum Wan");
  await form.locator("input[autocomplete=address-level1]").fill("Bangkok");
  await form.locator("input[autocomplete=postal-code]").fill("10330");
  const pay = page.getByRole("button", { name: /^pay/i }).first();
  await pay.click();
  await page.waitForFunction(() => !document.querySelector("[aria-busy=true]"), null, { timeout: 10_000 }).catch(() => {});
  // ต้องมีออเดอร์ 1 รายการ ยอดเงินลดลง 25
  await page.waitForTimeout(1500);
  const orders = await call("GET", "/api/market/orders", { token: buyer.token });
  assert.equal(orders.data.orders?.length, 1, JSON.stringify(orders.data));
  // ยอดที่ถูกตัด = ยอดออเดอร์จริง (ค่าสินค้า 25 + ค่าส่งตามวิธีที่เลือก) — ไม่ขาด ไม่เกิน
  const order = orders.data.orders[0];
  const total = order.subtotal + (order.shippingFee || 0);
  assert.ok(total >= 25, JSON.stringify(order));
  const wallet = await call("GET", "/api/wallet", { token: buyer.token });
  assert.equal(wallet.data.balance, 100 - total);
  const seen = await call("GET", "/api/market/seller/orders", { token: S.seller.token });
  assert.equal(seen.data.orders.length, 1);
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});
