/* =====================================================================
   api.js — คุยกับ backend + จัดการโทเคน
   ---------------------------------------------------------------------
   • access token (อายุ 15 นาที) เก็บใน "หน่วยความจำ" เท่านั้น — ไม่ลง localStorage
   • refresh token อยู่ใน cookie แบบ HttpOnly ที่ backend ตั้งให้ — JavaScript อ่านไม่ได้
     → ถ้าเว็บโดนแทรกสคริปต์ (XSS) ก็ขโมย token ระยะยาวไปไม่ได้
   • เปิดหน้าใหม่ / access หมดอายุ → ขอใหม่จาก /api/auth/refresh (เบราว์เซอร์แนบ cookie ให้เอง)
   • localStorage เก็บแค่ "มี session อยู่ไหม" (ไม่ใช่ความลับ) — กันไม่ให้ยิง refresh เปล่า ๆ ตอนยังไม่ล็อกอิน
   ===================================================================== */

import { API_BASE, STORE } from "./config";
import { trackReading } from "./analytics";

const canStore = () => typeof window !== "undefined";
let accessToken = "";

// ---------- โทเคน ----------
export function getAccess() {
  return accessToken;
}
export function hasSessionHint() {
  if (!canStore()) return false;
  try {
    return localStorage.getItem(STORE.session) === "1";
  } catch {
    return false;
  }
}
function setSessionHint(on) {
  if (!canStore()) return;
  try {
    if (on) localStorage.setItem(STORE.session, "1");
    else localStorage.removeItem(STORE.session);
    // ล้าง token แบบเก่าที่เคยเก็บไว้ใน storage (ก่อนย้ายไปใช้ cookie)
    for (const st of [localStorage, sessionStorage]) {
      st.removeItem(STORE.legacyAccess);
      st.removeItem(STORE.legacyRefresh);
    }
  } catch {
    /* storage ถูกปิด — ไม่เป็นไร */
  }
}
export function setAccess(token) {
  accessToken = token || "";
  setSessionHint(!!token);
}
export function clearTokens() {
  accessToken = "";
  setSessionHint(false);
}

/* ---------- session จบลงกลางทาง (refresh ไม่ผ่าน / บัญชีถูกระงับ) ----------
   แจ้ง AuthProvider ผ่าน window event → ล้างผู้ใช้ + โชว์ข้อความบนการ์ดล็อกอิน
   ยิงเฉพาะตอนที่ "ยังมี session อยู่" เท่านั้น — ยิงซ้ำ/วนลูปไม่ได้เพราะล้าง token ก่อนเสมอ */
export const SESSION_ENDED_EVENT = "selene:session-ended";
export const MAINTENANCE_EVENT = "selene:maintenance";
function endSession(reason, extra) {
  const had = !!accessToken;
  clearTokens();
  if (!had || typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(SESSION_ENDED_EVENT, { detail: { reason, ...(extra || {}) } }));
}
function notifyMaintenance() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(MAINTENANCE_EVENT));
}
// ตรวจคำตอบที่มีความหมายกับทั้งแอป (บัญชีถูกระงับ / ปิดปรับปรุง)
function inspect(status, data, authed) {
  const code = data && data.error;
  if (status === 403 && code === "account_suspended" && authed) endSession("suspended", { note: data.reason || "" });
  else if (status === 503 && code === "maintenance") notifyMaintenance();
}

// ---------- ต่ออายุ access token (ยิงพร้อมกันหลายที่ก็ขอแค่ครั้งเดียว) ----------
// header X-Selene-Auth บังคับให้เบราว์เซอร์ถาม CORS ก่อน → เว็บอื่นแอบสั่งแทนผู้ใช้ไม่ได้
let refreshing = null;
// สาเหตุที่ต่ออายุไม่สำเร็จครั้งล่าสุด: "network" (ออฟไลน์/เซิร์ฟเวอร์ไม่ตอบ) · "denied" (เซิร์ฟเวอร์ปฏิเสธ) · null
let refreshFailure = null;
export const lastRefreshFailure = () => refreshFailure;
export function tryRefresh() {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetch(API_BASE + "/api/auth/refresh", {
          method: "POST",
          credentials: "include",
          headers: { "X-Selene-Auth": "1" },
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data && data.accessToken) {
          refreshFailure = null;
          setAccess(data.accessToken);
          return data;
        }
        // 5xx = เซิร์ฟเวอร์มีปัญหาชั่วคราว ไม่ใช่ session หมด → นับเหมือนเครือข่ายล่ม (ไม่ล้าง session)
        refreshFailure = res.status >= 500 ? "network" : "denied";
        if (res.status === 401) endSession("expired");
        else if (res.status === 403 && data && data.error === "account_suspended") endSession("suspended", { note: data.reason || "" });
        return null;
      } catch {
        refreshFailure = "network";
        return null;
      }
    })();
    refreshing.finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

// fetch ที่แนบ token ให้ และต่ออายุ + ลองใหม่ 1 ครั้งเมื่อเจอ 401 (ใช้กับดาวน์โหลดไฟล์/อัปโหลดรูป/สตรีม)
export async function authFetch(url, init = {}, _retried) {
  const headers = { ...(init.headers || {}) };
  if (accessToken) headers.Authorization = "Bearer " + accessToken;
  const res = await fetch(url, { ...init, headers, credentials: "include" });
  if (res.status === 401 && !_retried && (await tryRefresh())) return authFetch(url, init, true);
  if (res.status === 403 || res.status === 503) {
    const data = await res.clone().json().catch(() => null);
    inspect(res.status, data, true);
  }
  return res;
}

// ออกจากระบบ: ลบ refresh token ฝั่ง server + ลบ cookie
export async function logoutRequest() {
  try {
    await fetch(API_BASE + "/api/auth/logout", {
      method: "POST",
      credentials: "include",
      headers: { "X-Selene-Auth": "1" },
    });
  } catch {
    /* ออฟไลน์ — ฝั่งหน้าเว็บล้างให้แล้ว */
  }
  clearTokens();
}

// ออกจากระบบทุกอุปกรณ์ (รวมเครื่องนี้) — server เพิกถอน refresh token ทั้งหมดของบัญชี
export async function logoutAllRequest() {
  const r = await api("/api/auth/logout-all", { method: "POST", auth: true, headers: { "X-Selene-Auth": "1" } });
  if (r.ok) clearTokens();
  return r;
}

/**
 * เรียก API — คืน { ok, status, data }
 * status 0 = ติดต่อเซิร์ฟเวอร์ไม่ได้
 */
export async function api(path, opts = {}, _retried) {
  const headers = { "Content-Type": "application/json", ...(opts.headers || {}) };
  if (opts.auth) {
    const t = getAccess();
    if (t) headers.Authorization = "Bearer " + t;
  }

  let res;
  try {
    res = await fetch(API_BASE + path, {
      method: opts.method || "GET",
      headers,
      credentials: "include",
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    });
  } catch (err) {
    return { ok: false, status: 0, data: null, aborted: err?.name === "AbortError" };
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* ไม่ใช่ JSON — ปล่อยเป็น null */
  }

  // 401 = access token หมดอายุ → ต่ออายุแล้วลองใหม่ 1 ครั้ง
  // (ยกเว้น "รหัสผ่านผิด" ของ endpoint ที่ถามรหัสผ่านซ้ำ เช่น เปลี่ยนรหัส/ลบบัญชี — ต่ออายุไปก็ไม่ช่วย)
  if (res.status === 401 && opts.auth && !_retried && data?.error !== "invalid_credentials") {
    if (await tryRefresh()) return api(path, opts, true);
  }
  inspect(res.status, data, !!opts.auth);
  return { ok: res.ok, status: res.status, data };
}

/** error จาก backend ก่อนเริ่มสตรีม — code = รหัส error (เช่น insufficient_tokens), status 0 = ออฟไลน์ */
export class ApiError extends Error {
  constructor(code, status, data) {
    super(code);
    this.code = code;
    this.status = status;
    this.data = data;
  }
}

// ผู้ใช้กดหยุด / ออกจากหน้า → ไม่นับเป็น error
export function isAbortError(err) {
  return !!err && (err.name === "AbortError" || err.code === "aborted");
}

/**
 * เรียก AI ผ่าน backend (POST /api/ai/interpret) — API key อยู่ฝั่ง server
 * backend สตรีมกลับมาเป็น "ข้อความล้วน" จึงต่อ chunk ได้เลย
 * ค่าใช้จ่าย (โทเคน) ถูกหักฝั่ง server แล้ว — ห้ามเรียก charge("ai") ซ้ำ
 * extra.perk = "dailyCard" → AI อ่านไพ่ประจำวัน (สมาชิก Selene Plus ฟรีวันละครั้ง — server ตรวจสิทธิ์เอง)
 */
export function streamReading(prompt, model, onDelta, signal, extra = {}) {
  return streamText("/api/ai/interpret", { prompt, model, ...(extra.perk ? { perk: extra.perk } : {}) }, onDelta, signal);
}

/** แชทกับ AI (POST /api/ai/chat) — messages = [{role: "user"|"assistant", content}] เริ่มและจบด้วย user */
export function streamChat(messages, model, onDelta, signal) {
  return streamText("/api/ai/chat", { messages, model }, onDelta, signal);
}

/** แชทแบบเก็บบทสนทนาฝั่ง server — ส่งแค่ข้อความใหม่ (server ประกอบประวัติ + ความจำเอง แล้วบันทึกคำตอบ) */
export function streamChatTurn(conversationId, message, model, onDelta, signal) {
  return streamText("/api/ai/chat", { conversationId, message, model }, onDelta, signal);
}

async function streamText(path, payload, onDelta, signal) {
  let res;
  try {
    res = await authFetch(API_BASE + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (err) {
    if (isAbortError(err)) throw err;
    throw new ApiError("network", 0, null);
  }

  if (!res.ok) {
    let data = null;
    try {
      data = await res.json();
    } catch {
      /* ไม่มีรายละเอียดเพิ่ม */
    }
    throw new ApiError((data && data.error) || "http_" + res.status, res.status, data);
  }

  // ยกเลิกกลางสตรีม → ปิดตัวอ่านด้วย (server จะหยุดเรียก AI ต่อเอง)
  const reader = res.body.getReader();
  const stop = () => reader.cancel().catch(() => {});
  signal?.addEventListener("abort", stop, { once: true });
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (signal?.aborted) break;
      onDelta(decoder.decode(value, { stream: true }));
    }
  } finally {
    signal?.removeEventListener("abort", stop);
  }
  if (signal?.aborted) {
    const e = new Error("aborted");
    e.name = "AbortError";
    throw e;
  }
}

// เก็บสถิติการดูดวง (fire-and-forget)
export function trackEvent(type) {
  trackReading(); // สถิติแบบรวมยอด (ไม่ระบุตัวตน) — lib/analytics.js
  if (!getAccess()) return; // ยังไม่ล็อกอิน
  const t = ["poker", "birthday", "phone"].includes(type) ? type : "tarot";
  api("/api/events", { method: "POST", auth: true, body: { type: t } });
}
