/* =====================================================================
   analytics.js — นับการใช้งานแบบรวมยอด (ไม่ระบุตัวตน)
   ---------------------------------------------------------------------
   track("open_chat") → เก็บเป็นตัวนับในหน่วยความจำ แล้วส่งเป็นก้อนทุก ~10 วินาที
   หรือตอนผู้ใช้ปิด/สลับแท็บ (navigator.sendBeacon — ส่งได้แม้หน้ากำลังปิด)
   สิ่งที่ส่ง: [ชื่อเหตุการณ์, ภาษา, ชนิดอุปกรณ์, จำนวน] เท่านั้น — ไม่มี token / อีเมล / id ใด ๆ
   ชนิดอุปกรณ์ดูจากความกว้างหน้าจอ (ไม่อ่าน user agent)

   ไม่ส่งเลยเมื่อ: แอดมินปิดในค่าตั้งระบบ (config.analyticsEnabled = false)
                   หรือเบราว์เซอร์เปิด Do Not Track / Global Privacy Control
   ชื่อเหตุการณ์ต้องตรงกับรายการใน backend/src/analytics.js (ชื่ออื่นเซิร์ฟเวอร์ทิ้ง)
   ===================================================================== */

import { API_BASE, STORE } from "./config";

const FLUSH_MS = 10_000;
const MAX_PER_KEY = 50; // ตรงกับเพดานต่อรายการของเซิร์ฟเวอร์
const FIRST_READING_KEY = "selene_first_reading";

let enabled = true;
let queue = new Map(); // "event|lang|device" → count
let timer = null;
let listening = false;

// ผู้ใช้ไม่อยากถูกติดตาม (DNT / GPC) → ไม่นับเลย
function optedOut() {
  if (typeof navigator === "undefined") return true;
  return navigator.doNotTrack === "1" || window.doNotTrack === "1" || navigator.globalPrivacyControl === true;
}

function deviceClass() {
  const w = window.innerWidth || 1024;
  return w < 640 ? "phone" : w < 1024 ? "tablet" : "desktop";
}

function currentLang() {
  try {
    return localStorage.getItem(STORE.lang) || document.documentElement.lang?.slice(0, 2) || "th";
  } catch {
    return "th";
  }
}

// ConfigContext เรียกทุกครั้งที่โหลดค่าตั้งระบบ — ปิดแล้วทิ้งคิวที่ค้างทันที
export function setAnalyticsEnabled(on) {
  enabled = on !== false;
  if (!enabled) queue.clear();
}

export function track(name) {
  if (typeof window === "undefined" || !enabled || optedOut()) return;
  const k = `${name}|${currentLang()}|${deviceClass()}`;
  queue.set(k, Math.min(MAX_PER_KEY, (queue.get(k) || 0) + 1));
  listen();
  if (!timer) timer = setTimeout(flush, FLUSH_MS);
}

// ดูดวงจบหนึ่งครั้ง (ทุกหมวด) — ครั้งแรกของเบราว์เซอร์นี้นับเป็น first_reading ด้วย (สำหรับ funnel)
export function trackReading() {
  track("reading_done");
  try {
    if (!localStorage.getItem(FIRST_READING_KEY)) {
      localStorage.setItem(FIRST_READING_KEY, "1");
      track("first_reading");
    }
  } catch {
    /* โหมดส่วนตัว — ข้ามได้ */
  }
}

export function flush() {
  clearTimeout(timer);
  timer = null;
  if (!queue.size) return;
  if (!enabled || optedOut()) return void queue.clear();
  const e = [...queue].map(([k, n]) => [...k.split("|"), n]);
  queue = new Map();
  // ส่งเป็น text/plain = "simple request" ข้ามโดเมนได้โดยไม่ต้อง preflight (sendBeacon ทำ preflight ไม่ได้)
  const body = JSON.stringify({ e: e.slice(0, 40) });
  const url = API_BASE + "/api/analytics";
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(url, body)) return;
  } catch {
    /* ตกไปใช้ fetch */
  }
  fetch(url, { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain;charset=UTF-8" }, credentials: "omit" }).catch(() => {});
}

function listen() {
  if (listening) return;
  listening = true;
  const onHide = () => document.visibilityState === "hidden" && flush();
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", flush);
}
