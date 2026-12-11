/* =====================================================================
   capture.mjs — แคปหน้าจอ Selene ทุกหน้า ทั้งธีมสว่าง/มืด อัตโนมัติ
   ---------------------------------------------------------------------
   ต้องเปิด dev server ของ Next.js ไว้ก่อน (ไม่ต้องเปิด backend — สคริปต์จำลอง API ให้แล้ว):

     # เทอร์มินัลที่ 1
     npm run dev            # ที่รากโปรเจกต์ → http://localhost:3000

     # เทอร์มินัลที่ 2
     cd screenshots
     npm install            # ติดตั้ง playwright
     npm run shots          # หรือ: node capture.mjs

   ผลลัพธ์: รูป .png ในโฟลเดอร์ screenshots/light และ screenshots/dark
   ===================================================================== */

import { chromium } from "playwright-core";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdirSync } from "node:fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_URL = process.env.SELENE_URL || "http://localhost:3000";
const LANG = "th"; // เปลี่ยนเป็น "en" ได้ถ้าอยากได้ภาษาอังกฤษ

// ---------- ข้อมูลจำลอง (แทน backend) ----------
const ADMIN_USER = {
  name: "Yanatib", email: "yanatib@selene.app",
  provider: "email", role: "admin", createdAt: "2026-06-20T00:00:00.000Z",
};

function sampleStats() {
  const now = Date.now(), DAY = 86400000;
  const users = [
    ADMIN_USER,
    { name: "Ploy", email: "ploy@selene.app", provider: "google", role: "user", createdAt: new Date(now - 9 * DAY).toISOString() },
    { name: "Mark", email: "mark@selene.app", provider: "email", role: "user", createdAt: new Date(now - 6 * DAY).toISOString() },
    { name: "Nan", email: "nan@selene.app", provider: "facebook", role: "user", createdAt: new Date(now - 3 * DAY).toISOString() },
    { name: "Beam", email: "beam@selene.app", provider: "email", role: "user", createdAt: new Date(now - 1 * DAY).toISOString() },
  ];
  const types = ["tarot", "poker", "birthday"];
  const events = [];
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let d = 13; d >= 0; d--) {
    const count = Math.floor(rnd() * 6);
    for (let i = 0; i < count; i++) {
      const u = users[Math.floor(rnd() * users.length)];
      const type = types[Math.floor(rnd() * types.length)];
      events.push({ email: u.email, name: u.name, type, ts: now - d * DAY - Math.floor(rnd() * DAY * 0.4) });
    }
  }
  return { users, events };
}

const READING =
  "ไพ่ทั้งสามทอแสงนุ่มนวล บอกเล่าเส้นทางที่กำลังคลี่คลายอย่างงดงาม " +
  "อดีตวางรากฐานของความพยายามไว้อย่างมั่นคง ปัจจุบันคือช่วงเวลาที่หัวใจเริ่มเปิดรับสิ่งใหม่ " +
  "และอนาคตกำลังพาก้าวเดินไปสู่ความสว่างไสว\n\n" +
  "ขอให้เชื่อมั่นในจังหวะของตัวเอง สิ่งดี ๆ กำลังผลิบานในเวลาที่เหมาะสม ✦";

// ---------- ข้อความบนปุ่ม (ใช้หาปุ่มแทน id เดิม) ----------
const L = {
  th: {
    poker: /ไพ่ป๊อก/, birthday: /วันเกิด/, shuffle: /สับไพ่/,
    ai: /ให้ AI ทำนาย/, admin: /แอดมิน/, datePrompt: /เลือกวันเกิดของคุณ/, reveal: /ดูดวงของฉัน/, june: "มิถุนายน",
  },
  en: {
    poker: /Playing Cards/, birthday: /Birth Date/, shuffle: /Shuffle Cards/,
    ai: /Interpret with AI/, admin: /Admin/, datePrompt: /Select your date/, reveal: /Reveal my reading/, june: "June",
  },
}[LANG];

// ---------- แคป 1 หน้า ----------
async function shot(browser, theme, outDir, s) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });

  await ctx.addInitScript(([theme, lang, loggedIn]) => {
    localStorage.setItem("tarot_theme", theme);
    localStorage.setItem("tarot_lang", lang);
    // ล็อกอินแล้ว = มีป้าย session → หน้าเว็บจะขอ token จาก /api/auth/refresh (จำลองไว้ด้านล่าง)
    if (loggedIn) localStorage.setItem("selene_session", "1");
  }, [theme, LANG, s.loggedIn]);

  // จำลอง API ทั้งหมด (ไม่ต้องมี backend จริง)
  await ctx.route("**/api/auth/refresh", (r) =>
    s.loggedIn
      ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ accessToken: "demo-token", user: ADMIN_USER }) })
      : r.fulfill({ status: 401, contentType: "application/json", body: '{"error":"invalid_refresh"}' })
  );
  await ctx.route("**/api/auth/me", (r) =>
    s.loggedIn
      ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: ADMIN_USER }) })
      : r.fulfill({ status: 401, contentType: "application/json", body: '{"error":"unauthorized"}' })
  );
  await ctx.route("**/api/admin/stats", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sampleStats()) })
  );
  await ctx.route("**/api/events", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' })
  );
  await ctx.route("**/api/ai/interpret", (r) =>
    r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: READING })
  );

  const page = await ctx.newPage();
  await page.goto(APP_URL, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);

  await s.act(page);
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(outDir, s.name + ".png"), fullPage: !!s.full });
  await ctx.close();
}

// ---------- ขั้นตอนของแต่ละหน้า ----------
async function draw1(p) {
  await p.getByRole("button", { name: L.shuffle }).click();
  await p.waitForSelector(".fan-card", { timeout: 8000 });
  await p.waitForTimeout(400);
  // ใบท้ายสุดอยู่บนสุดของกอง จึงคลิกได้โดยไม่โดนใบอื่นบัง
  await p.locator(".fan-card").last().click();
  await p.waitForTimeout(1200);
}
async function interpret(p) {
  await p.getByRole("button", { name: L.ai }).click();
  await p.waitForTimeout(1300);
}
async function birthday(p) {
  await p.getByRole("button", { name: L.birthday }).click();
  await p.waitForTimeout(300);
  await p.getByRole("button", { name: L.datePrompt }).click();
  await p.waitForTimeout(300);
  // ตัวเลือกเดือน/ปีเป็นแบบเข้าธีม (ไม่ใช่ <select>) — กดเปิดแล้วเลือกตัวเลือก
  await p.getByRole("combobox", { name: "Year" }).click();
  await p.getByRole("option", { name: "2000", exact: true }).click();
  await p.getByRole("combobox", { name: "Month" }).click();
  await p.getByRole("option", { name: L.june, exact: true }).click();
  await p.getByRole("button", { name: "15", exact: true }).click();
  await p.getByRole("button", { name: L.reveal }).click();
  await p.waitForTimeout(700);
}
async function admin(p) {
  await p.getByRole("button", { name: L.admin }).click();
  await p.waitForTimeout(900);
}

const SHOTS = [
  { name: "01-login", loggedIn: false, full: false, act: async () => {} },
  { name: "02-home-tarot", loggedIn: true, full: true, act: async () => {} },
  { name: "03-reading", loggedIn: true, full: true, act: draw1 },
  { name: "04-ai-reading", loggedIn: true, full: true, act: async (p) => { await draw1(p); await interpret(p); } },
  { name: "05-playing-cards", loggedIn: true, full: true, act: async (p) => { await p.getByRole("button", { name: L.poker }).click(); await p.waitForTimeout(500); } },
  { name: "06-birthday", loggedIn: true, full: true, act: async (p) => { await p.getByRole("button", { name: L.birthday }).click(); await p.waitForTimeout(500); } },
  { name: "07-birthday-result", loggedIn: true, full: true, act: birthday },
  { name: "08-settings", loggedIn: true, full: false, act: async (p) => { await p.getByLabel("Settings").click(); await p.waitForTimeout(500); } },
  { name: "09-admin", loggedIn: true, full: false, act: admin },
];

// ใช้เบราว์เซอร์ที่ติดตั้งในเครื่องอยู่แล้ว (Edge/Chrome) — ไม่ต้องโหลดเพิ่ม
async function launchBrowser() {
  const tries = [{ channel: "msedge" }, { channel: "chrome" }, {}];
  let lastErr;
  for (const opt of tries) {
    try { return await chromium.launch(opt); } catch (e) { lastErr = e; }
  }
  throw new Error(
    "เปิดเบราว์เซอร์ไม่ได้ ต้องมี Microsoft Edge หรือ Google Chrome ในเครื่อง\n" + (lastErr ? lastErr.message : "")
  );
}

async function main() {
  const browser = await launchBrowser();
  for (const theme of ["light", "dark"]) {
    const outDir = join(__dirname, theme);
    mkdirSync(outDir, { recursive: true });
    for (const s of SHOTS) {
      try { await shot(browser, theme, outDir, s); console.log("✓", theme, s.name); }
      catch (e) { console.warn("✗", theme, s.name, "-", e.message); }
    }
  }
  await browser.close();
  console.log("\nเสร็จแล้ว! ดูรูปได้ที่ screenshots/light และ screenshots/dark");
}

main().catch((e) => { console.error(e); process.exit(1); });
