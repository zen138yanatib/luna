// แคปหน้าจอสำหรับเอกสาร (screenshots/light|dark) จากระบบจริง — รันเฉพาะเมื่อสั่ง:
//   cd e2e && E2E_SCREENSHOTS=1 node run.mjs --only=90-screenshots     (หรือ cd screenshots && npm run shots)
import { test, before, after } from "node:test";
import { mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { openPage, closeBrowser, loginUI, makeUser, seedShop, call, gotoSection } from "../lib.mjs";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "screenshots");
const enabled = process.env.E2E_SCREENSHOTS === "1";
const LANG = process.env.SHOTS_LANG || "th";

let user;
before(async () => {
  if (!enabled) return;
  const s = await seedShop();
  user = await makeUser("Ploy", "shots");
  await call("POST", "/api/admin/wallet/grant", { token: s.admin, body: { email: user.email, tokens: 120, note: "welcome" } });
});
after(closeBrowser);

for (const theme of ["light", "dark"]) {
  test(`screenshots: ${theme}`, { skip: !enabled && "ตั้ง E2E_SCREENSHOTS=1 เพื่อแคปรูปเอกสาร" }, async () => {
    const dir = join(OUT, theme);
    mkdirSync(dir, { recursive: true });
    const page = await openPage("desktop", { lang: LANG, theme });
    const shot = async (name, full = false) => {
      await page.waitForTimeout(900);
      await page.screenshot({ path: join(dir, name + ".png"), fullPage: full });
      console.log(`✓ ${theme} ${name}`);
    };
    await page.goto(process.env.E2E_APP, { waitUntil: "networkidle" });
    await shot("01-login");
    await loginUI(page, user.email);
    const pages = [["today", "02-today"], ["tarot", "03-tarot"], ["poker", "04-cards"], ["chat", "05-chat"], ["birthday", "06-birthday"], ["phone", "07-phone"], ["prayer", "08-prayers"], ["market", "09-market"]];
    for (const [id, name] of pages) {
      await gotoSection(page, id);
      await page.mouse.wheel(0, 3000);
      await page.waitForTimeout(400);
      await page.mouse.wheel(0, -6000);
      await shot(name);
    }
    await page.getByRole("button", { name: /เมนูบัญชี|account menu|账户菜单|アカウントメニュー/i }).first().click();
    await shot("10-account-menu");
    await page.getByRole("menuitem", { name: /กระเป๋า|wallet|钱包|ウォレット/i }).first().click();
    await shot("11-wallet");
    await page.keyboard.press("Escape");
    await page.ctx.close();

    // คอนโซลผู้ดูแล
    const admin = await openPage("desktop", { lang: LANG, theme });
    await loginUI(admin, "admin", "admin");
    await admin.getByRole("button", { name: /เมนูบัญชี|account menu/i }).first().click();
    await admin.getByRole("menuitem", { name: /คอนโซลผู้ดูแล|admin console/i }).click();
    await admin.getByRole("dialog").first().waitFor();
    await admin.waitForTimeout(1200);
    await admin.screenshot({ path: join(dir, "12-admin.png") });
    console.log(`✓ ${theme} 12-admin`);
    await admin.ctx.close();

    // มือถือ
    const phone = await openPage("iphone", { lang: LANG, theme });
    await loginUI(phone, user.email);
    await phone.waitForTimeout(900);
    await phone.screenshot({ path: join(dir, "13-mobile.png") });
    console.log(`✓ ${theme} 13-mobile`);
    await phone.ctx.close();
  });
}
