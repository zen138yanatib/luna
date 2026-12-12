"use client";

/* ช่องทางเข้าสู่ระบบ (อยู่ในหน้าตั้งค่า → ความปลอดภัย)
   • รายการ: รหัสผ่าน (ตั้งแล้ว/ยังไม่ตั้ง) + LINE / Google / Facebook ที่ backend เปิดใช้
   • เชื่อม: POST /api/auth/oauth/<p>/intent { intent: "link", password } → เปิดหน้าผู้ให้บริการ → กลับมาที่ #oauth=linked
     (บัญชีที่มีรหัสผ่านต้องยืนยันรหัสผ่านก่อน — กันคนที่ได้ session ไปแอบเชื่อมบัญชีตัวเองไว้)
   • ยกเลิกการเชื่อม: DELETE /api/auth/oauth/identities/<p> (แตะสองครั้ง) — ห้ามลบช่องทางสุดท้าย (backend ตรวจซ้ำ)
   • ตั้งรหัสผ่าน (บัญชีที่สมัครด้วยผู้ให้บริการ): ยืนยันตัวตนซ้ำกับผู้ให้บริการ (#oauth=reauth&ticket=…) แล้ว
     POST /api/auth/oauth/set-password — หลังจากนั้นเปลี่ยนรหัส / ลบบัญชี / เปิด 2FA / เปลี่ยนบัญชีรับเงิน ได้ตามปกติ */

import { useCallback, useEffect, useRef, useState } from "react";
import { KeyRound, Link2 } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { AUTH_TEXT, authErrorKey, pwPolicyOk } from "@/lib/authText";
import { OAUTH_TEXT, oauthErrorText } from "@/lib/oauthText";
import { OAUTH_ORDER, PROVIDER_MARKS, goToOAuth } from "./OAuthButtons";
import { FieldError, INPUT_CLS, Label } from "./ui/Field";
import { Button } from "./ui/kit";
import { PasswordHints, PasswordInput } from "./ui/PasswordInput";
import { DisclosureRow, Row } from "./ui/SettingsList";
import { useToast } from "./ui/Toast";

const H = { "X-Selene-Auth": "1" };

export default function LinkedAccounts() {
  const { lang } = useApp();
  const { user, finishAuth, oauthResult, clearOAuthResult } = useAuth();
  const toast = useToast();
  const ot = OAUTH_TEXT[lang] || OAUTH_TEXT.en;
  const tx = AUTH_TEXT[lang] || AUTH_TEXT.en;
  const name = (p) => ot.providers[p] || p;
  const fill = (s, vars) => Object.entries(vars).reduce((acc, [k, v]) => acc.split(`{${k}}`).join(v), s);
  const errText = (r) => oauthErrorText(lang, r.data?.error) || tx[authErrorKey(r.status, r.data)] || tx.genericErr;

  const [info, setInfo] = useState(null); // { identities, hasPassword, providers }
  const [busy, setBusy] = useState("");
  const [linking, setLinking] = useState(""); // provider ที่กำลังกรอกรหัสผ่านเพื่อเชื่อม
  const [linkPw, setLinkPw] = useState("");
  const [linkErr, setLinkErr] = useState("");
  const [armed, setArmed] = useState(""); // ยกเลิกการเชื่อม: แตะสองครั้ง
  const [reauth, setReauth] = useState(null); // { ticket, provider } หลังยืนยันตัวตนซ้ำ
  const [newPw, setNewPw] = useState("");
  const [pwErr, setPwErr] = useState("");
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    const r = await api("/api/auth/oauth/identities", { auth: true });
    if (r.ok && r.data) setInfo(r.data);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  // ผลจากการไปหน้าผู้ให้บริการ (AuthContext อ่านจาก #oauth=…)
  useEffect(() => {
    if (!oauthResult) return;
    if (oauthResult.kind === "linked") toast({ tone: "ok", message: fill(ot.linkedToast, { p: name(oauthResult.provider) }) });
    else if (oauthResult.kind === "reauth" && oauthResult.ticket) setReauth({ ticket: oauthResult.ticket, provider: oauthResult.provider });
    else if (oauthResult.kind === "error") toast({ tone: "error", message: oauthErrorText(lang, oauthResult.code) || tx[oauthResult.code] || ot.errors.oauth_failed });
    clearOAuthResult();
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oauthResult]);

  async function guard(kind, fn) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(kind);
    try {
      await fn();
    } finally {
      inFlight.current = false;
      setBusy("");
    }
  }

  if (!user || !info) return null;
  const linked = new Map(info.identities.map((i) => [i.provider, i]));
  const shown = OAUTH_ORDER.filter((p) => info.providers.includes(p) || linked.has(p));
  if (!shown.length) return null; // ยังไม่ได้ตั้งค่าผู้ให้บริการใดเลย

  // ขอเริ่ม flow (ต้องล็อกอินอยู่) แล้วพาทั้งหน้าไปที่ backend
  const startIntent = (p, intent, password) =>
    guard(`${intent}:${p}`, async () => {
      setLinkErr("");
      const r = await api(`/api/auth/oauth/${p}/intent`, { method: "POST", auth: true, headers: H, body: { intent, password } });
      if (r.ok && r.data?.path) return goToOAuth(r.data.path);
      if (r.data?.error === "invalid_credentials") return setLinkErr(tx.wrongCurrent);
      toast({ tone: "error", message: errText(r) });
    });

  const unlink = (p) => {
    if (armed !== p) return setArmed(p);
    guard(`unlink:${p}`, async () => {
      setArmed("");
      const r = await api(`/api/auth/oauth/identities/${p}`, { method: "DELETE", auth: true, headers: H });
      if (r.ok) toast({ tone: "ok", message: fill(ot.unlinkedToast, { p: name(p) }) });
      else toast({ tone: "error", message: errText(r) });
      load();
    });
  };

  const savePassword = (e) => {
    e.preventDefault();
    if (!pwPolicyOk(newPw)) return setPwErr(tx.pwPolicy);
    guard("setpw", async () => {
      setPwErr("");
      const r = await api("/api/auth/oauth/set-password", { method: "POST", auth: true, headers: H, body: { ticket: reauth.ticket, newPassword: newPw } });
      if (r.ok && r.data?.accessToken) {
        finishAuth(r.data);
        setReauth(null);
        setNewPw("");
        toast({ tone: "ok", message: ot.setPwDone });
        return load();
      }
      if (r.data?.error === "reauth_required") setReauth(null);
      setPwErr(errText(r));
    });
  };

  const linkedEnabled = info.identities.filter((i) => info.providers.includes(i.provider)).map((i) => i.provider);

  return (
    <>
      <Row icon={Link2} tint="green" label={ot.linkedHeading} hint={ot.linkedHint} stacked>
        <ul className="flex flex-col gap-2" data-testid="linked-accounts">
          <li className="flex min-h-[44px] items-center gap-3 rounded-[14px] bg-field/70 px-3 py-2 shadow-e1">
            <KeyRound aria-hidden="true" className="h-[18px] w-[18px] flex-none text-ink-soft" strokeWidth={2} />
            <span className="min-w-0 flex-1 text-sm2 text-ink">{ot.passwordMethod}</span>
            <span className="flex-none text-caption text-ink-soft">{info.hasPassword ? ot.passwordOn : ot.passwordOff}</span>
          </li>
          {shown.map((p) => {
            const Mark = PROVIDER_MARKS[p];
            const id = linked.get(p);
            const who = id?.email || id?.name;
            return (
              <li key={p} data-provider={p} className="rounded-[14px] bg-field/70 px-3 py-2 shadow-e1">
                <div className="flex min-h-[28px] flex-wrap items-center gap-x-3 gap-y-1.5">
                  <Mark size={18} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm2 text-ink">{name(p)}</span>
                    <span className="block truncate text-caption text-ink-soft">{id ? (who ? fill(ot.linkedAs, { who }) : ot.linkedNoName) : ot.notLinked}</span>
                  </span>
                  {id ? (
                    <Button
                      size="sm"
                      variant={armed === p ? "danger" : "secondary"}
                      onClick={() => unlink(p)}
                      onBlur={() => setArmed("")}
                      disabled={!!busy}
                      loading={busy === `unlink:${p}`}
                    >
                      {armed === p ? ot.unlinkConfirm : ot.unlink}
                    </Button>
                  ) : (
                    info.providers.includes(p) && (
                      <Button
                        size="sm"
                        variant="secondary"
                        aria-expanded={info.hasPassword ? linking === p : undefined}
                        onClick={() => (info.hasPassword ? (setLinking(linking === p ? "" : p), setLinkPw(""), setLinkErr("")) : startIntent(p, "link"))}
                        disabled={!!busy}
                        loading={busy === `link:${p}`}
                      >
                        {ot.link}
                      </Button>
                    )
                  )}
                </div>
                {!id && linking === p && info.hasPassword && (
                  <form
                    className="mt-3 flex flex-col gap-2"
                    noValidate
                    onSubmit={(e) => {
                      e.preventDefault();
                      startIntent(p, "link", linkPw);
                    }}
                  >
                    <input type="email" name="username" autoComplete="username" value={user.email || ""} readOnly hidden />
                    <Label htmlFor={`link-pw-${p}`}>{fill(ot.linkPwLabel, { p: name(p) })}</Label>
                    <PasswordInput
                      lang={lang}
                      id={`link-pw-${p}`}
                      autoComplete="current-password"
                      value={linkPw}
                      onChange={(e) => setLinkPw(e.target.value)}
                      aria-invalid={!!linkErr}
                      aria-describedby={linkErr ? `link-err-${p}` : undefined}
                      className={INPUT_CLS}
                    />
                    {linkErr && <FieldError id={`link-err-${p}`}>{linkErr}</FieldError>}
                    <Button type="submit" variant="inverse" size="sm" className="self-start" disabled={!linkPw || !!busy} loading={busy === `link:${p}`}>
                      {fill(ot.linkGo, { p: name(p) })}
                    </Button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      </Row>

      {/* บัญชีที่ไม่มีรหัสผ่าน: ยืนยันตัวตนซ้ำกับผู้ให้บริการก่อน แล้วจึงตั้งรหัสผ่าน */}
      {!info.hasPassword && (
        <DisclosureRow icon={KeyRound} tint="amber" label={ot.setPwTitle} open={reauth ? true : undefined}>
          <p className="text-caption text-ink-soft">{ot.setPwHint}</p>
          {reauth ? (
            <form onSubmit={savePassword} noValidate className="mt-3 flex flex-col gap-3">
              <p role="status" className="text-sm2 text-ink">{fill(ot.setPwConfirmed, { p: name(reauth.provider) })}</p>
              <p className="break-all text-caption text-ink-soft">{fill(ot.setPwEmail, { email: user.email })}</p>
              <input type="email" name="username" autoComplete="username" value={user.email || ""} readOnly hidden />
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="setpw-new">{tx.newPassword}</Label>
                <PasswordInput
                  lang={lang}
                  id="setpw-new"
                  autoComplete="new-password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  aria-invalid={!!pwErr}
                  aria-describedby={`setpw-rules${pwErr ? " setpw-err" : ""}`}
                  className={INPUT_CLS}
                />
                <PasswordHints id="setpw-rules" value={newPw} lang={lang} />
                {pwErr && <FieldError id="setpw-err">{pwErr}</FieldError>}
              </div>
              <Button type="submit" variant="inverse" className="self-start" disabled={!!busy} loading={busy === "setpw"}>
                {busy === "setpw" ? tx.saving : ot.setPwBtn}
              </Button>
            </form>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              {linkedEnabled.map((p) => {
                const Mark = PROVIDER_MARKS[p];
                return (
                  <Button key={p} variant="secondary" className="self-start" onClick={() => startIntent(p, "reauth")} disabled={!!busy} loading={busy === `reauth:${p}`}>
                    <Mark size={18} />
                    {fill(ot.setPwConfirmBtn, { p: name(p) })}
                  </Button>
                );
              })}
              {linkedEnabled.length > 0 && <p className="text-caption text-ink-soft">{fill(ot.setPwStep1, { p: linkedEnabled.map(name).join(" / ") })}</p>}
            </div>
          )}
        </DisclosureRow>
      )}
    </>
  );
}
