// =====================================================================
// routes/payments.js — เติมเงิน (Lab 12) · mount ที่ /api/payments
// ---------------------------------------------------------------------
//  GET  /config                 วิธีจ่ายที่เปิดอยู่ + แพ็กเกจ
//  POST /                       สร้างคำสั่งเติมเงิน { packageId, method, cardToken? } · สมาชิก Selene Plus { planId, method, cardToken? }
//  GET  /                       ประวัติของฉัน
//  GET  /:id                    สถานะ (ถาม gateway ใหม่ถ้ายังรอจ่าย)
//  POST /webhook/omise          gateway แจ้งผล (ไม่ต้องล็อกอิน — เราไปเช็คสถานะจริงเอง)
//  POST /:id/simulate           โหมดจำลองเท่านั้น { outcome: paid|failed|expired }
// =====================================================================

import { Router } from "express";
import { auth } from "./auth.js";
import { publicPackages, publicPlans, CURRENCY } from "../billing.js";
import { paymentConfig, PaymentError } from "../payments/providers.js";
import * as PAY from "../payments/service.js";
import { rateLimit } from "../market/ratelimit.js";

const createLimit = rateLimit({ name: "payment", windowMs: 60 * 1000, max: 10 });
const pollLimit = rateLimit({ name: "payment-poll", windowMs: 60 * 1000, max: 120 });
// webhook ไม่ต้องล็อกอิน แต่ทุกครั้งทำให้เราไปถาม gateway → จำกัดต่อ IP กันใช้เราเป็นตัวยิง API ของ gateway
const webhookLimit = rateLimit({ name: "payment-webhook", windowMs: 60 * 1000, max: 120, key: (req) => req.ip });

const h = (fn) => async (req, res) => {
  try {
    const out = await fn(req, res);
    if (out !== undefined && !res.headersSent) res.json(out);
  } catch (err) {
    if (err instanceof PaymentError) return res.status(err.status).json({ error: err.code });
    console.error("[payments]", req.method, req.originalUrl, err);
    res.status(500).json({ error: "server_error" });
  }
};

export function createPaymentsRouter() {
  const r = Router();

  r.get("/config", (req, res) => res.json({ ...paymentConfig(), packages: publicPackages(), plans: publicPlans(), currency: CURRENCY }));

  r.post("/", auth, createLimit, h(async (req, res) => {
    const body = req.body || {};
    const pay = body.planId !== undefined ? await PAY.createMembershipPayment(req.user, body) : await PAY.createTopup(req.user, body);
    res.status(201);
    return { payment: PAY.publicPayment(pay) };
  }));

  r.get("/", auth, h(async (req) => ({ payments: await PAY.listPayments(req.user) })));
  r.get("/:id", auth, pollLimit, h(async (req) => ({ payment: PAY.publicPayment(await PAY.getPayment(req.user, req.params.id)) })));

  // ตอบ 200 เสมอ (ไม่บอกผู้ส่งว่าเจออะไรในระบบเรา) — ผิดพลาดจริงเขียน log ไว้
  r.post("/webhook/omise", webhookLimit, async (req, res) => {
    try {
      await PAY.handleWebhook(req.body);
    } catch (err) {
      console.error("[payments webhook]", err.message);
    }
    res.json({ ok: true });
  });

  r.post("/:id/simulate", auth, h(async (req) => {
    const outcome = ["paid", "failed", "expired"].includes(req.body?.outcome) ? req.body.outcome : "paid";
    return { payment: PAY.publicPayment(await PAY.simulate(req.user, req.params.id, outcome)) };
  }));

  return r;
}
