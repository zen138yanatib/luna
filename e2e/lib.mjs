// ตัวช่วยร่วมของเทสต์ E2E: เรียก API, สร้างผู้ใช้, เปิดเบราว์เซอร์ตามอุปกรณ์, จับ error ในหน้า
import { chromium } from "playwright-core";
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const API = process.env.E2E_API || "http://127.0.0.1:8790";
export const APP = process.env.E2E_APP || "http://localhost:3290";
export const PW = "Selene1234";
export const OUT = join(dirname(fileURLToPath(import.meta.url)), "artifacts");
mkdirSync(OUT, { recursive: true });

export const DEVICES = {
  iphone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  ipad: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  ipadLandscape: { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
export const THAI = /[฀-฾เ-๿]/;

let seq = 0;
export const uniqueEmail = (p = "u") => `${p}${Date.now().toString(36)}${seq++}@e2e.test`;

export async function call(method, path, { token, body, raw, headers = {} } = {}) {
  const r = await fetch(API + path, {
    method,
    headers: {
      ...(raw ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "X-Selene-Auth": "1",
      ...headers,
    },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  return { status: r.status, data };
}

// สมัคร + ยืนยัน + ล็อกอินผ่าน API → { email, token }
export async function makeUser(name = "Tester", prefix = "u") {
  const email = uniqueEmail(prefix);
  const r = await call("POST", "/api/auth/register", { body: { name, email, password: PW, acceptTerms: true } });
  if (!r.data?.verifyToken) throw new Error("register failed: " + JSON.stringify(r));
  await call("POST", "/api/auth/verify", { body: { token: r.data.verifyToken } });
  const l = await call("POST", "/api/auth/login", { body: { email, password: PW } });
  if (!l.data?.accessToken) throw new Error("login failed: " + JSON.stringify(l));
  return { email, token: l.data.accessToken, name };
}

export async function adminToken() {
  const l = await call("POST", "/api/auth/login", { body: { email: "admin", password: "admin" } });
  if (!l.data?.accessToken) throw new Error("admin login failed: " + JSON.stringify(l));
  return l.data.accessToken;
}

let browser;
export async function getBrowser() {
  if (browser) return browser;
  const ch = process.env.E2E_BROWSER || "msedge";
  browser = await chromium.launch(ch === "chromium" ? {} : { channel: ch }).catch(() => chromium.launch({ channel: "chrome" }));
  return browser;
}
export async function closeBrowser() {
  await browser?.close();
  browser = null;
}

// เปิดหน้าใหม่ตามอุปกรณ์/ภาษา/ธีม พร้อมเก็บ error ทุกชนิดไว้ใน page.problems
export async function openPage(device = "desktop", { lang = "en", theme = "light" } = {}) {
  const b = await getBrowser();
  const ctx = await b.newContext({ ...DEVICES[device], colorScheme: theme, locale: lang === "zh" ? "zh-CN" : lang });
  await ctx.addInitScript(
    ([l, t]) => {
      localStorage.setItem("tarot_lang", l);
      localStorage.setItem("tarot_theme", t);
    },
    [lang, theme],
  );
  const page = await ctx.newPage();
  page.problems = [];
  page.on("pageerror", (e) => page.problems.push("pageerror: " + e.message));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const t = m.text();
    // คำตอบ 4xx ที่เทสต์ตั้งใจยิง (เช่น รหัสผิด) เบราว์เซอร์พิมพ์เป็น console error — ไม่นับ
    if (/Failed to load resource: the server responded with a status of 4\d\d/.test(t)) return;
    page.problems.push("console: " + t.slice(0, 300));
  });
  page.on("response", (r) => {
    if (r.status() >= 500) page.problems.push(`HTTP ${r.status()} ${r.url()}`);
  });
  page.ctx = ctx;
  return page;
}

export async function loginUI(page, email, password = PW) {
  await page.goto(APP, { waitUntil: "networkidle" });
  await page.locator("#loginEmail").fill(email);
  await page.locator("#loginPassword").fill(password);
  await page.locator("#loginPassword").press("Enter");
  await page.getByRole("button", { name: /account menu|เมนูบัญชี|账户菜单|アカウントメニュー/i }).first().waitFor({ timeout: 15_000 });
}

// ทุกหมวดของแอป (ตรงกับ components/shell/navItems.js → DECKS)
export const SECTIONS = ["today", "tarot", "poker", "chat", "astro", "birthday", "phone", "prayer", "market"];

// ไปหมวดนั้นผ่านเมนูจริง (แถบข้าง / แถบล่าง / แผ่น "เพิ่มเติม" / ตัวเลือกทาโรต์–ไพ่ป๊อก) แล้วรอหน้าโหลด
export async function gotoSection(page, id) {
  const navId = id === "tarot" || id === "poker" ? "cards" : id;
  const current = page.locator(`main [data-deck="${id}"]`);
  if (await current.count()) return;
  let btn = page.locator(`[data-nav="${navId}"]:visible`).first();
  if (!(await btn.count())) {
    await page.locator('[data-nav="more"]:visible').first().click();
    btn = page.locator(`[role="dialog"] [data-nav="${navId}"]`).first();
  }
  await btn.click();
  if (navId === "cards" && !(await current.count())) {
    await page.locator("main").getByRole("group").first().locator("button").nth(id === "tarot" ? 0 : 1).click();
  }
  await current.waitFor({ timeout: 10_000 });
}

// วนทุกหมวด: fn(id) หลังเปิดหมวดนั้นแล้ว
export async function eachSection(page, fn, ids = SECTIONS) {
  for (const id of ids) {
    await gotoSection(page, id);
    await page.waitForTimeout(350); // ให้อนิเมชันเข้าหน้าจบก่อนตรวจ
    await fn(id);
  }
}

export async function horizontalOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

export async function shot(page, name) {
  await page.screenshot({ path: join(OUT, name + ".png") });
}

// axe-core: ฉีดเข้าหน้าแล้วตรวจ คืนเฉพาะปัญหาระดับ serious/critical
const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
export async function axe(page, { include } = {}) {
  await page.addScriptTag({ content: AXE });
  const res = await page.evaluate(async (inc) => {
    // eslint-disable-next-line no-undef
    const r = await window.axe.run(inc ? document.querySelector(inc) : document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] },
      resultTypes: ["violations"],
    });
    return r.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 4).map((n) => ({ target: n.target.join(" "), summary: (n.failureSummary || "").split("\n").slice(0, 3).join(" ") })),
      count: v.nodes.length,
    }));
  }, include);
  return res.filter((v) => v.impact === "serious" || v.impact === "critical");
}

// PNG จริงขนาด 8×6 สำหรับรูปสินค้า (เซิร์ฟเวอร์ตรวจโครงสร้างไฟล์)
export const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAYAAAD+Bd/7AAAAKUlEQVR4AczKoQ0AAAgDQdIFWYBh8KyKxhZbh+WTc4/2pKoYKtjRh2EBAAD//6VB+skAAAAGSURBVAMA1XUWZdSSqH4AAAAASUVORK5CYII=",
  "base64",
);

// ร้าน + สินค้าที่พร้อมขาย (ผ่าน API) → { seller, shop, product }
export async function seedShop() {
  const admin = await adminToken();
  const seller = await makeUser("Seller", "seller");
  const a = await call("POST", "/api/market/shops", { token: seller.token, body: { name: `Moon Crystal ${Date.now().toString(36)}${seq++}`, category: "crystal" } });
  if (a.status !== 200 || !a.data?.shop) throw new Error("shop create failed: " + JSON.stringify(a.data));
  const shop = a.data.shop;
  await call("POST", `/api/market/admin/shops/${shop.id}/approve`, { token: admin });
  const up = await call("POST", "/api/market/seller/uploads", { token: seller.token, raw: PNG, headers: { "Content-Type": "image/png" } });
  const p = await call("POST", "/api/market/seller/products", {
    token: seller.token,
    body: { type: "product", title: "Rose Quartz", category: "crystal", price: 25, stock: 5, images: [up.data.path], status: "active", description: "A calm pink stone." },
  });
  if (p.status !== 201) throw new Error("product create failed: " + JSON.stringify(p));
  return { seller, shop, product: p.data.product, admin };
}
