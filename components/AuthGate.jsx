"use client";

/* =====================================================================
   AuthGate — หน้ากั้นก่อนเข้าใช้งาน: เข้าสู่ระบบ / ลงทะเบียน / ลืมรหัสผ่าน / ตั้งรหัสใหม่
   เปิด 2FA ไว้ → หลังรหัสผ่านถูก backend ตอบ { mfaRequired, mfaToken } (ยังไม่ออก token)
   → ขั้นที่สอง (view "mfa"): รหัส 6 หลักจากแอป หรือรหัสกู้คืน → POST /api/auth/login/mfa
   ===================================================================== */

import LegalModal from "./LegalModal";
import { useEffect, useRef, useState } from "react";
import AuthAura from "./AuthAura";
import { Sky } from "./Background";
import { PasswordHints, PasswordInput } from "./ui/PasswordInput";
import OtpInput, { OTP_LENGTH } from "./ui/OtpInput";
import { useApp } from "@/context/AppContext";
import { baseUrl, useAuth } from "@/context/AuthContext";
import { useConfig } from "@/context/ConfigContext";
import { api } from "@/lib/api";
import { AUTH_TEXT, authErrorKey, emailRe, pwPolicyOk } from "@/lib/authText";
import LangSwitch from "./LangSwitch";
import { track } from "@/lib/analytics";

const FIELD = "flex flex-col gap-[5px]";
const LABEL = "pl-1 text-[.82rem] text-ink-soft";
const INPUT =
  "w-full rounded-[14px] border border-cream-deep bg-field px-4 py-3 font-body text-[.95rem] text-ink outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-ink-soft focus:border-accent-deep focus:shadow-[0_0_0_4px_rgba(236,79,128,.18)] aria-[invalid=true]:border-rev";
const SUBMIT =
  "mt-1 w-full rounded-[14px] bg-accent-grad p-[13px] font-display text-[1.02rem] font-semibold text-white shadow-accent-btn [transition:transform_.15s_ease,box-shadow_.2s_ease] enabled:hover:-translate-y-0.5 enabled:hover:shadow-accent-btn-hover enabled:active:translate-y-0 enabled:active:scale-[.98] disabled:cursor-wait disabled:opacity-75";
const BACK = "mt-0.5 min-h-[40px] p-1.5 text-[.86rem] text-ink-soft hover:text-ink";
const MSG_ID = "auth-msg";

export default function AuthGate() {
  const { lang } = useApp();
  const { boot, finishAuth } = useAuth();
  const { config } = useConfig();

  const tt = (key, vars) => {
    let s = AUTH_TEXT[lang][key] ?? AUTH_TEXT.en[key] ?? key;
    if (vars) for (const k in vars) s = s.split(`{${k}}`).join(vars[k]);
    return s;
  };

  const [view, setView] = useState("login"); // login | register | forgot | reset | mfa
  const [msg, setMsg] = useState(null);
  const [resetToken, setResetToken] = useState("");

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [remember, setRemember] = useState(true);

  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPw, setRegPw] = useState("");
  const [regConfirm, setRegConfirm] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false); // PDPA: ต้องติ๊กเอง ห้ามติ๊กไว้ให้
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [legalDoc, setLegalDoc] = useState(null); // "privacy" | "terms" | null

  // ขั้นที่สองของการล็อกอิน (2FA) — mfaToken อายุ 5 นาที ใช้ได้ครั้งเดียว
  const [mfaToken, setMfaToken] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");

  const [forgotEmail, setForgotEmail] = useState("");
  const [resetPw, setResetPw] = useState("");
  const [resetConfirm, setResetConfirm] = useState("");

  // กันกดส่งซ้ำ: ref กันการกดรัวก่อน state อัปเดต · busy ใช้ปิดปุ่ม + เปลี่ยนข้อความปุ่ม
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  async function once(fn) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await fn();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  // ข้อผิดพลาดที่ผูกกับช่องกรอก (msg.field = id ของช่อง) → ย้ายโฟกัสไปช่องนั้น
  useEffect(() => {
    if (msg?.type !== "error" || !msg.field) return;
    const el = document.getElementById(msg.field);
    el?.focus();
  }, [msg]);
  const invalidProps = (id) =>
    msg?.type === "error" && msg.field === id ? { "aria-invalid": true, "aria-describedby": MSG_ID } : {};

  // ทุกช่องเริ่มต้นว่างเสมอ เห็นแค่ข้อความจาง ๆ (placeholder) ไม่ต้องลบก่อนพิมพ์
  // ยกเว้นตอนกลับมาจากลิงก์ยืนยันอีเมล/รีเซ็ตรหัส ที่เติมอีเมลให้เพราะรู้อยู่แล้วว่าเป็นใคร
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
  const err = (key, field, extra) => setMsg({ type: "error", key, field, ...(extra || {}) });

  // ---------- ลงทะเบียน ----------
  function onRegister(e) {
    e.preventDefault();
    return once(doRegister);
  }
  async function doRegister() {
    const name = regName.trim();
    const email = regEmail.trim().toLowerCase();

    if (!name) return err("fillAll", "regName");
    if (!email) return err("fillAll", "regEmail");
    if (!regPw) return err("fillAll", "regPassword");
    if (!regConfirm) return err("fillAll", "regConfirm");
    if (name.length < 2 || name.length > 60) return err("nameLen", "regName");
    if (!emailRe.test(email)) return err("badEmail", "regEmail");
    if (!pwPolicyOk(regPw)) return err("pwPolicy", "regPassword");
    if (regPw !== regConfirm) return err("mismatch", "regConfirm");
    if (!acceptTerms) return err("termsRequired", "regTerms");

    const { ok, status, data } = await api("/api/auth/register", {
      method: "POST",
      body: { name, email, password: regPw, acceptTerms: true, marketingOptIn, lang },
    });
    if (!ok) {
      const code = data?.error;
      const field =
        code === "exists" || code === "bad_email" ? "regEmail" : code?.startsWith?.("pw_") ? "regPassword" : code?.startsWith?.("name_") ? "regName" : undefined;
      return err(code === "terms_required" ? "termsRequired" : authErrorKey(status, data), field);
    }

    track("signup");
    setRegName(""); setRegEmail(""); setRegPw(""); setRegConfirm(""); setAcceptTerms(false); setMarketingOptIn(false);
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
  function onLogin(e) {
    e.preventDefault();
    return once(doLogin);
  }
  async function doLogin() {
    const email = loginEmail.trim().toLowerCase();
    if (!email) return err("fillAll", "loginEmail");
    if (!loginPw) return err("fillAll", "loginPassword");

    const { ok, status, data } = await api("/api/auth/login", {
      method: "POST",
      // remember = ให้ backend ตั้ง cookie แบบอยู่ 30 วัน (ไม่ติ๊ก = หายเมื่อปิดเบราว์เซอร์)
      body: { email, password: loginPw, remember: remember !== false },
    });

    if (!ok) {
      if (status === 403 && data && data.error === "email_not_verified") {
        return setMsg({ type: "error", key: "emailNotVerified", resendEmail: email });
      }
      if (data?.error === "account_suspended") return err("accountSuspended", undefined, { note: data.reason || "" });
      return err(authErrorKey(status, data), data?.error === "invalid_credentials" ? "loginPassword" : undefined);
    }

    // เปิด 2FA ไว้ → ไปขั้นที่สอง (ยังไม่ได้ token)
    if (data?.mfaRequired && data.mfaToken) {
      setLoginPw("");
      setMfaToken(data.mfaToken);
      setMfaCode(""); setRecoveryCode(""); setUseRecovery(false);
      setView("mfa");
      setMsg(null);
      return;
    }
    await welcome(data);
  }

  async function welcome(data) {
    setLoginEmail(""); setLoginPw("");
    setMfaToken(""); setMfaCode(""); setRecoveryCode("");
    setMsg({ type: "ok", key: "welcome", vars: { name: data.user.name || data.user.email } });
    // ให้ทันอ่านคำต้อนรับก่อนม่านเปิด — ปุ่มยังล็อกไว้ระหว่างรอ
    await new Promise((r) => setTimeout(r, 400));
    finishAuth(data, remember);
  }

  // ---------- ขั้นที่สอง: รหัสจากแอป / รหัสกู้คืน ----------
  function onMfa(e) {
    e?.preventDefault();
    return once(() => doMfa());
  }
  async function doMfa(codeArg) {
    const code = codeArg ?? mfaCode;
    const rc = recoveryCode.trim();
    if (useRecovery ? !rc : code.length !== OTP_LENGTH) return err(useRecovery ? "fillAll" : "invalidCode", useRecovery ? "mfaRecovery" : "mfaCode");
    const { ok, status, data } = await api("/api/auth/login/mfa", {
      method: "POST",
      body: useRecovery ? { mfaToken, recoveryCode: rc } : { mfaToken, code },
    });
    if (ok && data?.accessToken) return welcome(data);
    const e = data?.error;
    if (e === "invalid_code") {
      if (useRecovery) setRecoveryCode("");
      else setMfaCode("");
      return err("invalidCode", useRecovery ? "mfaRecovery" : "mfaCode");
    }
    // หมดเวลา / ใช้ไปแล้ว / ลองผิดครบ / ถูกล็อก → กลับไปเริ่มที่รหัสผ่านใหม่
    if (e === "mfa_expired" || e === "account_locked" || e === "account_suspended") {
      setMfaToken("");
      setView("login");
      if (e === "account_suspended") return err("accountSuspended", undefined, { note: data.reason || "" });
      return err(e === "mfa_expired" ? "mfaExpired" : "accountLocked");
    }
    return err(authErrorKey(status, data));
  }

  // อีเมลยังไม่ยืนยัน → ส่งลิงก์อีกครั้ง
  const resendVerify = (email) => once(() => doResend(email));
  async function doResend(email) {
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
  function onForgot(e) {
    e.preventDefault();
    return once(doForgot);
  }
  async function doForgot() {
    const email = forgotEmail.trim().toLowerCase();
    if (!emailRe.test(email)) return err("badEmail", "forgotEmail");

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

  function onReset(e) {
    e.preventDefault();
    return once(doReset);
  }
  async function doReset() {
    if (!resetToken) return showView("login");
    if (!pwPolicyOk(resetPw)) return err("pwPolicy", "resetPassword");
    if (resetPw !== resetConfirm) return err("mismatch", "resetConfirm");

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

  const isPanel = view === "forgot" || view === "reset" || view === "mfa";

  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in-md items-start justify-center overflow-y-auto bg-auth-bg px-4 py-6 sm:items-center">
      <Sky />
      <AuthAura />

      <main className="relative z-[2] my-auto w-full max-w-[400px] animate-pop-in-slow overflow-hidden rounded-[28px] border border-white/20 bg-surface px-6 pb-[26px] pt-[34px] text-center shadow-auth-card sm:px-7">
        {/* เส้นทองด้านบนการ์ด */}
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-gold-line" />

        <LangSwitch className="!absolute right-4 top-4 z-[3]" onChange={() => setMsg(null)} />

        <div className="mb-5">
          <span aria-hidden="true" className="relative mx-auto mb-2 flex h-16 w-16 animate-pulse-soft items-center justify-center rounded-full text-[2rem] text-gold">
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
          <h1 className="mt-1.5 font-display text-[1.9rem] font-semibold tracking-[-0.03em] text-ink">Selene</h1>
          <p className="mt-1 text-[.95rem] text-ink-soft">{tt("subtitle")}</p>
        </div>

        {!isPanel && (
          <div role="group" aria-label={tt("subtitle")} className="mb-5 inline-flex gap-1 rounded-full bg-cream p-[5px]">
            {[
              { id: "login", label: tt("login") },
              { id: "register", label: tt("register") },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={view === tab.id}
                onClick={() => showView(tab.id)}
                className={`min-h-[40px] rounded-full px-6 py-2 text-[.98rem] transition-all duration-200 ${
                  view === tab.id ? "bg-accent-grad text-white shadow-accent" : "text-ink-soft"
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
                id="loginEmail" name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
                placeholder={tt("phEmail")} className={INPUT} value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)} {...invalidProps("loginEmail")}
              />
            </div>
            <div className={FIELD}>
              <label className={LABEL} htmlFor="loginPassword">{tt("password")}</label>
              <PasswordInput
                lang={lang} id="loginPassword" name="password" autoComplete="current-password" placeholder={tt("phPassword")}
                className={INPUT} value={loginPw}
                onChange={(e) => setLoginPw(e.target.value)} {...invalidProps("loginPassword")}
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

            <button type="submit" className={SUBMIT} disabled={busy} aria-busy={busy}>
              {busy ? tt("loggingIn") : tt("loginBtn")}
            </button>
            <button
              type="button"
              onClick={() => showView("forgot")}
              className="-mt-1 min-h-[36px] self-end px-0.5 pt-0 text-[.82rem] text-ink-soft underline hover:text-accent-deep"
            >
              {tt("forgotLink")}
            </button>
          </form>
        )}

        {/* ---------- ขั้นที่สอง: ยืนยันตัวตนสองชั้น ---------- */}
        {view === "mfa" && (
          <form className="flex flex-col gap-3 text-left" onSubmit={onMfa} noValidate>
            <p className="text-center font-display text-[1.15rem] text-ink">{tt("mfaHeading")}</p>
            <p className="-mt-1 text-center text-[.86rem] leading-[1.45] text-ink-soft">{tt(useRecovery ? "mfaRecoverySub" : "mfaSub")}</p>
            {useRecovery ? (
              <div className={FIELD}>
                <label className={LABEL} htmlFor="mfaRecovery">{tt("mfaRecoveryLabel")}</label>
                <input
                  id="mfaRecovery" name="recovery-code" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={24}
                  placeholder={tt("phRecovery")} className={`${INPUT} text-center font-mono tracking-wider`} value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)} autoFocus {...invalidProps("mfaRecovery")}
                />
              </div>
            ) : (
              <div className={FIELD}>
                <label className={LABEL} htmlFor="mfaCode">{tt("mfaCode")}</label>
                <OtpInput
                  id="mfaCode" name="one-time-code" className={INPUT} value={mfaCode} onChange={setMfaCode} autoFocus
                  onComplete={(v) => once(() => doMfa(v))} {...invalidProps("mfaCode")}
                />
              </div>
            )}
            <button type="submit" className={SUBMIT} disabled={busy} aria-busy={busy}>
              {busy ? tt("mfaVerifying") : tt("mfaVerifyBtn")}
            </button>
            <button
              type="button"
              className="min-h-[40px] p-1.5 text-[.86rem] text-accent-deep underline underline-offset-2"
              onClick={() => {
                setUseRecovery((v) => !v);
                setMsg(null);
              }}
            >
              {tt(useRecovery ? "mfaUseApp" : "mfaUseRecovery")}
            </button>
            <button type="button" className={BACK} onClick={() => (setMfaToken(""), showView("login"))}>
              {tt("backToLogin")}
            </button>
          </form>
        )}

        {/* ---------- ลงทะเบียน ---------- */}
        {view === "register" && config.signupsOpen === false && (
          <p role="status" className="rounded-[14px] border border-gold/60 bg-gold/10 px-4 py-3 text-[.92rem] leading-relaxed text-ink">
            {tt("signupsClosed")}
          </p>
        )}
        {view === "register" && config.signupsOpen !== false && (
          <form className="flex flex-col gap-3 text-left" onSubmit={onRegister} noValidate>
            <div className={FIELD}>
              <label className={LABEL} htmlFor="regName">{tt("name")}</label>
              <input
                id="regName" name="name" type="text" autoComplete="name" placeholder={tt("phName")}
                className={INPUT} value={regName} onChange={(e) => setRegName(e.target.value)} {...invalidProps("regName")}
              />
            </div>
            <div className={FIELD}>
              <label className={LABEL} htmlFor="regEmail">{tt("email")}</label>
              <input
                id="regEmail" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
                placeholder={tt("phEmail")} className={INPUT} value={regEmail} onChange={(e) => setRegEmail(e.target.value)} {...invalidProps("regEmail")}
              />
            </div>
            <div className={FIELD}>
              <label className={LABEL} htmlFor="regPassword">{tt("password")}</label>
              <PasswordInput
                lang={lang} id="regPassword" name="new-password" autoComplete="new-password" placeholder={tt("pwHint")}
                className={INPUT} value={regPw} onChange={(e) => setRegPw(e.target.value)}
                {...invalidProps("regPassword")}
                aria-describedby={`reg-rules${msg?.field === "regPassword" ? " " + MSG_ID : ""}`}
              />
              <PasswordHints id="reg-rules" value={regPw} lang={lang} />
            </div>
            <div className={FIELD}>
              <label className={LABEL} htmlFor="regConfirm">{tt("confirm")}</label>
              <PasswordInput
                lang={lang} id="regConfirm" name="confirm-password" autoComplete="new-password" placeholder={tt("phRepeat")}
                className={INPUT} value={regConfirm} onChange={(e) => setRegConfirm(e.target.value)} {...invalidProps("regConfirm")}
              />
            </div>
            <label className="flex items-start gap-2 pl-1 text-[.84rem] leading-snug text-ink">
              <input id="regTerms" type="checkbox" className="mt-[3px] h-4 w-4 flex-none accent-[#d2366a]" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} {...invalidProps("regTerms")} />
              <span>
                {tt("acceptPrefix")}{" "}
                <button type="button" onClick={() => setLegalDoc("terms")} className="text-accent-deep underline underline-offset-2">{tt("termsLink")}</button>{" "}
                {tt("and")}{" "}
                <button type="button" onClick={() => setLegalDoc("privacy")} className="text-accent-deep underline underline-offset-2">{tt("privacyLink")}</button>
              </span>
            </label>
            <label className="flex items-start gap-2 pl-1 text-[.84rem] leading-snug text-ink-soft">
              <input type="checkbox" className="mt-[3px] h-4 w-4 flex-none accent-[#d2366a]" checked={marketingOptIn} onChange={(e) => setMarketingOptIn(e.target.checked)} />
              <span>{tt("marketingOpt")}</span>
            </label>
            <button type="submit" className={SUBMIT} disabled={busy} aria-busy={busy}>
              {busy ? tt("creating") : tt("regBtn")}
            </button>
          </form>
        )}
        {legalDoc && <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />}

        {/* ---------- ลืมรหัสผ่าน: ขอลิงก์รีเซ็ต ---------- */}
        {view === "forgot" && (
          <form className="flex flex-col gap-3 text-left" onSubmit={onForgot} noValidate>
            <p className="text-center font-display text-[1.15rem] text-ink">{tt("forgotHeading")}</p>
            <p className="-mt-1 text-center text-[.86rem] leading-[1.45] text-ink-soft">{tt("forgotSub")}</p>
            <div className={FIELD}>
              <label className={LABEL} htmlFor="forgotEmail">{tt("email")}</label>
              <input
                id="forgotEmail" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
                placeholder={tt("phEmail")} className={INPUT} value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)}
                {...invalidProps("forgotEmail")}
              />
            </div>
            <button type="submit" className={SUBMIT} disabled={busy} aria-busy={busy}>
              {busy ? tt("sending") : tt("sendReset")}
            </button>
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
              <PasswordInput
                lang={lang} id="resetPassword" name="new-password" autoComplete="new-password" placeholder={tt("pwHint")}
                className={INPUT} value={resetPw} onChange={(e) => setResetPw(e.target.value)}
                {...invalidProps("resetPassword")}
                aria-describedby={`reset-rules${msg?.field === "resetPassword" ? " " + MSG_ID : ""}`}
              />
              <PasswordHints id="reset-rules" value={resetPw} lang={lang} />
            </div>
            <div className={FIELD}>
              <label className={LABEL} htmlFor="resetConfirm">{tt("confirmNewPassword")}</label>
              <PasswordInput
                lang={lang} id="resetConfirm" name="confirm-password" autoComplete="new-password" placeholder={tt("phRepeat")}
                className={INPUT} value={resetConfirm} onChange={(e) => setResetConfirm(e.target.value)}
                {...invalidProps("resetConfirm")}
              />
            </div>
            <button type="submit" className={SUBMIT} disabled={busy} aria-busy={busy}>
              {busy ? tt("saving") : tt("doReset")}
            </button>
            <button type="button" className={BACK} onClick={() => showView("login")}>
              {tt("backToLogin")}
            </button>
          </form>
        )}

        {/* ---------- ข้อความแจ้งผล ---------- */}
        <div
          id={MSG_ID}
          role={msg?.type === "error" ? "alert" : "status"}
          className={`mb-1 mt-3 min-h-[18px] text-[.86rem] leading-[1.4] ${
            msg?.type === "error" ? "text-rev" : "text-ok"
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
                disabled={busy}
                className="font-semibold text-accent-deep underline disabled:opacity-60"
              >
                {tt("resendVerify")}
              </button>
            </>
          ) : msg ? (
            <>
              {tt(msg.key, msg.vars)}
              {msg.note && (
                <>
                  <br />
                  {tt("suspendedReason", { reason: msg.note })}
                </>
              )}
            </>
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
      </main>
    </div>
  );
}
