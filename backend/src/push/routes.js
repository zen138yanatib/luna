// =====================================================================
// push/routes.js — API แจ้งเตือน Web Push · mount ที่ /api/push (ทุก route ต้องล็อกอิน + จำกัดความถี่)
// ---------------------------------------------------------------------
//  POST /api/push/subscribe    { subscription: { endpoint, keys: { p256dh, auth } }, lang, tz, prefs? }
//  POST /api/push/status       { endpoint }           → { subscribed, prefs }
//  PUT  /api/push/prefs        { endpoint, prefs, lang?, tz? }
//  POST /api/push/unsubscribe  { endpoint }
//  POST /api/push/test         { endpoint }           → ส่งแจ้งเตือนทดสอบไปอุปกรณ์นี้
//  ยังไม่ตั้ง VAPID → ทุก route ตอบ 503 push_disabled
//  prefs: { daily, dailyTime "HH:MM", holy, holyEve, orders }
// =====================================================================

import { Router } from "express";
import { auth } from "../routes/auth.js";
import { rateLimit } from "../market/ratelimit.js";
import { cleanPrefs, cleanSubscription, findSubscription, prefsOf, pushEnabled, removeSubscription, sendTo, updatePrefs, upsertSubscription } from "./service.js";

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const MIN = 60 * 1000;

export function createPushRouter() {
  const r = Router();
  const limit = rateLimit({ name: "push", windowMs: MIN, max: 30 });
  const testLimit = rateLimit({ name: "push-test", windowMs: 10 * MIN, max: 5 });

  r.use((req, res, next) => (pushEnabled() ? next() : res.status(503).json({ error: "push_disabled" })));
  r.use(auth, limit);

  // endpoint ที่ส่งมาแบบเดี่ยว ๆ — ตรวจแค่ชนิด/ความยาว (ค้นได้เฉพาะของบัญชีตัวเองอยู่แล้ว)
  const endpointOf = (req) => {
    const e = req.body?.endpoint;
    return typeof e === "string" && e.startsWith("https://") && e.length <= 1500 ? e : null;
  };

  r.post("/subscribe", wrap(async (req, res) => {
    const sub = cleanSubscription(req.body?.subscription);
    if (sub.error) return res.status(400).json({ error: sub.error });
    const prefs = cleanPrefs(req.body?.prefs);
    if (prefs.error) return res.status(400).json({ error: prefs.error });
    const out = await upsertSubscription(req.user.email, sub, { lang: req.body?.lang, tz: req.body?.tz, prefs: prefs.patch });
    res.json({ ok: true, prefs: out });
  }));

  r.post("/status", wrap(async (req, res) => {
    const endpoint = endpointOf(req);
    if (!endpoint) return res.status(400).json({ error: "bad_endpoint" });
    const row = await findSubscription(req.user.email, endpoint);
    res.json({ subscribed: !!row, prefs: row ? prefsOf(row) : null });
  }));

  r.put("/prefs", wrap(async (req, res) => {
    const endpoint = endpointOf(req);
    if (!endpoint) return res.status(400).json({ error: "bad_endpoint" });
    const prefs = cleanPrefs(req.body?.prefs);
    if (prefs.error) return res.status(400).json({ error: prefs.error });
    const out = await updatePrefs(req.user.email, endpoint, prefs.patch, { lang: req.body?.lang, tz: req.body?.tz });
    if (!out) return res.status(404).json({ error: "not_subscribed" });
    res.json({ ok: true, prefs: out });
  }));

  r.post("/unsubscribe", wrap(async (req, res) => {
    const endpoint = endpointOf(req);
    if (!endpoint) return res.status(400).json({ error: "bad_endpoint" });
    await removeSubscription(req.user.email, endpoint);
    res.json({ ok: true });
  }));

  r.post("/test", testLimit, wrap(async (req, res) => {
    const endpoint = endpointOf(req);
    if (!endpoint) return res.status(400).json({ error: "bad_endpoint" });
    const row = await findSubscription(req.user.email, endpoint);
    if (!row) return res.status(404).json({ error: "not_subscribed" });
    const result = await sendTo(row, "test");
    if (result === "ok") return res.json({ ok: true });
    if (result === "gone") return res.status(410).json({ error: "subscription_expired" });
    res.status(502).json({ error: "push_failed" });
  }));

  return r;
}
