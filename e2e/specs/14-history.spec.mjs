// ประวัติการดูดวง + รูปแชร์: ดูไพ่ → อยู่ในประวัติ → เขียนบันทึก → ติดดาว → ลบ
// · ปุ่มแชร์สร้างรูปจริง (4:5 = 1080×1350 · 9:16 = 1080×1920) · เปิดประวัติจากเมนูบัญชี · axe ในหน้าต่างประวัติ
// รูปแชร์/ภาพหน้าจอถูกเก็บไว้ที่ e2e/artifacts/ (history-*.png, share-*.png) ไว้ตรวจด้วยตา
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { OUT, openPage, closeBrowser, loginUI, makeUser, adminToken, call, gotoSection, axe, shot, horizontalOverflow } from "../lib.mjs";

const fmt = (vs) => vs.map((v) => `${v.impact} ${v.id} ×${v.count}: ${v.help}\n    ${v.nodes.map((n) => n.target + " — " + n.summary).join("\n    ")}`).join("\n");
const S = {};

before(async () => {
  S.admin = await adminToken();
  S.user = await makeUser("History", "hist");
  await call("POST", "/api/admin/wallet/grant", { token: S.admin, body: { email: S.user.email, tokens: 50, note: "e2e history" } });
});
after(closeBrowser);

const history = async (token, q = "") => (await call("GET", "/api/history" + q, { token })).data;

// รอรูปพรีวิวในหน้าต่างแชร์ แล้วคืนขนาดจริงของไฟล์ PNG (+ บันทึกไฟล์ไว้ดู)
async function sharedImage(page, format, file) {
  const img = page.locator(`img[data-share-preview="${format}"]`);
  await img.waitFor({ timeout: 20_000 });
  const out = await img.evaluate(async (el) => {
    await el.decode();
    // CSP ไม่ให้ fetch(blob:) — อ่านพิกเซลผ่าน canvas แทน (ขนาดเท่ารูปจริง)
    const cv = document.createElement("canvas");
    cv.width = el.naturalWidth;
    cv.height = el.naturalHeight;
    cv.getContext("2d").drawImage(el, 0, 0);
    const url = cv.toDataURL("image/png");
    return { w: el.naturalWidth, h: el.naturalHeight, blob: el.src.startsWith("blob:"), size: Math.round((url.length * 3) / 4), b64: url.split(",")[1] };
  });
  if (file) writeFileSync(join(OUT, file), Buffer.from(out.b64, "base64"));
  return out;
}

async function shareBothFormats(page, prefix) {
  await page.locator("[role=dialog] [data-share-preview], [role=dialog] [role=status]").first().waitFor();
  const post = await sharedImage(page, "post", `share-${prefix}-post.png`);
  assert.deepEqual([post.w, post.h, post.blob], [1080, 1350, true], "รูปโพสต์ 4:5");
  assert.ok(post.size > 50_000, "รูปต้องมีเนื้อหาจริง");
  const dialog = page.getByRole("dialog").last();
  await dialog.getByRole("group").getByRole("button").nth(1).click();
  const story = await sharedImage(page, "story", `share-${prefix}-story.png`);
  assert.deepEqual([story.w, story.h], [1080, 1920], "รูปสตอรี่ 9:16");
  // ทางสำรองเมื่อแชร์ไฟล์ไม่ได้: ดาวน์โหลด PNG + LINE
  assert.match(await dialog.locator("[data-share-download]").getAttribute("download"), /^selene-.+-story\.png$/);
  assert.match(await dialog.locator('a[href^="https://line.me/R/share?text="]').getAttribute("href"), /selene|localhost/i);
}

test("ดูไพ่ 3 ใบ → บันทึกลงประวัติ → แชร์รูป 2 ขนาด → เปิดจากลิงก์ → บันทึกโน้ต → ติดดาว → ลบ (desktop)", async () => {
  const page = await openPage("desktop", { lang: "en", theme: "light" });
  await loginUI(page, S.user.email);
  await gotoSection(page, "tarot");
  await page.locator("main").getByRole("group").nth(1).locator("button").nth(1).click(); // 3 ใบ
  await page.locator("[data-shuffle]").click();
  await page.locator("[data-fan-card]").first().waitFor({ timeout: 10_000 });
  await page.waitForTimeout(500);
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(2, 2);
    await page.locator("[data-fan-card]:not([disabled])").last().click();
    await page.waitForTimeout(700);
  }
  await page.waitForFunction(() => document.querySelectorAll('[data-reading-card="revealed"]').length === 3, null, { timeout: 15_000 });
  const names = await page.locator('[data-reading-card="revealed"] h3').allInnerTexts();

  // บันทึกอัตโนมัติ (ข้อมูลสั้น: รหัสไพ่ + ตั้ง/กลับหัว)
  const saved = page.locator("[data-history-saved]");
  await saved.waitFor({ timeout: 10_000 });
  const list = await history(S.user.token);
  assert.equal(list.items.length, 1);
  const row = list.items[0];
  assert.equal(row.type, "tarot");
  assert.equal(row.data.mode, 3);
  assert.equal(row.data.cards.length, 3);
  assert.equal(await saved.getAttribute("data-history-saved"), row.id);

  // แชร์ผลที่เพิ่งดู
  await page.locator("main [data-share-open]").first().click();
  await shareBothFormats(page, "tarot3");
  await page.keyboard.press("Escape");
  await page.locator("img[data-share-preview]").waitFor({ state: "detached" });

  // ลิงก์ "ดูประวัติ" → เปิดรายการนี้เลย
  await page.locator("[data-history-view]").click();
  const detail = page.locator(`[data-history-detail="${row.id}"]`);
  await detail.waitFor();
  for (const n of names) assert.ok((await detail.innerText()).includes(n), `ต้องเห็นไพ่ ${n} ในประวัติ`);
  await shot(page, "history-detail-desktop-light");

  // บันทึกโน้ต
  const note = page.locator("[data-history-note]");
  await note.fill("Felt calm. The new job offer came two days later.");
  await page.locator("[data-history-note-save]").click();
  await page.getByText(/note saved/i).first().waitFor();
  assert.equal((await history(S.user.token)).items[0].note, "Felt calm. The new job offer came two days later.");

  // ติดดาว
  const star = page.locator("[data-history-star]");
  await star.click();
  await page.waitForFunction(() => document.querySelector("[data-history-star]")?.getAttribute("aria-pressed") === "true");
  assert.equal((await history(S.user.token)).items[0].starred, true);

  // กลับรายการ: เห็นรายการ + โฟกัสกลับที่แถวเดิม
  await page.locator("[data-history-back]").click();
  const item = page.locator(`[data-history-item="${row.id}"]`);
  await item.waitFor();
  await page.waitForFunction((id) => document.activeElement?.getAttribute("data-history-item") === id, row.id);
  const v = await axe(page, { include: "[role=dialog]" });
  assert.equal(v.length, 0, fmt(v));
  await shot(page, "history-list-desktop-light");

  // ลบ (ต้องยืนยัน)
  await item.click();
  await page.locator("[data-history-delete]").click();
  await page.locator("[data-confirm-delete]").click();
  await page.locator("[data-history-empty]").waitFor();
  assert.equal((await history(S.user.token)).counts.all, 0);
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("เบอร์โทร → อยู่ในประวัติ · เปิดประวัติจากเมนูบัญชี · กรองชนิด · แชร์จากประวัติ (iPhone, ไทย, ธีมมืด)", async () => {
  const u = await makeUser("Phone", "hphone");
  await call("POST", "/api/admin/wallet/grant", { token: S.admin, body: { email: u.email, tokens: 20, note: "e2e history" } });
  const page = await openPage("iphone", { lang: "th", theme: "dark" });
  await loginUI(page, u.email);
  await gotoSection(page, "phone");
  await page.locator("#phone-input").pressSequentially("0891234567");
  await page.locator("main button[type=submit]").click();
  await page.locator("#phone-score-title").waitFor();
  await page.locator("[data-history-saved]").waitFor({ timeout: 10_000 });
  assert.equal(await horizontalOverflow(page), 0);

  await page.getByRole("button", { name: /เมนูบัญชี/ }).first().click();
  await page.getByRole("menuitem", { name: /ประวัติการดูดวง/ }).click();
  const dialog = page.getByRole("dialog", { name: /ประวัติการดูดวง/ });
  await dialog.waitFor();
  await dialog.locator('[data-history-type="phone"]').first().waitFor();
  await dialog.locator('[data-history-filter="tarot"]').click();
  await dialog.locator("[data-history-empty]").waitFor();
  await dialog.locator('[data-history-filter="phone"]').click();
  await dialog.locator('[data-history-type="phone"]').first().click();
  await dialog.locator("[data-history-detail]").waitFor();
  assert.match(await dialog.locator("[data-history-detail]").innerText(), /089-123-4567/);
  await shot(page, "history-detail-iphone-dark-th");
  await dialog.locator("[data-share-open]").click();
  await shareBothFormats(page, "phone");
  // ค่าเริ่มต้นซ่อนกลางเบอร์บนรูป → เปิดสวิตช์แล้ววาดใหม่ได้
  await page.getByRole("switch").click();
  await sharedImage(page, "story");
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

// ผลทุกชนิดที่บันทึกผ่าน API → แสดงในประวัติได้ + แชร์ได้ทั้งสองขนาด (เก็บรูปไว้ตรวจด้วยตา)
const SEED = [
  { type: "tarot", data: { mode: 1, cards: [{ id: 17, r: false }] }, aiText: "The Star shines over you tonight. Whatever was wounded is quietly healing, and hope is returning in small, steady ways. Let yourself rest, then reach gently toward what you want — the timing is kinder than it looks." },
  { type: "poker", data: { mode: 3, cards: [{ id: "QH" }, { id: "AS" }, { id: "X2" }] } },
  { type: "birthday", data: { d: 10, m: 1, y: 2000, g: "f" } },
  { type: "daily", data: { id: 19, r: true, day: "2026-12-12" } },
];

for (const k of [
  { device: "desktop", theme: "dark", lang: "th" },
  { device: "iphone", theme: "light", lang: "en" },
]) {
  test(`ทุกชนิดในประวัติ + รูปแชร์ (${k.device} ${k.theme} ${k.lang})`, async () => {
    const u = await makeUser("Seeded", "seed");
    for (const e of SEED) assert.equal((await call("POST", "/api/history", { token: u.token, body: { ...e, lang: k.lang } })).status, 201);
    const page = await openPage(k.device, { lang: k.lang, theme: k.theme });
    await loginUI(page, u.email);
    await page.getByRole("button", { name: /account menu|เมนูบัญชี/i }).first().click();
    await page.locator("[data-menu-history]").click();
    const dialog = page.getByRole("dialog").first();
    await dialog.locator("[data-history-item]").nth(SEED.length - 1).waitFor();
    assert.equal(await dialog.locator("[data-history-item]").count(), SEED.length);
    await shot(page, `history-list-${k.device}-${k.theme}`);
    const v = await axe(page, { include: "[role=dialog]" });
    assert.equal(v.length, 0, fmt(v));

    for (const e of SEED) {
      await dialog.locator(`[data-history-type="${e.type}"]`).first().click();
      await dialog.locator("[data-history-detail]").waitFor();
      if (e.aiText) assert.ok((await dialog.innerText()).includes("The Star shines"));
      if (k.device === "iphone" && e.type === "poker") await shot(page, `history-detail-poker-${k.device}-${k.theme}`);
      if (k.device === "desktop") {
        await dialog.locator("[data-share-open]").click();
        await shareBothFormats(page, `${e.type}-${k.lang}`);
        await page.keyboard.press("Escape");
        await page.locator("img[data-share-preview]").waitFor({ state: "detached" });
      }
      await dialog.locator("[data-history-back]").click();
      await dialog.locator("[data-history-list]").waitFor();
    }
    assert.deepEqual(page.problems, []);
    await page.ctx.close();
  });
}
