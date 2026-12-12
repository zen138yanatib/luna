// PDPA: ข้อมูลจากฟีเจอร์ใหม่ (ผูกบัญชี / แจ้งเตือน / สมาชิก / ชวนเพื่อน / รีวิว) ต้องอยู่ในไฟล์ส่งออก
// และต้องไม่เหลืออีเมลจริงหลังลบบัญชี
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { memoryDb, makeUser } from "./helpers.js";

process.env.JWT_SECRET ||= "test-secret-test-secret-test-secret-1234";
const db = await memoryDb();
const R = await import("../src/pg/repo.js");
const { hashPassword, signAccessToken } = await import("../src/auth.js");
const express = (await import("express")).default;
const { createPrivacyRouter } = await import("../src/routes/privacy.js");

const EMAIL = "pdpa.new@x.com";
const FRIEND = "friend.pdpa@x.com";
const PW = "Very-Strong-Pass-99";
let server, BASE;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use("/api", createPrivacyRouter());
  await new Promise((r) => (server = app.listen(0, "127.0.0.1", r)));
  BASE = `http://127.0.0.1:${server.address().port}`;

  await R.insert(db, "users", { email: EMAIL, name: "P", role: "user", verified: true, provider: "email", passHash: await hashPassword(PW) });
  await makeUser(db, FRIEND);
  await db.q(`insert into oauth_identities (provider, provider_user_id, email, provider_email, display_name) values ('google','g-pdpa',$1,$1,'P')`, [EMAIL]);
  await db.q(`insert into push_subscriptions (endpoint, p256dh, auth, email, created_at) values ('https://fcm.googleapis.com/x/pdpa','k','a',$1,$2)`, [EMAIL, Date.now()]);
  await db.q(`insert into memberships (email, plan_id, expires_at) values ($1,'plus_month', now() + interval '30 days')`, [EMAIL]);
  await db.q(`insert into membership_events (id, email, kind, plan_id, days) values ('mev_pdpa',$1,'admin_grant','plus_month',30)`, [EMAIL]);
  await db.q(`insert into referrals (id, referrer_email, referee_email, code, status) values ('ref_pdpa',$1,$2,'ABC','pending')`, [EMAIL, FRIEND]);
  await db.q(`insert into review_uploads (name, email, bytes) values ('rv_pdpa.jpg',$1,10)`, [EMAIL]);
  await R.audit(db, "system", "referral.reward", "ref_pdpa", { referrer: EMAIL, referee: FRIEND }, "aud_pdpa1");
  await R.audit(db, "admin", "auth.oauth_link", EMAIL, { provider: "google" }, "aud_pdpa2");
});
after(() => server?.close());

const call = async (method, path, body) => {
  const row = await db.one(`select session_epoch from users where email = $1`, [EMAIL]);
  const token = signAccessToken({ email: EMAIL, sessionEpoch: row?.session_epoch ?? 0 });
  const res = await fetch(BASE + path, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => null) };
};

test("ส่งออกข้อมูล: มีบัญชีที่ผูก แจ้งเตือน สมาชิก การชวนเพื่อน (อีเมลเพื่อนปิดบางส่วน)", async () => {
  const ex = await call("GET", "/api/me/export");
  assert.equal(ex.status, 200, JSON.stringify(ex.data));
  const d = ex.data;
  assert.deepEqual(d.linkedAccounts.map((x) => x.provider), ["google"]);
  assert.equal(d.notifications.length, 1);
  assert.equal(d.notifications[0].endpoint, undefined, "ไม่ต้องส่งที่อยู่ push ออก");
  assert.equal(d.membership.plan_id, "plus_month");
  assert.equal(d.membershipEvents.length, 1);
  assert.equal(d.referralsMade.length, 1);
  assert.equal(d.referralsMade[0].friend, "f***@x.com");
  assert.ok(!JSON.stringify(d.referralsMade).includes(FRIEND), "ห้ามมีอีเมลเต็มของเพื่อน");
  assert.ok(Array.isArray(d.reviewReports));
});

test("ลบบัญชี: ไม่เหลืออีเมลจริงในตารางใหม่และในบันทึกตรวจสอบ", async () => {
  const r = await call("POST", "/api/me/delete", { password: PW, confirm: "DELETE" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  for (const [table, col] of [
    ["users", "email"], ["oauth_identities", "email"], ["push_subscriptions", "email"], ["memberships", "email"],
    ["membership_events", "email"], ["review_uploads", "email"], ["referrals", "referrer_email"], ["audit", "target"], ["audit", "actor"],
  ]) {
    assert.equal((await db.one(`select count(*)::int as n from ${table} where ${col} = $1`, [EMAIL])).n, 0, `${table}.${col}`);
  }
  assert.equal((await db.one(`select count(*)::int as n from audit where detail::text like $1`, [`%${EMAIL}%`])).n, 0, "audit.detail");
  // อีเมลของเพื่อน (อีกคน) ต้องไม่ถูกแตะ
  assert.equal((await db.one(`select count(*)::int as n from audit where detail::text like $1`, [`%${FRIEND}%`])).n, 1);
});
