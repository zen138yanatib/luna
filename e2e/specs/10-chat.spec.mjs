// แชทกับ AI: หน้าว่าง (การ์ดคำถาม 2×2) · ช่องพิมพ์อยู่เหนือแถบล่างเสมอ · ส่งข้อความแล้วเจอแถว error ที่ออกแบบไว้
// (backend ของ E2E ไม่มี ANTHROPIC_API_KEY) · คำตอบจำลองผ่าน page.route → ปุ่มคัดลอก/แชร์/ถามต่อ · คีย์บอร์ด Enter/Shift+Enter
// บทสนทนาเก็บบน server: รายการบทสนทนา (เปิด/เปลี่ยนชื่อ/ลบ/ลบทั้งหมด) · "สิ่งที่ Selene จำได้" (เปิด/ปิด, ลืมทีละข้อ, ลืมทุกอย่าง)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { openPage, closeBrowser, loginUI, makeUser, gotoSection, horizontalOverflow, axe, call } from "../lib.mjs";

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
  // ส่งแค่ข้อความใหม่ + id ของบทสนทนา (server ประกอบประวัติเอง)
  assert.equal(sent.at(-1).message, "Will I be lucky this week?");
  assert.match(sent.at(-1).conversationId, /^cnv_/);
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

  // ถามต่อ 2 ตัวเลือก → กดแล้วส่งข้อความใหม่ในบทสนทนาเดิม
  const follows = page.locator("[data-chat-follow]");
  assert.equal(await follows.count(), 2);
  await follows.first().click();
  await page.waitForFunction(() => document.querySelectorAll('button[aria-label="Copy"]').length === 2, null, { timeout: 15_000 });
  assert.equal(sent.at(-1).message, "Could you explain that in more detail?");
  assert.equal(sent.at(-1).conversationId, sent[0].conversationId, "ถามต่อในบทเดียวกัน");

  // สลับหน้าแล้วกลับมา → บทสนทนายังอยู่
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
  assert.equal(sent[0].message, "line one\nline two\nthree");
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

// ---------------------------------------------------------------------
// บทสนทนาที่เก็บบน server + ความจำ
// ---------------------------------------------------------------------

// ข้อความในบทสนทนา (backend ของ E2E ไม่มี API key จึงไม่มีคำตอบจริงให้บันทึก) → จำลองเฉพาะ GET /api/chat/conversations/:id
async function mockConversationMessages(page, byId) {
  await page.route(/\/api\/chat\/conversations\/[^/?]+$/, (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const id = decodeURIComponent(route.request().url().split("/").pop());
    if (!byId[id]) return route.fallback();
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ conversation: { id, ...byId[id].meta }, messages: byId[id].messages }) });
  });
}

for (const [device, theme] of [["desktop", "light"], ["iphone", "dark"]]) {
  test(`บทสนทนา: เปิดบทล่าสุดจาก server · สลับบท · เปลี่ยนชื่อ · ลบ · ลบทั้งหมด (${device}, ${theme})`, async () => {
    const u = await makeUser("Switcher", "conv");
    const c1 = (await call("POST", "/api/chat/conversations", { token: u.token, body: { title: "Love questions" } })).data.conversation;
    await new Promise((r) => setTimeout(r, 20));
    const c2 = (await call("POST", "/api/chat/conversations", { token: u.token, body: { title: "Career path" } })).data.conversation;
    const page = await openPage(device, { lang: "en", theme });
    await mockConversationMessages(page, {
      [c1.id]: { meta: { title: "Love questions", messageCount: 2 }, messages: [{ role: "user", content: "Does he love me?" }, { role: "assistant", content: "The cards lean towards yes." }] },
      [c2.id]: { meta: { title: "Career path", messageCount: 2 }, messages: [{ role: "user", content: "Will I get the job?" }, { role: "assistant", content: "A door is opening for you." }] },
    });
    await loginUI(page, u.email);
    await page.evaluate(() => sessionStorage.removeItem("selene_chat"));
    await gotoSection(page, "chat");

    // เปิดหน้าแชท → โหลดบทล่าสุดจาก server เอง (ไม่ต้องส่งอะไร)
    await page.getByText("Will I get the job?").waitFor({ timeout: 10_000 });
    assert.equal(await page.locator("[data-chat-card]").count(), 0);
    assert.ok(await page.getByRole("button", { name: "Copy", exact: true }).isVisible(), "ปุ่มคัดลอกของคำตอบเดิมยังอยู่");

    // รายการบทสนทนา (iPhone = แผ่นล่าง)
    await page.getByRole("button", { name: "Conversations", exact: true }).click();
    const dlg = page.getByRole("dialog", { name: "Your conversations" });
    await dlg.waitFor();
    const rows = dlg.locator("[data-chat-conversation]");
    assert.equal(await rows.count(), 2);
    const cur = dlg.locator('[aria-current="true"]');
    assert.equal(await cur.count(), 1);
    assert.match(await cur.innerText(), /Career path/);
    await page.waitForTimeout(500); // แผ่นเลื่อนขึ้นจบก่อนวัด/ตรวจ
    if (device === "iphone") {
      const box = await page.locator("[data-modal-panel]").boundingBox();
      const vh = page.viewportSize().height;
      assert.ok(Math.abs(box.y + box.height - vh) < 2, `แผ่นล่างชิดขอบล่าง ${box.y + box.height} / ${vh}`);
    }
    const vs = await axe(page, { include: "[data-modal-panel]" });
    assert.deepEqual(vs, [], JSON.stringify(vs, null, 2));

    // สลับไปบทเก่า
    await dlg.getByRole("button", { name: /Love questions/ }).first().click();
    await page.getByText("Does he love me?").waitFor();
    assert.equal(await dlg.count(), 0, "เลือกแล้วปิดรายการ");

    // เปลี่ยนชื่อ (แก้ในแถว · Enter บันทึก) → server เปลี่ยนจริง
    await page.getByRole("button", { name: "Conversations", exact: true }).click();
    await dlg.getByRole("button", { name: "Rename: Career path" }).click();
    const nameBox = dlg.getByRole("textbox", { name: "Conversation name" });
    await nameBox.fill("Job hunt");
    await nameBox.press("Enter");
    await dlg.getByRole("button", { name: "Rename: Job hunt" }).waitFor();
    const titles = (await call("GET", "/api/chat/conversations", { token: u.token })).data.conversations.map((c) => c.title);
    assert.deepEqual(titles.sort(), ["Job hunt", "Love questions"]);

    // ลบทีละบท
    await dlg.getByRole("button", { name: "Delete: Job hunt" }).click();
    await page.getByText("Conversation deleted").first().waitFor();
    assert.equal(await rows.count(), 1);
    assert.equal((await call("GET", "/api/chat/conversations", { token: u.token })).data.conversations.length, 1);

    // ลบทั้งหมด (ถามยืนยันก่อน) → บทที่เปิดอยู่ถูกล้าง กลับไปหน้าว่าง
    await dlg.getByRole("button", { name: "Delete all conversations" }).click();
    const ask = dlg.getByRole("group", { name: "Delete all conversations" });
    await ask.getByText("This can't be undone.", { exact: false }).waitFor();
    await ask.getByRole("button", { name: "Delete all conversations" }).click();
    await dlg.getByText("No saved conversations yet", { exact: false }).waitFor();
    assert.equal((await call("GET", "/api/chat/conversations", { token: u.token })).data.conversations.length, 0);
    await page.keyboard.press("Escape");
    await page.locator("[data-chat-card]").first().waitFor();
    assert.ok((await horizontalOverflow(page)) <= 1);
    assert.deepEqual(page.problems, []);
    await page.ctx.close();
  });
}

test("เริ่มแชทใหม่จากรายการ → ส่งแล้วได้บทใหม่บน server · บทเดิมยังอยู่ในรายการ", async () => {
  const page = await openChat("desktop", { lang: "en" });
  const sent = await mockReply(page);
  await page.locator("[data-chat-card]").first().click();
  await page.getByRole("button", { name: "Copy", exact: true }).waitFor({ timeout: 15_000 });
  const first = sent[0].conversationId;
  await page.getByRole("button", { name: "Conversations", exact: true }).click();
  const dlg = page.getByRole("dialog", { name: "Your conversations" });
  await dlg.getByRole("button", { name: "New chat", exact: true }).click();
  await page.locator("[data-chat-card]").first().waitFor();
  await page.locator("#chat-input").fill("A brand new question");
  await page.locator("#chat-input").press("Enter");
  await page.getByRole("button", { name: "Copy", exact: true }).waitFor({ timeout: 15_000 });
  assert.notEqual(sent.at(-1).conversationId, first, "บทใหม่ได้ id ใหม่");
  await page.getByRole("button", { name: "Conversations", exact: true }).click();
  assert.equal(await dlg.locator("[data-chat-conversation]").count(), 2);
  assert.ok(await dlg.getByRole("button", { name: /A brand new question/ }).first().isVisible(), "ชื่อบทมาจากคำถามแรก");
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

for (const [device, theme] of [["desktop", "dark"], ["iphone", "light"]]) {
  test(`ความจำ: แจ้งในหน้าแชท + แผง "สิ่งที่ Selene จำได้" (ปิด/เปิด · ลืมทีละข้อ · ลืมทุกอย่าง) (${device}, ${theme})`, async () => {
    const u = await makeUser("Rememberer", "mem");
    const page = await openPage(device, { lang: "en", theme });
    // รายการความจำจำลอง (backend ของ E2E สกัดจริงไม่ได้เพราะไม่มี API key) — คำสั่งแก้ไขส่งไป server จริง
    const state = {
      enabled: true,
      limit: 30,
      items: [
        { id: "mem_a", category: "name", text: "Prefers to be called Ploy", createdAt: 1, updatedAt: 2 },
        { id: "mem_b", category: "goal", text: "Wants to open a bakery in Chiang Mai", createdAt: 1, updatedAt: 1 },
      ],
    };
    await page.route(/\/api\/chat\/memory(\/.*)?$/, async (route) => {
      const req = route.request();
      if (req.method() === "GET") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(state) });
      if (req.method() === "PUT") state.enabled = JSON.parse(req.postData()).enabled;
      if (req.method() === "DELETE") {
        const id = req.url().split("/memory")[1].replace(/^\//, "");
        state.items = id ? state.items.filter((i) => i.id !== decodeURIComponent(id)) : [];
      }
      return route.fallback();
    });
    await loginUI(page, u.email);
    await page.evaluate(() => sessionStorage.removeItem("selene_chat"));
    await gotoSection(page, "chat");

    // แจ้งชัดในหน้าแชทว่าความจำเปิดอยู่ (ค่าเริ่มต้น) + ปุ่มจัดการ
    const notice = page.locator("[data-chat-memory-notice]:visible").first();
    await notice.waitFor();
    assert.match(await notice.innerText(), /remembers helpful details/);
    await notice.getByRole("button", { name: "Manage" }).click();

    const dlg = page.getByRole("dialog", { name: "What Selene remembers" });
    await dlg.waitFor();
    const sw = dlg.getByRole("switch", { name: "Remember things across chats" });
    assert.equal(await sw.getAttribute("aria-checked"), "true");
    assert.ok(await dlg.getByText("never saved", { exact: false }).isVisible(), "บอกว่าข้อมูลอ่อนไหวไม่ถูกบันทึก");
    assert.equal(await dlg.locator("[data-memory-item]").count(), 2);
    assert.ok(await dlg.getByText("2 of 30 notes").isVisible());
    await page.waitForTimeout(400);
    const vs = await axe(page, { include: "[data-modal-panel]" });
    assert.deepEqual(vs, [], JSON.stringify(vs, null, 2));

    // ลืมทีละข้อ
    await dlg.getByRole("button", { name: "Forget: Prefers to be called Ploy" }).click();
    await page.getByText("Selene forgot that").first().waitFor();
    assert.equal(await dlg.locator("[data-memory-item]").count(), 1);

    // ปิดความจำ → server บันทึกจริง + คำอธิบายเปลี่ยน
    await sw.click();
    await dlg.getByText("Memory is off.", { exact: false }).waitFor();
    assert.equal(await sw.getAttribute("aria-checked"), "false");
    assert.equal((await call("GET", "/api/chat/memory", { token: u.token })).data.enabled, false);

    // ลืมทุกอย่าง (ถามยืนยันก่อน)
    await dlg.getByRole("button", { name: "Forget everything" }).click();
    const ask = dlg.getByRole("group", { name: "Forget everything" });
    await ask.getByRole("button", { name: "Forget everything" }).click();
    await dlg.getByText("Nothing remembered yet", { exact: false }).waitFor();
    assert.equal(await dlg.locator("[data-memory-item]").count(), 0);

    await page.keyboard.press("Escape");
    await page.locator("[data-chat-memory-notice]:visible", { hasText: "Memory is off — Selene won't remember" }).first().waitFor();
    // เปิดผ่านปุ่มบนแถบหัวก็ได้
    await page.getByRole("button", { name: "What Selene remembers" }).click();
    await dlg.waitFor();
    await sw.click();
    await dlg.getByText("Selene keeps short notes", { exact: false }).waitFor();
    assert.equal((await call("GET", "/api/chat/memory", { token: u.token })).data.enabled, true);
    assert.ok((await horizontalOverflow(page)) <= 1);
    assert.deepEqual(page.problems, []);
    await page.ctx.close();
  });
}
