"use client";

/* =====================================================================
   AuthContext — ล็อกอิน/ลงทะเบียน/ยืนยันอีเมล/รีเซ็ตรหัสผ่าน
   ---------------------------------------------------------------------
   • ตอนเปิดหน้า: ตรวจ ?reset= / ?verify= ใน URL ก่อน แล้วค่อยเช็ค session
   • เก็บ token ผ่าน lib/api.js (localStorage ถ้า "จดจำฉันไว้", ไม่งั้น session)
   ===================================================================== */

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { api, clearTokens, getAccess, getRefresh, setTokens } from "@/lib/api";
import { STORE } from "@/lib/config";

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
  const booted = useRef(false);

  useEffect(() => {
    if (booted.current) return; // React StrictMode เรียก effect ซ้ำในโหมด dev
    booted.current = true;

    (async () => {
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
        setBoot({
          view: "login",
          email: (ok && data && data.email) || "",
          msg: { key: ok ? "verifyDone" : "verifyExpired", type: ok ? "ok" : "error" },
          resetToken: "",
        });
        setReady(true);
        return;
      }

      if (!getAccess() && !getRefresh()) {
        setReady(true);
        return;
      }
      const { ok, data } = await api("/api/auth/me", { auth: true });
      if (ok && data && data.user) setUser(data.user);
      else clearTokens();
      setReady(true);
    })();
  }, []);

  // เก็บ token + ผู้ใช้หลังล็อกอินสำเร็จ
  function finishAuth(data, remember) {
    setTokens(data.accessToken, data.refreshToken, remember !== false);
    if (remember !== false && data.user.email) {
      localStorage.setItem(STORE.remember, data.user.email);
    } else {
      localStorage.removeItem(STORE.remember);
    }
    setUser(data.user);
  }

  async function logout() {
    const rt = getRefresh();
    if (rt) api("/api/auth/logout", { method: "POST", body: { refreshToken: rt } }); // fire-and-forget
    clearTokens();
    setUser(null);
  }

  const value = {
    user,
    ready,
    boot,
    isAdmin: !!(user && user.role === "admin"),
    finishAuth,
    logout,
    api,
    clearResetToken: () => setBoot((b) => ({ ...b, resetToken: "" })),
    clearUrl,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
