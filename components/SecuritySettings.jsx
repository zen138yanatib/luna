"use client";

/* ความปลอดภัยของบัญชี (อยู่ในหน้าตั้งค่า)
   • เปลี่ยนรหัสผ่าน — POST /api/auth/change-password → ได้ access token ใหม่ (เครื่องอื่นถูกออกจากระบบ)
   • ยืนยันตัวตนสองชั้น (2FA) — components/MfaSettings.jsx
   • ออกจากระบบทุกอุปกรณ์ — POST /api/auth/logout-all (รวมเครื่องนี้)
   focus="mfa" = เปิดจากคอนโซลผู้ดูแล (แอดมินต้องตั้ง 2FA ก่อน) → กางส่วน 2FA ให้เลย */

import { useRef, useState } from "react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { api, setAccess } from "@/lib/api";
import { AUTH_TEXT, authErrorKey, pwPolicyOk } from "@/lib/authText";
import MfaSettings from "./MfaSettings";
import { PasswordHints, PasswordInput } from "./ui/PasswordInput";
import { useToast } from "./ui/Toast";

const INPUT =
  "rounded-[12px] border border-cream-deep bg-field px-3 py-2.5 text-[.95rem] text-ink outline-none transition-colors placeholder:text-ink-soft focus:border-accent-deep aria-[invalid=true]:border-rev";

export default function SecuritySettings({ focus = null }) {
  const { lang } = useApp();
  const { user, logoutAll } = useAuth();
  const toast = useToast();
  const tx = AUTH_TEXT[lang] || AUTH_TEXT.th;

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [err, setErr] = useState(null); // { field: "current" | "next", text }
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const curRef = useRef(null);
  const nextRef = useRef(null);

  const [armed, setArmed] = useState(false); // ออกทุกอุปกรณ์: กดสองครั้งเพื่อยืนยัน
  const [outBusy, setOutBusy] = useState(false);

  if (!user) return null;
  // บัญชีที่ล็อกอินผ่าน Google/Facebook ไม่มีรหัสผ่านให้เปลี่ยน
  const hasPassword = !user.provider || user.provider === "email";

  function fail(field, text) {
    setErr({ field, text });
    (field === "current" ? curRef : nextRef).current?.focus();
  }

  async function changePassword(e) {
    e.preventDefault();
    if (inFlight.current) return;
    setErr(null);
    if (!current) return fail("current", tx.fillAll);
    if (!pwPolicyOk(next)) return fail("next", tx.pwPolicy);
    if (next === current) return fail("next", tx.samePassword);

    inFlight.current = true;
    setBusy(true);
    const r = await api("/api/auth/change-password", {
      method: "POST",
      auth: true,
      body: { currentPassword: current, newPassword: next },
    });
    inFlight.current = false;
    setBusy(false);

    if (r.ok && r.data?.accessToken) {
      setAccess(r.data.accessToken);
      setCurrent("");
      setNext("");
      toast({ tone: "ok", message: tx.changePwDone });
      return;
    }
    const code = r.data?.error;
    if (code === "invalid_credentials") return fail("current", tx.wrongCurrent);
    const key = authErrorKey(r.status, r.data);
    fail(code && code.startsWith("pw_") ? "next" : code === "same_password" ? "next" : "current", tx[key] || tx.genericErr);
  }

  async function signOutEverywhere() {
    if (!armed) return setArmed(true);
    if (outBusy) return;
    setOutBusy(true);
    const r = await logoutAll();
    setOutBusy(false);
    setArmed(false);
    if (!r.ok) toast({ tone: "error", message: tx[authErrorKey(r.status, r.data)] || tx.genericErr });
  }

  return (
    <div className="border-t border-cream-deep py-3.5">
      <span className="mb-2.5 block font-display text-[1.05rem] text-ink">{tx.securityHeading}</span>

      {hasPassword && (
        <details className="disclosure group rounded-[16px] border border-cream-deep bg-card-bg px-4 transition-colors open:pb-4 hover:border-accent-deep/40">
          <summary className="min-h-[48px] text-[.94rem] text-ink">
            <span className="inline-flex items-center gap-2.5">
              <svg className="h-[18px] w-[18px] text-ink-soft" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
                <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
              </svg>
              {tx.changePwTitle}
            </span>
          </summary>
          <form onSubmit={changePassword} noValidate className="mt-1 flex flex-col gap-2.5">
            {/* ช่องอีเมลแบบซ่อน ให้ตัวจัดการรหัสผ่านรู้ว่าเป็นบัญชีไหน */}
            <input type="email" name="username" autoComplete="username" value={user.email || ""} readOnly hidden />
            <div className="flex flex-col gap-1">
              <label htmlFor="sec-current" className="pl-1 text-[.82rem] text-ink-soft">
                {tx.currentPassword}
              </label>
              <PasswordInput
                ref={curRef}
                lang={lang}
                id="sec-current"
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                aria-invalid={err?.field === "current"}
                aria-describedby={err?.field === "current" ? "sec-err" : undefined}
                className={INPUT}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="sec-new" className="pl-1 text-[.82rem] text-ink-soft">
                {tx.newPassword}
              </label>
              <PasswordInput
                ref={nextRef}
                lang={lang}
                id="sec-new"
                autoComplete="new-password"
                value={next}
                onChange={(e) => setNext(e.target.value)}
                aria-invalid={err?.field === "next"}
                aria-describedby={`sec-rules${err?.field === "next" ? " sec-err" : ""}`}
                className={INPUT}
              />
              <PasswordHints id="sec-rules" value={next} lang={lang} />
            </div>
            {err && (
              <p id="sec-err" role="alert" className="text-[.84rem] text-rev">
                {err.text}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              aria-busy={busy}
              className="min-h-[44px] rounded-full bg-accent-grad px-4 py-2 text-[.92rem] font-medium text-white shadow-accent transition-transform enabled:hover:-translate-y-px disabled:opacity-70"
            >
              {busy ? tx.saving : tx.changePwBtn}
            </button>
          </form>
        </details>
      )}

      {hasPassword && <MfaSettings autoOpen={focus === "mfa"} />}

      <div className="mt-3 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={signOutEverywhere}
          onBlur={() => setArmed(false)}
          disabled={outBusy}
          aria-busy={outBusy}
          className={`min-h-[44px] self-start rounded-full border px-4 py-2 text-[.9rem] transition-colors disabled:opacity-60 ${
            armed ? "border-rev bg-rev-bg text-rev" : "border-cream-deep bg-card-bg text-ink hover:bg-hover"
          }`}
        >
          {outBusy ? tx.pleaseWait : armed ? tx.logoutAllConfirm : tx.logoutAll}
        </button>
        <span className="pl-1 text-[.78rem] text-ink-soft">{tx.logoutAllHint}</span>
      </div>
    </div>
  );
}
