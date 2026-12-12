// =====================================================================
// routes/admin.js — คอนโซลแอดมิน · mount ที่ /api/admin (server.js ใส่ auth + requireAdmin ให้ทั้งก้อน)
// ---------------------------------------------------------------------
//  ภาพรวม      GET  /overview                    ตัวเลขสำคัญ + กราฟ 14 วัน + งานที่รอแอดมิน
//              GET  /stats                       (เดิม) ผู้ใช้ + เหตุการณ์ 90 วันล่าสุด
//  ผู้ใช้        GET  /users  ?q&role&status&verified&seller&sort&page&limit
//              GET  /users/:email                รายละเอียดครบ (กระเป๋า ร้าน ออเดอร์ session ล็อกอิน ความยินยอม การชำระเงิน)
//              POST /users/:email/suspend        { reason }   ระงับ + เตะออกทุกเครื่องทันที
//              POST /users/:email/unsuspend
//              POST /users/:email/role           { role: user|admin, reason }
//              POST /users/:email/revoke-sessions
//              POST /users/:email/verify         ยืนยันอีเมลให้
//              POST /users/:email/send-reset     ส่งลิงก์ตั้งรหัสใหม่ทางอีเมล
//              POST /users/:email/unlock         ปลดล็อกจากการกรอกรหัสผิด
//              POST /users/:email/mfa-reset      { reason }   ล้าง 2FA ของผู้ใช้ (ทำมือถือหาย) + เตะออกทุกเครื่อง
//  การเงิน      GET  /transactions · /transactions.csv · /wallet-check   (src/adminTx.js)
//              GET  /payments ?status&q&page     รายการเติมเงินทั้งหมด
//              POST /payments/:id/recheck        ถามสถานะจาก gateway ใหม่
//  AI          GET  /ai-usage ?days              การใช้ AI รายวัน / รุ่น / ฟีเจอร์ / ผู้ใช้สูงสุด
//  ตรวจสอบ      GET  /audit ?actor&action&target&from&to&page · /audit.csv
//              GET  /logins ?email&ok&page        ประวัติการเข้าสู่ระบบ
//  ระบบ        GET  /settings · PUT /settings     ค่าตั้งที่แก้ได้ขณะรัน (บันทึก audit ทุกครั้ง)
//              GET  /system                      สถานะเซิร์ฟเวอร์/ฐานข้อมูล/อีเมล/การชำระเงิน/งานตามเวลา
//
// หลักการ: ทุกการกระทำที่เปลี่ยนข้อมูล → บันทึก audit (ใคร ทำอะไร กับใคร เหตุผล)
//          การดาวน์โหลดข้อมูลจำนวนมาก (CSV) → บันทึก audit ด้วย
//          แอดมินทำกับบัญชีตัวเองไม่ได้ (ระงับ/ลดสิทธิ์ตัวเอง) · ต้องเหลือแอดมินที่ใช้งานได้อย่างน้อย 1 คน
// =====================================================================

import { AI_MODELS } from "../ai-models.js";
import { randomBytes } from "node:crypto";
import { Router } from "express";
import * as db from "../pg/db.js";
import * as R from "../pg/repo.js";
import { publicUser, isAdminIdentity } from "../auth.js";
import { findUser, revokeAllSessions, sessionsOf, sendResetFor, sendVerifyFor, clearAllFails } from "./auth.js";
import { listTransactions, searchUsers, transactionsCsv, userDetail, walletCheck } from "../adminTx.js";
import { refreshPayment, publicPayment } from "../payments/service.js";
import { paymentConfig, PaymentError } from "../payments/providers.js";
import { getSettings, defaults as settingDefaults, validatePatch, setSettings } from "../settings.js";
import { checkConfig, isProd } from "../security.js";
import { dbKind } from "../pg/db.js";
import { mailMode } from "../mail/mailer.js";
import { MIGRATIONS } from "../pg/migrations.js";
import { rateLimit } from "../market/ratelimit.js";
import { mfaSummary, removeMfa } from "../mfaStore.js";
import { roleChanged, mfaReset } from "../ops/alerts.js";

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const auditId = () => "aud_" + randomBytes(8).toString("hex");
const DAY = 24 * 60 * 60 * 1000;
const clean = (v, max = 300) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "");
const intParam = (v, def, min, max) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};
// วันที่ YYYY-MM-DD → ms (เวลาท้องถิ่นของเซิร์ฟเวอร์)
const dayMs = (d) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || ""));
  return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : null;
};
const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const csvEsc = (v) => {
  let s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; // กัน formula injection ใน Excel
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// ---------- สถานะงานตามเวลา (server.js รายงานเข้ามา) ----------
const jobs = {};
export function recordJob(name, info) {
  jobs[name] = { ...info, at: Date.now(), runs: (jobs[name]?.runs || 0) + 1, fails: (jobs[name]?.fails || 0) + (info.ok ? 0 : 1) };
}
const startedAt = Date.now();

// การกระทำที่เปลี่ยนข้อมูลผู้ใช้ — จำกัดความถี่ต่อแอดมิน (กัน script พลาดยิงรัว / บัญชีแอดมินถูกยึด)
const actLimit = rateLimit({ name: "admin-act", windowMs: 60 * 1000, max: 60 });
const exportLimit = rateLimit({ name: "admin-export", windowMs: 60 * 1000, max: 10 });

// โหลดผู้ใช้เป้าหมาย + กันทำกับตัวเอง
async function target(req, res, { allowSelf = false } = {}) {
  const u = await findUser(req.params.email);
  if (!u) {
    res.status(404).json({ error: "no_user" });
    return null;
  }
  if (!allowSelf && u.email === req.user.email) {
    res.status(403).json({ error: "cannot_target_self" });
    return null;
  }
  if (u.deletedAt) {
    res.status(409).json({ error: "user_deleted" });
    return null;
  }
  return u;
}

const activeAdmins = async (c = db) =>
  (await c.one(`select count(*)::int as n from users where role = 'admin' and status = 'active' and deleted_at is null`)).n;

export function createAdminRouter() {
  const r = Router();

  // ================================================================ ภาพรวม
  r.get("/overview", wrap(async (req, res) => {
    const now = Date.now();
    const today = startOfToday();
    const since14 = today - 13 * DAY;
    const k = await db.one(
      `select
        (select count(*) from users where deleted_at is null)::int as users,
        (select count(*) from users where deleted_at is null and created_at >= now() - interval '7 days')::int as new_users_7d,
        (select count(*) from users where last_seen_at >= now() - interval '1 day')::int as active_24h,
        (select count(*) from users where status = 'suspended')::int as suspended,
        (select count(*) from users where not verified and deleted_at is null)::int as unverified,
        (select count(*) from events where type = 'ai' and ts >= $1)::int as ai_today,
        (select count(*) from events where type <> 'ai' and ts >= $1)::int as readings_today,
        (select count(*) from events where type = 'ai' and ts >= $2)::int as ai_7d,
        (select coalesce(sum(amount_satang), 0) from payments where status = 'paid' and paid_at >= now() - interval '30 days')::bigint as revenue_30d_satang,
        (select count(*) from payments where status = 'paid' and paid_at >= now() - interval '30 days')::int as payments_30d,
        (select count(*) from payments where status = 'pending')::int as payments_pending,
        (select count(*) from shops where status = 'pending')::int as shops_pending,
        (select count(*) from payouts where status = 'requested')::int as payouts_pending,
        (select coalesce(sum(amount), 0) from payouts where status = 'requested')::int as payouts_pending_amount,
        (select count(*) from disputes where status = 'open')::int as disputes_open,
        (select count(*) from reports where status = 'open')::int as reports_open,
        (select count(distinct x.review_id) from review_reports x join reviews rv on rv.id = x.review_id where x.status = 'open' and rv.status <> 'deleted')::int as review_reports_open,
        (select count(*) from returns where status in ('requested','approved','shipped_back'))::int as returns_open,
        (select count(*) from login_history where not ok and at >= now() - interval '1 day')::int as failed_logins_24h`,
      [today, now - 7 * DAY]
    );
    // กราฟรายวัน 14 วัน (ปัดเป็นวันตามเวลาเซิร์ฟเวอร์)
    const bucket = (rows, key = "n") => {
      const m = new Map(rows.map((x) => [Number(x.day), Number(x[key])]));
      return Array.from({ length: 14 }, (_, i) => m.get(i) || 0);
    };
    const evDay = `floor((ts - $1) / ${DAY})::int`;
    const ai = await db.q(`select ${evDay} as day, count(*)::int as n from events where type = 'ai' and ts >= $1 group by 1`, [since14]);
    const readings = await db.q(`select ${evDay} as day, count(*)::int as n from events where type <> 'ai' and ts >= $1 group by 1`, [since14]);
    const activeUsers = await db.q(`select ${evDay} as day, count(distinct email)::int as n from events where ts >= $1 group by 1`, [since14]);
    const signups = await db.q(
      `select floor((extract(epoch from created_at) * 1000 - $1) / ${DAY})::int as day, count(*)::int as n
         from users where created_at >= to_timestamp($1 / 1000.0) and deleted_at is null group by 1`,
      [since14]
    );
    const revenue = await db.q(
      `select floor((extract(epoch from paid_at) * 1000 - $1) / ${DAY})::int as day, coalesce(sum(amount_satang), 0)::bigint as n
         from payments where status = 'paid' and paid_at >= to_timestamp($1 / 1000.0) group by 1`,
      [since14]
    );
    const check = await walletCheck();
    const settings = await getSettings();
    res.json({
      kpi: {
        users: k.users,
        newUsers7d: k.new_users_7d,
        active24h: k.active_24h,
        suspended: k.suspended,
        unverified: k.unverified,
        aiToday: k.ai_today,
        ai7d: k.ai_7d,
        readingsToday: k.readings_today,
        revenue30d: Number(k.revenue_30d_satang) / 100,
        payments30d: k.payments_30d,
        failedLogins24h: k.failed_logins_24h,
      },
      queue: {
        shopsPending: k.shops_pending,
        payoutsPending: k.payouts_pending,
        payoutsPendingAmount: k.payouts_pending_amount,
        disputesOpen: k.disputes_open,
        reportsOpen: k.reports_open,
        reviewReportsOpen: k.review_reports_open,
        returnsOpen: k.returns_open,
        paymentsPending: k.payments_pending,
      },
      series: {
        start: since14,
        ai: bucket(ai),
        readings: bucket(readings),
        activeUsers: bucket(activeUsers),
        signups: bucket(signups),
        revenue: bucket(revenue).map((n) => n / 100),
      },
      ledgerOk: check.ok,
      ledgerMismatches: check.mismatches.length,
      flags: {
        maintenance: settings.maintenance,
        aiEnabled: settings.aiEnabled,
        marketEnabled: settings.marketEnabled,
        signupsOpen: settings.signupsOpen,
        billingEnabled: settings.billingEnabled,
        announcement: settings.announcement.active,
      },
      configProblems: checkConfig().warnings.length,
    });
  }));

  // (เดิม) ใช้โดยกราฟการใช้งานรุ่นแรก — จำกัด 90 วันล่าสุด ไม่ส่งทั้งตาราง
  r.get("/stats", wrap(async (req, res) => {
    const users = (await R.all(db, "users", "deleted_at is null", [], "order by created_at limit 5000")).map(publicUser);
    const events = await db.q(`select email, name, type, model, feature, ts from events where ts >= $1 order by ts`, [Date.now() - 90 * DAY]);
    res.json({ users, events });
  }));

  // ================================================================ ผู้ใช้
  r.get("/users", wrap(async (req, res) => {
    // ?page= / ?limit= / ตัวกรองใด ๆ → แบบแบ่งหน้า · ไม่มีเลย → รูปแบบเดิม { users } (ใช้ในเทสต์/หน้าเก่า)
    const paged = ["page", "limit", "role", "status", "verified", "seller", "sort"].some((k) => k in req.query);
    if (paged) return res.json(await searchUsers(req.query));
    const out = await searchUsers({ ...req.query, limit: 100 });
    res.json({ users: out.items, total: out.total });
  }));

  r.get("/users/:email", wrap(async (req, res) => {
    const d = await userDetail(req.params.email);
    if (!d) return res.status(404).json({ error: "no_user" });
    const email = d.user.email;
    const [sessions, logins, consents, payments, lock, ai, addresses, audit, mfa] = await Promise.all([
      sessionsOf(email),
      db.q(`select ok, reason, ip, ua, at from login_history where email = $1 order by at desc limit 30`, [email]),
      db.q(`select kind, version, granted, ip, at from consents where email = $1 order by at desc limit 30`, [email]),
      db.q(`select * from payments where email = $1 order by created_at desc limit 50`, [email]),
      // ล็อกต่อ IP ("อีเมล|IP") + ล็อกการเดารหัส 2FA ต่อบัญชี ("mfa:อีเมล")
      db.q(`select email as key, count, lock_until from login_fails where (email like $1 or email = $3) and lock_until > $2`, [
        email.replace(/[\\%_]/g, (m) => "\\" + m) + "|%",
        Date.now(),
        `mfa:${email}`,
      ]),
      db.q(
        `select model, feature, count(*)::int as n, max(ts) as last from events where email = $1 and type = 'ai' group by model, feature order by n desc`,
        [email]
      ),
      db.one(`select count(*)::int as n from addresses where email = $1`, [email]),
      db.q(`select * from audit where target = $1 or actor = $1 order by at desc limit 50`, [email]),
      mfaSummary(db, email),
    ]);
    res.json({
      ...d,
      sessions,
      logins,
      consents,
      payments: payments.map((p) => ({ ...publicPayment(R.fromRow("payments", p)), providerRef: p.provider_ref })),
      locked: lock.map((l) => ({ ip: l.key.split("|").slice(1).join("|"), until: Number(l.lock_until) })),
      aiUsage: ai.map((x) => ({ model: x.model, feature: x.feature, count: x.n, last: Number(x.last) || null })),
      addresses: addresses.n,
      audit: audit.map((a) => R.fromRow("audit", a)),
      mfa: { enabled: mfa.enabled, enabledAt: mfa.enabledAt, recoveryRemaining: mfa.recoveryRemaining },
    });
  }));

  r.post("/users/:email/suspend", actLimit, wrap(async (req, res) => {
    const u = await target(req, res);
    if (!u) return;
    const reason = clean(req.body?.reason, 300);
    if (reason.length < 3) return res.status(400).json({ error: "reason_required" });
    if (u.role === "admin") return res.status(409).json({ error: "demote_admin_first" }); // ลดสิทธิ์ก่อน (กันแอดมินระงับกันเอง)
    if (u.status === "suspended") return res.status(409).json({ error: "already_suspended" });
    const user = await db.tx(async (t) => {
      await t.q(`update users set status = 'suspended', status_reason = $2 where email = $1`, [u.email, reason]);
      const out = await revokeAllSessions(t, u.email);
      await R.audit(t, req.user.email, "user.suspend", u.email, { reason }, auditId());
      return out;
    });
    res.json({ ok: true, user: { ...publicUser(user), statusReason: user.statusReason } });
  }));

  r.post("/users/:email/unsuspend", actLimit, wrap(async (req, res) => {
    const u = await target(req, res);
    if (!u) return;
    if (u.status !== "suspended") return res.status(409).json({ error: "not_suspended" });
    const note = clean(req.body?.reason, 300);
    const user = await db.tx(async (t) => {
      const out = R.fromRow("users", await t.one(`update users set status = 'active', status_reason = '' where email = $1 returning *`, [u.email]));
      await R.audit(t, req.user.email, "user.unsuspend", u.email, { note }, auditId());
      return out;
    });
    res.json({ ok: true, user: publicUser(user) });
  }));

  r.post("/users/:email/role", actLimit, wrap(async (req, res) => {
    const u = await target(req, res);
    if (!u) return;
    const role = req.body?.role;
    if (!["user", "admin"].includes(role)) return res.status(400).json({ error: "bad_role" });
    const reason = clean(req.body?.reason, 300);
    if (reason.length < 3) return res.status(400).json({ error: "reason_required" });
    if (u.role === role) return res.status(409).json({ error: "role_unchanged" });
    if (role === "admin" && (!u.verified || u.status !== "active")) return res.status(409).json({ error: "user_not_eligible" });
    // คนที่อยู่ใน ADMIN_EMAILS จะได้สิทธิ์คืนทุกครั้งที่ล็อกอิน → ลดสิทธิ์ต้องเอาออกจาก .env ก่อน
    if (role === "user" && isAdminIdentity(u.email)) return res.status(409).json({ error: "admin_by_config" });
    const user = await db.tx(async (t) => {
      const out = R.fromRow("users", await t.one(`update users set role = $2 where email = $1 returning *`, [u.email, role]));
      if (role === "user" && (await activeAdmins(t)) < 1) {
        const e = new Error("last_admin");
        e.code = "last_admin";
        throw e;
      }
      // เปลี่ยนสิทธิ์ = เริ่ม session ใหม่ (สิทธิ์เดิมใน token ที่ออกไปแล้วหมดไป)
      await revokeAllSessions(t, u.email);
      await R.audit(t, req.user.email, "user.role", u.email, { from: u.role, to: role, reason }, auditId());
      return out;
    }).catch((e) => {
      if (e.code === "last_admin") return null;
      throw e;
    });
    if (!user) return res.status(409).json({ error: "last_admin" });
    roleChanged({ actor: req.user.email, target: u.email, from: u.role, to: role }); // แจ้งแอดมินทุกคนทางอีเมล
    res.json({ ok: true, user: publicUser(user) });
  }));

  r.post("/users/:email/revoke-sessions", actLimit, wrap(async (req, res) => {
    const u = await target(req, res);
    if (!u) return;
    const n = (await db.one(`select count(distinct family)::int as n from refresh_tokens where email = $1 and expires > $2`, [u.email, Date.now()])).n;
    await db.tx(async (t) => {
      await revokeAllSessions(t, u.email);
      await R.audit(t, req.user.email, "user.revoke_sessions", u.email, { sessions: n }, auditId());
    });
    res.json({ ok: true, revoked: n });
  }));

  r.post("/users/:email/verify", actLimit, wrap(async (req, res) => {
    const u = await target(req, res, { allowSelf: true });
    if (!u) return;
    if (u.verified) return res.status(409).json({ error: "already_verified" });
    await db.tx(async (t) => {
      await t.q(`update users set verified = true where email = $1`, [u.email]);
      await t.q(`delete from auth_tokens where email = $1 and kind = 'verify'`, [u.email]);
      await R.audit(t, req.user.email, "user.verify", u.email, {}, auditId());
    });
    res.json({ ok: true });
  }));

  r.post("/users/:email/send-verify", actLimit, wrap(async (req, res) => {
    const u = await target(req, res, { allowSelf: true });
    if (!u) return;
    if (u.verified) return res.status(409).json({ error: "already_verified" });
    await sendVerifyFor(u); // ไม่คืน token ให้แอดมิน — ลิงก์ไปถึงเจ้าของอีเมลเท่านั้น
    await R.audit(db, req.user.email, "user.send_verify", u.email, {}, auditId());
    res.json({ ok: true });
  }));

  r.post("/users/:email/send-reset", actLimit, wrap(async (req, res) => {
    const u = await target(req, res);
    if (!u) return;
    if (!u.passHash) return res.status(409).json({ error: "no_password_login" });
    if (u.status === "suspended") return res.status(409).json({ error: "user_suspended" });
    await sendResetFor(u);
    await R.audit(db, req.user.email, "user.send_reset", u.email, {}, auditId());
    res.json({ ok: true });
  }));

  r.post("/users/:email/unlock", actLimit, wrap(async (req, res) => {
    const u = await target(req, res, { allowSelf: true });
    if (!u) return;
    await clearAllFails(u.email);
    await R.audit(db, req.user.email, "user.unlock", u.email, {}, auditId());
    res.json({ ok: true });
  }));

  // ผู้ใช้ทำอุปกรณ์ 2FA หาย + ไม่มีรหัสกู้คืน → แอดมินล้าง 2FA ให้ (ต้องมีเหตุผล — ควรยืนยันตัวตนผู้ใช้ทางอื่นก่อน)
  // ล้างแล้วเตะออกทุกเครื่อง · ทำกับบัญชีตัวเองไม่ได้ (ปิดเองที่หน้าตั้งค่าด้วยรหัสผ่าน + รหัส 2FA)
  r.post("/users/:email/mfa-reset", actLimit, wrap(async (req, res) => {
    const u = await target(req, res);
    if (!u) return;
    const reason = clean(req.body?.reason, 300);
    if (reason.length < 3) return res.status(400).json({ error: "reason_required" });
    const done = await db.tx(async (t) => {
      if (!(await removeMfa(t, u.email))) return false;
      await revokeAllSessions(t, u.email);
      await R.audit(t, req.user.email, "user.mfa_reset", u.email, { reason }, auditId());
      return true;
    });
    if (!done) return res.status(409).json({ error: "mfa_not_enabled" });
    mfaReset({ actor: req.user.email, target: u.email, reason });
    res.json({ ok: true });
  }));

  // ================================================================ การเงิน
  r.get("/transactions", wrap(async (req, res) => res.json(await listTransactions(req.query))));
  r.get("/transactions.csv", exportLimit, wrap(async (req, res) => {
    const stamp = new Date().toISOString().slice(0, 10);
    const csv = await transactionsCsv(req.query);
    await R.audit(db, req.user.email, "export.transactions", null, { filters: req.query }, auditId());
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="selene-transactions-${stamp}.csv"`);
    res.send(csv);
  }));
  r.get("/wallet-check", wrap(async (req, res) => res.json(await walletCheck())));

  r.get("/payments", wrap(async (req, res) => {
    const limit = intParam(req.query.limit, 50, 1, 200);
    const page = intParam(req.query.page, 1, 1, 100000);
    const where = [];
    const params = [];
    const p = (v) => (params.push(v), `$${params.length}`);
    if (["pending", "paid", "failed", "expired"].includes(req.query.status)) where.push(`p.status = ${p(req.query.status)}`);
    if (["promptpay", "card"].includes(req.query.method)) where.push(`p.method = ${p(req.query.method)}`);
    const needle = clean(req.query.q, 100).toLowerCase();
    if (needle) {
      const l = p(`%${needle.replace(/[\\%_]/g, (m) => "\\" + m)}%`);
      where.push(`(lower(p.id) like ${l} or lower(p.email) like ${l} or lower(coalesce(p.provider_ref,'')) like ${l} or lower(u.name) like ${l})`);
    }
    const from = dayMs(req.query.from);
    const to = dayMs(req.query.to);
    if (from !== null) where.push(`p.created_at >= to_timestamp(${p(from)} / 1000.0)`);
    if (to !== null) where.push(`p.created_at < to_timestamp(${p(to + DAY)} / 1000.0)`);
    const W = where.length ? `where ${where.join(" and ")}` : "";
    const base = `from payments p left join users u on u.email = p.email ${W}`;
    const sum = await db.one(
      `select count(*)::int as count,
              coalesce(sum(amount_satang) filter (where p.status = 'paid'), 0)::bigint as paid_satang,
              coalesce(sum(tokens) filter (where p.status = 'paid'), 0)::bigint as paid_tokens,
              count(*) filter (where p.status = 'paid')::int as paid,
              count(*) filter (where p.status = 'pending')::int as pending,
              count(*) filter (where p.status in ('failed','expired'))::int as failed
         ${base}`,
      params
    );
    const rows = await db.q(`select p.*, u.name as user_name ${base} order by p.created_at desc limit ${limit} offset ${(page - 1) * limit}`, params);
    res.json({
      items: rows.map((row) => ({ ...publicPayment(R.fromRow("payments", row)), email: row.email, userName: row.user_name, providerRef: row.provider_ref })),
      summary: {
        count: sum.count,
        paid: sum.paid,
        pending: sum.pending,
        failed: sum.failed,
        paidAmount: Number(sum.paid_satang) / 100,
        paidTokens: Number(sum.paid_tokens),
      },
      page,
      pages: Math.max(1, Math.ceil(sum.count / limit)),
      limit,
      provider: paymentConfig().provider,
    });
  }));

  r.post("/payments/:id/recheck", actLimit, wrap(async (req, res) => {
    try {
      const before = await db.one(`select status from payments where id = $1`, [String(req.params.id)]);
      if (!before) return res.status(404).json({ error: "payment_not_found" });
      const p = await refreshPayment(String(req.params.id));
      await R.audit(db, req.user.email, "payment.recheck", p.id, { from: before.status, to: p.status }, auditId());
      res.json({ ok: true, payment: { ...publicPayment(p), email: p.email }, changed: before.status !== p.status });
    } catch (err) {
      if (err instanceof PaymentError) return res.status(err.status).json({ error: err.code });
      return res.status(502).json({ error: "gateway_unreachable" });
    }
  }));

  // ================================================================ AI
  r.get("/ai-usage", wrap(async (req, res) => {
    const days = intParam(req.query.days, 30, 1, 365);
    const since = startOfToday() - (days - 1) * DAY;
    const perDay = await db.q(
      `select floor((ts - $1) / ${DAY})::int as day, count(*)::int as n, count(distinct email)::int as users
         from events where type = 'ai' and ts >= $1 group by 1`,
      [since]
    );
    const m = new Map(perDay.map((x) => [x.day, x]));
    const byModel = await db.q(`select coalesce(model, '?') as key, count(*)::int as n from events where type = 'ai' and ts >= $1 group by 1 order by n desc`, [since]);
    const byFeature = await db.q(`select coalesce(feature, '?') as key, count(*)::int as n from events where type = 'ai' and ts >= $1 group by 1 order by n desc`, [since]);
    const top = await db.q(
      `select e.email, max(u.name) as name, count(*)::int as n, max(e.ts) as last
         from events e left join users u on u.email = e.email
        where e.type = 'ai' and e.ts >= $1 group by e.email order by n desc limit 15`,
      [since]
    );
    const s = await getSettings();
    res.json({
      days,
      start: since,
      calls: Array.from({ length: days }, (_, i) => m.get(i)?.n || 0),
      users: Array.from({ length: days }, (_, i) => m.get(i)?.users || 0),
      total: perDay.reduce((a, x) => a + x.n, 0),
      byModel: byModel.map((x) => ({ key: x.key, count: x.n })),
      byFeature: byFeature.map((x) => ({ key: x.key, count: x.n })),
      topUsers: top.map((x) => ({ email: x.email, name: x.name, count: x.n, last: Number(x.last) })),
      limits: { aiEnabled: s.aiEnabled, dailyLimit: s.aiDailyLimit, models: s.aiModels },
      hasApiKey: !!process.env.ANTHROPIC_API_KEY,
    });
  }));

  // ================================================================ บันทึกการตรวจสอบ
  function auditQuery(q) {
    const where = [];
    const params = [];
    const p = (v) => (params.push(v), `$${params.length}`);
    const actor = clean(q.actor, 254).toLowerCase();
    const target_ = clean(q.target, 254);
    const action = clean(q.action, 80);
    if (actor) where.push(`lower(actor) = ${p(actor)}`);
    if (target_) where.push(`target = ${p(target_)}`);
    if (action) where.push(action.endsWith(".") ? `action like ${p(action.replace(/[\\%_]/g, (m) => "\\" + m) + "%")}` : `action = ${p(action)}`);
    const needle = clean(q.q, 100).toLowerCase();
    if (needle) {
      const l = p(`%${needle.replace(/[\\%_]/g, (m) => "\\" + m)}%`);
      where.push(`(lower(actor) like ${l} or lower(action) like ${l} or lower(coalesce(target,'')) like ${l} or lower(detail::text) like ${l})`);
    }
    const from = dayMs(q.from);
    const to = dayMs(q.to);
    if (from !== null) where.push(`at >= to_timestamp(${p(from)} / 1000.0)`);
    if (to !== null) where.push(`at < to_timestamp(${p(to + DAY)} / 1000.0)`);
    return { W: where.length ? `where ${where.join(" and ")}` : "", params };
  }

  r.get("/audit", wrap(async (req, res) => {
    const limit = intParam(req.query.limit, 50, 1, 200);
    const page = intParam(req.query.page, 1, 1, 100000);
    const { W, params } = auditQuery(req.query);
    const total = (await db.one(`select count(*)::int as n from audit ${W}`, params)).n;
    const rows = await db.q(`select * from audit ${W} order by at desc, id desc limit ${limit} offset ${(page - 1) * limit}`, params);
    const actions = await db.q(`select action, count(*)::int as n from audit group by action order by action`);
    res.json({
      items: rows.map((a) => R.fromRow("audit", a)),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      limit,
      actions: actions.map((a) => ({ action: a.action, count: a.n })),
    });
  }));

  r.get("/audit.csv", exportLimit, wrap(async (req, res) => {
    const { W, params } = auditQuery(req.query);
    const rows = await db.q(`select * from audit ${W} order by at desc limit 50000`, params);
    const cols = ["at", "actor", "action", "target", "detail", "id"];
    const lines = [cols.join(",")];
    for (const a of rows) lines.push([a.at instanceof Date ? a.at.toISOString() : a.at, a.actor, a.action, a.target, a.detail, a.id].map(csvEsc).join(","));
    await R.audit(db, req.user.email, "export.audit", null, { filters: req.query, rows: rows.length }, auditId());
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="selene-audit-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send("﻿" + lines.join("\r\n"));
  }));

  r.get("/logins", wrap(async (req, res) => {
    const limit = intParam(req.query.limit, 50, 1, 200);
    const page = intParam(req.query.page, 1, 1, 100000);
    const where = [];
    const params = [];
    const p = (v) => (params.push(v), `$${params.length}`);
    const email = clean(req.query.email, 254).toLowerCase();
    if (email) where.push(`email = ${p(email)}`);
    if (req.query.ok === "yes") where.push("ok");
    if (req.query.ok === "no") where.push("not ok");
    const ip = clean(req.query.ip, 64);
    if (ip) where.push(`ip = ${p(ip)}`);
    const W = where.length ? `where ${where.join(" and ")}` : "";
    const total = (await db.one(`select count(*)::int as n from login_history ${W}`, params)).n;
    const rows = await db.q(`select * from login_history ${W} order by at desc, id desc limit ${limit} offset ${(page - 1) * limit}`, params);
    // IP ที่กรอกผิดบ่อยใน 24 ชม. (สัญญาณการเดารหัส)
    const hot = await db.q(
      `select ip, count(*)::int as n, count(distinct email)::int as accounts from login_history
        where not ok and at >= now() - interval '1 day' and ip is not null group by ip having count(*) >= 5 order by n desc limit 10`
    );
    res.json({
      items: rows.map((x) => ({ id: Number(x.id), email: x.email, ok: x.ok, reason: x.reason, ip: x.ip, ua: x.ua, at: x.at instanceof Date ? x.at.toISOString() : x.at })),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      hotIps: hot.map((h) => ({ ip: h.ip, fails: h.n, accounts: h.accounts })),
    });
  }));

  // ================================================================ ค่าตั้งระบบ
  r.get("/settings", wrap(async (req, res) => {
    const meta = await db.q(`select key, updated_by, updated_at from settings`);
    res.json({
      settings: await getSettings(),
      defaults: settingDefaults(),
      allModels: AI_MODELS,
      meta: Object.fromEntries(meta.map((m) => [m.key, { by: m.updated_by, at: m.updated_at instanceof Date ? m.updated_at.toISOString() : m.updated_at }])),
    });
  }));

  r.put("/settings", actLimit, wrap(async (req, res) => {
    const { clean: patch, error, key } = validatePatch(req.body?.settings ?? req.body);
    if (error) return res.status(400).json({ error, key });
    const changed = await db.tx(async (t) => {
      const ch = await setSettings(t, patch, req.user.email);
      await R.audit(t, req.user.email, "settings.update", null, { changed: ch }, auditId());
      return ch;
    });
    res.json({ ok: true, settings: await getSettings(), changed: Object.keys(changed) });
  }));

  // ================================================================ สถานะระบบ
  r.get("/system", wrap(async (req, res) => {
    const t0 = Date.now();
    await db.q(`select 1`);
    const dbLatency = Date.now() - t0;
    const applied = await db.q(`select id, applied_at from schema_migrations order by id`);
    const counts = await db.one(
      `select (select count(*) from users)::int as users, (select count(*) from events)::int as events,
              (select count(*) from ledger)::int as ledger, (select count(*) from audit)::int as audit,
              (select count(*) from orders)::int as orders, (select count(*) from products)::int as products,
              (select count(*) from refresh_tokens where expires > $1)::int as sessions,
              (select count(*) from uploads)::int as uploads, (select coalesce(sum(bytes), 0) from uploads)::bigint as upload_bytes`,
      [Date.now()]
    );
    const cfg = checkConfig();
    const mem = process.memoryUsage();
    res.json({
      env: isProd() ? "production" : "development",
      node: process.version,
      uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      memoryMb: { rss: Math.round(mem.rss / 1048576), heapUsed: Math.round(mem.heapUsed / 1048576) },
      db: { kind: dbKind(), latencyMs: dbLatency, migrations: applied.map((m) => m.id), pendingMigrations: MIGRATIONS.map((m) => m.id).filter((id) => !applied.some((a) => a.id === id)) },
      mail: mailMode(),
      payments: paymentConfig(),
      ai: { hasApiKey: !!process.env.ANTHROPIC_API_KEY },
      counts: { ...counts, upload_bytes: Number(counts.upload_bytes) },
      jobs,
      config: { warnings: cfg.warnings, errors: cfg.errors },
      time: Date.now(),
    });
  }));

  return r;
}
