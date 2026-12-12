// =====================================================================
// routes/adminOps.js — คอนโซลแอดมิน ชุดงานปฏิบัติการ · mount ที่ /api/admin (server.js ใส่ auth + requireAdmin ให้)
// ---------------------------------------------------------------------
//  ออเดอร์      GET  /orders/:id                         รายละเอียดครบ (สินค้า ผู้ซื้อ ร้าน ไทม์ไลน์ เงิน ค่าส่ง คืนสินค้า ledger บันทึก)
//              POST /orders/:id/cancel   { reason, refund?, requestId }   ยกเลิก + คืนเงินเต็ม/บางส่วน
//              POST /orders/:id/release  { reason, requestId }            ปล่อยเงินให้ร้าน (บังคับจบ)
//              POST /orders/:id/notes    { text, requestId }              บันทึกภายใน
//              POST /returns/:id/(approve|reject) { reason, requestId }   ตัดสินคำขอคืน
//  การเงิน      GET  /finance?month=YYYY-MM · /finance.csv?month&lang     รายงานรายเดือน + แนวโน้ม 12 เดือน
//  สถิติ        GET  /analytics?days=7|30|90                              สถิติการใช้งานแบบรวมยอด (ไม่ระบุตัวตน)
//
// ทุกการกระทำ: ต้องมีเหตุผล · ห้ามทำกับร้าน/ออเดอร์ของตัวเอง · audit · จำกัดความถี่ · แจ้งอีเมลผู้ซื้อ/ร้านหลัง commit
// =====================================================================

import { randomBytes } from "node:crypto";
import { Router } from "express";
import * as db from "../pg/db.js";
import * as R from "../pg/repo.js";
import { MarketError } from "../market/service.js";
import { adminAddNote, adminCancelOrder, adminOrderDetail, adminReleaseOrder } from "../market/adminOrders.js";
import { adminDecideReturn } from "../market/returns.js";
import * as NOTIFY from "../mail/notify.js";
import { financeCsv, monthlyReport } from "../finance.js";
import { analyticsReport } from "../analytics.js";
import { rateLimit } from "../market/ratelimit.js";

const auditId = () => "aud_" + randomBytes(8).toString("hex");
const actLimit = rateLimit({ name: "admin-ops", windowMs: 60 * 1000, max: 60 });
const exportLimit = rateLimit({ name: "admin-export", windowMs: 60 * 1000, max: 10 });

// MarketError → JSON ตามสถานะ · อย่างอื่นส่งต่อให้ตัวดัก error กลาง
const h = (fn) => async (req, res, next) => {
  try {
    const out = await fn(req, res);
    if (out !== undefined && !res.headersSent) res.json(out);
  } catch (err) {
    if (err instanceof MarketError) return res.status(err.status).json({ error: err.code, ...(err.extra || {}) });
    next(err);
  }
};

export function createAdminOpsRouter() {
  const r = Router();

  // ================================================================ ออเดอร์
  r.get("/orders/:id", h((req) => adminOrderDetail(req.params.id)));

  r.post("/orders/:id/cancel", actLimit, h(async (req) => {
    const b = req.body || {};
    const out = await adminCancelOrder(req.user, req.params.id, { reason: b.reason, refund: b.refund, requestId: b.requestId });
    if (!out.replay) NOTIFY.adminOrderUpdate(out.order, "cancel", { amount: out.refund, rest: out.order.sellerNet });
    return { ok: true, replay: out.replay, detail: await adminOrderDetail(req.params.id) };
  }));

  r.post("/orders/:id/release", actLimit, h(async (req) => {
    const b = req.body || {};
    const out = await adminReleaseOrder(req.user, req.params.id, { reason: b.reason, requestId: b.requestId });
    if (!out.replay) NOTIFY.adminOrderUpdate(out.order, "release", { amount: out.order.sellerNet });
    return { ok: true, replay: out.replay, detail: await adminOrderDetail(req.params.id) };
  }));

  r.post("/orders/:id/notes", actLimit, h(async (req) => {
    const out = await adminAddNote(req.user, req.params.id, { text: req.body?.text, requestId: req.body?.requestId });
    return { ok: true, replay: out.replay, detail: await adminOrderDetail(req.params.id) };
  }));

  r.post("/returns/:id/:action", actLimit, h(async (req) => {
    const out = await adminDecideReturn(req.user, req.params.id, req.params.action, { reason: req.body?.reason, requestId: req.body?.requestId });
    if (!out.replay) NOTIFY.returnDecided(out.return, req.params.action);
    return { ok: true, replay: out.replay, detail: await adminOrderDetail(out.return.orderId) };
  }));

  // ================================================================ รายงานการเงินรายเดือน
  r.get("/finance", h((req) => monthlyReport(req.query.month)));

  r.get("/finance.csv", exportLimit, h(async (req, res) => {
    const rep = await monthlyReport(req.query.month);
    const lang = ["th", "en", "zh", "ja"].includes(req.query.lang) ? req.query.lang : "th";
    await R.audit(db, req.user.email, "export.finance", null, { month: rep.month }, auditId());
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="selene-finance-${rep.month}.csv"`);
    res.send(financeCsv(rep, lang));
  }));

  // ================================================================ สถิติการใช้งาน
  r.get("/analytics", h((req) => analyticsReport(req.query.days)));

  return r;
}
