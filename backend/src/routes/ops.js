// =====================================================================
// routes/ops.js — รายงาน error จากหน้าเว็บ + มุมมองของแอดมิน
// ---------------------------------------------------------------------
//  สาธารณะ  POST /api/client-errors            { message, stack, route, lang, version, kind } → 204
//           • ไม่ต้องล็อกอิน (หน้าพังได้ทั้งตอนล็อกอินและไม่ล็อกอิน) · ไม่เก็บว่าเป็นของใคร
//           • body ไม่เกิน 8 KB · จำกัด 10 ครั้ง/นาที ต่อ IP และ 300 ครั้ง/นาที รวมทุก IP
//           • รับ Content-Type: application/json หรือ text/plain (navigator.sendBeacon ส่งแบบนี้ ไม่ต้อง preflight)
//  แอดมิน   GET  /api/admin/ops/errors ?source=client|server&limit
//           POST /api/admin/ops/errors/:fingerprint/resolve   ลบออกจากรายการ (บันทึก audit)
// =====================================================================

import { randomBytes } from "node:crypto";
import express, { Router } from "express";
import * as db from "../pg/db.js";
import * as R from "../pg/repo.js";
import { rateLimit, storeKind } from "../market/ratelimit.js";
import { cleanClientReport, listErrors, parseDsn, recordError, resolveError } from "../ops/errors.js";
import { recipients } from "../ops/alerts.js";
import { logFormat } from "../ops/log.js";

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
export const CLIENT_ERROR_MAX_BYTES = 8 * 1024;

// ต้อง mount ก่อน express.json() ตัวหลัก (1 MB) — ไม่งั้นตัวหลักอ่าน body ไปก่อนแล้ว
export const clientErrorBody = express.json({ limit: CLIENT_ERROR_MAX_BYTES, type: ["application/json", "text/plain"] });

export function createClientErrorRouter() {
  const r = Router();
  const perIp = rateLimit({ name: "client-errors", windowMs: 60 * 1000, max: 10, key: (req) => req.ip });
  const overall = rateLimit({ name: "client-errors-all", windowMs: 60 * 1000, max: 300, key: () => "all" });
  r.post("/", perIp, overall, wrap(async (req, res) => {
    const e = cleanClientReport(req.body);
    if (!e) return res.status(400).json({ error: "bad_report" });
    await recordError(e);
    res.status(204).end();
  }));
  return r;
}

export function createOpsAdminRouter() {
  const r = Router();
  r.get("/errors", wrap(async (req, res) => {
    const out = await listErrors({ source: req.query.source, limit: req.query.limit });
    res.json({
      ...out,
      info: {
        rateLimitStore: storeKind(),
        logFormat: logFormat(),
        sentry: !!parseDsn(),
        alertRecipients: (await recipients()).length,
      },
    });
  }));
  r.post("/errors/:fp/resolve", wrap(async (req, res) => {
    const ok = await resolveError(req.params.fp);
    if (!ok) return res.status(404).json({ error: "not_found" });
    await R.audit(db, req.user.email, "ops.error_resolve", req.params.fp, {}, "aud_" + randomBytes(8).toString("hex"));
    res.json({ ok: true });
  }));
  return r;
}
