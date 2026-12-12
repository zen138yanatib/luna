// =====================================================================
// settings.js — ค่าตั้งระบบที่แอดมินแก้ได้ขณะรัน (ไม่ต้องรีสตาร์ต)
// ---------------------------------------------------------------------
// เก็บในตาราง settings (key → jsonb) · ค่าที่ยังไม่เคยตั้ง = ใช้ค่าเริ่มต้นจาก .env
// อ่านบ่อยมาก (ทุกคำขอ AI / สมัคร) จึงแคชไว้ในหน่วยความจำ แล้วโหลดใหม่ทุก ๆ CACHE_MS
// (เปิดหลายเครื่องที่ใช้ฐานข้อมูลเดียวกัน ค่าจะตรงกันภายใน CACHE_MS) — แก้ผ่าน setSettings() มีผลทันทีในเครื่องนั้น
//
// ทุกค่าผ่านการตรวจด้วย SCHEMA: ชนิดผิด/นอกช่วง → ปฏิเสธทั้งชุด (ไม่บันทึกครึ่ง ๆ กลาง ๆ)
// =====================================================================

import * as db from "./pg/db.js";
import { AI_MODELS } from "./ai-models.js";
import { enabledProviders } from "./oauth/providers.js";

const CACHE_MS = 10_000;
const MAX_ANNOUNCEMENT = 280;

const envInt = (name, def) => {
  const n = parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : def;
};
const envOn = (name, def) => {
  const v = String(process.env[name] ?? "").toLowerCase();
  return v === "on" || v === "true" || v === "1" ? true : v === "off" || v === "false" || v === "0" ? false : def;
};

// ค่าเริ่มต้น — อ่านจาก .env เพื่อให้ระบบเดิมทำงานเหมือนเดิมจนกว่าแอดมินจะเปลี่ยน
export function defaults() {
  return {
    billingEnabled: envOn("BILLING_ENABLED", false),
    aiEnabled: true,
    aiDailyLimit: envInt("DAILY_LIMIT", 0),
    aiModels: [...AI_MODELS],
    signupsOpen: true,
    marketEnabled: true,
    maintenance: false,
    analyticsEnabled: envOn("ANALYTICS_ENABLED", true), // สถิติการใช้งานแบบรวมยอด (ไม่ระบุตัวตน) — ปิดได้ทันที
    membershipEnabled: envOn("MEMBERSHIP_ENABLED", true), // ขายสมาชิก Selene Plus (ต้องเปิดระบบคิดเงินด้วย) — สมาชิกเดิมยังได้สิทธิ์ครบ
    referralEnabled: envOn("REFERRAL_ENABLED", true), // ชวนเพื่อน: ผูกรหัสใหม่ + ให้รางวัล (ปิด = รายการที่รอค้างไว้ก่อน)
    announcement: { active: false, tone: "info", th: "", en: "" },
  };
}

const isBool = (v) => typeof v === "boolean";
const cleanStr = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max) : null);

// ตัวตรวจ: คืนค่าที่ทำความสะอาดแล้ว หรือ undefined = ไม่ผ่าน
const SCHEMA = {
  billingEnabled: (v) => (isBool(v) ? v : undefined),
  aiEnabled: (v) => (isBool(v) ? v : undefined),
  signupsOpen: (v) => (isBool(v) ? v : undefined),
  marketEnabled: (v) => (isBool(v) ? v : undefined),
  maintenance: (v) => (isBool(v) ? v : undefined),
  analyticsEnabled: (v) => (isBool(v) ? v : undefined),
  membershipEnabled: (v) => (isBool(v) ? v : undefined),
  referralEnabled: (v) => (isBool(v) ? v : undefined),
  aiDailyLimit: (v) => (Number.isInteger(v) && v >= 0 && v <= 10_000 ? v : undefined),
  aiModels: (v) => {
    if (!Array.isArray(v)) return undefined;
    const list = [...new Set(v)].filter((m) => AI_MODELS.includes(m));
    return list.length && list.length === new Set(v).size ? list : undefined; // ต้องมีอย่างน้อย 1 และรู้จักทุกตัว
  },
  announcement: (v) => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
    const tone = ["info", "warn", "success"].includes(v.tone) ? v.tone : "info";
    const th = cleanStr(v.th ?? "", MAX_ANNOUNCEMENT);
    const en = cleanStr(v.en ?? "", MAX_ANNOUNCEMENT);
    if (th === null || en === null || !isBool(v.active ?? false)) return undefined;
    if (v.active && !th && !en) return undefined; // เปิดประกาศแต่ไม่มีข้อความ
    return { active: !!v.active, tone, th, en };
  },
};
export const SETTING_KEYS = Object.keys(SCHEMA);

let cache = null;
let loadedAt = 0;
let loading = null;

async function load() {
  const out = defaults();
  try {
    const rows = await db.q(`select key, value from settings`);
    for (const { key, value } of rows) {
      if (!(key in SCHEMA)) continue;
      const v = SCHEMA[key](value);
      if (v !== undefined) out[key] = v;
    }
  } catch (err) {
    // ฐานข้อมูลมีปัญหาชั่วคราว → ใช้ค่าเดิมที่แคชไว้ (หรือค่าเริ่มต้น) ไม่ให้ทั้งระบบล่ม
    console.error("[settings] load failed:", err.message);
    if (cache) return cache;
  }
  cache = out;
  loadedAt = Date.now();
  return out;
}

export async function getSettings() {
  if (cache && Date.now() - loadedAt < CACHE_MS) return cache;
  if (!loading) loading = load().finally(() => (loading = null));
  return loading;
}

// ตรวจ patch ทั้งชุดก่อน — ผิดตัวเดียว = ไม่บันทึกอะไรเลย
export function validatePatch(patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return { error: "bad_settings" };
  const clean = {};
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in SCHEMA)) return { error: "unknown_setting", key: k };
    const c = SCHEMA[k](v);
    if (c === undefined) return { error: "bad_setting_value", key: k };
    clean[k] = c;
  }
  if (!Object.keys(clean).length) return { error: "nothing_to_update" };
  return { clean };
}

// บันทึก (ใน transaction ที่ส่งมา) แล้วล้างแคช — คืนค่าก่อน/หลังเพื่อเขียน audit
export async function setSettings(t, clean, actor) {
  const before = await getSettings();
  for (const [k, v] of Object.entries(clean)) {
    await t.q(
      `insert into settings (key, value, updated_by, updated_at) values ($1, $2, $3, now())
       on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
      [k, JSON.stringify(v), actor]
    );
  }
  invalidateSettings();
  const changed = {};
  for (const k of Object.keys(clean)) changed[k] = { from: before[k], to: clean[k] };
  return changed;
}

export function invalidateSettings() {
  cache = null;
  loadedAt = 0;
}

// ส่วนที่หน้าเว็บทุกคนเห็นได้ (ไม่ต้องล็อกอิน) — ห้ามใส่ค่าภายใน
export function publicSettings(s) {
  return {
    billingEnabled: s.billingEnabled,
    aiEnabled: s.aiEnabled,
    aiModels: s.aiModels,
    signupsOpen: s.signupsOpen,
    marketEnabled: s.marketEnabled,
    maintenance: s.maintenance,
    analyticsEnabled: s.analyticsEnabled,
    membershipEnabled: s.billingEnabled && s.membershipEnabled, // ขายได้จริงเมื่อเปิดทั้งสองอย่าง
    referralEnabled: s.referralEnabled,
    announcement: s.announcement.active ? s.announcement : null,
    oauthProviders: enabledProviders(), // ปุ่มเข้าสู่ระบบด้วย Google/Facebook/LINE ที่ตั้งค่าไว้แล้ว (ดู oauth/providers.js)
  };
}
