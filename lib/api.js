/* =====================================================================
   api.js — คุยกับ backend + จัดการโทเคน
   ---------------------------------------------------------------------
   • access token (สั้น) + refresh token → ต่ออายุอัตโนมัติเมื่อเจอ 401
   • "จดจำฉันไว้" = เก็บที่ localStorage, ไม่จดจำ = sessionStorage
   ===================================================================== */

import { API_BASE, STORE } from "./config";

const canStore = () => typeof window !== "undefined";

// ---------- โทเคน ----------
export function getAccess() {
  if (!canStore()) return "";
  return localStorage.getItem(STORE.access) || sessionStorage.getItem(STORE.access) || "";
}
export function getRefresh() {
  if (!canStore()) return "";
  return localStorage.getItem(STORE.refresh) || sessionStorage.getItem(STORE.refresh) || "";
}
export function setTokens(access, refresh, remember) {
  if (!canStore()) return;
  const store = remember ? localStorage : sessionStorage;
  const other = remember ? sessionStorage : localStorage;
  other.removeItem(STORE.access);
  other.removeItem(STORE.refresh);
  store.setItem(STORE.access, access);
  if (refresh) store.setItem(STORE.refresh, refresh);
}
function storeAccess(access) {
  if (!canStore()) return;
  if (localStorage.getItem(STORE.refresh) !== null) localStorage.setItem(STORE.access, access);
  else sessionStorage.setItem(STORE.access, access);
}
export function clearTokens() {
  if (!canStore()) return;
  [localStorage, sessionStorage].forEach((s) => {
    s.removeItem(STORE.access);
    s.removeItem(STORE.refresh);
  });
}

// ---------- ต่ออายุ access token (ยิงพร้อมกันหลายที่ก็ขอแค่ครั้งเดียว) ----------
let refreshing = null;
function tryRefresh() {
  const rt = getRefresh();
  if (!rt) return Promise.resolve(false);
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetch(API_BASE + "/api/auth/refresh", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken: rt }),
        });
        if (!res.ok) return false;
        const data = await res.json().catch(() => null);
        if (data && data.accessToken) {
          storeAccess(data.accessToken);
          return true;
        }
        return false;
      } catch {
        return false;
      }
    })();
    refreshing.finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

/**
 * เรียก API — คืน { ok, status, data }
 * status 0 = ติดต่อเซิร์ฟเวอร์ไม่ได้
 */
export async function api(path, opts = {}, _retried) {
  const headers = { "Content-Type": "application/json" };
  if (opts.auth) {
    const t = getAccess();
    if (t) headers.Authorization = "Bearer " + t;
  }

  let res;
  try {
    res = await fetch(API_BASE + path, {
      method: opts.method || "GET",
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    return { ok: false, status: 0, data: null };
  }

  if (
    res.status === 401 &&
    opts.auth &&
    !_retried &&
    getRefresh() &&
    path.indexOf("/api/auth/refresh") === -1
  ) {
    if (await tryRefresh()) return api(path, opts, true);
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* ไม่ใช่ JSON — ปล่อยเป็น null */
  }
  return { ok: res.ok, status: res.status, data };
}

/**
 * เรียก AI ผ่าน backend (POST /api/ai/interpret) — API key อยู่ฝั่ง server
 * backend สตรีมกลับมาเป็น "ข้อความล้วน" จึงต่อ chunk ได้เลย
 */
export async function streamReading(prompt, model, onDelta) {
  const token = getAccess();
  const res = await fetch(API_BASE + "/api/ai/interpret", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify({ prompt, model }),
  });

  if (!res.ok) {
    let detail = "HTTP " + res.status;
    try {
      const err = await res.json();
      if (err && err.error) detail = err.error;
    } catch {
      /* ไม่มีรายละเอียดเพิ่ม */
    }
    throw new Error(detail);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    onDelta(decoder.decode(value, { stream: true }));
  }
}

// เก็บสถิติการดูดวง (fire-and-forget)
export function trackEvent(type) {
  if (!getAccess()) return; // ยังไม่ล็อกอิน
  const t = type === "poker" ? "poker" : type === "birthday" ? "birthday" : "tarot";
  api("/api/events", { method: "POST", auth: true, body: { type: t } });
}
