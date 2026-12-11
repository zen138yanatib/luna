/* =====================================================================
   errorReport.js — ส่งรายงานสั้น ๆ เมื่อหน้าเว็บพัง (error boundary) ไปที่ backend
   ---------------------------------------------------------------------
   • ส่งเฉพาะ: ข้อความ error, stack (ตัดสั้น), path ของหน้า (ไม่มี query/hash), ภาษา, เวอร์ชันแอป
     ไม่ส่งข้อมูลผู้ใช้/เนื้อหาที่พิมพ์/คำทำนาย/token — และไม่แนบ cookie (credentials: omit)
   • ปิดบังอีเมล ตัวเลขยาว (เบอร์โทร/เลขบัตร) และ token ก่อนส่ง (backend ทำซ้ำอีกชั้น)
   • ต่อหน้าเปิด 1 ครั้ง: error เดียวกันส่งครั้งเดียว และส่งรวมไม่เกิน 5 รายงาน
   • ส่งแบบ text/plain → เป็น "simple request" ไม่ต้อง preflight · keepalive ส่งทันแม้กำลังปิดหน้า
   ===================================================================== */

import { API_BASE, STORE } from "./config";
import { isLang } from "./i18n";

export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "dev";
const MAX_PER_PAGE = 5;
const sent = new Set();

export function scrub(s) {
  return String(s ?? "")
    .replace(/\b(Bearer)\s+\S+/gi, "$1 [redacted]")
    .replace(/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}\b/g, "[jwt]")
    .replace(/\?[^\s)'"]*/g, "") // query string ใน URL (อาจมี token ยืนยัน/รีเซ็ต)
    .replace(/\b[0-9a-f]{32,}\b/gi, "[hex]")
    .replace(/([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, "$1***@$2")
    .replace(/\d[\d -]{7,}\d/g, "#"); // เบอร์โทร / เลขบัตร / เลขบัญชี
}

function currentLang() {
  try {
    const l = localStorage.getItem(STORE.lang);
    if (isLang(l)) return l;
  } catch {
    /* โหมดส่วนตัวบางเบราว์เซอร์ห้ามอ่าน localStorage */
  }
  const html = (document.documentElement.lang || "").slice(0, 2);
  return isLang(html) ? html : null;
}

export function buildReport(error, kind) {
  const digest = error && typeof error === "object" && error.digest ? ` [digest ${String(error.digest).slice(0, 40)}]` : "";
  const message = scrub((error && error.message) || String(error || "Unknown error")).slice(0, 280) + digest;
  const stack = scrub(String((error && error.stack) || ""))
    .split("\n")
    .slice(0, 12)
    .map((l) => l.slice(0, 200))
    .join("\n")
    .slice(0, 1800);
  return {
    message,
    stack,
    route: typeof location !== "undefined" ? location.pathname.slice(0, 200) : "/",
    lang: typeof document !== "undefined" ? currentLang() : null,
    version: APP_VERSION,
    kind,
  };
}

// ไม่ throw ไม่ว่ากรณีใด — ตัวรายงานพังต้องไม่ทำให้หน้าสำรองพังตาม
export function reportError(error, kind = "page") {
  try {
    if (typeof window === "undefined" || sent.size >= MAX_PER_PAGE) return;
    const report = buildReport(error, kind);
    const key = report.message + "|" + report.stack.split("\n")[1];
    if (sent.has(key)) return;
    sent.add(key);
    const body = JSON.stringify(report);
    const url = API_BASE + "/api/client-errors";
    // fetch + keepalive ส่งทันแม้กำลังออกจากหน้า และไม่แนบ cookie (sendBeacon แนบ cookie เสมอ — ใช้เป็นทางสำรองเท่านั้น)
    if (typeof fetch === "function") {
      fetch(url, { method: "POST", body, headers: { "Content-Type": "text/plain;charset=UTF-8" }, credentials: "omit", keepalive: true, mode: "cors" }).catch(() => {});
    } else if (navigator.sendBeacon) {
      navigator.sendBeacon(url, new Blob([body], { type: "text/plain;charset=UTF-8" }));
    }
  } catch {
    /* เงียบไว้ */
  }
}
