// =====================================================================
// ops/alerts.js — แจ้งเตือนแอดมินทางอีเมลเมื่อเกิดเหตุผิดปกติ
// ---------------------------------------------------------------------
// ประเภท: refresh_reuse · login_burst · large_payout · admin_role · mfa_reset · error_spike
// ผู้รับ: ALERT_EMAILS (คั่นด้วยจุลภาค) · ไม่ตั้ง = แอดมินทุกคนที่ใช้งานอยู่ · ALERT_EMAILS=off = ปิดการแจ้งเตือน
// กันอีเมลท่วม: แต่ละประเภทส่งได้ไม่เกิน 1 ฉบับต่อ ALERT_THROTTLE_MIN นาที (ค่าเริ่มต้น 15)
//   ตัวจับเวลาอยู่ในตาราง ops_alerts → backend หลายเครื่องก็ไม่ส่งซ้ำกัน
//   ที่ถูกพักไว้นับรวมแล้วบอกในฉบับถัดไป
// ทุกฟังก์ชันไม่ throw ออกไปหาคนเรียก (แจ้งเตือนพังต้องไม่ทำให้ล็อกอิน/ถอนเงินพัง)
// =====================================================================

import * as db from "../pg/db.js";
import { sendMail } from "../mail/mailer.js";
import { renderAlert, ALERT_KINDS } from "../mail/alertTemplates.js";
import { hit } from "../market/ratelimit.js";
import { log, maskEmail } from "./log.js";

const MIN = 60 * 1000;
const intEnv = (name, def) => {
  const n = parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : def;
};
export const throttleMs = () => Math.max(1, intEnv("ALERT_THROTTLE_MIN", 15)) * MIN;
const alertsOff = () => String(process.env.ALERT_EMAILS || "").trim().toLowerCase() === "off";

// ผู้รับ + ภาษาของแต่ละคน (คนที่มีบัญชีในระบบใช้ภาษาของบัญชี ไม่งั้นใช้ ALERT_LANG หรือไทย)
export async function recipients() {
  if (alertsOff()) return [];
  const fallback = ["th", "en", "zh", "ja"].includes(process.env.ALERT_LANG) ? process.env.ALERT_LANG : "th";
  const listed = String(process.env.ALERT_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.includes("@"));
  if (listed.length) {
    const rows = await db.q(`select email, lang from users where email = any($1::text[])`, [listed]);
    const langOf = new Map(rows.map((r) => [r.email, r.lang]));
    return [...new Set(listed)].map((email) => ({ email, lang: langOf.get(email) || fallback }));
  }
  const admins = await db.q(
    `select email, lang from users where role = 'admin' and status = 'active' and deleted_at is null and verified and email like '%@%'`
  );
  return admins.map((a) => ({ email: a.email, lang: a.lang || fallback }));
}

// จองสิทธิ์ส่ง: คืนจำนวนที่ถูกพักไว้ (>= 0) ถ้าส่งได้ · คืน null ถ้ายังอยู่ในช่วงพัก (และนับเพิ่ม)
export async function claimSlot(kind, now = Date.now()) {
  try {
    return await db.tx(async (t) => {
      const row = await t.one(`select last_sent, suppressed from ops_alerts where kind = $1 for update`, [kind]);
      if (row && Number(row.last_sent) > now - throttleMs()) {
        await t.q(`update ops_alerts set suppressed = suppressed + 1 where kind = $1`, [kind]);
        return null;
      }
      await t.q(
        `insert into ops_alerts (kind, last_sent, suppressed) values ($1, $2, 0)
         on conflict (kind) do update set last_sent = excluded.last_sent, suppressed = 0`,
        [kind, now]
      );
      return row ? Number(row.suppressed) : 0;
    });
  } catch (e) {
    // สองเครื่องแทรกแถวแรกพร้อมกัน → อีกเครื่องได้ไปแล้ว ถือว่าอยู่ในช่วงพัก
    if (e?.code === db.PG.UNIQUE) return null;
    throw e;
  }
}

export async function alert(kind, data = {}, { now = Date.now() } = {}) {
  try {
    if (!ALERT_KINDS.includes(kind)) throw new Error(`unknown alert kind ${kind}`);
    log.warn(`alert ${kind}`, { alert: kind, ...data });
    if (alertsOff()) return { sent: 0, throttled: false };
    const suppressed = await claimSlot(kind, now);
    if (suppressed === null) return { sent: 0, throttled: true };
    const to = await recipients();
    let sent = 0;
    for (const r of to) {
      if (await sendMail({ to: r.email, ...renderAlert(kind, { lang: r.lang, data, suppressed, at: now }) })) sent++;
    }
    if (!to.length) log.warn("alert has no recipients — set ALERT_EMAILS or add an admin with a real email", { alert: kind });
    return { sent, throttled: false };
  } catch (e) {
    log.error("alert failed", { alert: kind, err: e.message });
    return { sent: 0, throttled: false, error: e.message };
  }
}

// ---------------------------------------------------------------- จุดที่ระบบเรียก
const fire = (p) => void p.catch(() => {});

export function refreshReuse(email, ip) {
  fire(alert("refresh_reuse", { user: maskEmail(email), ip: ip || "?" }));
}

// กรอกรหัสผิดจาก IP เดียวครบเกณฑ์ (ALERT_LOGIN_FAILS ครั้งใน 10 นาที, ค่าเริ่มต้น 20) → แจ้งครั้งเดียวต่อช่วง
// นับด้วยที่เก็บเดียวกับ rate limit (RATE_LIMIT_STORE=pg → นับรวมทุกเครื่อง)
const BURST_WINDOW_MIN = 10;
export async function noteLoginFail(ip, now = Date.now()) {
  const threshold = intEnv("ALERT_LOGIN_FAILS", 20);
  if (!threshold || !ip) return false;
  try {
    const h = await hit(`alert-login-fail:${ip}`, BURST_WINDOW_MIN * MIN, now);
    if (h.count !== threshold) return false;
    await alert("login_burst", { ip, count: h.count, minutes: BURST_WINDOW_MIN }, { now });
    return true;
  } catch (e) {
    log.error("noteLoginFail", { err: e.message });
    return false;
  }
}

// คำขอถอนเงินตั้งแต่ ALERT_PAYOUT_MIN โทเคน (ค่าเริ่มต้น 20000 · 0 = ปิด)
export function payoutRequested(payout, user) {
  const threshold = intEnv("ALERT_PAYOUT_MIN", 20000);
  if (!threshold || !payout || payout.amount < threshold) return false;
  fire(alert("large_payout", { shop: payout.shopId, amount: payout.amount, threshold, user: maskEmail(user?.email) }));
  return true;
}

// แอดมินล้าง 2FA ของใคร (โดยเฉพาะแอดมินอีกคน) = จุดที่คนยึดบัญชีแอดมินได้จะใช้ปลดล็อกบัญชีอื่น → แจ้งทุกครั้ง
export function mfaReset({ actor, target, reason }) {
  fire(alert("mfa_reset", { actor: maskEmail(actor), target: maskEmail(target), reason: String(reason || "").slice(0, 200) }));
}

export function roleChanged({ actor, target, from, to, via }) {
  if (from === to) return;
  fire(alert("admin_role", { actor: maskEmail(actor || "system"), target: maskEmail(target), from, to, via: via || "" }));
}
