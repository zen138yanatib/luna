// ประวัติการดูดวง (/api/history): เพิ่ม/อ่าน/แก้/ลบ · ตรวจ input · คนอื่นแตะแถวของเราไม่ได้ · เพดานต่อคน
// · อยู่ในไฟล์ส่งออกข้อมูล (PDPA) · ลบบัญชีแล้วประวัติหายจริง
import { test, after } from "node:test";
import assert from "node:assert/strict";

process.env.JWT_SECRET = "h".repeat(40);
process.env.MARKET_RATE_LIMIT = "off";
process.env.HISTORY_MAX = "6";
const { memoryDb, makeUser } = await import("./helpers.js");
const db = await memoryDb();
const express = (await import("express")).default;
const { createHistoryRouter } = await import("../src/routes/history.js");
const { createPrivacyRouter } = await import("../src/routes/privacy.js");
const { signAccessToken, hashPassword } = await import("../src/auth.js");
const R = await import("../src/pg/repo.js");
const H = await import("../src/history.js");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use("/api", createPrivacyRouter());
app.use("/api", createHistoryRouter());
const server = app.listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const BASE = `http://127.0.0.1:${server.address().port}`;
after(() => server.close());

async function call(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

const PW = "Selene1234";
async function member(email) {
  await makeUser(db, email);
  const u = await R.update(db, "users", email, { passHash: await hashPassword(PW) });
  return signAccessToken(u);
}
const A = await member("anna@x.com");
const B = await member("ben@x.com");

const TAROT3 = { mode: 3, cards: [{ id: 0, r: true }, { id: 7 }, { id: 21, r: false }], q: "  งานใหม่จะดีไหม  " };
const add = (token, type, data, extra = {}) => call("POST", "/api/history", { token, body: { type, data, ...extra } });

test("ต้องล็อกอิน", async () => {
  assert.equal((await call("GET", "/api/history")).status, 401);
  assert.equal((await call("POST", "/api/history", { body: { type: "phone", data: { n: "0812345678" } } })).status, 401);
});

test("เพิ่มได้ทุกชนิด · เก็บเฉพาะฟิลด์ที่รู้จัก (ข้อมูลอื่นที่แนบมาถูกทิ้ง)", async () => {
  const t = await add(A, "tarot", { ...TAROT3, meaning: "x".repeat(500), email: "spy@x.com" }, { lang: "en" });
  assert.equal(t.status, 201);
  assert.match(t.data.item.id, /^h_[0-9a-f]{16}$/);
  assert.deepEqual(t.data.item.data, { mode: 3, cards: [{ id: 0, r: true }, { id: 7, r: false }, { id: 21, r: false }], q: "งานใหม่จะดีไหม" });
  assert.deepEqual([t.data.item.type, t.data.item.lang, t.data.item.note, t.data.item.starred, t.data.item.aiText], ["tarot", "en", "", false, null]);

  const p = await add(A, "poker", { mode: 1, cards: [{ id: "QH" }] }, { aiText: "ไพ่แหม่มโพแดง…" });
  assert.equal(p.status, 201);
  assert.equal(p.data.item.aiText, "ไพ่แหม่มโพแดง…");
  assert.equal(p.data.item.lang, "th", "ไม่ส่งภาษามา = ภาษาของบัญชี");

  assert.equal((await add(A, "birthday", { d: 29, m: 2, y: 2000, g: "f" })).status, 201);
  assert.equal((await add(A, "phone", { n: "0812345678" })).status, 201);
  const d1 = await add(A, "daily", { id: 5, r: false, day: "2026-12-12" });
  assert.equal(d1.status, 201);
  // ไพ่ประจำวัน: วันละแถว — ส่งซ้ำได้แถวเดิม
  const d2 = await add(A, "daily", { id: 5, r: false, day: "2026-12-12" });
  assert.equal(d2.status, 200);
  assert.equal(d2.data.item.id, d1.data.item.id);
});

test("ตรวจ input: ชนิด/ไพ่/วันที่/เบอร์/ความยาว", async () => {
  const bad = [
    ["nope", {}, "bad_type"],
    ["tarot", null, "bad_data"],
    ["tarot", { mode: 2, cards: [] }, "bad_mode"],
    ["tarot", { mode: 3, cards: [{ id: 1 }] }, "bad_cards"],
    ["tarot", { mode: 1, cards: [{ id: 22 }] }, "bad_cards"],
    ["tarot", { mode: 1, cards: [{ id: "1" }] }, "bad_cards"],
    ["tarot", { mode: 3, cards: [{ id: 1 }, { id: 1 }, { id: 2 }] }, "bad_cards"],
    ["tarot", { mode: 1, cards: [{ id: 1 }], q: "q".repeat(301) }, "bad_question"],
    ["poker", { mode: 1, cards: [{ id: "2H" }] }, "bad_cards"],
    ["poker", { mode: 1, cards: [{ id: "AH", r: true }] }, "bad_cards"],
    ["poker", { mode: 1, cards: [{ id: "<script>" }] }, "bad_cards"],
    ["birthday", { d: 30, m: 2, y: 2000, g: "f" }, "bad_date"],
    ["birthday", { d: 1, m: 1, y: 1800, g: "f" }, "bad_date"],
    ["birthday", { d: 1, m: 1, y: 2000, g: "x" }, "bad_gender"],
    ["phone", { n: "12345" }, "bad_phone"],
    ["phone", { n: 812345678 }, "bad_phone"],
    ["daily", { id: 1, r: false, day: "2026-13-01" }, "bad_daily"],
    ["daily", { id: 1, day: "2026-12-01" }, "bad_daily"],
  ];
  for (const [type, data, code] of bad) {
    const r = await add(A, type, data);
    assert.deepEqual([r.status, r.data.error], [400, code], `${type} ${JSON.stringify(data)}`);
  }
  // ข้อความ AI: เฉพาะไพ่ · ยาวไม่เกิน 8000
  assert.equal((await add(A, "phone", { n: "0812345678" }, { aiText: "hi" })).data.error, "bad_ai_text");
  assert.equal((await add(A, "tarot", { mode: 1, cards: [{ id: 3 }] }, { aiText: "x".repeat(8001) })).data.error, "bad_ai_text");
  // query ผิดรูป
  assert.equal((await call("GET", "/api/history?type=x", { token: A })).data.error, "bad_type");
  assert.equal((await call("GET", "/api/history?limit=0", { token: A })).data.error, "bad_limit");
  assert.equal((await call("GET", "/api/history?limit=51", { token: A })).data.error, "bad_limit");
  assert.equal((await call("GET", "/api/history?cursor=abc", { token: A })).data.error, "bad_cursor");
  assert.equal((await call("GET", "/api/history/not-an-id", { token: A })).status, 404);
});

test("รายการ: ใหม่ → เก่า · แบ่งหน้าด้วย cursor · กรองชนิด · จำนวนต่อหมวด", async () => {
  const all = await call("GET", "/api/history", { token: A });
  assert.equal(all.status, 200);
  assert.deepEqual(all.data.items.map((i) => i.type), ["daily", "phone", "birthday", "poker", "tarot"]);
  assert.equal(all.data.nextCursor, null);
  assert.deepEqual(all.data.counts, { all: 5, starred: 0, tarot: 1, poker: 1, birthday: 1, phone: 1, daily: 1 });

  const p1 = await call("GET", "/api/history?limit=2", { token: A });
  assert.equal(p1.data.items.length, 2);
  assert.ok(p1.data.nextCursor);
  const p2 = await call("GET", `/api/history?limit=2&cursor=${encodeURIComponent(p1.data.nextCursor)}`, { token: A });
  const p3 = await call("GET", `/api/history?limit=2&cursor=${encodeURIComponent(p2.data.nextCursor)}`, { token: A });
  assert.equal(p2.data.counts, undefined, "counts มาเฉพาะหน้าแรก");
  assert.deepEqual([...p1.data.items, ...p2.data.items, ...p3.data.items].map((i) => i.id), all.data.items.map((i) => i.id));
  assert.equal(p3.data.nextCursor, null);

  const only = await call("GET", "/api/history?type=poker", { token: A });
  assert.deepEqual(only.data.items.map((i) => i.type), ["poker"]);
});

test("แก้: โน้ต (≤ 2000) · ติดดาว · ข้อความ AI ทีหลัง", async () => {
  const tarot = (await call("GET", "/api/history?type=tarot", { token: A })).data.items[0];
  const birth = (await call("GET", "/api/history?type=birthday", { token: A })).data.items[0];

  const n = await call("PATCH", `/api/history/${tarot.id}`, { token: A, body: { note: "วันนี้รู้สึกดี\r\nบรรทัดสอง", starred: true } });
  assert.equal(n.status, 200);
  assert.deepEqual([n.data.item.note, n.data.item.starred], ["วันนี้รู้สึกดี\nบรรทัดสอง", true]);
  assert.ok(n.data.item.updatedAt >= tarot.updatedAt);

  assert.equal((await call("PATCH", `/api/history/${tarot.id}`, { token: A, body: { note: "ก".repeat(2001) } })).data.error, "note_too_long");
  assert.equal((await call("PATCH", `/api/history/${tarot.id}`, { token: A, body: { note: 5 } })).data.error, "bad_note");
  assert.equal((await call("PATCH", `/api/history/${tarot.id}`, { token: A, body: { starred: "yes" } })).data.error, "bad_starred");
  assert.equal((await call("PATCH", `/api/history/${tarot.id}`, { token: A, body: {} })).data.error, "nothing_to_update");
  assert.equal((await call("PATCH", `/api/history/${tarot.id}`, { token: A, body: { note: "ก".repeat(2000) } })).status, 200);

  const ai = await call("PATCH", `/api/history/${tarot.id}`, { token: A, body: { aiText: "The Fool reversed suggests…" } });
  assert.equal(ai.data.item.aiText, "The Fool reversed suggests…");
  assert.equal((await call("PATCH", `/api/history/${birth.id}`, { token: A, body: { aiText: "nope" } })).data.error, "bad_ai_text");

  const one = await call("GET", `/api/history/${tarot.id}`, { token: A });
  assert.equal(one.data.item.note.length, 2000);
  const starred = await call("GET", "/api/history?starred=1", { token: A });
  assert.deepEqual(starred.data.items.map((i) => i.id), [tarot.id]);
  assert.equal(starred.data.counts.starred, 1);
});

test("เจ้าของเท่านั้น: B อ่าน/แก้/ลบแถวของ A ไม่ได้ (404) และไม่เห็นในรายการ", async () => {
  const mine = (await call("GET", "/api/history", { token: A })).data.items;
  const id = mine[0].id;
  assert.equal((await call("GET", `/api/history/${id}`, { token: B })).status, 404);
  assert.equal((await call("PATCH", `/api/history/${id}`, { token: B, body: { note: "hacked", starred: true } })).status, 404);
  assert.equal((await call("PATCH", `/api/history/${id}`, { token: B, body: { aiText: "hacked" } })).status, 404);
  assert.equal((await call("DELETE", `/api/history/${id}`, { token: B })).status, 404);
  const listB = await call("GET", "/api/history", { token: B });
  assert.deepEqual([listB.data.items, listB.data.counts.all], [[], 0]);
  // B ลบทั้งหมดของตัวเอง → ของ A ไม่หาย
  assert.equal((await call("DELETE", "/api/history?confirm=all", { token: B })).data.deleted, 0);
  const after = await call("GET", `/api/history/${id}`, { token: A });
  assert.equal(after.status, 200);
  assert.notEqual(after.data.item.note, "hacked");
  // daily ของ B วันเดียวกับ A ได้ (dedupe ต่อคน)
  assert.equal((await add(B, "daily", { id: 9, r: true, day: "2026-12-12" })).status, 201);
});

test("เพดานต่อคน (HISTORY_MAX=6): ตัดแถวเก่าสุดที่ไม่ได้ติดดาวก่อน", async () => {
  const before = (await call("GET", "/api/history", { token: A })).data;
  assert.equal(before.counts.all, 5);
  const starredId = before.items.find((i) => i.starred).id; // แถวทาโรต์ที่เก่าสุด แต่ติดดาวไว้
  const poker = before.items.find((i) => i.type === "poker").id; // เก่าสุดที่ไม่ติดดาว
  const added = [];
  for (let i = 0; i < 3; i++) added.push((await add(A, "phone", { n: "08123456" + (70 + i) })).data.item.id);
  const now = (await call("GET", "/api/history?limit=50", { token: A })).data;
  assert.equal(now.counts.all, 6);
  const ids = now.items.map((i) => i.id);
  assert.ok(ids.includes(starredId), "แถวติดดาวต้องอยู่");
  assert.ok(added.every((x) => ids.includes(x)), "แถวใหม่ต้องอยู่ครบ");
  assert.ok(!ids.includes(poker), "แถวเก่าสุดที่ไม่ติดดาวถูกตัด");
  // ตรงกับฐานข้อมูลจริง
  assert.equal((await db.one(`select count(*)::int n from reading_history where email = 'anna@x.com'`)).n, 6);
});

test("ลบทีละแถว · ลบทั้งหมดต้องยืนยัน", async () => {
  const items = (await call("GET", "/api/history", { token: A })).data.items;
  const id = items[0].id;
  assert.deepEqual((await call("DELETE", `/api/history/${id}`, { token: A })).data, { ok: true });
  assert.equal((await call("DELETE", `/api/history/${id}`, { token: A })).status, 404);
  assert.equal((await call("GET", `/api/history/${id}`, { token: A })).status, 404);
  assert.equal((await call("DELETE", "/api/history", { token: A })).data.error, "confirm_required");
  assert.equal((await call("GET", "/api/history", { token: A })).data.counts.all, items.length - 1);
});

test("PDPA: ส่งออกข้อมูลมีประวัติ+โน้ต · ลบบัญชีแล้วประวัติหายจากฐานข้อมูล (ไม่ย้ายไปนามแฝง)", async () => {
  const C = await member("cara@x.com");
  const r = await add(C, "tarot", { mode: 1, cards: [{ id: 2, r: true }] }, { aiText: "Trust yourself." });
  await call("PATCH", `/api/history/${r.data.item.id}`, { token: C, body: { note: "บันทึกลับ", starred: true } });
  await add(C, "phone", { n: "021234567" });

  const ex = await call("GET", "/api/me/export", { token: C });
  assert.equal(ex.status, 200);
  assert.equal(ex.data.history.length, 2);
  const t = ex.data.history.find((h) => h.type === "tarot");
  assert.deepEqual([t.data, t.aiText, t.note, t.starred], [{ mode: 1, cards: [{ id: 2, r: true }] }, "Trust yourself.", "บันทึกลับ", true]);
  assert.match(t.createdAt, /^\d{4}-\d{2}-\d{2}T/);
  // ไฟล์ส่งออกของ A ไม่มีของ C
  const exA = await call("GET", "/api/me/export", { token: A });
  assert.ok(exA.data.history.length > 0);
  assert.ok(exA.data.history.every((h) => h.note !== "บันทึกลับ"));

  const del = await call("POST", "/api/me/delete", { token: C, body: { password: PW, confirm: "DELETE" } });
  assert.deepEqual(del.data, { ok: true });
  assert.equal((await db.one(`select count(*)::int n from reading_history where email = 'cara@x.com'`)).n, 0);
  assert.equal((await db.one(`select count(*)::int n from reading_history where email like 'deleted+%'`)).n, 0, "ห้ามย้ายประวัติไปไว้ใต้นามแฝง");
  assert.equal((await db.one(`select count(*)::int n from reading_history where note = 'บันทึกลับ'`)).n, 0);
  assert.equal((await call("GET", "/api/history", { token: C })).status, 401);
  // ของคนอื่นยังอยู่
  assert.ok((await db.one(`select count(*)::int n from reading_history where email = 'anna@x.com'`)).n > 0);
});

test("ตัวตรวจ (unit): cursor / id / note", () => {
  assert.equal(H.parseCursor(undefined), null);
  assert.equal(H.parseCursor("1.h_zz"), false);
  assert.deepEqual(H.parseCursor("1700000000000.h_0123456789abcdef"), { ts: 1700000000000, id: "h_0123456789abcdef" });
  assert.equal(H.isHistoryId("h_0123456789abcdef"), true);
  assert.equal(H.isHistoryId("h_0123456789abcdeg"), false);
  assert.deepEqual(H.cleanNote("   "), { value: "" });
  assert.deepEqual(H.cleanNote("a\u0000b"), { value: "ab" });
});
