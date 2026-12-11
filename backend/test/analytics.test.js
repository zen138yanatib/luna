// สถิติการใช้งานแบบรวมยอด (POST /api/analytics) + API แอดมินชุดใหม่ผ่าน HTTP จริง
//   รายการที่อนุญาต · จำกัดขนาด/จำนวน/ความถี่ · รวมยอดรายวัน · ปิดได้ (ค่าตั้งระบบ / DNT / GPC) · ไม่เก็บข้อมูลระบุตัวตน
//   รายงานการเงิน + CSV · รายละเอียดออเดอร์แอดมิน
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "selene-ana-"));
const PORT = 20000 + Math.floor(Math.random() * 20000);
const BASE = `http://127.0.0.1:${PORT}`;
let server;
let admin;

before(async () => {
  server = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_ENV: "",
      DATA_DIR: "memory",
      UPLOAD_DIR: join(dir, "uploads"),
      PORT: String(PORT),
      JWT_SECRET: "y".repeat(40),
      SEED_ADMIN: "on",
      SMTP_URL: "",
      MARKET_RATE_LIMIT: "on", // ทดสอบตัวจำกัดความถี่ของ analytics ด้วย
      ANALYTICS_ENABLED: "",
      ADMIN_EMAILS: "",
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; i < 600; i++) {
    try {
      if ((await fetch(`${BASE}/api/health`)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const l = await fetch(`${BASE}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "admin", password: "admin" }) });
  admin = (await l.json()).accessToken;
  assert.ok(admin, "admin login");
});
after(() => {
  server?.kill();
  rmSync(dir, { recursive: true, force: true });
});

// ส่งแบบเดียวกับ navigator.sendBeacon (text/plain)
const beacon = (body, headers = {}) =>
  fetch(`${BASE}/api/analytics`, { method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
const get = async (path, token = admin) => {
  const res = await fetch(BASE + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {}
  return { status: res.status, data, text, headers: res.headers };
};
const put = (path, body) =>
  fetch(BASE + path, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin}` }, body: JSON.stringify(body) });
const report = async (days = 7) => (await get(`/api/admin/analytics?days=${days}`)).data;

test("รับเฉพาะเหตุการณ์ในรายการ · รวมยอดตามวัน/ภาษา/อุปกรณ์ · ไม่มีข้อมูลระบุตัวตนในตาราง", async () => {
  let r = await beacon({ e: [["open_chat", "th", "phone", 2], ["reading_done", "th", "phone", 1], ["hack<script>", "th", "phone", 5]] });
  assert.equal(r.status, 204);
  r = await beacon({ e: [["open_chat", "en", "desktop", 1], ["signup", "ja", "tablet", 1], ["topup_paid", "xx", "fridge", 1]] });
  assert.equal(r.status, 204);
  // JSON ธรรมดาก็รับ (fetch keepalive)
  r = await fetch(`${BASE}/api/analytics`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ e: [["open_chat", "th", "phone", 3]] }) });
  assert.equal(r.status, 204);

  const rep = await report(7);
  assert.equal(rep.totals.open_chat, 6);
  assert.equal(rep.totals.reading_done, 1);
  assert.equal(rep.totals.signup, 1);
  assert.equal(rep.totals.topup_paid, 1);
  assert.equal(rep.total, 9);
  assert.ok(!("hack<script>" in rep.totals));
  assert.equal(rep.daily.open_chat.length, 7);
  assert.equal(rep.daily.open_chat[6], 6, "นับเป็นวันนี้");
  assert.deepEqual(rep.byLang.find((x) => x.key === "th"), { key: "th", value: 6 });
  assert.deepEqual(rep.byLang.find((x) => x.key === "other"), { key: "other", value: 1 });
  assert.deepEqual(rep.byDevice.find((x) => x.key === "phone"), { key: "phone", value: 6 });
  assert.deepEqual(rep.byDevice.find((x) => x.key === "other"), { key: "other", value: 1 });
  assert.deepEqual(rep.funnel.map((f) => f.key), ["signup", "email_verified", "first_reading", "topup_paid"]);
  assert.deepEqual(rep.sections.find((s) => s.key === "chat"), { key: "chat", value: 6 });
});

test("รูปแบบผิด / จำนวนเกิน / รายการเกิน / body ใหญ่เกิน → ปฏิเสธ ไม่บันทึก", async () => {
  const before_ = (await report()).total;
  assert.equal((await beacon("not json")).status, 400);
  assert.equal((await beacon({ e: "open_chat" })).status, 400);
  assert.equal((await beacon({ e: [] })).status, 400);
  assert.equal((await beacon({ e: [["open_chat", "th", "phone"]] })).status, 400);
  assert.equal((await beacon({ e: [["open_chat", "th", "phone", 51]] })).status, 400);
  assert.equal((await beacon({ e: [["open_chat", "th", "phone", 0]] })).status, 400);
  assert.equal((await beacon({ e: [["open_chat", "th", "phone", 1.5]] })).status, 400);
  assert.equal((await beacon({ e: Array.from({ length: 41 }, () => ["share", "th", "phone", 1]) })).status, 400);
  assert.equal((await beacon("x".repeat(5000))).status, 413);
  assert.equal((await report()).total, before_);
});

test("เคารพ Do-Not-Track / Global Privacy Control: ตอบ 204 แต่ไม่นับ", async () => {
  const before_ = (await report()).total;
  assert.equal((await beacon({ e: [["share", "th", "phone", 1]] }, { DNT: "1" })).status, 204);
  assert.equal((await beacon({ e: [["share", "th", "phone", 1]] }, { "Sec-GPC": "1" })).status, 204);
  assert.equal((await report()).total, before_);
});

test("แอดมินปิดสถิติในค่าตั้งระบบ → ไม่นับ และ /api/config บอกหน้าเว็บให้หยุดส่ง", async () => {
  assert.equal((await get("/api/config", null)).data.analyticsEnabled, true);
  assert.equal((await put("/api/admin/settings", { settings: { analyticsEnabled: false } })).status, 200);
  assert.equal((await get("/api/config", null)).data.analyticsEnabled, false);
  const before_ = (await report()).total;
  assert.equal((await beacon({ e: [["share", "th", "phone", 1]] })).status, 204);
  const rep = await report();
  assert.equal(rep.total, before_);
  assert.equal(rep.enabled, false);
  assert.equal((await put("/api/admin/settings", { settings: { analyticsEnabled: true } })).status, 200);
  assert.equal((await beacon({ e: [["share", "th", "phone", 1]] })).status, 204);
  assert.equal((await report()).totals.share, 1);
});

test("รายงานสถิติ: เฉพาะแอดมิน · ช่วง 7/30/90 วัน (ค่าอื่น → 30)", async () => {
  assert.equal((await get("/api/admin/analytics", null)).status, 401);
  assert.equal((await report(90)).days, 90);
  assert.equal((await report(30)).daily.share.length, 30);
  assert.equal((await report(5)).days, 30);
});

test("รายงานการเงินผ่าน HTTP: JSON + CSV (BOM, ชื่อไฟล์ตามเดือน) + audit การส่งออก", async () => {
  const r = await get("/api/admin/finance");
  assert.equal(r.status, 200);
  assert.match(r.data.month, /^\d{4}-\d{2}$/);
  assert.equal(r.data.trend.length, 12);
  assert.equal(r.data.reconciliation.ok, true);
  const csv = await get(`/api/admin/finance.csv?month=${r.data.month}&lang=th`);
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get("content-type"), /text\/csv/);
  assert.match(csv.headers.get("content-disposition"), new RegExp(`selene-finance-${r.data.month}\\.csv`));
  const raw = new Uint8Array(await (await fetch(`${BASE}/api/admin/finance.csv`, { headers: { Authorization: `Bearer ${admin}` } })).arrayBuffer());
  assert.deepEqual([...raw.slice(0, 3)], [0xef, 0xbb, 0xbf], "UTF-8 BOM");
  const audit = await get("/api/admin/audit?action=export.finance");
  assert.ok(audit.data.items.length >= 1);
  assert.equal((await get("/api/admin/finance", null)).status, 401);
});

test("API ออเดอร์แอดมิน: ไม่พบ → 404 · ไม่มีเหตุผล → 400", async () => {
  const d = await get("/api/admin/orders/ord_nope");
  assert.deepEqual([d.status, d.data.error], [404, "order_not_found"]);
  const c = await fetch(`${BASE}/api/admin/orders/ord_nope/cancel`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin}` }, body: "{}" });
  assert.deepEqual([c.status, (await c.json()).error], [400, "reason_required"]);
});

test("จำกัดความถี่ต่อ IP: ส่งรัวเกิน 30 ครั้ง/นาที → 429", async () => {
  let last = 0;
  for (let i = 0; i < 40; i++) last = (await beacon({ e: [["share", "th", "phone", 1]] })).status;
  assert.equal(last, 429);
});
