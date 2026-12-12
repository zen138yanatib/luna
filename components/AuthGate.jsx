"use client";

/* =====================================================================
   AuthGate — หน้ากั้นก่อนเข้าใช้งาน: เข้าสู่ระบบ / ลงทะเบียน / ลืมรหัสผ่าน / ตั้งรหัสใหม่
   เปิด 2FA ไว้ → หลังรหัสผ่านถูก backend ตอบ { mfaRequired, mfaToken } (ยังไม่ออก token)
   → ขั้นที่สอง (view "mfa"): รหัส 6 หลักจากแอป หรือรหัสกู้คืน → POST /api/auth/login/mfa
   เข้าสู่ระบบด้วย Google/Facebook/LINE (OAuthButtons) → กลับมาที่ #oauth=… (AuthContext อ่านให้)
   • บัญชีใหม่ → view "oauthConsent": ยอมรับข้อกำหนดก่อน → POST /api/auth/oauth/complete
   • เปิด 2FA → view "mfa" พร้อม mfaToken จาก backend (ขั้นตอนเดียวกับล็อกอินด้วยรหัสผ่าน)
   ===================================================================== */

import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, Info, KeyRound, MoonStar, ShieldCheck, Sparkles } from "lucide-react";
import LegalModal from "./LegalModal";
import AuthAura from "./AuthAura";
import { Sky } from "./Background";
import MoonPhase, { useMoon } from "./fx/MoonPhase";
import { Button, Segmented } from "./ui/kit";
import { Checkbox, FieldError, INPUT_CLS, Label } from "./ui/Field";
import { PasswordHints, PasswordInput } from "./ui/PasswordInput";
import OtpInput, { OTP_LENGTH } from "./ui/OtpInput";
import { useApp } from "@/context/AppContext";
import { baseUrl, useAuth } from "@/context/AuthContext";
import { useConfig } from "@/context/ConfigContext";
import { api } from "@/lib/api";
import { AUTH_TEXT, authErrorKey, emailRe, pwPolicyOk } from "@/lib/authText";
import { CHROME_TEXT } from "@/lib/chromeText";
import LangSwitch from "./LangSwitch";
import OAuthButtons from "./OAuthButtons";
import { OAUTH_TEXT, oauthErrorText } from "@/lib/oauthText";
import { track } from "@/lib/analytics";
import { clearRef, pendingRef } from "./membership/refCode";

const FIELD = "flex flex-col gap-1.5";
const MSG_ID = "auth-msg";
const VALUE_ICONS = [Sparkles, MoonStar, ShieldCheck];

// โลโก้ดวงจันทร์ (ข้างขึ้นข้างแรมจริงของวันนี้) บนวงกลมสีกลางคืน
function MoonMark({ size = 44, moonSize = 32 }) {
  const { lang } = useApp();
  const moon = useMoon(lang);
  return (
    <span
      aria-hidden="true"
      className="relative flex flex-none items-center justify-center rounded-full bg-[radial-gradient(circle_at_30%_25%,#3b2470,#120b2e)] shadow-[0_10px_30px_rgba(139,92,246,.42),inset_0_0_0_1px_rgba(255,255,255,.14)]"
      style={{ width: size, height: size }}
    >
      <MoonPhase moon={moon} size={moonSize} />
    </span>
  );
}

export default function AuthGate() {
  const { lang } = useApp();
  const { boot, finishAuth } = useAuth();
  const { config } = useConfig();
  const ct = CHROME_TEXT[lang];

  const tt = (key, vars) => {
    const ot = OAUTH_TEXT[lang] || OAUTH_TEXT.en;
    let s = AUTH_TEXT[lang][key] ?? AUTH_TEXT.en[key] ?? oauthErrorText(lang, key) ?? (typeof ot[key] === "string" ? ot[key] : key);
    if (vars) for (const k in vars) s = s.split(`{${k}}`).join(vars[k]);
    return s;
  };

  const [view, setView] = useState("login"); // login | register | forgot | reset | mfa | oauthConsent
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

  // สมัครด้วยผู้ให้บริการภายนอก: ตั๋วใช้ครั้งเดียว (15 นาที) จาก backend รอให้ยอมรับข้อกำหนด
  const [oauthTicket, setOAuthTicket] = useState("");
  const [oauthProvider, setOAuthProvider] = useState("");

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
    if (msg?.type !== "error" || !msg.field || msg.blur) return;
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
    if (boot.mfaToken) {
      setMfaToken(boot.mfaToken);
      setMfaCode(""); setRecoveryCode(""); setUseRecovery(false);
    }
    if (boot.oauthTicket) {
      setOAuthTicket(boot.oauthTicket);
      setOAuthProvider(boot.oauthProvider || "");
      setAcceptTerms(false); setMarketingOptIn(false);
    }
  }, [boot]);

  function showView(next) {
    setView(next);
    setMsg(null);
  }
  const err = (key, field, extra) => setMsg({ type: "error", key, field, ...(extra || {}) });
  // ตรวจทันทีเมื่อออกจากช่อง (ไม่ย้ายโฟกัส) · แก้ถูกแล้วข้อความหายเอง
  const blurCheck = (field, bad, key) => {
    if (bad) setMsg({ type: "error", key, field, blur: true });
    else if (msg?.field === field) setMsg(null);
  };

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
      body: { name, email, password: regPw, acceptTerms: true, marketingOptIn, lang, ref: pendingRef() || undefined }, // ref = รหัสชวนเพื่อนจาก ?ref=
    });
    if (!ok) {
      const code = data?.error;
      const field =
        code === "exists" || code === "bad_email" ? "regEmail" : code?.startsWith?.("pw_") ? "regPassword" : code?.startsWith?.("name_") ? "regName" : undefined;
      return err(code === "terms_required" ? "termsRequired" : authErrorKey(status, data), field);
    }

    track("signup");
    clearRef();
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

  // ---------- สมัครด้วยผู้ให้บริการภายนอก: ยอมรับข้อกำหนดแล้วสร้างบัญชี ----------
  function onOAuthConsent(e) {
    e.preventDefault();
    return once(doOAuthConsent);
  }
  async function doOAuthConsent() {
    if (!acceptTerms) return err("termsRequired", "oauthTerms");
    const { ok, status, data } = await api("/api/auth/oauth/complete", {
      method: "POST",
      body: { ticket: oauthTicket, acceptTerms: true, marketingOptIn, lang },
    });
    if (ok && data?.accessToken) {
      track("signup");
      setOAuthTicket("");
      setAcceptTerms(false); setMarketingOptIn(false);
      setMsg({ type: "ok", key: "welcomeNew", vars: { name: data.user.name } });
      await new Promise((r) => setTimeout(r, 400));
      return finishAuth(data, true);
    }
    const code = data?.error;
    if (code === "terms_required") return err("termsRequired", "oauthTerms");
    // ตั๋วหมดอายุ / ปิดรับสมัคร / สมัครซ้อน → กลับไปหน้าล็อกอินแล้วเริ่มใหม่
    setOAuthTicket("");
    setView("login");
    const key = { signups_closed: "signupsClosed", maintenance: "maintenance" }[code] || (oauthErrorText(lang, code) ? code : authErrorKey(status, data));
    return err(key);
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

  const isPanel = view === "forgot" || view === "reset" || view === "mfa" || view === "oauthConsent";
  // ข้อผิดพลาดที่ผูกกับช่อง → แสดงใต้ช่องนั้น · ที่เหลือ (สำเร็จ/แจ้งเตือน/ข้อผิดพลาดทั่วไป) แสดงในกล่องด้านล่าง
  const fieldErr = (id) => (msg?.type === "error" && msg.field === id ? <FieldError id={MSG_ID}>{tt(msg.key, msg.vars)}</FieldError> : null);
  const boxMsg = msg && !(msg.type === "error" && msg.field) ? msg : null;
  const ot = OAUTH_TEXT[lang] || OAUTH_TEXT.en;
  const providerName = ot.providers[oauthProvider] || oauthProvider;
  const oauthProviders = Array.isArray(config.oauthProviders) ? config.oauthProviders : [];

  const heading = { login: ct.loginTitle, register: ct.registerTitle, forgot: tt("forgotHeading"), reset: tt("resetHeading"), mfa: tt("mfaHeading"), oauthConsent: ot.consentHeading }[view];
  const sub = {
    login: tt("subtitle"),
    register: tt("subtitle"),
    forgot: tt("forgotSub"),
    reset: "",
    mfa: tt(useRecovery ? "mfaRecoverySub" : "mfaSub"),
    oauthConsent: ot.consentSub.replace("{p}", providerName),
  }[view];
  const PanelIcon = view === "mfa" ? ShieldCheck : view === "oauthConsent" ? Sparkles : KeyRound;
  const MsgIcon = boxMsg?.type === "error" ? AlertCircle : boxMsg?.type === "ok" ? CheckCircle2 : Info;

  const backBtn = (onClick) => (
    <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={onClick} className="self-center">
      {tt("backToLogin")}
    </Button>
  );

  return (
    <div className="fixed inset-0 z-50 animate-fade-in-md bg-auth-bg">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0">
        <Sky />
        <AuthAura />
      </div>

      <div className="relative z-[2] grid h-full overflow-y-auto overscroll-contain text-left lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        {/* ---------- แผงแบรนด์ (จอใหญ่) ---------- */}
        <aside className="auth-rise relative hidden flex-col justify-between overflow-hidden px-12 py-10 lg:flex xl:px-16 xl:py-12">
          <div className="flex items-center gap-3">
            <MoonMark size={44} moonSize={32} />
            <span className="font-display text-[1.35rem] font-semibold tracking-[-0.02em] text-ink">Selene</span>
          </div>

          <div className="max-w-[500px] py-10">
            <div className="relative mb-8 h-[132px] w-[132px]">
              <span aria-hidden="true" className="absolute -inset-10 rounded-full bg-[radial-gradient(circle,rgba(236,79,128,.28),rgba(139,92,246,.16)_45%,transparent_70%)] blur-xl" />
              <span className="relative block motion-safe:animate-[moonFloat_7s_ease-in-out_infinite]">
                <MoonMark size={132} moonSize={100} />
              </span>
            </div>
            <p className="font-display text-display text-ink">{ct.brandTagline}</p>
            <p className="mt-3 max-w-[44ch] text-body text-ink-soft">{ct.brandSub}</p>

            <ul className="mt-9 flex flex-col gap-3">
              {ct.values.map((v, i) => {
                const Icon = VALUE_ICONS[i];
                return (
                  <li key={v.title} className="flex items-start gap-3.5 rounded-[20px] bg-card-bg p-3.5 pr-5 shadow-e1 backdrop-blur-xl">
                    <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-[14px] bg-inverse text-on-inverse">
                      <Icon className="h-5 w-5" strokeWidth={1.8} />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-display text-h3 text-ink">{v.title}</span>
                      <span className="block text-sm2 text-ink-soft">{v.body}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <p className="text-caption text-ink-soft">{tt("foot")}</p>
        </aside>

        {/* ---------- ฟอร์ม ---------- */}
        <main className="flex min-h-full flex-col items-center justify-start px-4 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(20px,env(safe-area-inset-top))] sm:justify-center sm:px-6 sm:py-10">
          {/* หัวแบรนด์ (มือถือ/iPad) */}
          <div className="auth-rise mb-5 flex flex-col items-center text-center lg:hidden">
            <MoonMark size={56} moonSize={42} />
            <p className="mt-2.5 font-display text-[1.6rem] font-semibold tracking-[-0.02em] text-ink">Selene</p>
          </div>

          <div className="auth-rise w-full max-w-[420px] rounded-[28px] bg-raised p-5 shadow-e3 backdrop-blur-xl [animation-delay:60ms] sm:p-7">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div className="min-w-0">
                {isPanel && (
                  <span aria-hidden="true" className="mb-3 flex h-11 w-11 items-center justify-center rounded-[14px] bg-inverse text-on-inverse">
                    <PanelIcon className="h-5 w-5" strokeWidth={1.8} />
                  </span>
                )}
                <h1 className="font-display text-title text-ink">{heading}</h1>
                {sub && <p className="mt-1 text-sm2 text-ink-soft">{sub}</p>}
              </div>
              <LangSwitch className="flex-none" onChange={() => setMsg(null)} />
            </div>

            {!isPanel && (
              <Segmented
                label={tt("subtitle")}
                value={view}
                onChange={showView}
                options={[
                  { id: "login", label: tt("login") },
                  { id: "register", label: tt("register") },
                ]}
                className="mb-5 flex w-full [&>button]:flex-1 [&>button]:justify-center"
              />
            )}

            {/* ---------- เข้าสู่ระบบ ---------- */}
            {view === "login" && (
              <form className="flex flex-col gap-4" onSubmit={onLogin} noValidate>
                <div className={FIELD}>
                  <Label htmlFor="loginEmail">{tt("email")}</Label>
                  <input
                    id="loginEmail" name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
                    placeholder={tt("phEmail")} className={INPUT_CLS} value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)} {...invalidProps("loginEmail")}
                  />
                  {fieldErr("loginEmail")}
                </div>
                <div className={FIELD}>
                  <Label
                    htmlFor="loginPassword"
                    aside={
                      <button type="button" onClick={() => showView("forgot")} className="-my-2 rounded-full px-1.5 py-2 text-caption font-medium text-accent-deep hover:underline">
                        {tt("forgotLink")}
                      </button>
                    }
                  >
                    {tt("password")}
                  </Label>
                  <PasswordInput
                    lang={lang} id="loginPassword" name="password" autoComplete="current-password" placeholder={tt("phPassword")}
                    className={INPUT_CLS} value={loginPw}
                    onChange={(e) => setLoginPw(e.target.value)} {...invalidProps("loginPassword")}
                  />
                  {fieldErr("loginPassword")}
                </div>

                <label className="flex cursor-pointer select-none items-center gap-2.5 self-start px-0.5 text-sm2 text-ink-soft">
                  <Checkbox checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                  <span>{tt("remember")}</span>
                </label>

                <Button type="submit" variant="primary" size="lg" block disabled={busy} loading={busy} className="mt-1">
                  {busy ? tt("loggingIn") : tt("loginBtn")}
                </Button>
              </form>
            )}

            {/* ---------- ขั้นที่สอง: ยืนยันตัวตนสองชั้น ---------- */}
            {view === "mfa" && (
              <form className="flex flex-col gap-4" onSubmit={onMfa} noValidate>
                {useRecovery ? (
                  <div className={FIELD}>
                    <Label htmlFor="mfaRecovery">{tt("mfaRecoveryLabel")}</Label>
                    <input
                      id="mfaRecovery" name="recovery-code" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={24}
                      placeholder={tt("phRecovery")} className={`${INPUT_CLS} text-center font-mono tracking-wider`} value={recoveryCode}
                      onChange={(e) => setRecoveryCode(e.target.value)} autoFocus {...invalidProps("mfaRecovery")}
                    />
                    {fieldErr("mfaRecovery")}
                  </div>
                ) : (
                  <div className={FIELD}>
                    <Label htmlFor="mfaCode">{tt("mfaCode")}</Label>
                    <OtpInput
                      id="mfaCode" name="one-time-code" className={`${INPUT_CLS} min-h-[56px]`} value={mfaCode} onChange={setMfaCode} autoFocus
                      onComplete={(v) => once(() => doMfa(v))} {...invalidProps("mfaCode")}
                    />
                    {fieldErr("mfaCode")}
                  </div>
                )}
                <Button type="submit" variant="primary" size="lg" block disabled={busy} loading={busy}>
                  {busy ? tt("mfaVerifying") : tt("mfaVerifyBtn")}
                </Button>
                <Button
                  variant="secondary"
                  block
                  onClick={() => {
                    setUseRecovery((v) => !v);
                    setMsg(null);
                  }}
                >
                  {tt(useRecovery ? "mfaUseApp" : "mfaUseRecovery")}
                </Button>
                {backBtn(() => (setMfaToken(""), showView("login")))}
              </form>
            )}

            {/* ---------- สมัครด้วยผู้ให้บริการภายนอก: ยอมรับข้อกำหนด (PDPA — ห้ามติ๊กไว้ให้) ---------- */}
            {view === "oauthConsent" && (
              <form className="flex flex-col gap-4" onSubmit={onOAuthConsent} noValidate>
                <div className="flex flex-col gap-2.5 rounded-[18px] bg-field/60 p-3.5 shadow-e1">
                  <div className="flex items-start gap-2.5 text-sm2 text-ink">
                    <Checkbox id="oauthTerms" className="mt-[2px]" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} {...invalidProps("oauthTerms")} />
                    <span>
                      <label htmlFor="oauthTerms" className="cursor-pointer">{tt("acceptPrefix")}</label>{" "}
                      <button type="button" onClick={() => setLegalDoc("terms")} className="font-medium text-accent-deep underline underline-offset-2">{tt("termsLink")}</button>{" "}
                      {tt("and")}{" "}
                      <button type="button" onClick={() => setLegalDoc("privacy")} className="font-medium text-accent-deep underline underline-offset-2">{tt("privacyLink")}</button>
                    </span>
                  </div>
                  {fieldErr("oauthTerms")}
                  <label className="flex cursor-pointer items-start gap-2.5 text-sm2 text-ink-soft">
                    <Checkbox className="mt-[2px]" checked={marketingOptIn} onChange={(e) => setMarketingOptIn(e.target.checked)} />
                    <span>{tt("marketingOpt")}</span>
                  </label>
                </div>
                <Button type="submit" variant="primary" size="lg" block disabled={busy} loading={busy}>
                  {busy ? tt("creating") : ot.consentBtn}
                </Button>
                {backBtn(() => (setOAuthTicket(""), showView("login")))}
              </form>
            )}

            {/* ---------- ลงทะเบียน ---------- */}
            {view === "register" && config.signupsOpen === false && (
              <p role="status" className="flex items-start gap-2.5 rounded-[16px] bg-gold/15 px-4 py-3 text-sm2 text-ink shadow-e1">
                <Info aria-hidden="true" className="mt-0.5 h-4 w-4 flex-none text-[#9a5b00] dark:text-gold" strokeWidth={2} />
                {tt("signupsClosed")}
              </p>
            )}
            {view === "register" && config.signupsOpen !== false && (
              <form className="flex flex-col gap-4" onSubmit={onRegister} noValidate>
                <div className={FIELD}>
                  <Label htmlFor="regName">{tt("name")}</Label>
                  <input
                    id="regName" name="name" type="text" autoComplete="name" placeholder={tt("phName")}
                    className={INPUT_CLS} value={regName} onChange={(e) => setRegName(e.target.value)} {...invalidProps("regName")}
                  />
                  {fieldErr("regName")}
                </div>
                <div className={FIELD}>
                  <Label htmlFor="regEmail">{tt("email")}</Label>
                  <input
                    id="regEmail" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
                    placeholder={tt("phEmail")} className={INPUT_CLS} value={regEmail} onChange={(e) => setRegEmail(e.target.value)}
                    onBlur={() => blurCheck("regEmail", regEmail.trim() && !emailRe.test(regEmail.trim().toLowerCase()), "badEmail")}
                    {...invalidProps("regEmail")}
                  />
                  {fieldErr("regEmail")}
                </div>
                <div className={FIELD}>
                  <Label htmlFor="regPassword">{tt("password")}</Label>
                  <PasswordInput
                    lang={lang} id="regPassword" name="new-password" autoComplete="new-password" placeholder={tt("pwHint")}
                    className={INPUT_CLS} value={regPw} onChange={(e) => setRegPw(e.target.value)}
                    {...invalidProps("regPassword")}
                    aria-describedby={`reg-rules${msg?.field === "regPassword" ? " " + MSG_ID : ""}`}
                  />
                  <PasswordHints id="reg-rules" value={regPw} lang={lang} />
                  {fieldErr("regPassword")}
                </div>
                <div className={FIELD}>
                  <Label htmlFor="regConfirm">{tt("confirm")}</Label>
                  <PasswordInput
                    lang={lang} id="regConfirm" name="confirm-password" autoComplete="new-password" placeholder={tt("phRepeat")}
                    className={INPUT_CLS} value={regConfirm} onChange={(e) => setRegConfirm(e.target.value)}
                    onBlur={() => blurCheck("regConfirm", regConfirm && regPw !== regConfirm, "mismatch")}
                    {...invalidProps("regConfirm")}
                  />
                  {fieldErr("regConfirm")}
                </div>
                <div className="flex flex-col gap-2.5 rounded-[18px] bg-field/60 p-3.5 shadow-e1">
                  <div className="flex items-start gap-2.5 text-sm2 text-ink">
                    <Checkbox id="regTerms" className="mt-[2px]" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} {...invalidProps("regTerms")} />
                    <span>
                      <label htmlFor="regTerms" className="cursor-pointer">{tt("acceptPrefix")}</label>{" "}
                      <button type="button" onClick={() => setLegalDoc("terms")} className="font-medium text-accent-deep underline underline-offset-2">{tt("termsLink")}</button>{" "}
                      {tt("and")}{" "}
                      <button type="button" onClick={() => setLegalDoc("privacy")} className="font-medium text-accent-deep underline underline-offset-2">{tt("privacyLink")}</button>
                    </span>
                  </div>
                  {fieldErr("regTerms")}
                  <label className="flex cursor-pointer items-start gap-2.5 text-sm2 text-ink-soft">
                    <Checkbox className="mt-[2px]" checked={marketingOptIn} onChange={(e) => setMarketingOptIn(e.target.checked)} />
                    <span>{tt("marketingOpt")}</span>
                  </label>
                </div>
                <Button type="submit" variant="primary" size="lg" block disabled={busy} loading={busy}>
                  {busy ? tt("creating") : tt("regBtn")}
                </Button>
              </form>
            )}
            {legalDoc && <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />}

            {/* ---------- ลืมรหัสผ่าน: ขอลิงก์รีเซ็ต ---------- */}
            {view === "forgot" && (
              <form className="flex flex-col gap-4" onSubmit={onForgot} noValidate>
                <div className={FIELD}>
                  <Label htmlFor="forgotEmail">{tt("email")}</Label>
                  <input
                    id="forgotEmail" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
                    placeholder={tt("phEmail")} className={INPUT_CLS} value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)}
                    {...invalidProps("forgotEmail")}
                  />
                  {fieldErr("forgotEmail")}
                </div>
                <Button type="submit" variant="primary" size="lg" block disabled={busy} loading={busy}>
                  {busy ? tt("sending") : tt("sendReset")}
                </Button>
                {backBtn(() => showView("login"))}
              </form>
            )}

            {/* ---------- ตั้งรหัสผ่านใหม่ (เปิดจากลิงก์รีเซ็ต) ---------- */}
            {view === "reset" && (
              <form className="flex flex-col gap-4" onSubmit={onReset} noValidate>
                <div className={FIELD}>
                  <Label htmlFor="resetPassword">{tt("newPassword")}</Label>
                  <PasswordInput
                    lang={lang} id="resetPassword" name="new-password" autoComplete="new-password" placeholder={tt("pwHint")}
                    className={INPUT_CLS} value={resetPw} onChange={(e) => setResetPw(e.target.value)}
                    {...invalidProps("resetPassword")}
                    aria-describedby={`reset-rules${msg?.field === "resetPassword" ? " " + MSG_ID : ""}`}
                  />
                  <PasswordHints id="reset-rules" value={resetPw} lang={lang} />
                  {fieldErr("resetPassword")}
                </div>
                <div className={FIELD}>
                  <Label htmlFor="resetConfirm">{tt("confirmNewPassword")}</Label>
                  <PasswordInput
                    lang={lang} id="resetConfirm" name="confirm-password" autoComplete="new-password" placeholder={tt("phRepeat")}
                    className={INPUT_CLS} value={resetConfirm} onChange={(e) => setResetConfirm(e.target.value)}
                    {...invalidProps("resetConfirm")}
                  />
                  {fieldErr("resetConfirm")}
                </div>
                <Button type="submit" variant="primary" size="lg" block disabled={busy} loading={busy}>
                  {busy ? tt("saving") : tt("doReset")}
                </Button>
                {backBtn(() => showView("login"))}
              </form>
            )}

            {/* ---------- ข้อความแจ้งผล (ไม่ผูกกับช่องใด) ---------- */}
            <div
              role={boxMsg?.type === "error" ? "alert" : "status"}
              className={boxMsg ? "mt-4" : ""}
            >
              {boxMsg && (
                <div
                  className={`flex items-start gap-2.5 rounded-[16px] px-3.5 py-3 text-sm2 ${
                    boxMsg.type === "error" ? "bg-rev-bg text-ink" : boxMsg.type === "info" ? "bg-field text-ink shadow-e1" : "bg-ok-bg text-ink"
                  }`}
                >
                  <MsgIcon
                    aria-hidden="true"
                    className={`mt-0.5 h-4 w-4 flex-none ${boxMsg.type === "error" ? "text-rev" : boxMsg.type === "info" ? "text-ink-soft" : "text-ok"}`}
                    strokeWidth={2.2}
                  />
                  <div className="min-w-0 flex-1">
                    {boxMsg.noteKey ? (
                      <>
                        {tt(boxMsg.noteKey)}
                        <br />
                        <a href={boxMsg.url} className="mt-1.5 inline-block break-all font-semibold text-accent-deep underline underline-offset-2">
                          {tt(boxMsg.linkKey)} ↗
                        </a>
                      </>
                    ) : boxMsg.resendEmail ? (
                      <>
                        {tt("emailNotVerified")}{" "}
                        <button
                          type="button"
                          onClick={() => resendVerify(boxMsg.resendEmail)}
                          disabled={busy}
                          className="font-semibold text-accent-deep underline underline-offset-2 disabled:opacity-60"
                        >
                          {tt("resendVerify")}
                        </button>
                      </>
                    ) : (
                      <>
                        {tt(boxMsg.key, boxMsg.vars)}
                        {boxMsg.note && (
                          <>
                            <br />
                            {tt("suspendedReason", { reason: boxMsg.note })}
                          </>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* ---------- เข้าสู่ระบบด้วย LINE / Google / Facebook (เฉพาะที่ backend ตั้งค่าไว้) ---------- */}
            {!isPanel && oauthProviders.length > 0 && (
              <div className="mt-5" data-testid="oauth-providers">
                <div className="mb-3.5 flex items-center gap-3 text-caption text-ink-soft before:h-px before:flex-1 before:bg-line-strong before:content-[''] after:h-px after:flex-1 after:bg-line-strong after:content-['']">
                  <span>{tt("or")}</span>
                </div>
                <OAuthButtons providers={oauthProviders} lang={lang} remember={remember !== false} disabled={busy} />
              </div>
            )}
          </div>

          <p className="mt-5 max-w-[420px] px-4 text-center text-caption text-ink-soft lg:hidden">{tt("foot")}</p>
        </main>
      </div>
    </div>
  );
}
