// =====================================================================
// referral.js — ชวนเพื่อน (migration 017_referral)
// ---------------------------------------------------------------------
// ผู้ใช้ทุกคนมีรหัสชวนเพื่อน (สร้างเมื่อเปิดดูครั้งแรก) → ลิงก์ <เว็บ>/?ref=CODE
// หน้าเว็บจำรหัสไว้ (localStorage + cookie) แล้วส่งมากับการสมัคร (POST /api/auth/register { ref })
// บัญชีที่สมัครทางอื่น (เช่น OAuth ในอนาคต) ผูกภายหลังได้ด้วย POST /api/referral/claim ภายใน REFERRAL.attachDays วัน
//
// ให้รางวัลเมื่อ "เพื่อนยืนยันอีเมล + ซื้อครั้งแรก (เติมเงินหรือสมาชิก) สำเร็จ" เท่านั้น
//   เหตุผล: การจ่ายเงินจริงทำให้การสร้างบัญชีปลอมเพื่อปั่นรางวัลไม่คุ้ม (นับจำนวนการดูดวงปลอมได้ง่ายกว่ามาก)
//
// กันโกง:
//   • เพื่อน 1 คนผูกได้ผู้ชวนเดียว และได้รางวัลครั้งเดียว (referee_email unique + เปลี่ยนสถานะแบบมีเงื่อนไข)
//   • ชวนตัวเองไม่ได้ — รวมถึงอีเมลแฝง: ตัด +tag ทุกโดเมน · gmail ตัดจุด · googlemail = gmail
//   • เครือข่ายเดียวกัน: ตอนสมัครเทียบค่า hash ของ IP กับประวัติเข้าสู่ระบบของผู้ชวน (login_history เดิม)
//     ตอนให้รางวัลเทียบประวัติเข้าสู่ระบบของทั้งสองคนอีกรอบ — เก็บเพิ่มแค่ HMAC ของ IP ตอนสมัคร (ไม่เก็บ IP ดิบเพิ่ม)
//   • ผู้ชวนได้รางวัลไม่เกิน monthlyCap คนต่อเดือน (lock กระเป๋าผู้ชวนระหว่างนับ → ยิงพร้อมกันก็ไม่หลุดเพดาน)
//   • แอดมินดู/เพิกถอนได้ (เพิกถอนรายการที่ให้แล้ว = หักคืนเท่าที่ยอดยังมี · บันทึก audit)
// =====================================================================

import { createHmac, randomBytes, randomInt } from "node:crypto";
import * as db from "./pg/db.js";
import * as R from "./pg/repo.js";
import { REFERRAL } from "./billing.js";
import { getSettings } from "./settings.js";
import { mailMember } from "./mail/memberTemplates.js";

const newId = (prefix) => prefix + "_" + randomBytes(8).toString("hex");
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // ไม่มี 0/O 1/I ที่อ่านสับสน
const CODE_RE = /^[A-Z0-9]{6,12}$/;
const site = () => (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");

export class ReferralError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

// อีเมลรูปแบบมาตรฐาน — ใช้เทียบว่า "คนเดียวกันหรือไม่" เท่านั้น (ไม่ได้ใช้เป็นตัวตนของบัญชี)
export function canonicalEmail(email) {
  const e = String(email || "").trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at < 1) return e;
  let local = e.slice(0, at).split("+")[0];
  let domain = e.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
}

export function maskEmail(email) {
  const e = String(email || "");
  const at = e.lastIndexOf("@");
  if (at < 1) return "***";
  return `${e[0]}***@${e.slice(at + 1)}`;
}

// HMAC ของ IP — เทียบกันได้ แต่ย้อนกลับเป็น IP ไม่ได้ถ้าไม่มี secret
// loopback = ไม่รู้ IP จริงของผู้ใช้ (เรียกจากเครื่องตัวเอง/พร็อกซีที่ไม่ได้ตั้ง TRUST_PROXY) → ไม่ใช้ตัดสิน
const LOOPBACK = ["127.0.0.1", "::1", "::ffff:127.0.0.1"];
const LOOPBACK_SQL = `('127.0.0.1', '::1', '::ffff:127.0.0.1')`;
const secret = () => process.env.REFERRAL_SECRET || process.env.JWT_SECRET || "selene-dev-referral";
export const netHash = (ip) => (ip && !LOOPBACK.includes(String(ip)) ? createHmac("sha256", secret()).update("net:" + String(ip)).digest("hex").slice(0, 32) : null);

export const normCode = (v) => (typeof v === "string" ? v.trim().toUpperCase().slice(0, 16) : "");

// ---------------------------------------------------------------------
// รหัสของฉัน (สร้างครั้งแรกที่ขอ)
// ---------------------------------------------------------------------
export async function codeFor(email) {
  const have = await db.one(`select code from referral_codes where email = $1`, [email]);
  if (have) return have.code;
  for (let i = 0; i < 6; i++) {
    const code = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
    const row = await db.one(`insert into referral_codes (email, code) values ($1, $2) on conflict do nothing returning code`, [email, code]);
    if (row) return row.code;
    const again = await db.one(`select code from referral_codes where email = $1`, [email]); // อีกคำขอสร้างให้แล้ว
    if (again) return again.code;
  }
  throw new ReferralError("code_failed", 500);
}

async function sameNetworkAsReferrer(referrerEmail, ipHash) {
  if (!ipHash) return false;
  const rows = await db.q(
    `select distinct ip from login_history where email = $1 and ip is not null and ip not in ${LOOPBACK_SQL} and at > now() - ($2::int * interval '1 day') limit 200`,
    [referrerEmail, REFERRAL.networkDays]
  );
  return rows.some((r) => netHash(r.ip) === ipHash);
}

// ---------------------------------------------------------------------
// ผูกเพื่อนกับผู้ชวน (ตอนสมัคร หรือผูกภายหลัง) — ไม่ throw ตอนสมัคร (สมัครต้องผ่านเสมอ)
// ---------------------------------------------------------------------
export async function attachReferral(refereeEmail, rawCode, { ip = null, late = false } = {}) {
  if (!(await getSettings()).referralEnabled) throw new ReferralError("referral_disabled", 503);
  const code = normCode(rawCode);
  if (!CODE_RE.test(code)) throw new ReferralError("bad_code");
  const owner = await db.one(`select c.email, u.status, u.deleted_at from referral_codes c join users u on u.email = c.email where c.code = $1`, [code]);
  if (!owner || owner.deleted_at || owner.status === "suspended") throw new ReferralError("bad_code");
  if (owner.email === refereeEmail) throw new ReferralError("self_referral");

  const referee = await db.one(`select email, created_at from users where email = $1`, [refereeEmail]);
  if (!referee) throw new ReferralError("no_user", 404);
  if (late) {
    const age = Date.now() - new Date(referee.created_at).getTime();
    const bought = await db.one(`select 1 from payments where email = $1 and status = 'paid' limit 1`, [refereeEmail]);
    if (age > REFERRAL.attachDays * 24 * 60 * 60 * 1000 || bought) throw new ReferralError("too_late", 409);
  }

  const ipHash = netHash(ip);
  let status = "pending";
  let reason = null;
  if (canonicalEmail(owner.email) === canonicalEmail(refereeEmail)) [status, reason] = ["blocked", "alias"];
  else if (await sameNetworkAsReferrer(owner.email, ipHash)) [status, reason] = ["blocked", "same_network"];

  const row = await db.one(
    `insert into referrals (id, referrer_email, referee_email, code, status, reason, signup_net) values ($1,$2,$3,$4,$5,$6,$7)
     on conflict (referee_email) do nothing returning id, status, reason`,
    [newId("ref"), owner.email, refereeEmail, code, status, reason, ipHash]
  );
  if (!row) throw new ReferralError("already_referred", 409);
  if (status === "blocked") await R.audit(db, "system", "referral.blocked", row.id, { reason, referrer: owner.email, referee: refereeEmail }, newId("aud")).catch(() => {});
  return row;
}

// ---------------------------------------------------------------------
// ให้รางวัล (เรียกหลังยืนยันอีเมล / หลังจ่ายเงินสำเร็จ / งานตามเวลา) — เรียกซ้ำกี่ครั้งก็ได้รางวัลครั้งเดียว
// ---------------------------------------------------------------------
export async function tryReward(refereeEmail) {
  if (!(await getSettings()).referralEnabled) return { skipped: "disabled" };
  const ref = await db.one(`select * from referrals where referee_email = $1 and status = 'pending'`, [refereeEmail]);
  if (!ref) return { skipped: "none" };
  const u = await db.one(`select verified, status, deleted_at from users where email = $1`, [refereeEmail]);
  if (!u || u.deleted_at || u.status === "suspended") return { skipped: "inactive" };
  if (!u.verified) return { waiting: "verify" };
  if (!(await db.one(`select 1 from payments where email = $1 and status = 'paid' limit 1`, [refereeEmail]))) return { waiting: "purchase" };

  // ประวัติเข้าสู่ระบบของสองคนใช้ IP เดียวกันในช่วงหลัง → ไม่ให้รางวัล (เทียบข้อมูลเดิม ไม่บันทึกอะไรเพิ่ม)
  const overlap = await db.one(
    `select 1 from login_history a join login_history b on a.ip = b.ip
      where a.email = $1 and b.email = $2 and a.ip is not null and a.ip not in ${LOOPBACK_SQL} and a.at > now() - ($3::int * interval '1 day') and b.at > now() - ($3::int * interval '1 day') limit 1`,
    [refereeEmail, ref.referrer_email, REFERRAL.networkDays]
  );
  if (overlap) {
    const b = await db.one(`update referrals set status = 'blocked', reason = 'same_network' where id = $1 and status = 'pending' returning id`, [ref.id]);
    if (b) await R.audit(db, "system", "referral.blocked", ref.id, { reason: "same_network", referrer: ref.referrer_email, referee: refereeEmail }, newId("aud")).catch(() => {});
    return { blocked: "same_network" };
  }

  const out = await db.tx(async (t) => {
    await R.lockWallet(t, ref.referrer_email); // นับเพดานรายเดือนของผู้ชวนทีละคำขอ
    const row = await t.one(`select * from referrals where id = $1 for update`, [ref.id]);
    if (row.status !== "pending") return null;
    const n = (
      await t.one(
        `select count(*)::int as n from referrals where referrer_email = $1 and status = 'rewarded' and referrer_tokens > 0 and rewarded_at >= date_trunc('month', now())`,
        [row.referrer_email]
      )
    ).n;
    const referrer = await t.one(`select status, deleted_at from users where email = $1`, [row.referrer_email]);
    const referrerOk = referrer && !referrer.deleted_at && referrer.status !== "suspended";
    const capped = n >= REFERRAL.monthlyCap;
    const referrerTokens = referrerOk && !capped ? REFERRAL.referrerTokens : 0;
    const refereeTokens = REFERRAL.refereeTokens;
    const done = await t.one(
      `update referrals set status = 'rewarded', referrer_tokens = $2, referee_tokens = $3, rewarded_at = now(), reason = $4
        where id = $1 and status = 'pending' returning *`,
      [row.id, referrerTokens, refereeTokens, capped ? "cap_reached" : referrerOk ? null : "referrer_inactive"]
    );
    if (!done) return null;
    const credit = async (email, tokens, role) => {
      if (!tokens) return;
      await R.addToWallet(t, email, tokens);
      await R.addLedger(t, { id: newId("rwd"), ts: Date.now(), email, type: "referral_reward", status: "done", tokens, role, referralId: row.id });
    };
    await credit(row.referee_email, refereeTokens, "referee");
    await credit(row.referrer_email, referrerTokens, "referrer");
    await R.audit(t, "system", "referral.reward", row.id, { referrer: row.referrer_email, referee: row.referee_email, referrerTokens, refereeTokens, capped }, newId("aud"));
    return { referrer: row.referrer_email, referee: row.referee_email, referrerTokens, refereeTokens, capped };
  });
  if (!out) return { skipped: "already" };
  mailMember(out.referee, "referralReward", { tokens: out.refereeTokens, role: "referee" }).catch(() => {});
  if (out.referrerTokens) mailMember(out.referrer, "referralReward", { tokens: out.referrerTokens, role: "referrer" }).catch(() => {});
  return { rewarded: true, ...out };
}

// เรียกได้ทุกที่โดยไม่ต้องกลัวพัง (เช่นหลังจ่ายเงิน / ยืนยันอีเมล)
export function rewardSoon(email) {
  return tryReward(email).catch((e) => console.error("[referral]", e.message));
}

// งานตามเวลา: รายการที่รอ (เผื่อทางอื่นพลาด)
export async function sweepReferrals() {
  const rows = await db.q(
    `select r.referee_email from referrals r join users u on u.email = r.referee_email
      where r.status = 'pending' and u.verified and exists (select 1 from payments p where p.email = r.referee_email and p.status = 'paid')
      order by r.created_at limit 50`
  );
  for (const r of rows) await rewardSoon(r.referee_email);
  return rows.length;
}

// ---------------------------------------------------------------------
// สิ่งที่ผู้ใช้เห็น (แผง "ชวนเพื่อน")
// ---------------------------------------------------------------------
export async function myReferral(email) {
  const code = await codeFor(email);
  const rows = await db.q(
    `select r.id, r.referee_email, r.status, r.referrer_tokens, r.created_at, r.rewarded_at, u.verified,
            exists (select 1 from payments p where p.email = r.referee_email and p.status = 'paid') as purchased
       from referrals r join users u on u.email = r.referee_email
      where r.referrer_email = $1 order by r.created_at desc limit 50`,
    [email]
  );
  const month = (
    await db.one(
      `select count(*)::int as n, coalesce(sum(referrer_tokens), 0)::int as tokens from referrals
        where referrer_email = $1 and status = 'rewarded' and referrer_tokens > 0 and rewarded_at >= date_trunc('month', now())`,
      [email]
    )
  );
  const total = (await db.one(`select coalesce(sum(referrer_tokens), 0)::int as tokens from referrals where referrer_email = $1 and status = 'rewarded'`, [email])).tokens;
  const mine = await db.one(`select status, referee_tokens from referrals where referee_email = $1`, [email]);
  return {
    code,
    link: `${site()}/?ref=${code}`,
    rewards: { referrer: REFERRAL.referrerTokens, referee: REFERRAL.refereeTokens, monthlyCap: REFERRAL.monthlyCap },
    stats: { earnedThisMonth: month.n, tokensThisMonth: month.tokens, tokensTotal: total, capLeft: Math.max(0, REFERRAL.monthlyCap - month.n) },
    referredBy: mine ? { status: mine.status === "rewarded" ? "rewarded" : mine.status === "pending" ? "pending" : "ineligible", tokens: mine.referee_tokens } : null,
    friends: rows.map((r) => ({
      id: r.id,
      email: maskEmail(r.referee_email),
      // blocked/revoked → "ไม่เข้าเงื่อนไข" (ไม่บอกเหตุผลการกันโกงให้ผู้ใช้)
      status: r.status === "rewarded" ? "earned" : r.status === "pending" ? "pending" : "ineligible",
      waiting: r.status === "pending" ? (!r.verified ? "verify" : !r.purchased ? "purchase" : "processing") : null,
      tokens: r.referrer_tokens,
      at: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    })),
  };
}

// ---------------------------------------------------------------------
// แอดมิน
// ---------------------------------------------------------------------
export async function adminList({ q = "", status = "", page = 1, limit = 50 } = {}) {
  const where = [];
  const p = [];
  if (["pending", "rewarded", "blocked", "revoked"].includes(status)) {
    p.push(status);
    where.push(`status = $${p.length}`);
  }
  if (q) {
    p.push(`%${String(q).toLowerCase().slice(0, 100)}%`);
    where.push(`(lower(referrer_email) like $${p.length} or lower(referee_email) like $${p.length} or lower(code) like $${p.length})`);
  }
  const W = where.length ? "where " + where.join(" and ") : "";
  const total = (await db.one(`select count(*)::int as n from referrals ${W}`, p)).n;
  const off = (Math.max(1, page) - 1) * limit;
  const rows = await db.q(`select * from referrals ${W} order by created_at desc limit ${limit} offset ${off}`, p);
  const stats = await db.one(
    `select count(*) filter (where status = 'pending')::int as pending, count(*) filter (where status = 'rewarded')::int as rewarded,
            count(*) filter (where status = 'blocked')::int as blocked, count(*) filter (where status = 'revoked')::int as revoked,
            coalesce(sum(referrer_tokens + referee_tokens) filter (where status = 'rewarded'), 0)::int as tokens
       from referrals`
  );
  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    stats,
    rows: rows.map((r) => {
      const x = R.fromRow("referrals", r);
      delete x.signupNet;
      return x;
    }),
  };
}

// เพิกถอน: ยังไม่ให้รางวัล → ปิดไม่ให้ได้อีก · ให้แล้ว → หักคืนเท่าที่ยอดยังมี (ยอดไม่ติดลบ) + ledger referral_revoke
export async function adminRevoke(actor, id, reason) {
  const why = String(reason || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 200);
  if (why.length < 3) throw new ReferralError("reason_required");
  return db.tx(async (t) => {
    const row = await t.one(`select * from referrals where id = $1 for update`, [String(id)]);
    if (!row) throw new ReferralError("not_found", 404);
    if (row.status === "revoked") throw new ReferralError("already_revoked", 409);
    const clawed = {};
    if (row.status === "rewarded") {
      for (const [email, tokens, role] of [
        [row.referee_email, row.referee_tokens, "referee"],
        [row.referrer_email, row.referrer_tokens, "referrer"],
      ]) {
        if (!tokens) continue;
        const w = await R.lockWallet(t, email);
        const delta = -Math.min(w.balance, tokens);
        clawed[role] = -delta;
        if (!delta) continue;
        await R.addToWallet(t, email, delta);
        await R.addLedger(t, { id: newId("rrv"), ts: Date.now(), email, type: "referral_revoke", status: "done", tokens: delta, requested: -tokens, role, referralId: row.id, by: actor, note: why });
      }
    }
    await t.q(`update referrals set status = 'revoked', reason = $2, revoked_at = now(), revoked_by = $3 where id = $1`, [row.id, why, actor]);
    await R.audit(t, actor, "referral.revoke", row.id, { reason: why, was: row.status, referrer: row.referrer_email, referee: row.referee_email, clawed }, newId("aud"));
    return { id: row.id, was: row.status, clawed };
  });
}
