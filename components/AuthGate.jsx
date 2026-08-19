"use client";

/* =====================================================================
   AuthGate — หน้ากั้นก่อนเข้าใช้งาน: เข้าสู่ระบบ / ลงทะเบียน / ลืมรหัสผ่าน / ตั้งรหัสใหม่
   ===================================================================== */

import { useEffect, useState } from "react";
import AuthAura from "./AuthAura";
import { useApp } from "@/context/AppContext";
import { baseUrl, useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { AUTH_TEXT, authErrorKey, emailRe, pwPolicyOk } from "@/lib/authText";
import { STORE } from "@/lib/config";

const FIELD = "flex flex-col gap-[5px]";
const LABEL = "pl-1 text-[.82rem] text-ink-soft";
const INPUT =
  "rounded-[14px] border border-cream-deep bg-field px-4 py-3 font-body text-[.98rem] text-ink outline-none transition-colors duration-200 focus:border-accent";
const SUBMIT =
  "mt-1 rounded-[14px] bg-accent-grad p-[13px] font-display text-[1.08rem] text-white shadow-accent-btn [transition:transform_.15s_ease,box-shadow_.2s_ease] hover:-translate-y-0.5 hover:shadow-accent-btn-hover active:translate-y-0 active:scale-[.98]";
const BACK = "mt-0.5 p-1.5 text-[.86rem] text-ink-soft hover:text-ink";

export default function AuthGate() {
  const { lang, setLang } = useApp();
  const { boot, finishAuth } = useAuth();

  const tt = (key, vars) => {
    let s = AUTH_TEXT[lang][key] ?? AUTH_TEXT.en[key] ?? key;
    if (vars) for (const k in vars) s = s.split(`{${k}}`).join(vars[k]);
    return s;
  };

  const [view, setView] = useState("login"); // login | register | forgot | reset
  const [msg, setMsg] = useState(null);
  const [resetToken, setResetToken] = useState("");

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [remember, setRemember] = useState(true);

  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPw, setRegPw] = useState("");
  const [regConfirm, setRegConfirm] = useState("");

  const [forgotEmail, setForgotEmail] = useState("");
  const [resetPw, setResetPw] = useState("");
  const [resetConfirm, setResetConfirm] = useState("");

  // เติมอีเมลที่เคยจดจำไว้
  useEffect(() => {
    const remembered = localStorage.getItem(STORE.remember);
    if (remembered) {
      setLoginEmail(remembered);
      setRemember(true);
    }
  }, []);

  // ลิงก์ยืนยัน/รีเซ็ตจาก URL (AuthProvider ตรวจให้แล้ว)
  useEffect(() => {
    setView(boot.view);
    setMsg(boot.msg);
    setResetToken(boot.resetToken);
    if (boot.email) setLoginEmail(boot.email);
  }, [boot]);

  function showView(next) {
    setView(next);
    setMsg(null);
  }

  // ---------- ลงทะเบียน ----------
  async function onRegister(e) {
    e.preventDefault();
    const name = regName.trim();
    const email = regEmail.trim().toLowerCase();

    if (!name || !email || !regPw || !regConfirm) return setMsg({ type: "error", key: "fillAll" });
    if (name.length < 2 || name.length > 60) return setMsg({ type: "error", key: "nameLen" });
    if (!emailRe.test(email)) return setMsg({ type: "error", key: "badEmail" });
    if (!pwPolicyOk(regPw)) return setMsg({ type: "error", key: "pwPolicy" });
    if (regPw !== regConfirm) return setMsg({ type: "error", key: "mismatch" });

    const { ok, status, data } = await api("/api/auth/register", {
      method: "POST",
      body: { name, email, password: regPw },
    });
    if (!ok) return setMsg({ type: "error", key: authErrorKey(status, data) });

    setRegName(""); setRegEmail(""); setRegPw(""); setRegConfirm("");
    // ต้องยืนยันอีเมลก่อน → ไปหน้า login แล้วโชว์ลิงก์ยืนยัน (โหมดสาธิต)
    setView("login");
    setLoginEmail(email);
    if (data && data.verifyToken) {
      setMsg({
        type: "ok",
        noteKey: "verifyDemoNote",
        url: baseUrl() + "?verify=" + data.verifyToken,
        linkKey: "verifyOpenLink",
      });
    } else {
      setMsg({ type: "ok", key: "registered" });
    }
  }

  // ---------- เข้าสู่ระบบ ----------
  async function onLogin(e) {
    e.preventDefault();
    const email = loginEmail.trim().toLowerCase();
    if (!email || !loginPw) return setMsg({ type: "error", key: "fillAll" });

    const { ok, status, data } = await api("/api/auth/login", {
      method: "POST",
      body: { email, password: loginPw },
    });

    if (!ok) {
      if (status === 403 && data && data.error === "email_not_verified") {
        return setMsg({ type: "error", key: "emailNotVerified", resendEmail: email });
      }
      return setMsg({ type: "error", key: authErrorKey(status, data) });
    }

    setLoginEmail(""); setLoginPw("");
    setMsg({ type: "ok", key: "welcome", vars: { name: data.user.name || data.user.email } });
    setTimeout(() => finishAuth(data, remember), 400); // ให้ทันอ่านคำต้อนรับก่อนม่านเปิด
  }

  // อีเมลยังไม่ยืนยัน → ส่งลิงก์อีกครั้ง
  async function resendVerify(email) {
    const { data } = await api("/api/auth/resend-verify", { method: "POST", body: { email } });
    if (data && data.verifyToken) {
      setMsg({
        type: "ok",
        noteKey: "verifyDemoNote",
        url: baseUrl() + "?verify=" + data.verifyToken,
        linkKey: "verifyOpenLink",
      });
    } else {
      setMsg({ type: "ok", key: "verifySent" });
    }
  }

  // ---------- ลืมรหัสผ่าน ----------
  async function onForgot(e) {
    e.preventDefault();
    const email = forgotEmail.trim().toLowerCase();
    if (!emailRe.test(email)) return setMsg({ type: "error", key: "badEmail" });

    const { status, data } = await api("/api/auth/request-reset", {
      method: "POST",
      body: { email },
    });
    if (status === 0) return setMsg({ type: "error", key: "serverDown" });
    if (data && data.resetToken) {
      setMsg({
        type: "ok",
        noteKey: "resetDemoNote",
        url: baseUrl() + "?reset=" + data.resetToken,
        linkKey: "resetOpenLink",
      });
    } else {
      setMsg({ type: "ok", key: "resetIfExists" });
    }
  }

  async function onReset(e) {
    e.preventDefault();
    if (!resetToken) return showView("login");
    if (!pwPolicyOk(resetPw)) return setMsg({ type: "error", key: "pwPolicy" });
    if (resetPw !== resetConfirm) return setMsg({ type: "error", key: "mismatch" });

    const { ok, status, data } = await api("/api/auth/reset", {
      method: "POST",
      body: { token: resetToken, password: resetPw },
    });
    if (status === 0) return setMsg({ type: "error", key: "serverDown" });
    if (!ok) return setMsg({ type: "error", key: "resetExpired" });

    setResetToken("");
    try {
      history.replaceState(null, "", baseUrl());
    } catch {
      /* ignore */
    }
    setResetPw(""); setResetConfirm("");
    setView("login");
    if (data && data.email) setLoginEmail(data.email);
    setMsg({ type: "ok", key: "resetDone" });
  }

  const isPanel = view === "forgot" || view === "reset";

  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in-md items-center justify-center overflow-y-auto bg-auth-bg px-4 py-6">
      <AuthAura />

      <div className="relative z-[2] w-full max-w-[400px] animate-pop-in-slow overflow-hidden rounded-card border border-gold/35 bg-surface px-7 pb-[26px] pt-[34px] text-center shadow-auth-card">
        {/* เส้นทองด้านบนการ์ด */}
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-gold-line" />

        <div
          role="group"
          aria-label="Language"
          className="absolute right-4 top-4 inline-flex gap-[3px] rounded-full bg-cream p-1"
        >
          {["en", "th"].map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => {
                setLang(code);
                setMsg(null);
              }}
              className={`rounded-full px-2.5 py-1 text-[.8rem] ${
                lang === code ? "bg-gold text-white" : "text-ink-soft"
              }`}
            >
              {code === "en" ? "EN" : "ไทย"}
            </button>
          ))}
        </div>

        <div className="mb-5">
          <span className="relative mx-auto mb-2 flex h-16 w-16 animate-pulse-soft items-center justify-center rounded-full text-[2rem] text-gold">
            <span
              aria-hidden="true"
              className="absolute -z-10 animate-halo rounded-full bg-halo"
              style={{ inset: "-6px" }}
            />
            <span
              aria-hidden="true"
              className="absolute inset-[3px] -z-10 rounded-full bg-mark-core"
            />
            ✦
          </span>
          <h2 className="mt-1.5 font-display text-[1.7rem] text-ink">Selene</h2>
          <p className="mt-1 text-[.95rem] text-ink-soft">{tt("subtitle")}</p>
        </div>

        {!isPanel && (
          <div role="tablist" className="mb-5 inline-flex gap-1 rounded-full bg-cream p-[5px]">
            {[
              { id: "login", label: tt("login") },
              { id: "register", label: tt("register") },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                onClick={() => showView(tab.id)}
                className={`rounded-full px-6 py-2 text-[.98rem] transition-all duration-200 ${
                  view === tab.id ? "bg-accent text-white shadow-accent" : "text-ink-soft"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {/* ---------- เข้าสู่ระบบ ---------- */}
        {view === "login" && (
          <form className="flex flex-col gap-3 text-left" onSubmit={onLogin} noValidate>
            <div className={FIELD}>
              <label className={LABEL} htmlFor="loginEmail">{tt("email")}</label>
              <input
                id="loginEmail" type="email" autoComplete="email" placeholder="you@email.com"
                className={INPUT} value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
              />
            </div>
            <div className={FIELD}>
              <label className={LABEL} htmlFor="loginPassword">{tt("password")}</label>
              <input
                id="loginPassword" type="password" autoComplete="current-password" placeholder="••••••••"
                className={INPUT} value={loginPw}
                onChange={(e) => setLoginPw(e.target.value)}
              />
            </div>

            <label className="group mx-0.5 mt-0.5 flex cursor-pointer select-none items-center gap-[9px] text-[.86rem] text-ink-soft">
              <input
                type="checkbox" className="peer pointer-events-none absolute opacity-0"
                checked={remember} onChange={(e) => setRemember(e.target.checked)}
              />
              <span className="inline-flex h-5 w-5 flex-none items-center justify-center rounded-[7px] border-[1.5px] border-cream-deep bg-field text-[.78rem] text-white transition-all duration-200 peer-checked:border-accent-deep peer-checked:bg-accent-deep peer-focus-visible:shadow-[0_0_0_3px_rgba(216,182,106,.35)] [&>i]:scale-0 [&>i]:transition-transform [&>i]:duration-200 [&>i]:ease-check peer-checked:[&>i]:scale-100">
                <i className="not-italic">✓</i>
              </span>
              <span>{tt("remember")}</span>
            </label>

            <button type="submit" className={SUBMIT}>{tt("loginBtn")}</button>
            <button
              type="button"
              onClick={() => showView("forgot")}
              className="-mt-1 self-end px-0.5 pt-0 text-[.82rem] text-ink-soft underline hover:text-accent-deep"
            >
              {tt("forgotLink")}
            </button>
          </form>
        )}

        {/* ---------- ลงทะเบียน ---------- */}
        {view === "register" && (
          <form className="flex flex-col gap-3 text-left" onSubmit={onRegister} noValidate>
            <div className={FIELD}>
              <label className={LABEL} htmlFor="regName">{tt("name")}</label>
              <input
                id="regName" type="text" autoComplete="name" placeholder="Your name"
                className={INPUT} value={regName} onChange={(e) => setRegName(e.target.value)}
              />
            </div>
            <div className={FIELD}>
              <label className={LABEL} htmlFor="regEmail">{tt("email")}</label>
              <input
                id="regEmail" type="email" autoComplete="email" placeholder="you@email.com"
                className={INPUT} value={regEmail} onChange={(e) => setRegEmail(e.target.value)}
              />
            </div>
            <div className={FIELD}>
              <label className={LABEL} htmlFor="regPassword">{tt("password")}</label>
              <input
                id="regPassword" type="password" autoComplete="new-password" placeholder={tt("pwHint")}
                className={INPUT} value={regPw} onChange={(e) => setRegPw(e.target.value)}
              />
            </div>
            <div className={FIELD}>
              <label className={LABEL} htmlFor="regConfirm">{tt("confirm")}</label>
              <input
                id="regConfirm" type="password" autoComplete="new-password" placeholder="Repeat password"
                className={INPUT} value={regConfirm} onChange={(e) => setRegConfirm(e.target.value)}
              />
            </div>
            <button type="submit" className={SUBMIT}>{tt("regBtn")}</button>
          </form>
        )}

        {/* ---------- ลืมรหัสผ่าน: ขอลิงก์รีเซ็ต ---------- */}
        {view === "forgot" && (
          <form className="flex flex-col gap-3 text-left" onSubmit={onForgot} noValidate>
            <p className="text-center font-display text-[1.15rem] text-ink">{tt("forgotHeading")}</p>
            <p className="-mt-1 text-center text-[.86rem] leading-[1.45] text-ink-soft">{tt("forgotSub")}</p>
            <div className={FIELD}>
              <label className={LABEL} htmlFor="forgotEmail">{tt("email")}</label>
              <input
                id="forgotEmail" type="email" autoComplete="email" placeholder="you@email.com"
                className={INPUT} value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)}
              />
            </div>
            <button type="submit" className={SUBMIT}>{tt("sendReset")}</button>
            <button type="button" className={BACK} onClick={() => showView("login")}>
              {tt("backToLogin")}
            </button>
          </form>
        )}

        {/* ---------- ตั้งรหัสผ่านใหม่ (เปิดจากลิงก์รีเซ็ต) ---------- */}
        {view === "reset" && (
          <form className="flex flex-col gap-3 text-left" onSubmit={onReset} noValidate>
            <p className="text-center font-display text-[1.15rem] text-ink">{tt("resetHeading")}</p>
            <div className={FIELD}>
              <label className={LABEL} htmlFor="resetPassword">{tt("newPassword")}</label>
              <input
                id="resetPassword" type="password" autoComplete="new-password" placeholder={tt("pwHint")}
                className={INPUT} value={resetPw} onChange={(e) => setResetPw(e.target.value)}
              />
            </div>
            <div className={FIELD}>
              <label className={LABEL} htmlFor="resetConfirm">{tt("confirmNewPassword")}</label>
              <input
                id="resetConfirm" type="password" autoComplete="new-password" placeholder="Repeat password"
                className={INPUT} value={resetConfirm} onChange={(e) => setResetConfirm(e.target.value)}
              />
            </div>
            <button type="submit" className={SUBMIT}>{tt("doReset")}</button>
            <button type="button" className={BACK} onClick={() => showView("login")}>
              {tt("backToLogin")}
            </button>
          </form>
        )}

        {/* ---------- ข้อความแจ้งผล ---------- */}
        <div
          aria-live="polite"
          className={`mb-1 mt-3 min-h-[18px] text-[.86rem] leading-[1.4] ${
            msg?.type === "error" ? "text-[#c98a8a]" : "text-[#7ba05b]"
          }`}
        >
          {msg?.noteKey ? (
            <>
              {tt(msg.noteKey)}
              <br />
              <a
                href={msg.url}
                className="mt-1.5 inline-block break-all font-semibold text-accent-deep"
              >
                {tt(msg.linkKey)} ↗
              </a>
            </>
          ) : msg?.resendEmail ? (
            <>
              {tt("emailNotVerified")}{" "}
              <button
                type="button"
                onClick={() => resendVerify(msg.resendEmail)}
                className="font-semibold text-accent-deep underline"
              >
                {tt("resendVerify")}
              </button>
            </>
          ) : msg ? (
            tt(msg.key, msg.vars)
          ) : null}
        </div>

        {/* ---------- เข้าสู่ระบบด้วยผู้ให้บริการอื่น (เฟส 2) ---------- */}
        {!isPanel && (
          <div>
            <div className="my-3.5 flex items-center gap-3 text-[.82rem] text-ink-soft before:h-px before:flex-1 before:bg-cream-deep before:content-[''] after:h-px after:flex-1 after:bg-cream-deep after:content-['']">
              <span>{tt("or")}</span>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setMsg({ type: "error", key: "oauthPhase2", vars: { p: "Google" } })}
                className="flex items-center justify-center gap-2.5 rounded-[14px] border border-cream-deep bg-field p-[11px] text-[.98rem] text-ink [transition:transform_.15s_ease,box-shadow_.2s_ease,background_.2s_ease] hover:-translate-y-px hover:shadow-chip"
              >
                <span aria-hidden="true" className="inline-flex h-[22px] w-[22px] flex-none items-center justify-center">
                  <svg viewBox="0 0 48 48" width="20" height="20" className="block">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.28-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                </span>
                <span>{tt("google")}</span>
              </button>

              <button
                type="button"
                onClick={() => setMsg({ type: "error", key: "oauthPhase2", vars: { p: "Facebook" } })}
                className="flex items-center justify-center gap-2.5 rounded-[14px] border border-cream-deep bg-field p-[11px] text-[.98rem] text-ink [transition:transform_.15s_ease,box-shadow_.2s_ease,background_.2s_ease] hover:-translate-y-px hover:shadow-chip"
              >
                <span aria-hidden="true" className="inline-flex h-[22px] w-[22px] flex-none items-center justify-center">
                  <svg viewBox="0 0 24 24" width="22" height="22" className="block">
                    <path fill="#1877F2" d="M24 12c0-6.627-5.373-12-12-12S0 5.373 0 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874V12h3.328l-.532 3.469h-2.796v8.385C19.612 22.954 24 17.99 24 12z" />
                  </svg>
                </span>
                <span>{tt("facebook")}</span>
              </button>
            </div>
          </div>
        )}

        <p className="mt-[18px] text-[.76rem] leading-[1.5] text-ink-soft">{tt("foot")}</p>
      </div>
    </div>
  );
}
