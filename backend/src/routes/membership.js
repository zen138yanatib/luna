// =====================================================================
// routes/membership.js — สมาชิก Selene Plus + ชวนเพื่อน
// ---------------------------------------------------------------------
// ผู้ใช้ (mount ที่ /api):
//   GET  /membership              สถานะของฉัน + แผน + สิทธิประโยชน์ (ซื้อ/ต่ออายุ → POST /api/payments { planId, method })
//   GET  /referral                รหัส/ลิงก์ชวนเพื่อน + ความคืบหน้า (อีเมลเพื่อนถูกปิดบัง)
//   POST /referral/claim          { code } ผูกรหัสภายหลัง (บัญชีที่สมัครทางอื่น เช่น OAuth) ภายใน REFERRAL.attachDays วัน
// แอดมิน (mount ที่ /api/admin · server.js ใส่ auth + requireAdmin):
//   GET  /memberships ?q&status&page          · GET /memberships/:email (ประวัติ)
//   POST /memberships/:email/grant { planId, reason } · POST /memberships/:email/revoke { reason }
//   GET  /referrals ?q&status&page            · POST /referrals/:id/revoke { reason }
// =====================================================================

import { Router } from "express";
import { auth } from "./auth.js";
import * as db from "../pg/db.js";
import * as MEM from "../membership.js";
import * as REF from "../referral.js";
import { publicPlans, publicBenefits } from "../billing.js";
import { getSettings } from "../settings.js";
import { rateLimit } from "../market/ratelimit.js";

const claimLimit = rateLimit({ name: "referral-claim", windowMs: 15 * 60 * 1000, max: 10 });
const actLimit = rateLimit({ name: "admin-member-act", windowMs: 60 * 1000, max: 30 });
const intParam = (v, def, min, max) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};
const str = (v, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");
const normEmail = (v) => str(v, 320).trim().toLowerCase();

const h = (fn) => async (req, res, next) => {
  try {
    const out = await fn(req, res);
    if (out !== undefined && !res.headersSent) res.json(out);
  } catch (err) {
    if (err instanceof MEM.MembershipError || err instanceof REF.ReferralError) return res.status(err.status).json({ error: err.code });
    next(err);
  }
};

export function createMembershipRouter() {
  const r = Router();

  r.get("/membership", auth, h(async (req) => {
    const s = await getSettings();
    return {
      membership: MEM.publicMembership(await MEM.getMembership(db, req.user.email)),
      plans: publicPlans(),
      benefits: publicBenefits(),
      open: s.billingEnabled && s.membershipEnabled,
    };
  }));

  r.get("/referral", auth, h(async (req) => ({ enabled: (await getSettings()).referralEnabled, ...(await REF.myReferral(req.user.email)) })));

  r.post("/referral/claim", auth, claimLimit, h(async (req) => {
    const row = await REF.attachReferral(req.user.email, req.body?.code, { ip: req.ip, late: true });
    REF.rewardSoon(req.user.email);
    return { ok: true, status: row.status === "pending" ? "pending" : "ineligible" };
  }));

  return r;
}

export function createAdminMembershipRouter() {
  const r = Router();

  r.get("/memberships", h((req) =>
    MEM.adminList({ q: str(req.query.q, 100), status: ["active", "expired", "all"].includes(req.query.status) ? req.query.status : "active", page: intParam(req.query.page, 1, 1, 10_000) })
  ));
  r.get("/memberships/:email", h((req) => MEM.adminDetail(normEmail(req.params.email))));
  r.post("/memberships/:email/grant", actLimit, h(async (req) => {
    const out = await MEM.adminGrant(req.user.email, normEmail(req.params.email), str(req.body?.planId, 40), str(req.body?.reason));
    return { ok: true, membership: MEM.publicMembership(out.membership), granted: out.granted };
  }));
  r.post("/memberships/:email/revoke", actLimit, h(async (req) => {
    const m = await MEM.adminRevoke(req.user.email, normEmail(req.params.email), str(req.body?.reason));
    return { ok: true, membership: MEM.publicMembership(m) };
  }));

  r.get("/referrals", h((req) => REF.adminList({ q: str(req.query.q, 100), status: str(req.query.status, 20), page: intParam(req.query.page, 1, 1, 10_000) })));
  r.post("/referrals/:id/revoke", actLimit, h(async (req) => ({ ok: true, ...(await REF.adminRevoke(req.user.email, req.params.id, str(req.body?.reason))) })));

  return r;
}
