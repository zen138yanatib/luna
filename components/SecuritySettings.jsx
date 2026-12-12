"use client";

/* ความปลอดภัยของบัญชี (อยู่ในหน้าตั้งค่า)
   • เปลี่ยนรหัสผ่าน — POST /api/auth/change-password → ได้ access token ใหม่ (เครื่องอื่นถูกออกจากระบบ)
   • ยืนยันตัวตนสองชั้น (2FA) — components/MfaSettings.jsx
   • ช่องทางเข้าสู่ระบบ (รหัสผ่าน / LINE / Google / Facebook) + ตั้งรหัสผ่านให้บัญชีที่ไม่มี — components/LinkedAccounts.jsx
   • ออกจากระบบทุกอุปกรณ์ — POST /api/auth/logout-all (รวมเครื่องนี้)
   focus="mfa" = เปิดจากคอนโซลผู้ดูแล (แอดมินต้องตั้ง 2FA ก่อน) → กางส่วน 2FA ให้เลย */

import { useRef, useState } from "react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { api, setAccess } from "@/lib/api";
import { AUTH_TEXT, authErrorKey, pwPolicyOk } from "@/lib/authText";
import { KeyRound, LogOut } from "lucide-react";
import LinkedAccounts from "./LinkedAccounts";
import MfaSettings from "./MfaSettings";
import { FieldError, INPUT_CLS, Label } from "./ui/Field";
import { Button } from "./ui/kit";
import { PasswordHints, PasswordInput } from "./ui/PasswordInput";
import { DisclosureRow, Group, RowButton } from "./ui/SettingsList";
import { useToast } from "./ui/Toast";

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
  // บัญชีที่สมัครผ่าน Google/Facebook/LINE อาจยังไม่มีรหัสผ่าน (ตั้งได้ที่ LinkedAccounts)
  const hasPassword = user.hasPassword ?? (!user.provider || user.provider === "email");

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
    <Group title={tx.securityHeading}>
      {hasPassword && (
        <DisclosureRow icon={KeyRound} tint="amber" label={tx.changePwTitle}>
          <form onSubmit={changePassword} noValidate className="flex flex-col gap-3.5">
            {/* ช่องอีเมลแบบซ่อน ให้ตัวจัดการรหัสผ่านรู้ว่าเป็นบัญชีไหน */}
            <input type="email" name="username" autoComplete="username" value={user.email || ""} readOnly hidden />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sec-current">{tx.currentPassword}</Label>
              <PasswordInput
                ref={curRef}
                lang={lang}
                id="sec-current"
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                aria-invalid={err?.field === "current"}
                aria-describedby={err?.field === "current" ? "sec-err" : undefined}
                className={INPUT_CLS}
              />
              {err?.field === "current" && <FieldError id="sec-err">{err.text}</FieldError>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sec-new">{tx.newPassword}</Label>
              <PasswordInput
                ref={nextRef}
                lang={lang}
                id="sec-new"
                autoComplete="new-password"
                value={next}
                onChange={(e) => setNext(e.target.value)}
                aria-invalid={err?.field === "next"}
                aria-describedby={`sec-rules${err?.field === "next" ? " sec-err" : ""}`}
                className={INPUT_CLS}
              />
              <PasswordHints id="sec-rules" value={next} lang={lang} />
              {err?.field === "next" && <FieldError id="sec-err">{err.text}</FieldError>}
            </div>
            <Button type="submit" variant="inverse" disabled={busy} loading={busy} className="self-start">
              {busy ? tx.saving : tx.changePwBtn}
            </Button>
          </form>
        </DisclosureRow>
      )}

      {hasPassword && <MfaSettings autoOpen={focus === "mfa"} />}

      <LinkedAccounts />

      <RowButton
        icon={LogOut}
        tint="slate"
        label={outBusy ? tx.pleaseWait : armed ? tx.logoutAllConfirm : tx.logoutAll}
        hint={tx.logoutAllHint}
        danger={armed}
        onClick={signOutEverywhere}
        onBlur={() => setArmed(false)}
        disabled={outBusy}
        aria-busy={outBusy}
      />
    </Group>
  );
}
