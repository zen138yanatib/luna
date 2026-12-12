"use client";

/* ความเป็นส่วนตัวและข้อมูลของฉัน (PDPA, Lab 13) — อยู่ในหน้าตั้งค่า
   รับข่าวสารการตลาด · ดาวน์โหลดข้อมูลของฉัน · ดูนโยบาย · ลบบัญชี */

import { useRef, useState } from "react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { api, authFetch } from "@/lib/api";
import { API_BASE } from "@/lib/config";
import { PRIVACY_TEXT, CHROME_TEXT } from "@/lib/chromeText";
import { Download, FileText, Mail, ScrollText, Trash2 } from "lucide-react";
import LegalModal from "./LegalModal";
import { Checkbox, FieldError, INPUT_CLS, Label } from "./ui/Field";
import { Button, Spinner } from "./ui/kit";
import { OAUTH_TEXT } from "@/lib/oauthText";
import { PasswordInput } from "./ui/PasswordInput";
import { DANGER_TEXT, DisclosureRow, Group, Row, RowButton } from "./ui/SettingsList";
import { useToast } from "./ui/Toast";
import Switch from "./ui/Switch";

export default function PrivacySettings() {
  const { lang } = useApp();
  const { user, logout } = useAuth();
  const t = PRIVACY_TEXT[lang] || PRIVACY_TEXT.th;
  const ct = CHROME_TEXT[lang];
  const [marketing, setMarketing] = useState(!!user?.marketingOptIn);
  const [msg, setMsg] = useState(null);
  const [doc, setDoc] = useState(null);
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [forfeit, setForfeit] = useState(false);
  const [walletLeft, setWalletLeft] = useState(0);
  const [blockers, setBlockers] = useState([]);
  const [busy, setBusy] = useState(""); // "" | "marketing" | "export" | "delete" — กันกดซ้ำ
  const inFlight = useRef(false);
  const toast = useToast();

  if (!user) return null;

  // ทำทีละอย่าง — กดซ้ำระหว่างรอผลจะไม่ยิงซ้ำ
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

  const toggleMarketing = (next) =>
    guard("marketing", async () => {
      setMarketing(next);
      const r = await api("/api/me/preferences", { method: "PUT", auth: true, body: { marketingOptIn: next } });
      toast(r.ok ? { tone: "ok", message: t.saved } : { tone: "error", message: t.failed });
      if (!r.ok) setMarketing(!next);
    });

  const download = () =>
    guard("export", async () => {
      try {
        const res = await authFetch(API_BASE + "/api/me/export");
        if (!res.ok) throw new Error("export_failed");
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement("a");
        a.href = url;
        a.download = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") || "")?.[1] || "my-data.json";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast({ tone: "ok", message: t.exported });
      } catch {
        // ออฟไลน์ / server ตอบ error → แจ้งผู้ใช้แทนการเงียบหาย
        toast({ tone: "error", message: t.exportFailed });
      }
    });

  const del = () =>
    guard("delete", async () => {
      setBlockers([]);
      setMsg(null);
      const r = await api("/api/me/delete", { method: "POST", auth: true, body: { password: pw, confirm, forfeitBalance: forfeit } });
      if (r.ok) return logout();
      // บัญชีที่สมัครด้วย LINE/Google/Facebook ยังไม่มีรหัสผ่าน → บอกให้ตั้งก่อน (ตั้งค่า → ช่องทางเข้าสู่ระบบ)
      if (r.status === 401) return setMsg({ ok: false, text: user.hasPassword === false ? (OAUTH_TEXT[lang] || OAUTH_TEXT.en).needPassword : t.wrongPw });
      if (r.data?.blockers) {
        setBlockers(r.data.blockers);
        setWalletLeft(r.data.walletBalance || 0);
        return;
      }
      setMsg({ ok: false, text: t.failed });
    });

  return (
    <>
      <Group title={t.heading}>
        <Row icon={Mail} tint="pink" label={t.marketing} labelId="privacy-marketing">
          <Switch checked={marketing} disabled={busy === "marketing"} onChange={toggleMarketing} label={t.marketing} />
        </Row>
        <RowButton
          icon={Download}
          tint="sky"
          label={busy === "export" ? t.exporting : t.download}
          onClick={download}
          disabled={busy === "export"}
          aria-busy={busy === "export"}
          trailing={busy === "export" ? <Spinner className="h-4 w-4 text-ink-soft" /> : undefined}
        />
        <RowButton icon={ScrollText} tint="violet" label={t.privacy} onClick={() => setDoc("privacy")} />
        <RowButton icon={FileText} tint="slate" label={t.terms} onClick={() => setDoc("terms")} />
      </Group>

      {/* พื้นที่อันตราย — แยกออกมาชัด ๆ ต้องกรอกรหัสผ่าน + พิมพ์ DELETE ก่อนกดได้ */}
      <Group title={ct.dangerZone} danger>
        <DisclosureRow icon={Trash2} tint="red" label={t.danger} danger open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
          <p className="text-caption text-ink-soft">{t.dangerHint}</p>
          <div className="mt-3 flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="del-pw">{t.password}</Label>
              <PasswordInput
                lang={lang}
                id="del-pw"
                autoComplete="current-password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                aria-invalid={msg?.text === t.wrongPw}
                aria-describedby={msg ? "privacy-msg" : undefined}
                className={INPUT_CLS}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="del-confirm">{t.typeDelete}</Label>
              <input
                id="del-confirm"
                placeholder="DELETE"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className={`${INPUT_CLS} font-mono tracking-wider`}
              />
            </div>
            {blockers.includes("wallet_balance") && (
              <label className="flex cursor-pointer items-start gap-2.5 text-sm2 text-ink">
                <Checkbox className="mt-[2px]" checked={forfeit} onChange={(e) => setForfeit(e.target.checked)} />
                {t.forfeit(walletLeft)}
              </label>
            )}
            {blockers.length > 0 && (
              <ul className={`list-inside list-disc text-caption ${DANGER_TEXT}`}>
                {blockers.map((b) => (
                  <li key={b}>{t.blockers[b] || b}</li>
                ))}
              </ul>
            )}
            {msg && <FieldError id="privacy-msg">{msg.text}</FieldError>}
            <Button variant="danger" block icon={Trash2} disabled={!pw || confirm !== "DELETE" || busy === "delete"} loading={busy === "delete"} onClick={del}>
              {busy === "delete" ? t.deleting : t.deleteBtn}
            </Button>
          </div>
        </DisclosureRow>
      </Group>
      {doc && <LegalModal doc={doc} onClose={() => setDoc(null)} />}
    </>
  );
}
