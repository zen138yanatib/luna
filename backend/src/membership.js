// =====================================================================
// membership.js — สมาชิกรายเดือน "Selene Plus" (migration 016_membership)
// ---------------------------------------------------------------------
// ราคา/สิทธิประโยชน์อยู่ที่ billing.js (MEMBERSHIP) ที่เดียว
//
// ซื้อ: ผ่าน payments เดียวกับเติมเงิน (kind = 'membership') → applyCharge() ใน payments/service.js
//       เรียก activateFromPayment() "ใน transaction เดียวกับ" การเปลี่ยนสถานะ payment → เปิดสิทธิ์ได้ครั้งเดียว
//       (update แบบมีเงื่อนไข status = 'pending' + membership_events.payment_id unique อีกชั้น)
// ต่ออายุ: ซื้อซ้ำ/แอดมินให้ = ต่อจากวันหมดอายุเดิม (ถ้ายังไม่หมด) ไม่คิดตามสัดส่วน
// โทเคนรายเดือน: grants_left = จำนวนครั้งที่ยังค้าง · ครั้งแรกทันทีที่เริ่มใหม่ ที่เหลือทุก grantEveryDays วัน (งานตามเวลา)
// หมดอายุ: ไม่ต้องทำอะไรกับข้อมูล — expires_at <= now() = ไม่ใช่สมาชิก · ส่งอีเมลเตือนก่อน/หลังหมดอายุ (reminder_stage กันส่งซ้ำ)
// ต่ออายุอัตโนมัติ (บัตร): ยังไม่ทำ — หน้าเว็บยังไม่มีตัวเก็บบัตร Omise (ดู paymentConfig) · พร้อมเพย์ตัดอัตโนมัติไม่ได้อยู่แล้ว
// =====================================================================

import { randomBytes } from "node:crypto";
import * as db from "./pg/db.js";
import * as R from "./pg/repo.js";
import { MEMBERSHIP, CURRENCY, findPlan } from "./billing.js";
import { getSettings } from "./settings.js";
import { mailMember } from "./mail/memberTemplates.js";

const newId = (prefix) => prefix + "_" + randomBytes(8).toString("hex");
export const DAY = 24 * 60 * 60 * 1000;
const PERK_DONE = 99; // reminder_stage: แจ้งหมดอายุ/ถูกเพิกถอนแล้ว ไม่ต้องส่งอะไรอีก

export class MembershipError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

const fromRow = (r) => (r ? R.fromRow("memberships", r) : null);
const ms = (v) => (v ? Date.parse(v) : 0);

export async function getMembership(c, email) {
  return fromRow(await c.one(`select * from memberships where email = $1`, [email]));
}

export const isActive = (m, now = Date.now()) => !!m && ms(m.expiresAt) > now;

export async function isMember(email) {
  return isActive(await getMembership(db, email));
}

// วันตามเวลาท้องถิ่นของเซิร์ฟเวอร์ (เหมือนโควตา AI รายวัน)
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function publicMembership(m, now = Date.now()) {
  const active = isActive(m, now);
  return {
    active,
    planId: m?.planId ?? null,
    startedAt: active ? m.startedAt : null,
    expiresAt: m && ms(m.expiresAt) > 0 ? m.expiresAt : null,
    daysLeft: active ? Math.ceil((ms(m.expiresAt) - now) / DAY) : 0,
    grantsLeft: active ? m.grantsLeft : 0,
    nextGrantAt: active && m.grantsLeft > 0 ? m.nextGrantAt : null,
    dailyPerkUsed: active ? m.perkDay === dayKey() : false,
  };
}

// ---------------------------------------------------------------------
// ให้โทเคนรายเดือนที่ถึงกำหนด (ภายใน tx · แถวถูก lock แล้ว) — คืนแถวล่าสุด + จำนวนโทเคนที่ให้
// ระบบหยุดไปหลายรอบ → ให้ย้อนครบทุกรอบที่ค้าง (แต่ไม่เกิน grants_left)
// ---------------------------------------------------------------------
async function grantDue(t, m) {
  let given = 0;
  const now = Date.now();
  let left = m.grantsLeft;
  let next = ms(m.nextGrantAt) || now;
  while (isActive(m, now) && left > 0 && next <= now) {
    const tokens = MEMBERSHIP.grantTokens;
    await R.addToWallet(t, m.email, tokens);
    const ledgerId = newId("mgr");
    await R.addLedger(t, { id: ledgerId, ts: Date.now(), email: m.email, type: "member_grant", status: "done", tokens, planId: m.planId });
    await t.q(`insert into membership_events (id, email, kind, plan_id, tokens) values ($1,$2,'grant_tokens',$3,$4)`, [newId("mev"), m.email, m.planId, tokens]);
    given += tokens;
    left -= 1;
    next += MEMBERSHIP.grantEveryDays * DAY;
  }
  if (!given) return { m, given };
  const row = fromRow(
    await t.one(`update memberships set grants_left = $2, next_grant_at = $3, updated_at = now() where email = $1 returning *`, [m.email, left, new Date(next).toISOString()])
  );
  return { m: row, given };
}

// ---------------------------------------------------------------------
// ต่อเวลา (ซื้อ / แอดมินให้) — ภายใน tx เท่านั้น
// ---------------------------------------------------------------------
async function extend(t, email, plan, ev) {
  // แถวว่าง (หมดอายุแล้ว) ไว้ lock — สร้างพร้อมกันสองคำขอก็ได้แถวเดียว
  await t.q(`insert into memberships (email, plan_id, expires_at) values ($1, $2, now()) on conflict (email) do nothing`, [email, plan.id]);
  const cur = fromRow(await t.one(`select * from memberships where email = $1 for update`, [email]));
  const now = Date.now();
  const wasActive = isActive(cur, now);
  const base = wasActive ? ms(cur.expiresAt) : now;
  const expiresAt = new Date(base + plan.days * DAY).toISOString();
  const grantsLeft = (wasActive ? cur.grantsLeft : 0) + plan.grants;
  const nextGrantAt = new Date(wasActive && cur.nextGrantAt ? ms(cur.nextGrantAt) : now).toISOString();
  const startedAt = wasActive ? cur.startedAt : new Date(now).toISOString();
  let m = fromRow(
    await t.one(
      `update memberships set plan_id = $2, started_at = $3, expires_at = $4, grants_left = $5, next_grant_at = $6, reminder_stage = 0, updated_at = now()
        where email = $1 returning *`,
      [email, plan.id, startedAt, expiresAt, grantsLeft, nextGrantAt]
    )
  );
  await t.q(
    `insert into membership_events (id, email, kind, plan_id, payment_id, days, amount_satang, actor, reason, expires_before, expires_after)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [newId("mev"), email, ev.kind, plan.id, ev.paymentId || null, plan.days, ev.amountSatang ?? null, ev.actor || email, ev.reason || null, wasActive ? cur.expiresAt : null, expiresAt]
  );
  const g = await grantDue(t, m);
  m = g.m;
  return { membership: m, granted: g.given, renewed: wasActive };
}

// เรียกจาก applyCharge() — payment ถูก "จอง" เป็น paid ใน tx เดียวกันแล้ว
export async function activateFromPayment(t, pay) {
  const plan = findPlan(pay.packageId);
  if (!plan) throw new MembershipError("bad_plan", 500);
  const out = await extend(t, pay.email, plan, { kind: "purchase", paymentId: pay.id, amountSatang: pay.amountSatang });
  await R.addLedger(t, {
    id: newId("mem"),
    ts: Date.now(),
    email: pay.email,
    type: "membership",
    status: "paid",
    tokens: 0, // เงินค่าสมาชิกไม่ได้กลายเป็นโทเคน — โทเคนรายเดือนลงแถว member_grant แยก
    amount: pay.amountSatang / 100,
    currency: CURRENCY,
    planId: plan.id,
    paymentId: pay.id,
    provider: pay.provider,
    method: pay.method,
  });
  await R.audit(t, pay.email, "membership.purchase", pay.id, { plan: plan.id, expiresAt: out.membership.expiresAt, renewed: out.renewed }, newId("aud"));
  return out;
}

// หลัง commit แล้วเท่านั้น
export function notifyActivated(email, out) {
  mailMember(email, "memberActivated", { expiresAt: out.membership.expiresAt, tokens: out.granted }).catch(() => {});
}

// ---------------------------------------------------------------------
// แอดมิน: ให้ / เพิกถอน (ต้องมีเหตุผล → audit)
// ---------------------------------------------------------------------
export async function adminGrant(actor, email, planId, reason) {
  const plan = findPlan(planId);
  if (!plan) throw new MembershipError("bad_plan");
  const why = String(reason || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 200);
  if (why.length < 3) throw new MembershipError("reason_required");
  const out = await db.tx(async (t) => {
    const u = await t.one(`select email from users where email = $1 and deleted_at is null`, [email]);
    if (!u) throw new MembershipError("no_user", 404);
    const r = await extend(t, email, plan, { kind: "admin_grant", actor, reason: why });
    await R.audit(t, actor, "membership.grant", email, { plan: plan.id, reason: why, expiresAt: r.membership.expiresAt, tokens: r.granted }, newId("aud"));
    return r;
  });
  notifyActivated(email, out);
  return out;
}

// เพิกถอนทันที: หมดอายุตอนนี้ + ยกเลิกโทเคนรายเดือนที่ค้าง (โทเคนที่ให้ไปแล้วไม่ดึงคืน — แอดมินหักเองได้ที่ปรับยอด)
export async function adminRevoke(actor, email, reason) {
  const why = String(reason || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 200);
  if (why.length < 3) throw new MembershipError("reason_required");
  return db.tx(async (t) => {
    const cur = fromRow(await t.one(`select * from memberships where email = $1 for update`, [email]));
    if (!isActive(cur)) throw new MembershipError("not_member", 409);
    const m = fromRow(
      await t.one(
        `update memberships set expires_at = now(), grants_left = 0, next_grant_at = null, reminder_stage = $2, updated_at = now() where email = $1 returning *`,
        [email, PERK_DONE]
      )
    );
    await t.q(
      `insert into membership_events (id, email, kind, plan_id, actor, reason, expires_before, expires_after) values ($1,$2,'admin_revoke',$3,$4,$5,$6,$7)`,
      [newId("mev"), email, cur.planId, actor, why, cur.expiresAt, m.expiresAt]
    );
    await R.audit(t, actor, "membership.revoke", email, { reason: why, expiresBefore: cur.expiresAt, grantsCancelled: cur.grantsLeft }, newId("aud"));
    return m;
  });
}

// ---------------------------------------------------------------------
// สิทธิประโยชน์ที่ระบบอื่นเรียกใช้
// ---------------------------------------------------------------------
// โควตา AI ต่อวัน: 0 = ไม่จำกัด · สมาชิก = × aiLimitMultiplier
export async function dailyLimitFor(email, settings) {
  const limit = (settings || (await getSettings())).aiDailyLimit;
  if (!limit) return 0;
  return (await isMember(email)) ? limit * MEMBERSHIP.aiLimitMultiplier : limit;
}

// AI อ่านไพ่ประจำวันฟรีวันละครั้ง — จองแบบ atomic (ยิงพร้อมกันก็ได้ฟรีครั้งเดียว)
export async function claimDailyPerk(email) {
  if (!MEMBERSHIP.freeDailyCard) return false;
  const r = await db.one(
    `update memberships set perk_day = $2 where email = $1 and expires_at > now() and perk_day is distinct from $2 returning email`,
    [email, dayKey()]
  );
  return !!r;
}

// AI ล้มเหลว → คืนสิทธิ์ของวันนี้
export async function releaseDailyPerk(email) {
  await db.q(`update memberships set perk_day = null where email = $1 and perk_day = $2`, [email, dayKey()]).catch(() => {});
}

// ---------------------------------------------------------------------
// งานตามเวลา: โทเคนรายเดือน · อีเมลเตือนก่อนหมดอายุ · แจ้งหมดอายุ
// ---------------------------------------------------------------------
export async function sweepMemberships() {
  let granted = 0;
  const due = await db.q(`select email from memberships where grants_left > 0 and next_grant_at <= now() and expires_at > now() order by next_grant_at limit 200`);
  for (const { email } of due) {
    try {
      granted += await db.tx(async (t) => (await grantDue(t, fromRow(await t.one(`select * from memberships where email = $1 for update`, [email])))).given);
    } catch (e) {
      console.error("[membership grant]", e.message);
    }
  }

  // เตือนก่อนหมดอายุ — ไล่จากใกล้สุดไปไกลสุด (คนที่เหลือ 1 วันไม่ได้อีเมล "เหลือ 7 วัน" ซ้ำในรอบเดียวกัน)
  const days = [...MEMBERSHIP.reminderDays].sort((a, b) => a - b);
  const sent = [];
  for (let i = 0; i < days.length; i++) {
    const stage = days.length - i; // ใกล้สุด = stage สูงสุด
    const rows = await db.q(
      `update memberships set reminder_stage = $1
        where expires_at > now() and expires_at <= now() + ($2::int * interval '1 day') and reminder_stage < $1
        returning email, plan_id, expires_at`,
      [stage, days[i]]
    );
    for (const r of rows) sent.push({ ...r, days: Math.max(1, Math.ceil((ms(r.expires_at instanceof Date ? r.expires_at.toISOString() : r.expires_at) - Date.now()) / DAY)) });
  }
  for (const r of sent) {
    const expiresAt = r.expires_at instanceof Date ? r.expires_at.toISOString() : r.expires_at;
    await db.q(`insert into membership_events (id, email, kind, plan_id, days, actor) values ($1,$2,'reminder',$3,$4,'system')`, [newId("mev"), r.email, r.plan_id, r.days]).catch(() => {});
    mailMember(r.email, "memberReminder", { expiresAt, days: r.days }).catch(() => {});
  }

  // หมดอายุภายใน 3 วันที่ผ่านมา และยังไม่ได้แจ้ง
  const expired = await db.q(
    `update memberships set reminder_stage = $1 where expires_at <= now() and expires_at > now() - interval '3 days' and reminder_stage < $1 returning email, plan_id`,
    [PERK_DONE]
  );
  for (const r of expired) {
    await db.q(`insert into membership_events (id, email, kind, plan_id, actor) values ($1,$2,'expired',$3,'system')`, [newId("mev"), r.email, r.plan_id]).catch(() => {});
    mailMember(r.email, "memberExpired").catch(() => {});
  }
  return { granted, reminded: sent.length, expired: expired.length };
}

// ---------------------------------------------------------------------
// แอดมิน: รายชื่อสมาชิก + สรุป
// ---------------------------------------------------------------------
export async function adminList({ q = "", status = "active", page = 1, limit = 50 } = {}) {
  const where = [];
  const p = [];
  if (status === "active") where.push(`m.expires_at > now()`);
  else if (status === "expired") where.push(`m.expires_at <= now()`);
  if (q) {
    p.push(`%${String(q).toLowerCase().slice(0, 100)}%`);
    where.push(`(lower(m.email) like $${p.length} or lower(u.name) like $${p.length})`);
  }
  const W = where.length ? "where " + where.join(" and ") : "";
  const total = (await db.one(`select count(*)::int as n from memberships m join users u on u.email = m.email ${W}`, p)).n;
  const off = (Math.max(1, page) - 1) * limit;
  const rows = await db.q(
    `select m.*, u.name from memberships m join users u on u.email = m.email ${W} order by m.expires_at desc limit ${limit} offset ${off}`,
    p
  );
  const stats = await db.one(
    `select (select count(*) from memberships where expires_at > now())::int as active,
            (select count(*) from memberships where expires_at > now() and expires_at <= now() + interval '7 days')::int as expiring,
            (select count(*) from membership_events where kind = 'purchase' and at >= date_trunc('month', now()))::int as purchases_month`
  );
  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    stats: { active: stats.active, expiring: stats.expiring, purchasesThisMonth: stats.purchases_month },
    rows: rows.map((r) => ({ ...publicMembership(fromRow(r)), email: r.email, name: r.name })),
  };
}

export async function adminDetail(email) {
  const m = await getMembership(db, email);
  const events = await db.q(`select * from membership_events where email = $1 order by at desc limit 50`, [email]);
  return { membership: publicMembership(m), events: events.map((e) => R.fromRow("membership_events", e)) };
}
