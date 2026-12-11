// แคปหน้าจอสำหรับเอกสาร (screenshots/light|dark) จากระบบจริง — รันเฉพาะเมื่อสั่ง:
//   cd e2e && E2E_SCREENSHOTS=1 node run.mjs --only=90-screenshots     (หรือ cd screenshots && npm run shots)
import { test, before, after } from "node:test";
import { mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { openPage, closeBrowser, loginUI, makeUser, seedShop, call, sectionButtons } from "../lib.mjs";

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
    const names = ["02-chat", "03-cards", "04-birthday", "05-phone", "06-prayers", "07-market"];
    const buttons = await sectionButtons(page);
    for (let i = 0; i < Math.min(names.length, buttons.length); i++) {
      await buttons[i].click();
      await page.mouse.wheel(0, 3000);
      await page.waitForTimeout(400);
      await page.mouse.wheel(0, -6000);
      await shot(names[i]);
    }
    await page.getByRole("button", { name: /เมนูบัญชี|account menu|账户菜单|アカウントメニュー/i }).first().click();
    await shot("08-account-menu");
    await page.getByRole("menuitem", { name: /กระเป๋า|wallet|钱包|ウォレット/i }).first().click();
    await shot("09-wallet");
    await page.keyboard.press("Escape");
    await page.ctx.close();

    // คอนโซลผู้ดูแล
    const admin = await openPage("desktop", { lang: LANG, theme });
    await loginUI(admin, "admin", "admin");
    await admin.getByRole("button", { name: /เมนูบัญชี|account menu/i }).first().click();
    await admin.getByRole("menuitem", { name: /คอนโซลผู้ดูแล|admin console/i }).click();
    await admin.getByRole("dialog").first().waitFor();
    await admin.waitForTimeout(1200);
    await admin.screenshot({ path: join(dir, "10-admin.png") });
    console.log(`✓ ${theme} 10-admin`);
    await admin.ctx.close();

    // มือถือ
    const phone = await openPage("iphone", { lang: LANG, theme });
    await loginUI(phone, user.email);
    await phone.waitForTimeout(900);
    await phone.screenshot({ path: join(dir, "11-mobile.png") });
    console.log(`✓ ${theme} 11-mobile`);
    await phone.ctx.close();
  });
}
