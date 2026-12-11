"use client";

/* ยืนยันตัวตนสองชั้น (2FA) — อยู่ในส่วน "ความปลอดภัย" ของหน้าตั้งค่า
   ยังไม่เปิด:  ยืนยันรหัสผ่าน → ได้คีย์ตั้งค่า (แบ่งกลุ่มละ 4 ตัว + ปุ่มคัดลอก) และลิงก์ otpauth:// เปิดในแอป
              → กรอกรหัส 6 หลักจากแอป → เปิดใช้ + แสดงรหัสกู้คืน 10 ชุด (ครั้งเดียว: คัดลอก/ดาวน์โหลด)
   เปิดอยู่:    สร้างรหัสกู้คืนใหม่ (รหัสผ่าน + รหัสจากแอป) · ปิด 2FA (รหัสผ่าน + รหัสจากแอปหรือรหัสกู้คืน)
   autoOpen = เปิดจากคอนโซลผู้ดูแล (แอดมินต้องตั้ง 2FA ก่อน) → กางส่วนนี้และเลื่อนมาให้เห็น */

import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { AUTH_TEXT, authErrorKey } from "@/lib/authText";
import { localeOf } from "@/lib/i18n";
import { PasswordInput } from "./ui/PasswordInput";
import OtpInput, { OTP_LENGTH } from "./ui/OtpInput";
import { useToast } from "./ui/Toast";

const INPUT =
  "w-full rounded-[12px] border border-cream-deep bg-field px-3 py-2.5 text-[.95rem] text-ink outline-none transition-colors placeholder:text-ink-soft focus:border-accent-deep aria-[invalid=true]:border-rev";
const PRIMARY =
  "min-h-[44px] rounded-full bg-accent-grad px-4 py-2 text-[.92rem] font-medium text-white shadow-accent transition-transform enabled:hover:-translate-y-px disabled:opacity-70";
const SOFT =
  "inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-cream-deep bg-card-bg px-3.5 py-1.5 text-[.86rem] text-ink transition-colors hover:bg-hover disabled:opacity-60";
const LABEL = "pl-1 text-[.82rem] text-ink-soft";
const AUTH = { "X-Selene-Auth": "1" };

const groupKey = (s) => (s || "").match(/.{1,4}/g)?.join(" ") || "";

export default function MfaSettings({ autoOpen = false }) {
  const { lang } = useApp();
  const { user, finishAuth } = useAuth();
  const toast = useToast();
  const tx = AUTH_TEXT[lang] || AUTH_TEXT.th;
  const fill = (s, vars) => Object.entries(vars).reduce((out, [k, v]) => out.split(`{${k}}`).join(v), s);

  const detailsRef = useRef(null);
  const [st, setSt] = useState(null); // { enabled, pending, enabledAt, recoveryRemaining, adminRequired }
  const [stage, setStage] = useState("idle"); // idle | setup | codes
  const [setup, setSetup] = useState(null); // { secret, otpauthUri }
  const [codes, setCodes] = useState([]); // รหัสกู้คืนที่เพิ่งสร้าง (แสดงครั้งเดียว)
  const [manage, setManage] = useState(null); // null | "regen" | "disable"
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [err, setErr] = useState(null); // { field: "password" | "code", text }
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const pwRef = useRef(null);
  const codeRef = useRef(null);

  const load = useCallback(async () => {
    const r = await api("/api/auth/mfa", { auth: true });
    if (r.ok) setSt(r.data);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  // เปิดจากคอนโซลผู้ดูแล → กางส่วนนี้ เลื่อนมาให้เห็น และโฟกัสช่องรหัสผ่าน
  useEffect(() => {
    if (!autoOpen || !detailsRef.current) return;
    detailsRef.current.open = true;
    const t = setTimeout(() => {
      detailsRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      pwRef.current?.focus({ preventScroll: true });
    }, 250);
    return () => clearTimeout(t);
  }, [autoOpen]);

  if (!user) return null;

  function reset() {
    setPassword("");
    setCode("");
    setErr(null);
  }
  function fail(field, text) {
    setErr({ field, text });
    (field === "password" ? pwRef : codeRef).current?.focus();
  }
  function failFrom(r) {
    const e = r.data?.error;
    if (e === "invalid_credentials") return fail("password", tx.wrongCurrent);
    if (e === "invalid_code") {
      setCode("");
      return fail("code", tx.invalidCode);
    }
    if (e === "mfa_not_started") {
      setStage("idle");
      setSetup(null);
    }
    fail("password", tx[authErrorKey(r.status, r.data)] || tx.genericErr);
    load();
  }
  async function send(path, body) {
    if (inFlight.current) return null;
    inFlight.current = true;
    setBusy(true);
    setErr(null);
    const r = await api(path, { method: "POST", auth: true, headers: AUTH, body });
    inFlight.current = false;
    setBusy(false);
    return r;
  }

  // ---------- ตั้งค่า ----------
  async function startSetup(e) {
    e.preventDefault();
    if (!password) return fail("password", tx.fillAll);
    const r = await send("/api/auth/mfa/setup", { password });
    if (!r) return;
    if (!r.ok) return failFrom(r);
    setSetup({ secret: r.data.secret, otpauthUri: r.data.otpauthUri });
    setStage("setup");
    reset();
    setTimeout(() => codeRef.current?.focus(), 50);
  }

  async function enable(e, value = code) {
    e?.preventDefault();
    if (value.length !== OTP_LENGTH) return fail("code", tx.invalidCode);
    const r = await send("/api/auth/mfa/enable", { code: value });
    if (!r) return;
    if (!r.ok) return failFrom(r);
    // เครื่องอื่นถูกออกจากระบบ — เครื่องนี้ได้ token ใหม่
    if (r.data.accessToken) finishAuth(r.data);
    setCodes(r.data.recoveryCodes || []);
    setSetup(null);
    setStage("codes");
    reset();
    toast({ tone: "ok", message: tx.mfaEnabledToast });
    load();
  }

  // ---------- จัดการเมื่อเปิดอยู่ ----------
  async function submitManage(e) {
    e.preventDefault();
    if (!password) return fail("password", tx.fillAll);
    if (!code.trim()) return fail("code", tx.fillAll);
    const path = manage === "regen" ? "/api/auth/mfa/recovery-codes" : "/api/auth/mfa/disable";
    const r = await send(path, { password, code: code.trim() });
    if (!r) return;
    if (!r.ok) return failFrom(r);
    if (manage === "regen") {
      setCodes(r.data.recoveryCodes || []);
      setStage("codes");
      toast({ tone: "ok", message: tx.mfaRegenToast });
    } else {
      toast({ tone: "ok", message: tx.mfaDisabledToast });
    }
    setManage(null);
    reset();
    load();
  }

  // ---------- รหัสกู้คืน: คัดลอก / ดาวน์โหลด ----------
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast({ tone: "ok", message: tx.copied, duration: 1800 });
    } catch {
      toast({ tone: "error", message: tx.copyFailed });
    }
  }
  function download() {
    const lines = [tx.recoveryFileTitle, user.email, new Date().toLocaleString(localeOf(lang)), "", tx.recoveryFileNote, "", ...codes, ""];
    const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "selene-recovery-codes.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const enabled = !!st?.enabled;
  const errFor = (field) => (err?.field === field ? { "aria-invalid": true, "aria-describedby": "mfa-err" } : {});
  const errLine = err && (
    <p id="mfa-err" role="alert" className="text-[.84rem] text-rev">
      {err.text}
    </p>
  );
  const passwordField = (id) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={LABEL}>
        {stage === "idle" && !enabled ? tx.mfaPwPrompt : tx.currentPassword}
      </label>
      <PasswordInput
        ref={pwRef}
        lang={lang}
        id={id}
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className={INPUT}
        {...errFor("password")}
      />
    </div>
  );

  return (
    <details
      ref={detailsRef}
      className="disclosure group mt-2.5 rounded-[16px] border border-cream-deep bg-card-bg px-4 transition-colors open:pb-4 hover:border-accent-deep/40"
    >
      <summary className="min-h-[48px] text-[.94rem] text-ink">
        <span className="inline-flex flex-wrap items-center gap-2.5">
          <svg className="h-[18px] w-[18px] text-ink-soft" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
            <path d="M10 6.5h4M9.5 12.5l1.8 1.8 3.4-3.6" />
          </svg>
          {tx.mfaTitle}
          {st && (
            <span className={`rounded-full px-2 py-[1px] text-[.74rem] ${enabled ? "bg-ok-bg text-ok" : "bg-cream text-ink-soft"}`}>
              {enabled ? tx.mfaStateOn : tx.mfaStateOff}
            </span>
          )}
        </span>
      </summary>

      <div className="mt-1 flex flex-col gap-3 text-left">
        {st?.adminRequired && !enabled && stage !== "codes" && (
          <p role="status" className="rounded-[12px] border border-gold/60 bg-gold/10 px-3 py-2 text-[.84rem] leading-relaxed text-ink">
            {tx.mfaAdminRequired}
          </p>
        )}

        {/* ---------- รหัสกู้คืน (แสดงครั้งเดียว) ---------- */}
        {stage === "codes" && (
          <section aria-labelledby="mfa-codes-title" className="flex flex-col gap-2.5">
            <h4 id="mfa-codes-title" className="font-display text-[1rem] text-ink">
              {tx.recoveryTitle}
            </h4>
            <p className="text-[.84rem] leading-relaxed text-ink-soft">{tx.recoveryHint}</p>
            <ol className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-[12px] border border-cream-deep bg-field p-3 font-mono text-[.95rem] tabular-nums text-ink">
              {codes.map((c) => (
                <li key={c} className="select-all whitespace-nowrap text-center">
                  {c}
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={SOFT} onClick={() => copy(codes.join("\n"))}>
                ⧉ {tx.copyAll}
              </button>
              <button type="button" className={SOFT} onClick={download}>
                ↓ {tx.download}
              </button>
            </div>
            <button
              type="button"
              className={PRIMARY}
              onClick={() => {
                setCodes([]);
                setStage("idle");
              }}
            >
              {tx.recoveryDone}
            </button>
          </section>
        )}

        {/* ---------- ยังไม่เปิด: เริ่มตั้งค่า ---------- */}
        {stage === "idle" && st && !enabled && (
          <form onSubmit={startSetup} noValidate className="flex flex-col gap-2.5">
            <p className="text-[.84rem] leading-relaxed text-ink-soft">{tx.mfaIntro}</p>
            <input type="email" name="username" autoComplete="username" value={user.email || ""} readOnly hidden />
            {passwordField("mfa-pw")}
            {errLine}
            <button type="submit" disabled={busy} aria-busy={busy} className={PRIMARY}>
              {busy ? tx.pleaseWait : tx.mfaStart}
            </button>
          </form>
        )}

        {/* ---------- ขั้นตั้งค่า: เพิ่มในแอป + ยืนยันรหัส ---------- */}
        {stage === "setup" && setup && (
          <form onSubmit={enable} noValidate className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <span className="text-[.9rem] font-medium text-ink">{tx.mfaStep1}</span>
              <a href={setup.otpauthUri} className={`${SOFT} self-start border-accent-deep/40 text-accent-deep`}>
                <span aria-hidden="true">↗</span> {tx.mfaOpenApp}
              </a>
              <span className="text-[.8rem] text-ink-soft">{tx.mfaKeyHint}</span>
              <div className="flex items-stretch gap-2">
                <code
                  aria-label={tx.mfaKeyLabel}
                  className="min-w-0 flex-1 select-all break-words rounded-[12px] border border-cream-deep bg-field px-3 py-2 font-mono text-[.95rem] leading-relaxed tracking-wide text-ink"
                >
                  {groupKey(setup.secret)}
                </code>
                <button type="button" className={`${SOFT} flex-none`} onClick={() => copy(setup.secret)}>
                  ⧉ <span className="sr-only sm:not-sr-only">{tx.copy}</span>
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="mfa-code" className="text-[.9rem] font-medium text-ink">
                {tx.mfaStep2}
              </label>
              <OtpInput
                ref={codeRef}
                id="mfa-code"
                name="one-time-code"
                value={code}
                onChange={setCode}
                onComplete={(v) => enable(null, v)}
                className={INPUT}
                {...errFor("code")}
              />
            </div>
            {errLine}
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={busy || code.length !== OTP_LENGTH} aria-busy={busy} className={`${PRIMARY} flex-1`}>
                {busy ? tx.pleaseWait : tx.mfaEnableBtn}
              </button>
              <button
                type="button"
                className={SOFT}
                onClick={() => {
                  setStage("idle");
                  setSetup(null);
                  reset();
                }}
              >
                {tx.cancel}
              </button>
            </div>
          </form>
        )}

        {/* ---------- เปิดอยู่: สถานะ + จัดการ ---------- */}
        {stage === "idle" && enabled && (
          <div className="flex flex-col gap-2.5">
            <p className="text-[.84rem] text-ink-soft">
              {st.enabledAt && fill(tx.mfaSince, { date: new Date(st.enabledAt).toLocaleDateString(localeOf(lang)) })}
              {st.enabledAt && " · "}
              <span className={st.recoveryRemaining <= 2 ? "text-rev" : undefined}>{fill(tx.mfaRemaining, { n: st.recoveryRemaining })}</span>
            </p>
            {!manage ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" className={SOFT} onClick={() => (reset(), setManage("regen"))}>
                  {tx.mfaRegen}
                </button>
                <button type="button" className={`${SOFT} hover:border-rev hover:text-rev`} onClick={() => (reset(), setManage("disable"))}>
                  {tx.mfaDisable}
                </button>
              </div>
            ) : (
              <form onSubmit={submitManage} noValidate className="flex flex-col gap-2.5 rounded-[14px] border border-cream-deep bg-surface-soft p-3">
                <span className="font-medium text-[.9rem] text-ink">{manage === "regen" ? tx.mfaRegen : tx.mfaDisable}</span>
                <p className="text-[.8rem] text-ink-soft">{manage === "regen" ? tx.mfaRegenHint : tx.mfaDisableHint}</p>
                <input type="email" name="username" autoComplete="username" value={user.email || ""} readOnly hidden />
                {passwordField("mfa-manage-pw")}
                <div className="flex flex-col gap-1">
                  <label htmlFor="mfa-manage-code" className={LABEL}>
                    {manage === "regen" ? tx.mfaCode : tx.mfaCodeOrRecovery}
                  </label>
                  {manage === "regen" ? (
                    <OtpInput ref={codeRef} id="mfa-manage-code" value={code} onChange={setCode} className={INPUT} {...errFor("code")} />
                  ) : (
                    <input
                      ref={codeRef}
                      id="mfa-manage-code"
                      type="text"
                      autoComplete="one-time-code"
                      autoCapitalize="none"
                      spellCheck={false}
                      maxLength={24}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      className={`${INPUT} font-mono tracking-wider`}
                      {...errFor("code")}
                    />
                  )}
                </div>
                {errLine}
                <div className="flex flex-wrap justify-end gap-2">
                  <button type="button" className={SOFT} onClick={() => (setManage(null), reset())}>
                    {tx.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    aria-busy={busy}
                    className={
                      manage === "disable"
                        ? "min-h-[44px] rounded-full border border-rev bg-rev-bg px-4 py-2 text-[.92rem] font-medium text-rev disabled:opacity-60"
                        : PRIMARY
                    }
                  >
                    {busy ? tx.pleaseWait : manage === "regen" ? tx.mfaRegen : tx.mfaDisable}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </details>
  );
}
