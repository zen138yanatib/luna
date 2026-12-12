"use client";

/* =====================================================================
   AuthContext — ล็อกอิน/ลงทะเบียน/ยืนยันอีเมล/รีเซ็ตรหัสผ่าน
   ---------------------------------------------------------------------
   • ตอนเปิดหน้า: ตรวจ ?reset= / ?verify= ใน URL ก่อน แล้วค่อยเช็ค session
   • กลับมาจาก Google/Facebook/LINE: ผลอยู่ใน fragment #oauth=… (ok | mfa | consent | linked | reauth | error)
     ok = backend ตั้ง refresh cookie ให้แล้ว → ขอ access token จาก /refresh · ที่เหลือเป็นตั๋วใช้ครั้งเดียวอายุสั้น
   • access token อยู่ในหน่วยความจำ · refresh token อยู่ใน cookie HttpOnly (backend ตั้งให้)
     เปิดหน้าใหม่ → ขอ access token ใหม่จาก /api/auth/refresh ถ้าเคยล็อกอินไว้
   ===================================================================== */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { oauthErrorText } from "@/lib/oauthText";
import {
  SESSION_ENDED_EVENT,
  api,
  clearTokens,
  hasSessionHint,
  logoutAllRequest,
  logoutRequest,
  setAccess,
  tryRefresh,
  lastRefreshFailure,
} from "@/lib/api";

const AuthContext = createContext(null);

function urlParam(name) {
  try {
    const v = new URLSearchParams(location.search).get(name);
    if (v) return v;
    if (location.hash.indexOf(name + "=") !== -1) return location.hash.split(name + "=")[1];
  } catch {
    /* ignore */
  }
  return "";
}
// ผลจากการเข้าสู่ระบบด้วยผู้ให้บริการภายนอก (#oauth=…) — อ่านแล้วลบออกจาก URL ทันที (ไม่ค้างในประวัติ/บุ๊กมาร์ก)
function readOAuthReturn() {
  try {
    const h = new URLSearchParams(location.hash.slice(1));
    const kind = h.get("oauth");
    if (!kind) return null;
    history.replaceState(history.state, "", location.pathname + location.search);
    const get = (k) => (h.get(k) || "").slice(0, 300);
    return { kind, code: get("code"), provider: get("provider"), ticket: get("ticket"), mfaToken: get("mfaToken") };
  } catch {
    return null;
  }
}
// รหัส error จาก backend → คีย์ข้อความบนการ์ดล็อกอิน (AUTH_TEXT หรือ OAUTH_TEXT.errors)
const OAUTH_MSG = { account_suspended: "accountSuspended", signups_closed: "signupsClosed", maintenance: "maintenance" };
const oauthMsgKey = (code) => OAUTH_MSG[code] || (oauthErrorText("en", code) ? code : "oauth_failed");

export function baseUrl() {
  return location.href.split("#")[0].split("?")[0];
}
function clearUrl() {
  try {
    history.replaceState(null, "", baseUrl());
  } catch {
    /* ignore */
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  // สถานะเริ่มต้นของการ์ดล็อกอิน (มาจากลิงก์ยืนยัน/รีเซ็ตใน URL)
  const [boot, setBoot] = useState({ view: "login", email: "", msg: null, resetToken: "" });
  // ผลจากผู้ให้บริการที่ต้องไปแสดงในหน้าตั้งค่า (ผูกบัญชีแล้ว / ยืนยันตัวตนซ้ำแล้ว / ผิดพลาด) — ดู LinkedAccounts
  const [oauthResult, setOAuthResult] = useState(null);
  const booted = useRef(false);

  useEffect(() => {
    if (booted.current) return; // React StrictMode เรียก effect ซ้ำในโหมด dev
    booted.current = true;

    (async () => {
      const oauth = readOAuthReturn();
      let oauthMsg = null;
      if (oauth) {
        if (oauth.kind === "consent" && oauth.ticket) {
          setBoot({ view: "oauthConsent", email: "", msg: null, resetToken: "", oauthTicket: oauth.ticket, oauthProvider: oauth.provider });
          setReady(true);
          return;
        }
        if (oauth.kind === "mfa" && oauth.mfaToken) {
          setBoot({ view: "mfa", email: "", msg: null, resetToken: "", mfaToken: oauth.mfaToken });
          setReady(true);
          return;
        }
        if (oauth.kind === "ok") {
          // callback ตั้ง refresh cookie แล้ว — ขอ access token เลย (แม้ยังไม่มี session hint)
          const data = await tryRefresh();
          if (data && data.user) {
            setUser(data.user);
            setReady(true);
            return;
          }
          oauthMsg = { type: "error", key: lastRefreshFailure() === "network" ? "serverDown" : "oauth_failed" };
        } else if (oauth.kind === "error") {
          oauthMsg = { type: "error", key: oauthMsgKey(oauth.code) };
          // ล็อกอินอยู่แล้ว (เช่น ผูกบัญชีไม่สำเร็จ) → แสดงในหน้าตั้งค่า · ไม่ได้ล็อกอิน → แสดงบนการ์ดล็อกอิน
          if (hasSessionHint()) setOAuthResult({ kind: "error", code: oauth.code, provider: oauth.provider });
        } else if (oauth.kind === "linked" || oauth.kind === "reauth") {
          setOAuthResult(oauth);
        }
      }

      const resetToken = urlParam("reset");
      if (resetToken) {
        setBoot({ view: "reset", email: "", msg: null, resetToken });
        setReady(true);
        return;
      }

      const verifyToken = urlParam("verify");
      if (verifyToken) {
        const { ok, data } = await api("/api/auth/verify", {
          method: "POST",
          body: { token: verifyToken },
        });
        clearUrl();
        if (ok) track("email_verified");
        setBoot({
          view: "login",
          email: (ok && data && data.email) || "",
          msg: { key: ok ? "verifyDone" : "verifyExpired", type: ok ? "ok" : "error" },
          resetToken: "",
        });
        setReady(true);
        return;
      }

      if (!hasSessionHint()) {
        clearTokens(); // ล้าง token แบบเก่าใน storage (ถ้ามี)
        if (oauthMsg) setBoot((b) => ({ ...b, msg: oauthMsg }));
        setReady(true);
        return;
      }
      const data = await tryRefresh();
      if (data && data.user) setUser(data.user);
      else if (oauthMsg && lastRefreshFailure() !== "network") {
        clearTokens();
        setOAuthResult(null);
        setBoot((b) => ({ ...b, msg: oauthMsg }));
      } else if (lastRefreshFailure() === "network") {
        // ออฟไลน์/เซิร์ฟเวอร์ไม่ตอบตอนเปิดแอป: ห้ามล้าง session (ไม่งั้นต้องล็อกอินใหม่ทั้งที่ cookie ยังใช้ได้)
        // บอกผู้ใช้ แล้วลองใหม่เองเมื่อกลับมาออนไลน์
        setBoot((b) => ({ ...b, msg: { key: "offlineRetry", type: "error" } }));
        const retry = async () => {
          const again = await tryRefresh();
          if (again && again.user) {
            window.removeEventListener("online", retry);
            setBoot((b) => ({ ...b, msg: null }));
            setUser(again.user);
          } else if (lastRefreshFailure() !== "network") {
            window.removeEventListener("online", retry);
            clearTokens();
            setBoot((b) => ({ ...b, msg: null }));
          }
        };
        window.addEventListener("online", retry);
      } else clearTokens();
      setReady(true);
    })();
  }, []);

  // session จบกลางทาง (refresh ไม่ผ่าน / บัญชีถูกระงับ) → กลับไปหน้าล็อกอินพร้อมข้อความ
  useEffect(() => {
    const onEnded = (e) => {
      const reason = e.detail?.reason;
      setUser(null);
      setBoot({
        view: "login",
        email: "",
        msg: {
          type: "error",
          key: reason === "suspended" ? "accountSuspended" : "sessionExpired",
          note: e.detail?.note || "",
        },
        resetToken: "",
      });
    };
    window.addEventListener(SESSION_ENDED_EVENT, onEnded);
    return () => window.removeEventListener(SESSION_ENDED_EVENT, onEnded);
  }, []);

  // เก็บ access token (ในหน่วยความจำ) + ผู้ใช้หลังล็อกอินสำเร็จ
  // "จดจำฉันไว้" ส่งไปตอนล็อกอินแล้ว — backend ตั้ง cookie ให้อยู่ 30 วัน หรือหายเมื่อปิดเบราว์เซอร์
  const finishAuth = useCallback((data) => {
    setAccess(data.accessToken);
    setUser(data.user);
  }, []);

  const logout = useCallback(async () => {
    setUser(null);
    setBoot({ view: "login", email: "", msg: null, resetToken: "" });
    await logoutRequest();
  }, []);

  // ออกจากระบบทุกอุปกรณ์ — สำเร็จแล้วปิด session ของเครื่องนี้ด้วย
  const logoutAll = useCallback(async () => {
    const r = await logoutAllRequest();
    if (r.ok) {
      setUser(null);
      setBoot({ view: "login", email: "", msg: { type: "ok", key: "signedOutAll" }, resetToken: "" });
    }
    return r;
  }, []);

  const clearResetToken = useCallback(() => setBoot((b) => ({ ...b, resetToken: "" })), []);
  const clearOAuthResult = useCallback(() => setOAuthResult(null), []);

  const value = useMemo(
    () => ({
      user,
      ready,
      boot,
      isAdmin: !!(user && user.role === "admin"),
      finishAuth,
      logout,
      logoutAll,
      api,
      clearResetToken,
      clearUrl,
      oauthResult,
      clearOAuthResult,
    }),
    [user, ready, boot, finishAuth, logout, logoutAll, clearResetToken, oauthResult, clearOAuthResult]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
