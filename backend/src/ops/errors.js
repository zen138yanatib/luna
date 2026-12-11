// =====================================================================
// ops/errors.js — เก็บ error ของหน้าเว็บ (client) และ backend 5xx (server) ไว้ให้แอดมินดู
// ---------------------------------------------------------------------
// • ตาราง ops_errors (migration 012_ops) — error เดียวกันรวมเป็นแถวเดียวด้วย fingerprint + นับจำนวนครั้ง
// • ข้อความ/stack ผ่าน scrubText() ทุกครั้ง (อีเมล token key ถูกปิดบัง) และตัดความยาว
// • เก็บไม่เกิน MAX_ROWS แถวต่อแหล่ง (client / server) / ไม่เกิน 30 วัน — เก็บกวาดเองเป็นครั้งคราว
// • ตั้ง SENTRY_DSN → ส่งต่อไป Sentry ด้วย HTTP POST ธรรมดา (envelope API — ไม่ต้องลง SDK)
//   error เดียวกันส่งซ้ำไม่เกิน 1 ครั้ง / 10 นาที (กันโควตา Sentry หมด)
// =====================================================================

import { createHash, randomUUID } from "node:crypto";
import * as db from "../pg/db.js";
import { log, normPath, scrubText } from "./log.js";
import { alert } from "./alerts.js";

export const LIMITS = { message: 300, stack: 2000, stackLines: 15, route: 200, version: 40 };
const MAX_ROWS = 1000;
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const LANGS = ["th", "en", "zh", "ja"];

const clip = (s, n) => (typeof s === "string" ? s.slice(0, n) : "");
const oneLine = (s) => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ");

export function cleanStack(stack) {
  if (typeof stack !== "string") return "";
  return scrubText(
    stack
      .split("\n")
      .slice(0, LIMITS.stackLines)
      .map((l) => oneLine(l).replace(/\?[^\s):]*/g, "").slice(0, 300)) // ตัด query string ใน URL ของไฟล์
      .join("\n")
  ).slice(0, LIMITS.stack);
}

// รายงานจากหน้าเว็บ → รูปที่เก็บได้ (หรือ null ถ้าไม่มีข้อความ) — ไม่รับฟิลด์อื่นนอกจากนี้
export function cleanClientReport(b) {
  if (!b || typeof b !== "object") return null;
  const message = scrubText(clip(b.message, LIMITS.message * 2).replace(/\s+/g, " ")).trim().slice(0, LIMITS.message);
  if (!message) return null;
  const route = normPath(clip(b.route, LIMITS.route)) || "/";
  return {
    source: "client",
    message,
    stack: cleanStack(clip(b.stack, LIMITS.stack * 3)),
    route: route.startsWith("/") ? route : "/",
    lang: LANGS.includes(b.lang) ? b.lang : null,
    version: clip(b.version, LIMITS.version).replace(/[^\w.+-]/g, "") || null,
    kind: ["page", "global", "section"].includes(b.kind) ? b.kind : null,
  };
}

// fingerprint = แหล่ง + ข้อความ (แทนตัวเลขด้วย #) + บรรทัดแรกของ stack ที่ชี้ไฟล์ (ไม่เอาเลขบรรทัด/คอลัมน์)
export function fingerprint({ source, message, stack, route }) {
  const norm = String(message || "").replace(/\d+/g, "#").slice(0, 200);
  const frame = String(stack || "")
    .split("\n")
    .find((l) => /(at |@)/.test(l));
  const where = frame ? frame.replace(/:\d+(:\d+)?/g, "").trim().slice(0, 200) : source === "server" ? route || "" : "";
  return createHash("sha256").update(`${source}|${norm}|${where}`).digest("hex").slice(0, 16);
}

// บันทึก (upsert) — คืน { fingerprint, count, isNew }
export async function recordError(e, now = Date.now()) {
  const fp = fingerprint(e);
  const row = await db.one(
    `insert into ops_errors (fingerprint, source, message, stack, route, lang, version, kind, status, request_id, count, first_at, last_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,1,$11,$11)
     on conflict (fingerprint) do update set
       count = ops_errors.count + 1, last_at = excluded.last_at,
       route = excluded.route, lang = excluded.lang, version = coalesce(excluded.version, ops_errors.version),
       request_id = coalesce(excluded.request_id, ops_errors.request_id), status = coalesce(excluded.status, ops_errors.status)
     returning count`,
    [fp, e.source, e.message, e.stack || null, e.route || null, e.lang || null, e.version || null, e.kind || null, e.status || null, e.requestId || null, now]
  );
  if (Math.random() < 0.02) prune(now).catch(() => {});
  const count = Number(row.count);
  forwardToSentry({ ...e, fingerprint: fp, count }, now);
  return { fingerprint: fp, count, isNew: count === 1 };
}

// โควตาแยกต่อแหล่ง — รายงานจากเบราว์เซอร์ (ใครก็ส่งได้) ท่วมเท่าไรก็ไม่ไล่ error ฝั่งเซิร์ฟเวอร์ทิ้ง
export async function prune(now = Date.now()) {
  await db.q(`delete from ops_errors where last_at < $1`, [now - KEEP_MS]);
  for (const source of ["client", "server"]) {
    await db.q(
      `delete from ops_errors where fingerprint in (select fingerprint from ops_errors where source = $2 order by last_at desc offset $1)`,
      [MAX_ROWS, source]
    );
  }
}

export async function listErrors({ source, limit = 50 } = {}) {
  const n = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
  const rows = ["client", "server"].includes(source)
    ? await db.q(`select * from ops_errors where source = $1 order by last_at desc limit $2`, [source, n])
    : await db.q(`select * from ops_errors order by last_at desc limit $1`, [n]);
  const totals = await db.q(`select source, count(*)::int as kinds, coalesce(sum(count), 0)::int as events from ops_errors where last_at > $1 group by source`, [Date.now() - 24 * 60 * 60 * 1000]);
  return {
    items: rows.map((r) => ({
      fingerprint: r.fingerprint,
      source: r.source,
      message: r.message,
      stack: r.stack,
      route: r.route,
      lang: r.lang,
      version: r.version,
      kind: r.kind,
      status: r.status,
      requestId: r.request_id,
      count: Number(r.count),
      firstAt: Number(r.first_at),
      lastAt: Number(r.last_at),
    })),
    last24h: Object.fromEntries(totals.map((t) => [t.source, { kinds: t.kinds, events: t.events }])),
  };
}

export async function resolveError(fp) {
  const rows = await db.q(`delete from ops_errors where fingerprint = $1 returning fingerprint`, [String(fp || "").slice(0, 32)]);
  return rows.length > 0;
}

// ---------------------------------------------------------------- backend 5xx
// เรียกจากตัวดัก error สุดท้าย (มี err) และจาก access log (5xx ที่ route ตอบเองโดยไม่ throw)
// 503 = ตั้งใจปิด (ปิดปรับปรุง/ปิดฟีเจอร์) ไม่นับเป็น error
const spike = { times: [] };
export function noteServerError(req, res, err) {
  if (res.locals?.opsRecorded) return;
  const status = res.statusCode >= 500 ? res.statusCode : 500;
  if (status === 503) return;
  if (res.locals) res.locals.opsRecorded = true;
  const route = `${req.method} ${normPath(req.originalUrl || req.url)}`;
  const e = {
    source: "server",
    message: scrubText(err ? `${err.name || "Error"}: ${err.message || err}` : `HTTP ${status}`).slice(0, LIMITS.message),
    stack: err?.stack ? cleanStack(err.stack) : "",
    route: route.slice(0, LIMITS.route),
    status,
    requestId: req.id || null,
  };
  recordError(e).catch((x) => log.error("ops: record server error failed", { err: x.message }));
  checkSpike();
}

// 5xx เกินเกณฑ์ใน 5 นาที (นับต่อโปรเซส) → แจ้งแอดมิน
export function checkSpike(now = Date.now()) {
  const threshold = parseInt(process.env.ALERT_5XX_THRESHOLD || "20", 10);
  if (!(threshold > 0)) return false;
  const windowMs = 5 * 60 * 1000;
  spike.times.push(now);
  while (spike.times.length && spike.times[0] <= now - windowMs) spike.times.shift();
  if (spike.times.length >= threshold) {
    const count = spike.times.length;
    spike.times = [];
    alert("error_spike", { count, minutes: 5 }).catch(() => {});
    return true;
  }
  return false;
}
export const _resetSpike = () => (spike.times = []);

// ---------------------------------------------------------------- Sentry (ไม่ใช้ SDK)
// DSN: https://<public_key>@<host>/<project_id> → POST https://<host>/api/<project_id>/envelope/
export function parseDsn(dsn = process.env.SENTRY_DSN) {
  if (!dsn) return null;
  try {
    const u = new URL(dsn);
    const parts = u.pathname.split("/").filter(Boolean);
    const projectId = parts.pop();
    if (!u.username || !projectId) return null;
    const prefix = parts.length ? "/" + parts.join("/") : "";
    return { key: u.username, projectId, url: `${u.protocol}//${u.host}${prefix}/api/${projectId}/envelope/`, dsn };
  } catch {
    return null;
  }
}

export function buildEnvelope(e, d, now = Date.now()) {
  const eventId = randomUUID().replace(/-/g, "");
  const sentAt = new Date(now).toISOString();
  const [type, ...rest] = String(e.message || "Error").split(": ");
  const event = {
    event_id: eventId,
    timestamp: now / 1000,
    platform: e.source === "client" ? "javascript" : "node",
    level: "error",
    logger: `selene.${e.source}`,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || "development",
    release: e.version || process.env.APP_VERSION || undefined,
    server_name: "selene-backend",
    fingerprint: [e.fingerprint],
    message: { formatted: e.message },
    exception: { values: [{ type: rest.length ? type.slice(0, 80) : "Error", value: rest.length ? rest.join(": ") : e.message }] },
    tags: { source: e.source, route: e.route || "", lang: e.lang || "", status: e.status ? String(e.status) : "", request_id: e.requestId || "" },
    extra: { stack: e.stack || "", count: e.count },
  };
  return {
    eventId,
    body: `${JSON.stringify({ event_id: eventId, sent_at: sentAt, dsn: d.dsn })}\n${JSON.stringify({ type: "event" })}\n${JSON.stringify(event)}\n`,
  };
}

const lastSent = new Map(); // fingerprint → เวลา ส่งล่าสุด
const SENTRY_EVERY_MS = 10 * 60 * 1000;
// งบส่งรายงานจากเบราว์เซอร์ไป Sentry: ไม่เกิน CLIENT_SENTRY_PER_HOUR เหตุการณ์/ชม. (ทั้งระบบ)
// กันคนยิงข้อความสุ่มไม่ซ้ำผ่าน /api/client-errors จนโควตา Sentry หมด — error ฝั่งเซิร์ฟเวอร์ไม่ถูกจำกัด
const CLIENT_SENTRY_PER_HOUR = Math.max(1, parseInt(process.env.SENTRY_CLIENT_PER_HOUR || "60", 10) || 60);
let clientBudget = { hour: 0, used: 0 };
export function forwardToSentry(e, now = Date.now()) {
  const d = parseDsn();
  if (!d) return null;
  if (now - (lastSent.get(e.fingerprint) || 0) < SENTRY_EVERY_MS) return null;
  if (e.source === "client") {
    const hour = Math.floor(now / 3600000);
    if (clientBudget.hour !== hour) clientBudget = { hour, used: 0 };
    if (clientBudget.used >= CLIENT_SENTRY_PER_HOUR) return null;
    clientBudget.used++;
  }
  lastSent.set(e.fingerprint, now);
  if (lastSent.size > 5000) lastSent.clear();
  const { body, eventId } = buildEnvelope(e, d, now);
  const p = fetch(d.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-sentry-envelope",
      "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${d.key}, sentry_client=selene-ops/1.0`,
    },
    body,
    signal: AbortSignal.timeout(5000),
  })
    .then((r) => {
      if (!r.ok) log.warn("ops: sentry rejected event", { status: r.status });
      return r.ok;
    })
    .catch((x) => {
      log.warn("ops: sentry unreachable", { err: x.message });
      return false;
    });
  return { eventId, done: p };
}
export const _resetSentry = () => lastSent.clear();
