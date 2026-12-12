/* =====================================================================
   pushApi.js — Web Push ฝั่งเบราว์เซอร์ (ใช้ใน components/PushSettings.jsx)
   • ขอสิทธิ์แจ้งเตือนเฉพาะตอนผู้ใช้กดเท่านั้น (requestPermission ต้องมาจาก user gesture)
   • ใช้ service worker ตัวเดียวกับระบบ PWA (public/sw.js — ลงทะเบียนโดย PwaManager เฉพาะ production)
   • ส่งให้ backend แค่ subscription (endpoint + คีย์) + ภาษา + เขตเวลา + ค่าที่เลือก
   ===================================================================== */

import { api } from "./api";

export function pushSupport() {
  if (typeof window === "undefined") return "unsupported";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  return "ok";
}

// iPhone / iPad — Web Push ได้เฉพาะแอปที่เพิ่มลงหน้าจอโฮม (iOS 16.4+)
export function isIos() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}
export function isStandalone() {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
}

export const timeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Bangkok";
  } catch {
    return "Asia/Bangkok";
  }
};

function keyBytes(b64url) {
  const pad = "=".repeat((4 - (b64url.length % 4)) % 4);
  const raw = atob((b64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

// service worker ที่คุมหน้านี้อยู่ (ไม่มี = dev / เบราว์เซอร์ปิดไว้)
export async function registration() {
  if (pushSupport() !== "ok") return null;
  try {
    return (await navigator.serviceWorker.getRegistration("/")) || null;
  } catch {
    return null;
  }
}

export async function currentSubscription() {
  const reg = await registration();
  try {
    return reg ? await reg.pushManager.getSubscription() : null;
  } catch {
    return null;
  }
}

const subJson = (sub) => {
  const j = sub.toJSON();
  return { endpoint: j.endpoint, keys: { p256dh: j.keys?.p256dh, auth: j.keys?.auth } };
};

/* เปิดแจ้งเตือน (เรียกจากปุ่มที่ผู้ใช้กด) → { ok, prefs } | { error: "denied"|"no_worker"|"failed" } */
export async function enablePush(publicKey, lang, prefs) {
  const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (perm !== "granted") return { error: "denied" };
  const reg = await registration();
  if (!reg) return { error: "no_worker" };
  let sub = await reg.pushManager.getSubscription();
  try {
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  } catch {
    return { error: "failed" };
  }
  const r = await api("/api/push/subscribe", { method: "POST", auth: true, body: { subscription: subJson(sub), lang, tz: timeZone(), prefs } });
  return r.ok ? { ok: true, prefs: r.data.prefs, endpoint: sub.endpoint } : { error: "failed" };
}

export async function disablePush() {
  const sub = await currentSubscription();
  if (!sub) return { ok: true };
  await api("/api/push/unsubscribe", { method: "POST", auth: true, body: { endpoint: sub.endpoint } });
  try {
    await sub.unsubscribe();
  } catch {
    /* ไม่เป็นไร — ลบฝั่ง server แล้ว */
  }
  return { ok: true };
}

export const pushStatus = (endpoint) => api("/api/push/status", { method: "POST", auth: true, body: { endpoint } });
export const savePushPrefs = (endpoint, prefs, lang) => api("/api/push/prefs", { method: "PUT", auth: true, body: { endpoint, prefs, lang, tz: timeZone() } });
export const sendTestPush = (endpoint) => api("/api/push/test", { method: "POST", auth: true, body: { endpoint } });
