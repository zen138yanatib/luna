// =====================================================================
// push/service.js — Web Push (มาตรฐาน VAPID + aes128gcm ผ่านไลบรารี web-push)
// ---------------------------------------------------------------------
//  ค่าใน .env: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:… หรือ https://…)
//    สร้างคีย์: npx web-push generate-vapid-keys   · ไม่ตั้งครบ = ปิดฟีเจอร์ (หน้าเว็บซ่อนเมนู)
//  เก็บเฉพาะที่จำเป็นต่อการส่ง: endpoint + คีย์เข้ารหัสของเบราว์เซอร์ + อีเมลเจ้าของ + ภาษา/เขตเวลา/ค่าที่เลือก
//  endpoint ต้องเป็น https ของบริการ push ที่รู้จัก (กันใช้เซิร์ฟเวอร์เรายิงไปที่อื่น — SSRF)
//  บริการ push ตอบ 404/410 = การสมัครหมดอายุ → ลบทิ้งทันที
// =====================================================================

import webpush from "web-push";
import * as db from "../pg/db.js";
import { message } from "./texts.js";
import { dayInfo, holidaysOn } from "./thaiCalendar.js";

export const MAX_ENDPOINT = 1500;
export const MAX_SUBS_PER_USER = 10;
const LANGS = ["th", "en", "zh", "ja"];
const TIME_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const B64URL_RE = /^[A-Za-z0-9_-]+={0,2}$/;

// บริการ push ของเบราว์เซอร์หลัก (Chrome/Edge-Chromium = FCM · Firefox = Mozilla · Edge/Windows = WNS · Safari = Apple)
// ขึ้นต้นด้วย "." = รวมโดเมนย่อย · เปลี่ยนได้ด้วย PUSH_ENDPOINT_HOSTS (คั่นด้วยจุลภาค)
const DEFAULT_HOSTS = ["fcm.googleapis.com", "updates.push.services.mozilla.com", ".push.services.mozilla.com", ".notify.windows.com", "web.push.apple.com", ".push.apple.com"];
const allowedHosts = () =>
  (process.env.PUSH_ENDPOINT_HOSTS || "").trim()
    ? process.env.PUSH_ENDPOINT_HOSTS.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)
    : DEFAULT_HOSTS;

// ---------- ค่าตั้ง VAPID ----------
export function pushConfig() {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || "").trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
  const subject = (process.env.VAPID_SUBJECT || "").trim();
  const ok = B64URL_RE.test(publicKey) && publicKey.length >= 80 && publicKey.length <= 100 && B64URL_RE.test(privateKey) && privateKey.length >= 40 && privateKey.length <= 50 && /^(mailto:\S+@\S+|https:\/\/\S+)$/.test(subject);
  return ok ? { enabled: true, publicKey, privateKey, subject } : { enabled: false };
}
export const pushEnabled = () => pushConfig().enabled;
// ส่วนที่หน้าเว็บเห็นได้ (/api/config) — public key เท่านั้น
export const pushPublicConfig = () => {
  const c = pushConfig();
  return c.enabled ? { publicKey: c.publicKey } : null;
};

// ---------- ตัวส่ง (เทสต์สลับเป็นตัวปลอมได้) ----------
const realSender = (sub, payload, options) => webpush.sendNotification(sub, payload, options);
let sender = realSender;
export function setPushSender(fn) {
  sender = fn || realSender;
}

// ---------- ตรวจข้อมูลจากหน้าเว็บ ----------
function hostAllowed(host) {
  const h = host.toLowerCase();
  if (/^[\d.]+$/.test(h) || h.includes(":") || h === "localhost") return false; // ห้าม IP ตรง ๆ / localhost
  return allowedHosts().some((a) => (a.startsWith(".") ? h.endsWith(a) && h.length > a.length : h === a));
}

// { endpoint, keys: { p256dh, auth } } → ค่าที่สะอาดแล้ว หรือ { error }
export function cleanSubscription(raw) {
  const endpoint = raw?.endpoint;
  if (typeof endpoint !== "string" || !endpoint || endpoint.length > MAX_ENDPOINT) return { error: "bad_endpoint" };
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return { error: "bad_endpoint" };
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port || !hostAllowed(url.hostname)) return { error: "bad_endpoint" };
  const p256dh = raw?.keys?.p256dh;
  const auth = raw?.keys?.auth;
  // p256dh = จุด P-256 แบบไม่บีบอัด 65 ไบต์ (87 ตัวอักษร base64url) · auth = 16 ไบต์ (22 ตัวอักษร)
  if (typeof p256dh !== "string" || !B64URL_RE.test(p256dh) || p256dh.length < 80 || p256dh.length > 100) return { error: "bad_keys" };
  if (typeof auth !== "string" || !B64URL_RE.test(auth) || auth.length < 16 || auth.length > 32) return { error: "bad_keys" };
  return { endpoint, p256dh, auth };
}

export function validTz(tz) {
  if (typeof tz !== "string" || !tz || tz.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(tz)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// ค่าที่ผู้ใช้เลือก — คีย์ที่ไม่รู้จัก/ชนิดผิด ไม่รับ · คืน { patch } หรือ { error }
const PREF_COLS = { daily: "daily", dailyTime: "daily_time", holy: "holy", holyEve: "holy_eve", orders: "orders" };
export function cleanPrefs(raw) {
  if (raw == null) return { patch: {} };
  if (typeof raw !== "object" || Array.isArray(raw)) return { error: "bad_prefs" };
  const patch = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!(k in PREF_COLS)) return { error: "bad_prefs" };
    if (k === "dailyTime") {
      if (typeof v !== "string" || !TIME_RE.test(v)) return { error: "bad_time" };
    } else if (typeof v !== "boolean") return { error: "bad_prefs" };
    patch[k] = v;
  }
  return { patch };
}

const rowOut = (r) =>
  r && {
    daily: r.daily,
    dailyTime: r.daily_time,
    holy: r.holy,
    holyEve: r.holy_eve,
    orders: r.orders,
    lang: r.lang,
    tz: r.tz,
    lastSuccessAt: r.last_success_at == null ? null : Number(r.last_success_at),
  };

// ---------- CRUD ----------
// สมัคร/อัปเดต (endpoint เดิมของบัญชีอื่น = เครื่องนี้เปลี่ยนบัญชี → ย้ายมาเป็นของคนนี้ ค่าเลือกเริ่มใหม่)
export async function upsertSubscription(email, sub, { lang, tz, prefs = {} } = {}, now = Date.now()) {
  const L = LANGS.includes(lang) ? lang : "th";
  const zone = validTz(tz) ? tz : "Asia/Bangkok";
  const p = { daily: true, dailyTime: "08:00", holy: true, holyEve: false, orders: true, ...prefs };
  const row = await db.tx(async (t) => {
    const prev = (await t.q(`select id, email from push_subscriptions where endpoint = $1`, [sub.endpoint]))[0];
    let r;
    if (prev && prev.email === email) {
      const sets = [`p256dh = $2`, `auth = $3`, `lang = $4`, `tz = $5`, `failures = 0`];
      const args = [prev.id, sub.p256dh, sub.auth, L, zone];
      for (const [k, v] of Object.entries(prefs)) {
        args.push(v);
        sets.push(`${PREF_COLS[k]} = $${args.length}`);
      }
      r = (await t.q(`update push_subscriptions set ${sets.join(", ")} where id = $1 returning *`, args))[0];
    } else {
      if (prev) await t.q(`delete from push_subscriptions where id = $1`, [prev.id]);
      r = (
        await t.q(
          `insert into push_subscriptions (endpoint, p256dh, auth, email, lang, tz, daily, daily_time, holy, holy_eve, orders, created_at)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning *`,
          [sub.endpoint, sub.p256dh, sub.auth, email, L, zone, p.daily, p.dailyTime, p.holy, p.holyEve, p.orders, now]
        )
      )[0];
      // เพดานอุปกรณ์ต่อบัญชี — เกินแล้วลบตัวที่เก่าที่สุด
      await t.q(
        `delete from push_subscriptions where email = $1 and id not in (select id from push_subscriptions where email = $1 order by created_at desc, id desc limit ${MAX_SUBS_PER_USER})`,
        [email]
      );
    }
    return r;
  });
  return rowOut(row);
}

export async function findSubscription(email, endpoint) {
  return db.one(`select * from push_subscriptions where email = $1 and endpoint = $2`, [email, endpoint]);
}

export async function updatePrefs(email, endpoint, patch, { lang, tz } = {}) {
  const sets = [];
  const args = [email, endpoint];
  for (const [k, v] of Object.entries(patch)) {
    args.push(v);
    sets.push(`${PREF_COLS[k]} = $${args.length}`);
  }
  if (LANGS.includes(lang)) {
    args.push(lang);
    sets.push(`lang = $${args.length}`);
  }
  if (validTz(tz)) {
    args.push(tz);
    sets.push(`tz = $${args.length}`);
  }
  if (!sets.length) return rowOut(await findSubscription(email, endpoint));
  const r = await db.one(`update push_subscriptions set ${sets.join(", ")} where email = $1 and endpoint = $2 returning *`, args);
  return rowOut(r);
}

export async function removeSubscription(email, endpoint) {
  const rows = await db.q(`delete from push_subscriptions where email = $1 and endpoint = $2 returning id`, [email, endpoint]);
  return rows.length > 0;
}

export const prefsOf = rowOut;

// ---------- ส่ง ----------
const TTL = { daily: 6 * 3600, holy: 6 * 3600, holyEve: 6 * 3600, test: 120, orderNew: 24 * 3600, orderShipped: 24 * 3600 };

// ส่งถึงการสมัครหนึ่งรายการ → "ok" | "gone" (ลบแล้ว) | "retry" (ชั่วคราว) | "failed"
export async function sendTo(row, kind, data = {}, now = Date.now()) {
  const c = pushConfig();
  if (!c.enabled) return "failed";
  const msg = message(kind, row.lang, data);
  const payload = JSON.stringify({ ...msg, kind });
  try {
    await sender({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, payload, {
      vapidDetails: { subject: c.subject, publicKey: c.publicKey, privateKey: c.privateKey },
      TTL: TTL[kind] ?? 3600,
      urgency: kind === "test" ? "high" : "normal",
      timeout: 10_000,
    });
    await db.q(`update push_subscriptions set last_success_at = $2, failures = 0 where id = $1`, [row.id, now]);
    return "ok";
  } catch (err) {
    const st = err?.statusCode;
    if (st === 404 || st === 410) {
      await db.q(`delete from push_subscriptions where id = $1`, [row.id]);
      return "gone";
    }
    // ล้มติดกันหลายครั้ง (เช่น คีย์เสีย 400/403) → เลิกส่ง ลบทิ้ง
    const r = await db.one(`update push_subscriptions set failures = failures + 1 where id = $1 returning failures`, [row.id]);
    if (r && r.failures >= 10) await db.q(`delete from push_subscriptions where id = $1`, [row.id]);
    console.error(`[push] send ${kind} failed`, st || "", err?.message || err);
    return !st || st === 429 || st >= 500 ? "retry" : "failed";
  }
}

// แจ้งเตือนตามเหตุการณ์ (ออเดอร์) ถึงทุกอุปกรณ์ของผู้ใช้ที่เปิดหมวดนั้นไว้ — fire-and-forget
export async function pushToUser(email, kind, data = {}) {
  if (!pushEnabled() || !email) return 0;
  const rows = await db.q(`select * from push_subscriptions where email = $1 and orders`, [email]);
  let n = 0;
  for (const row of rows) if ((await sendTo(row, kind, data)) === "ok") n++;
  return n;
}

// ---------- ตัวตั้งเวลา (scheduler) ----------
// เวลาท้องถิ่นของผู้ใช้ → { y, m, d, minutes, day: "YYYY-MM-DD" }
export function localParts(now, tz) {
  let parts;
  try {
    parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now));
  } catch {
    return localParts(now, "Asia/Bangkok");
  }
  const g = (t) => Number(parts.find((p) => p.type === t)?.value);
  const y = g("year");
  const m = g("month");
  const d = g("day");
  const hh = g("hour") % 24;
  return { y, m, d, minutes: hh * 60 + g("minute"), day: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` };
}

const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const EVE_TIME = "19:00"; // เตือนคืนก่อนวันพระ
export const SEND_WINDOW_MIN = 180; // เลยเวลามานานกว่านี้ (เช่น เซิร์ฟเวอร์ล่มทั้งเช้า) = ข้ามวันนั้น ไม่ส่งตอนดึก

// งานที่ถึงเวลาของการสมัครหนึ่งรายการ ณ เวลา now → [{ kind, data }] (ยังไม่ได้ตรวจว่าส่งไปแล้วหรือยัง)
export function dueFor(row, now) {
  const t = localParts(now, row.tz);
  const inWindow = (hhmm) => t.minutes >= toMin(hhmm) && t.minutes < toMin(hhmm) + SEND_WINDOW_MIN;
  const out = [];
  const info = dayInfo(t.y, t.m, t.d);
  if (inWindow(row.daily_time)) {
    if (row.holy && info.holy) out.push({ kind: "holy", data: { lunar: info.lunar, holiday: info.holidays[0] } });
    else if (row.daily) out.push({ kind: "daily", data: {} });
  }
  if (row.holy_eve && info.holyEve && inWindow(EVE_TIME)) {
    const next = new Date(Date.UTC(t.y, t.m - 1, t.d + 1));
    const ny = next.getUTCFullYear();
    const nm = next.getUTCMonth() + 1;
    const nd = next.getUTCDate();
    const ni = dayInfo(ny, nm, nd);
    out.push({ kind: "holyEve", data: { lunar: ni.lunar, holiday: holidaysOn(ny, nm, nd)[0] } });
  }
  return out.map((x) => ({ ...x, day: t.day }));
}

// "จอง" สิทธิ์ส่งของ (การสมัคร, ชนิด, วันท้องถิ่น) — insert ได้คนเดียว (primary key) → รีสตาร์ต/หลายเครื่องก็ไม่ส่งซ้ำ
async function claim(subId, kind, day, now) {
  const rows = await db.q(`insert into push_sent (sub_id, kind, day, sent_at) values ($1,$2,$3,$4) on conflict do nothing returning sub_id`, [subId, kind, day, now]);
  return rows.length > 0;
}
const unclaim = (subId, kind, day) => db.q(`delete from push_sent where sub_id = $1 and kind = $2 and day = $3`, [subId, kind, day]);

let lastPrune = 0;
// หนึ่งรอบของตัวตั้งเวลา → { checked, sent, gone }
export async function pushTick(now = Date.now()) {
  const stats = { checked: 0, sent: 0, gone: 0 };
  if (!pushEnabled()) return stats;
  const rows = await db.q(
    `select s.* from push_subscriptions s join users u on u.email = s.email
     where u.deleted_at is null and u.status = 'active' and (s.daily or s.holy or s.holy_eve)
     order by s.id`
  );
  for (const row of rows) {
    stats.checked++;
    for (const job of dueFor(row, now)) {
      if (!(await claim(row.id, job.kind, job.day, now))) continue;
      const r = await sendTo(row, job.kind, job.data, now);
      if (r === "ok") stats.sent++;
      else if (r === "retry") await unclaim(row.id, job.kind, job.day); // ลองใหม่รอบหน้า
      if (r === "gone") {
        stats.gone++;
        break;
      }
    }
  }
  // ล้างบันทึกที่ส่งแล้วที่เก่ากว่า 14 วัน วันละครั้งพอ
  if (now - lastPrune > 24 * 3600 * 1000) {
    lastPrune = now;
    await db.q(`delete from push_sent where sent_at < $1`, [now - 14 * 24 * 3600 * 1000]);
  }
  return stats;
}

// เริ่มตัวตั้งเวลาในโปรเซส backend (ทุก PUSH_TICK_MS, ค่าเริ่มต้น 60 วิ) — ไม่ซ้อนรอบ
export function startPushScheduler({ every = Math.max(5000, Number(process.env.PUSH_TICK_MS) || 60_000), onResult } = {}) {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    const t0 = Date.now();
    try {
      const r = await pushTick();
      onResult?.({ ok: true, ms: Date.now() - t0, ...r });
    } catch (e) {
      console.error("[push tick]", e.message);
      onResult?.({ ok: false, ms: Date.now() - t0, error: e.message });
    } finally {
      running = false;
    }
  };
  const id = setInterval(run, every);
  id.unref?.();
  return () => clearInterval(id);
}
