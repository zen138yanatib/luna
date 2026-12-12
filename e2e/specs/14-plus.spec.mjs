// Selene Plus + ชวนเพื่อน (ผู้ให้บริการจ่ายเงินจำลอง PAYMENT_PROVIDER=mock)
// สมาชิก: ซื้อในแท็บ Plus ของกระเป๋า → จำลองจ่ายสำเร็จ → ป้ายสมาชิก + โทเคนรายเดือน → ราคาดูไพ่ลดลง (หักจริงฝั่ง server)
// ชวนเพื่อน: เปิด ?ref=CODE → สมัครผ่านหน้าเว็บ (ส่งรหัสไปด้วย) → ยืนยันอีเมล → ซื้อครั้งแรก → ทั้งสองฝ่ายได้โทเคน → แท็บชวนเพื่อนแสดง "ได้แล้ว"
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { APP, PW, openPage, closeBrowser, loginUI, makeUser, adminToken, call, uniqueEmail, axe } from "../lib.mjs";

const S = {};
const wallet = async (token) => (await call("GET", "/api/wallet", { token })).data;
const until = async (fn, ms = 8000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v || Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 200));
  }
};

// เปิดลิงก์ก่อนแล้วค่อยล็อกอินในหน้านั้น (เหมือนกดลิงก์จากอีเมลตอนยังไม่ได้ล็อกอิน)
async function loginAt(page, path, email) {
  await page.goto(APP + path, { waitUntil: "networkidle" });
  await page.locator("#loginEmail").fill(email);
  await page.locator("#loginPassword").fill(PW);
  await page.locator("#loginPassword").press("Enter");
}

before(async () => {
  S.admin = await adminToken();
  // เปิดระบบคิดเงินชั่วคราว (ปิดคืนตอนจบ) — สมาชิก/ชวนเพื่อนต้องใช้ระบบคิดเงิน
  const r = await call("PUT", "/api/admin/settings", { token: S.admin, body: { settings: { billingEnabled: true, membershipEnabled: true, referralEnabled: true } } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
});
after(async () => {
  await call("PUT", "/api/admin/settings", { token: S.admin, body: { settings: { billingEnabled: false } } });
  await closeBrowser();
});

test("ซื้อ Selene Plus (จำลอง) → ป้ายสมาชิก → ราคาดูไพ่ลดลง", async () => {
  const user = await makeUser("Plus", "plus");
  await call("POST", "/api/admin/wallet/grant", { token: S.admin, body: { email: user.email, tokens: 10, note: "e2e plus" } });
  const w0 = await wallet(user.token);
  assert.equal(w0.membership.active, false);
  assert.equal(w0.costs.tarot3, 2);

  const page = await openPage("desktop", { lang: "en" });
  // ลิงก์จากอีเมลเตือนต่ออายุ (?wallet=plus) → ล็อกอิน → เปิดกระเป๋าที่แท็บ Plus
  await loginAt(page, "/?wallet=plus", user.email);
  const panel = page.locator("[data-plus-panel]");
  await panel.waitFor({ timeout: 10_000 });
  assert.equal(await panel.locator("[data-plus-status]").getAttribute("data-plus-status"), "none");
  assert.ok(!page.url().includes("wallet="), "ต้องลบ ?wallet= ออกจากแถบที่อยู่");

  await panel.locator('[data-plan="plus_month"]').click();
  await panel.getByRole("button", { name: /^Pay / }).click();
  await panel.getByRole("button", { name: /Simulate: paid/i }).click();
  await panel.locator('[data-plus-status="active"]').waitFor({ timeout: 15_000 });
  assert.ok(await page.locator("[data-plus-badge]").first().isVisible(), "ต้องเห็นป้ายสมาชิก");

  const w1 = await wallet(user.token);
  assert.equal(w1.membership.active, true);
  assert.equal(w1.membership.planId, "plus_month");
  assert.equal(w1.balance, 10 + w1.benefits.grantTokens, "ต้องได้โทเคนรายเดือนทันที");
  assert.ok(w1.costs.tarot3 < w1.baseCosts.tarot3, "ราคาสมาชิกต้องถูกกว่า");

  // แท็บโทเคน: ราคาเต็มขีดฆ่า + ราคาสมาชิก
  await page.getByRole("button", { name: /^Tokens$/ }).first().click();
  const cost = page.locator('[data-cost="tarot3"]');
  await cost.waitFor();
  assert.equal((await cost.textContent()).trim(), String(w1.costs.tarot3));

  await page.waitForTimeout(2000); // ให้ตัวเลขยอดโทเคน (CountUp) นับเสร็จก่อน — ระหว่างนับ ป้ายกับตัวเลขไม่ตรงกันชั่วคราว
  const vs = await axe(page);
  const bad = vs.filter((v) => v.impact === "critical" || v.impact === "serious");
  assert.deepEqual(bad.map((v) => v.id), [], bad.map((v) => v.id + ": " + v.nodes.map((n) => n.target).join(" | ")).join("\n"));

  // ดูไพ่ 3 ใบ → หักราคาสมาชิก (server คิดเอง)
  const sp = await call("POST", "/api/wallet/spend", { token: user.token, body: { action: "tarot3" } });
  assert.equal(sp.status, 200, JSON.stringify(sp.data));
  assert.equal(sp.data.cost, w1.costs.tarot3);
  assert.equal((await wallet(user.token)).balance, w1.balance - w1.costs.tarot3);

  // ป้ายในเมนูบัญชี
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /account menu/i }).first().click();
  assert.ok(await page.getByRole("menu").locator("[data-plus-badge]").or(page.locator("[data-plus-badge]")).first().isVisible());

  // แอดมินเห็นสมาชิกคนนี้ + ประวัติการซื้อใน audit
  const list = await call("GET", "/api/admin/memberships?q=" + encodeURIComponent(user.email), { token: S.admin });
  assert.equal(list.data.rows[0]?.email, user.email);
  assert.equal(list.data.rows[0]?.active, true);

  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test("ชวนเพื่อน: ?ref= → สมัคร → ยืนยัน → ซื้อครั้งแรก → ได้รางวัลทั้งคู่", async () => {
  const referrer = await makeUser("Referrer", "refr");
  const mine = (await call("GET", "/api/referral", { token: referrer.token })).data;
  assert.match(mine.code, /^[A-Z2-9]{8}$/);
  assert.ok(mine.link.includes("ref=" + mine.code));

  // เพื่อนเปิดลิงก์ชวน (iPhone) → รหัสถูกจำไว้ + ลบออกจากแถบที่อยู่
  const page = await openPage("iphone", { lang: "en" });
  await page.goto(APP + "/?ref=" + mine.code, { waitUntil: "networkidle" });
  assert.equal(await page.evaluate(() => localStorage.getItem("selene_ref")), mine.code);
  assert.ok(!page.url().includes("ref="));

  const email = uniqueEmail("refe");
  await page.getByRole("button", { name: /^sign up$|create account|register/i }).first().click();
  await page.locator("#regName").fill("Friend");
  await page.locator("#regEmail").fill(email);
  await page.locator("#regPassword").fill(PW);
  await page.locator("#regConfirm").fill(PW);
  await page.locator("#regTerms").check();
  await page.locator("#regConfirm").press("Enter");
  const link = page.locator('a[href*="?verify="]');
  await link.waitFor({ timeout: 10_000 });
  assert.equal(await page.evaluate(() => localStorage.getItem("selene_ref")), null, "สมัครแล้วต้องล้างรหัสที่จำไว้");

  // ยังไม่ยืนยันอีเมล → ฝั่งผู้ชวนเห็น "รอ" (อีเมลถูกปิดบัง)
  let r = (await call("GET", "/api/referral", { token: referrer.token })).data;
  assert.equal(r.friends.length, 1);
  assert.equal(r.friends[0].status, "pending");
  assert.equal(r.friends[0].waiting, "verify");
  assert.notEqual(r.friends[0].email, email);

  await page.goto(await link.getAttribute("href"), { waitUntil: "networkidle" });
  await loginUI(page, email);
  const friend = (await call("POST", "/api/auth/login", { body: { email, password: PW } })).data.accessToken;
  r = (await call("GET", "/api/referral", { token: referrer.token })).data;
  assert.equal(r.friends[0].waiting, "purchase", "ยืนยันแล้วยังไม่ได้รางวัล จนกว่าจะซื้อครั้งแรก");

  // ซื้อครั้งแรก (เติมโทเคน · จำลองจ่าย)
  const cfg = (await call("GET", "/api/payments/config")).data;
  const pay = await call("POST", "/api/payments", { token: friend, body: { packageId: cfg.packages[0].id, method: "promptpay" } });
  assert.equal(pay.status, 201, JSON.stringify(pay.data));
  const sim = await call("POST", `/api/payments/${pay.data.payment.id}/simulate`, { token: friend, body: { outcome: "paid" } });
  assert.equal(sim.status, 200, JSON.stringify(sim.data));

  const done = await until(async () => {
    const x = (await call("GET", "/api/referral", { token: referrer.token })).data;
    return x.friends[0]?.status === "earned" ? x : null;
  });
  assert.ok(done, "ต้องได้รางวัลหลังซื้อครั้งแรก");
  assert.equal((await wallet(referrer.token)).balance, mine.rewards.referrer);
  assert.equal((await call("GET", "/api/referral", { token: friend })).data.referredBy.status, "rewarded");
  await page.ctx.close();

  // ผู้ชวนเปิดแท็บชวนเพื่อน → เห็นรหัส + เพื่อนที่ได้รางวัลแล้ว
  const p2 = await openPage("desktop", { lang: "en", theme: "dark" });
  await loginAt(p2, "/?wallet=invite", referrer.email);
  await p2.locator("[data-invite-panel]").waitFor({ timeout: 10_000 });
  assert.equal((await p2.locator("[data-invite-code]").textContent()).trim(), mine.code);
  assert.equal(await p2.locator('[data-invite-status="earned"]').count(), 1);
  const vs = await axe(p2);
  const bad = vs.filter((v) => v.impact === "critical" || v.impact === "serious");
  assert.deepEqual(bad.map((v) => v.id), [], bad.map((v) => v.id + ": " + v.nodes.map((n) => n.target).join(" | ")).join("\n"));
  assert.deepEqual(p2.problems, []);
  await p2.ctx.close();
});

test("ชวนตัวเอง / อีเมลแฝง ไม่ได้รางวัล", async () => {
  const a = await makeUser("Alias", "alias");
  const code = (await call("GET", "/api/referral", { token: a.token })).data.code;
  const [local, domain] = a.email.split("@");
  const r = await call("POST", "/api/auth/register", { body: { name: "Alias2", email: `${local}+x@${domain}`, password: PW, acceptTerms: true, ref: code } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const list = (await call("GET", "/api/referral", { token: a.token })).data;
  assert.ok(list.friends.every((f) => f.status !== "earned"));
  const self = await call("POST", "/api/referral/claim", { token: a.token, body: { code } });
  assert.equal(self.data?.error, "self_referral");
});
