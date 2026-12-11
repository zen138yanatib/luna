// แชทกับ AI: หน้าว่าง (การ์ดคำถาม 2×2) · ช่องพิมพ์อยู่เหนือแถบล่างเสมอ · ส่งข้อความแล้วเจอแถว error ที่ออกแบบไว้
// (backend ของ E2E ไม่มี ANTHROPIC_API_KEY) · คำตอบจำลองผ่าน page.route → ปุ่มคัดลอก/แชร์/ถามต่อ · คีย์บอร์ด Enter/Shift+Enter
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, closeBrowser, loginUI, makeUser, gotoSection, horizontalOverflow, axe } from "../lib.mjs";

let user;
before(async () => {
  user = await makeUser("Chatter", "chat");
});
after(closeBrowser);

const REPLY = "The moon favours you this month.\n\n- **Colour:** soft pink\n- **Day:** Friday\n\nTrust your heart.";

// คำตอบจำลองแบบสตรีม (text/plain) ตามรูปแบบจริงของ /api/ai/chat
async function mockReply(page, body = REPLY) {
  const sent = [];
  await page.route("**/api/ai/chat", (route) => {
    sent.push(JSON.parse(route.request().postData() || "{}"));
    return route.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body });
  });
  return sent;
}

// คำขอแชทที่ตั้งใจให้ล้ม (ไม่มี API key → 503) ไม่นับเป็นปัญหาของหน้า
const realProblems = (page) => page.problems.filter((p) => !/HTTP 50\d .*\/api\/ai\/chat/.test(p) && !/Failed to load resource: .*status of 50\d/.test(p));

async function openChat(device, opts) {
  const page = await openPage(device, opts);
  await loginUI(page, user.email);
  await page.evaluate(() => sessionStorage.removeItem("selene_chat"));
  await gotoSection(page, "chat");
  await page.waitForTimeout(500);
  return page;
}

for (const device of ["iphone", "desktop"]) {
  test(`หน้าว่าง: การ์ด 2×2 + ช่องพิมพ์ติดล่าง (${device})`, async () => {
    const page = await openChat(device, { lang: "en" });
    const cards = page.locator("[data-chat-card]");
    assert.equal(await cards.count(), 4);
    for (let i = 0; i < 4; i++) assert.ok(await cards.nth(i).isVisible(), `card ${i} visible`);
    const [a, b, c] = await Promise.all([0, 1, 2].map((i) => cards.nth(i).boundingBox()));
    assert.ok(Math.abs(a.y - b.y) < 2 && b.x > a.x, "สองใบแรกอยู่แถวเดียวกัน");
    assert.ok(c.y > a.y + a.height - 2, "ใบที่สามขึ้นแถวใหม่");

    // ช่องพิมพ์มองเห็นได้ทั้งกล่องโดยไม่ต้องเลื่อน และไม่ถูกแถบเมนูล่างบัง
    const geo = await page.evaluate(() => {
      const f = document.querySelector("main form").getBoundingClientRect();
      const nav = [...document.querySelectorAll("nav")].find((n) => getComputedStyle(n).position === "fixed" && n.getBoundingClientRect().bottom >= innerHeight - 1 && n.offsetParent);
      return { bottom: f.bottom, top: f.top, vh: innerHeight, navTop: nav ? nav.getBoundingClientRect().top : innerHeight };
    });
    assert.ok(geo.top > 0 && geo.bottom <= geo.navTop + 0.5, `composer ${geo.top}-${geo.bottom} navTop ${geo.navTop}`);

    const sendBtn = page.getByRole("button", { name: "Send", exact: true });
    assert.equal(await sendBtn.isDisabled(), true, "ปุ่มส่งปิดเมื่อยังไม่พิมพ์");
    await page.locator("#chat-input").fill("hello");
    assert.equal(await sendBtn.isDisabled(), false);
    assert.ok((await horizontalOverflow(page)) <= 1);
    assert.deepEqual(page.problems, []);
    await page.ctx.close();
  });
}

test("ส่งข้อความจริง (ไม่มี API key): แถว error + ลองอีกครั้ง และช่องพิมพ์ยังใช้ได้", async () => {
  const page = await openChat("desktop", { lang: "en" });
  const input = page.locator("#chat-input");
  await input.fill("Will I be lucky this week?");
  await input.press("Enter");
  const err = page.locator("[data-chat-error]");
  await err.waitFor({ timeout: 15_000 });
  // ไม่มีคีย์ → ข้อความ error ของ AI · โทเคนไม่พอ → ปุ่มเติมโทเคน — อย่างใดอย่างหนึ่งต้องโผล่ในแถวที่ออกแบบไว้
  assert.ok(await err.getByRole("alert").first().isVisible());
  assert.ok(await page.getByText("Not sent", { exact: true }).isVisible(), "ข้อความที่ส่งไม่สำเร็จยังอยู่พร้อมป้าย");
  assert.ok(await page.getByText("Will I be lucky this week?").isVisible());
  assert.ok(await err.getByRole("button", { name: "Retry" }).isVisible());

  // ช่องพิมพ์ว่าง พร้อมพิมพ์ต่อ
  assert.equal(await input.isEnabled(), true);
  assert.equal(await input.inputValue(), "");
  await input.fill("Another question");
  assert.equal(await page.getByRole("button", { name: "Send", exact: true }).isDisabled(), false);

  // กดลองอีกครั้งด้วยคำตอบจำลอง → สำเร็จ แถว error หาย
  const sent = await mockReply(page);
  await err.getByRole("button", { name: "Retry" }).click();
  await page.getByRole("button", { name: "Copy", exact: true }).waitFor({ timeout: 15_000 });
  assert.equal(await err.count(), 0);
  assert.equal(sent.at(-1).messages.at(-1).content, "Will I be lucky this week?");
  assert.deepEqual(realProblems(page), []);
  await page.ctx.close();
});

test("คำตอบของ Selene: คัดลอก (มีคำว่า Copied) · แชร์ · ถามต่อ · เก็บใน session", async () => {
  const page = await openChat("desktop", { lang: "en" });
  await page.ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  const sent = await mockReply(page);
  await page.locator("[data-chat-card]").first().click();
  const copyBtn = page.getByRole("button", { name: "Copy", exact: true });
  await copyBtn.waitFor({ timeout: 15_000 });
  assert.ok(await page.getByRole("button", { name: "Share", exact: true }).isVisible());
  // ตัวหนา/รายการถูกจัดรูปแบบ (ไม่เห็น ** ดิบ)
  assert.ok(await page.locator("main li strong", { hasText: "Colour:" }).isVisible());
  assert.equal(await page.getByText("**Colour:**").count(), 0);

  await copyBtn.click();
  await page.getByRole("button", { name: "Copied", exact: true }).waitFor({ timeout: 3000 });
  assert.equal((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n"), REPLY); // Windows ใส่ CRLF

  // ถามต่อ 2 ตัวเลือก → กดแล้วส่งประวัติทั้งชุด (user/assistant/user)
  const follows = page.locator("[data-chat-follow]");
  assert.equal(await follows.count(), 2);
  await follows.first().click();
  await page.waitForFunction(() => document.querySelectorAll('button[aria-label="Copy"]').length === 2, null, { timeout: 15_000 });
  assert.deepEqual(sent.at(-1).messages.map((m) => m.role), ["user", "assistant", "user"]);

  // สลับหน้าแล้วกลับมา → บทสนทนายังอยู่ (sessionStorage)
  await gotoSection(page, "today");
  await gotoSection(page, "chat");
  await page.getByRole("button", { name: "Copy", exact: true }).first().waitFor();
  assert.equal(await page.locator("[data-chat-card]").count(), 0);

  // เริ่มแชทใหม่ → กลับไปหน้าว่าง
  await page.getByRole("button", { name: "New chat" }).click();
  await page.locator("[data-chat-card]").first().waitFor();
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("คีย์บอร์ด: เดสก์ท็อป Enter ส่ง / Shift+Enter ขึ้นบรรทัด · จอสัมผัส Enter ขึ้นบรรทัด", async () => {
  const page = await openChat("desktop", { lang: "en" });
  const sent = await mockReply(page);
  const input = page.locator("#chat-input");
  await input.click();
  await page.keyboard.type("line one");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("line two");
  assert.equal(await input.inputValue(), "line one\nline two");
  assert.equal(sent.length, 0);
  const h1 = (await input.boundingBox()).height;
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("three");
  assert.ok((await input.boundingBox()).height > h1, "ช่องพิมพ์สูงขึ้นตามบรรทัด");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Copy", exact: true }).waitFor({ timeout: 15_000 });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].messages[0].content, "line one\nline two\nthree");
  // หลังตอบเสร็จ โฟกัสกลับมาที่ช่องพิมพ์ (พิมพ์ต่อได้ทันที)
  assert.equal(await page.evaluate(() => document.activeElement?.id), "chat-input");
  await page.ctx.close();

  const phone = await openChat("iphone", { lang: "en" });
  const sentPhone = await mockReply(phone);
  const box = phone.locator("#chat-input");
  await box.click();
  await phone.keyboard.type("hi");
  await phone.keyboard.press("Enter");
  await phone.keyboard.type("there");
  assert.equal(await box.inputValue(), "hi\nthere");
  assert.equal(sentPhone.length, 0, "จอสัมผัส: Enter ไม่ส่ง");
  await phone.getByRole("button", { name: "Send", exact: true }).click();
  await phone.getByRole("button", { name: "Copy", exact: true }).waitFor({ timeout: 15_000 });
  assert.equal(sentPhone.length, 1);
  assert.ok((await horizontalOverflow(phone)) <= 1);
  await phone.ctx.close();
});

for (const theme of ["light", "dark"]) {
  test(`axe: บทสนทนา + แถว error (${theme})`, async () => {
    const page = await openChat("iphone", { lang: "th", theme });
    await mockReply(page, "ดวงเดือนนี้ดีค่ะ\n\n- **สีมงคล:** ชมพู\n- **วันดี:** ศุกร์");
    await page.locator("[data-chat-card]").first().click();
    await page.locator("[data-chat-follow]").first().waitFor({ timeout: 15_000 });
    await page.unroute("**/api/ai/chat");
    await page.route("**/api/ai/chat", (r) => r.fulfill({ status: 502, contentType: "application/json", body: '{"error":"upstream_error"}' }));
    await page.locator("[data-chat-follow]").first().click();
    await page.locator("[data-chat-error]").waitFor({ timeout: 15_000 });
    await page.waitForTimeout(600);
    const vs = await axe(page, { include: "main" });
    assert.deepEqual(vs, [], JSON.stringify(vs, null, 2));
    await page.ctx.close();
  });
}
