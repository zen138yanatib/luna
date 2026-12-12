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
import { Copy, Download, ExternalLink, Smartphone } from "lucide-react";
import { FieldError, INPUT_CLS, Label } from "./ui/Field";
import { Button } from "./ui/kit";
import { PasswordInput } from "./ui/PasswordInput";
import OtpInput, { OTP_LENGTH } from "./ui/OtpInput";
import { DANGER_TEXT, DisclosureRow } from "./ui/SettingsList";
import { useToast } from "./ui/Toast";

const INPUT = INPUT_CLS;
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
  const errLine = err && <FieldError id="mfa-err">{err.text}</FieldError>;
  const passwordField = (id) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{stage === "idle" && !enabled ? tx.mfaPwPrompt : tx.currentPassword}</Label>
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
    <DisclosureRow
      ref={detailsRef}
      icon={Smartphone}
      tint="green"
      label={tx.mfaTitle}
      badge={
        st && (
          <span className={`ml-2 inline-block rounded-full px-2 py-px align-[1px] text-[.7rem] font-semibold ${enabled ? "bg-ok-bg text-[#0b7a5f] dark:text-ok" : "bg-ink/[0.07] text-ink-soft"}`}>
            {enabled ? tx.mfaStateOn : tx.mfaStateOff}
          </span>
        )
      }
    >
      <div className="mt-1 flex flex-col gap-3 text-left">
        {st?.adminRequired && !enabled && stage !== "codes" && (
          <p role="status" className="rounded-[14px] bg-gold/15 px-3.5 py-2.5 text-caption text-ink shadow-[0_0_0_1px_rgb(245_177_61/.45)]">
            {tx.mfaAdminRequired}
          </p>
        )}

        {/* ---------- รหัสกู้คืน (แสดงครั้งเดียว) ---------- */}
        {stage === "codes" && (
          <section aria-labelledby="mfa-codes-title" className="flex flex-col gap-2.5">
            <h4 id="mfa-codes-title" className="font-display text-h3 text-ink">
              {tx.recoveryTitle}
            </h4>
            <p className="text-caption text-ink-soft">{tx.recoveryHint}</p>
            <ol className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-[14px] border border-line-strong bg-field p-3 font-mono text-sm2 tabular-nums text-ink">
              {codes.map((c) => (
                <li key={c} className="select-all whitespace-nowrap text-center">
                  {c}
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" icon={Copy} onClick={() => copy(codes.join("\n"))}>
                {tx.copyAll}
              </Button>
              <Button size="sm" icon={Download} onClick={download}>
                {tx.download}
              </Button>
            </div>
            <Button
              variant="inverse"
              onClick={() => {
                setCodes([]);
                setStage("idle");
              }}
            >
              {tx.recoveryDone}
            </Button>
          </section>
        )}

        {/* ---------- ยังไม่เปิด: เริ่มตั้งค่า ---------- */}
        {stage === "idle" && st && !enabled && (
          <form onSubmit={startSetup} noValidate className="flex flex-col gap-2.5">
            <p className="text-caption text-ink-soft">{tx.mfaIntro}</p>
            <input type="email" name="username" autoComplete="username" value={user.email || ""} readOnly hidden />
            {passwordField("mfa-pw")}
            {errLine}
            <Button type="submit" variant="inverse" disabled={busy} loading={busy} className="self-start">
              {busy ? tx.pleaseWait : tx.mfaStart}
            </Button>
          </form>
        )}

        {/* ---------- ขั้นตั้งค่า: เพิ่มในแอป + ยืนยันรหัส ---------- */}
        {stage === "setup" && setup && (
          <form onSubmit={enable} noValidate className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <span className="text-sm2 font-medium text-ink">{tx.mfaStep1}</span>
              <a
                href={setup.otpauthUri}
                className="inline-flex min-h-[40px] items-center gap-2 self-start rounded-full bg-raised px-4 text-sm2 font-medium text-ink shadow-e1 transition-colors hover:bg-hover"
              >
                <ExternalLink aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} /> {tx.mfaOpenApp}
              </a>
              <span className="text-caption text-ink-soft">{tx.mfaKeyHint}</span>
              <div className="flex items-stretch gap-2">
                <code
                  aria-label={tx.mfaKeyLabel}
                  className="min-w-0 flex-1 select-all break-words rounded-[14px] border border-line-strong bg-field px-3 py-2 font-mono text-sm2 leading-relaxed tracking-wide text-ink"
                >
                  {groupKey(setup.secret)}
                </code>
                <Button size="sm" icon={Copy} className="flex-none self-center" onClick={() => copy(setup.secret)}>
                  <span className="sr-only sm:not-sr-only">{tx.copy}</span>
                </Button>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="mfa-code">{tx.mfaStep2}</Label>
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
              <Button type="submit" variant="inverse" disabled={busy || code.length !== OTP_LENGTH} loading={busy} className="flex-1">
                {busy ? tx.pleaseWait : tx.mfaEnableBtn}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setStage("idle");
                  setSetup(null);
                  reset();
                }}
              >
                {tx.cancel}
              </Button>
            </div>
          </form>
        )}

        {/* ---------- เปิดอยู่: สถานะ + จัดการ ---------- */}
        {stage === "idle" && enabled && (
          <div className="flex flex-col gap-2.5">
            <p className="text-caption text-ink-soft">
              {st.enabledAt && fill(tx.mfaSince, { date: new Date(st.enabledAt).toLocaleDateString(localeOf(lang)) })}
              {st.enabledAt && " · "}
              <span className={st.recoveryRemaining <= 2 ? DANGER_TEXT : undefined}>{fill(tx.mfaRemaining, { n: st.recoveryRemaining })}</span>
            </p>
            {!manage ? (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => (reset(), setManage("regen"))}>
                  {tx.mfaRegen}
                </Button>
                <Button size="sm" className="!text-[#b8284a] dark:!text-rev" onClick={() => (reset(), setManage("disable"))}>
                  {tx.mfaDisable}
                </Button>
              </div>
            ) : (
              <form onSubmit={submitManage} noValidate className="flex flex-col gap-3 rounded-[16px] bg-raised p-3.5 shadow-e1">
                <span className="text-sm2 font-semibold text-ink">{manage === "regen" ? tx.mfaRegen : tx.mfaDisable}</span>
                <p className="-mt-2 text-caption text-ink-soft">{manage === "regen" ? tx.mfaRegenHint : tx.mfaDisableHint}</p>
                <input type="email" name="username" autoComplete="username" value={user.email || ""} readOnly hidden />
                {passwordField("mfa-manage-pw")}
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="mfa-manage-code">{manage === "regen" ? tx.mfaCode : tx.mfaCodeOrRecovery}</Label>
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
                  <Button variant="ghost" onClick={() => (setManage(null), reset())}>
                    {tx.cancel}
                  </Button>
                  <Button type="submit" variant={manage === "disable" ? "danger" : "inverse"} disabled={busy} loading={busy}>
                    {busy ? tx.pleaseWait : manage === "regen" ? tx.mfaRegen : tx.mfaDisable}
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </DisclosureRow>
  );
}
