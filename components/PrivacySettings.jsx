"use client";

/* ความเป็นส่วนตัวและข้อมูลของฉัน (PDPA, Lab 13) — อยู่ในหน้าตั้งค่า
   รับข่าวสารการตลาด · ดาวน์โหลดข้อมูลของฉัน · ดูนโยบาย · ลบบัญชี */

import { useRef, useState } from "react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { api, authFetch } from "@/lib/api";
import { API_BASE } from "@/lib/config";
import LegalModal from "./LegalModal";
import { useToast } from "./ui/Toast";
import Switch from "./ui/Switch";

const T = {
  th: {
    heading: "ความเป็นส่วนตัวและข้อมูลของฉัน",
    marketing: "รับข่าวสารและโปรโมชันทางอีเมล",
    download: "ดาวน์โหลดข้อมูลของฉัน",
    privacy: "นโยบายความเป็นส่วนตัว",
    terms: "ข้อกำหนดการใช้งาน",
    danger: "ลบบัญชี",
    dangerHint: "ลบชื่อ อีเมล รหัสผ่าน และที่อยู่ทันที ประวัติการเงินจะถูกเก็บแบบระบุตัวตนไม่ได้ตามกฎหมาย — ย้อนกลับไม่ได้",
    password: "รหัสผ่าน",
    typeDelete: 'พิมพ์คำว่า DELETE เพื่อยืนยัน',
    forfeit: (n) => `ยอมสละโทเคนที่เหลือ ✦ ${n}`,
    deleteBtn: "ลบบัญชีถาวร",
    saved: "บันทึกแล้ว ✓",
    failed: "ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง",
    wrongPw: "รหัสผ่านไม่ถูกต้อง",
    exportFailed: "ดาวน์โหลดข้อมูลไม่สำเร็จ ลองใหม่อีกครั้ง",
    exporting: "กำลังเตรียมไฟล์…",
    exported: "ดาวน์โหลดข้อมูลแล้ว ✓",
    deleting: "กำลังลบบัญชี…",
    blockers: {
      open_orders: "มีคำสั่งซื้อที่ยังไม่จบ",
      open_returns: "มีคำขอคืนสินค้าที่ยังไม่จบ",
      shop_open_orders: "ร้านของคุณมีออเดอร์ค้าง",
      shop_balance: "ร้านของคุณยังมียอดเงินค้าง — ถอนออกก่อน",
      pending_payout: "มีคำขอถอนเงินที่รอโอน",
      last_admin: "คุณเป็นแอดมินคนสุดท้าย",
      wallet_balance: "ยังมีโทเคนในกระเป๋า — ติ๊กยอมสละก่อน",
    },
  },
  en: {
    heading: "Privacy & my data",
    marketing: "Email me news and offers",
    download: "Download my data",
    privacy: "Privacy Policy",
    terms: "Terms of Use",
    danger: "Delete account",
    dangerHint: "Your name, email, password and addresses are removed immediately. Financial history is kept de-identified as required by law. This can't be undone.",
    password: "Password",
    typeDelete: "Type DELETE to confirm",
    forfeit: (n) => `I give up my remaining ✦ ${n} tokens`,
    deleteBtn: "Delete my account",
    saved: "Saved ✓",
    failed: "Something went wrong. Please try again.",
    wrongPw: "Wrong password",
    exportFailed: "Couldn't download your data. Please try again.",
    exporting: "Preparing file…",
    exported: "Your data has been downloaded ✓",
    deleting: "Deleting account…",
    blockers: {
      open_orders: "You have orders still in progress",
      open_returns: "You have a return in progress",
      shop_open_orders: "Your shop has open orders",
      shop_balance: "Your shop still has a balance — withdraw it first",
      pending_payout: "A payout is still pending",
      last_admin: "You are the last admin",
      wallet_balance: "You still have tokens — tick the box to give them up",
    },
  },
  zh: {
    heading: "隐私与我的数据",
    marketing: "通过邮件接收新闻和优惠",
    download: "下载我的数据",
    privacy: "隐私政策",
    terms: "使用条款",
    danger: "删除账户",
    dangerHint: "你的姓名、邮箱、密码和地址将立即删除。财务记录会依法以匿名方式保留。此操作无法撤销。",
    password: "密码",
    typeDelete: "输入 DELETE 以确认",
    forfeit: (n) => `我放弃剩余的 ✦ ${n} 代币`,
    deleteBtn: "永久删除账户",
    saved: "已保存 ✓",
    failed: "操作失败，请重试。",
    wrongPw: "密码错误",
    exportFailed: "无法下载你的数据，请重试。",
    exporting: "正在准备文件…",
    exported: "数据已下载 ✓",
    deleting: "正在删除账户…",
    blockers: {
      open_orders: "你还有未完成的订单",
      open_returns: "你还有未完成的退货申请",
      shop_open_orders: "你的店铺还有未完成的订单",
      shop_balance: "你的店铺仍有余额——请先提现",
      pending_payout: "还有待处理的提现申请",
      last_admin: "你是最后一位管理员",
      wallet_balance: "钱包中仍有代币——请先勾选放弃",
    },
  },
  ja: {
    heading: "プライバシーとマイデータ",
    marketing: "ニュースとお得な情報をメールで受け取る",
    download: "マイデータをダウンロード",
    privacy: "プライバシーポリシー",
    terms: "利用規約",
    danger: "アカウントを削除",
    dangerHint: "お名前・メールアドレス・パスワード・住所はすぐに削除されます。取引履歴は法令に基づき個人を特定できない形で保管されます。元に戻すことはできません。",
    password: "パスワード",
    typeDelete: "確認のため DELETE と入力してください",
    forfeit: (n) => `残りの ✦ ${n} トークンを放棄します`,
    deleteBtn: "アカウントを完全に削除",
    saved: "保存しました ✓",
    failed: "処理できませんでした。もう一度お試しください。",
    wrongPw: "パスワードが正しくありません",
    exportFailed: "データをダウンロードできませんでした。もう一度お試しください。",
    exporting: "ファイルを準備中…",
    exported: "データをダウンロードしました ✓",
    deleting: "アカウントを削除中…",
    blockers: {
      open_orders: "進行中の注文があります",
      open_returns: "進行中の返品申請があります",
      shop_open_orders: "ショップに未完了の注文があります",
      shop_balance: "ショップに残高があります。先に出金してください",
      pending_payout: "処理待ちの出金申請があります",
      last_admin: "あなたが最後の管理者です",
      wallet_balance: "トークンが残っています。放棄するにはチェックを入れてください",
    },
  },
};

export default function PrivacySettings() {
  const { lang } = useApp();
  const { user, logout } = useAuth();
  const t = T[lang] || T.th;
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
      if (r.status === 401) return setMsg({ ok: false, text: t.wrongPw });
      if (r.data?.blockers) {
        setBlockers(r.data.blockers);
        setWalletLeft(r.data.walletBalance || 0);
        return;
      }
      setMsg({ ok: false, text: t.failed });
    });

  return (
    <div className="border-t border-cream-deep py-3.5">
      <span className="mb-2.5 block font-display text-[1.05rem] text-ink">{t.heading}</span>
      <div className="flex items-center justify-between gap-4 rounded-[16px] border border-cream-deep bg-card-bg px-4 py-3">
        <span id="privacy-marketing" className="text-[.92rem] leading-snug text-ink">
          {t.marketing}
        </span>
        <Switch checked={marketing} disabled={busy === "marketing"} onChange={toggleMarketing} label={t.marketing} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-2">
        <button type="button" onClick={download} disabled={busy === "export"} aria-busy={busy === "export"} className="mr-2 inline-flex min-h-[40px] items-center gap-2 rounded-full border border-cream-deep bg-card-bg px-4 py-1.5 text-[.88rem] text-ink transition-colors hover:bg-hover disabled:opacity-60">
          <svg className="h-4 w-4 text-ink-soft" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
          </svg>
          {busy === "export" ? t.exporting : t.download}
        </button>
        <button type="button" onClick={() => setDoc("privacy")} className="min-h-[40px] rounded-full px-2.5 text-[.84rem] text-accent-deep underline-offset-4 hover:underline">
          {t.privacy}
        </button>
        <span aria-hidden="true" className="text-ink-soft/60">·</span>
        <button type="button" onClick={() => setDoc("terms")} className="min-h-[40px] rounded-full px-2.5 text-[.84rem] text-accent-deep underline-offset-4 hover:underline">
          {t.terms}
        </button>
      </div>

      <details className="disclosure mt-3 rounded-[16px] border border-rev/45 bg-rev-bg/40 px-4 transition-colors open:pb-4 hover:border-rev" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className="min-h-[48px] text-[.92rem] text-rev">
          <span className="inline-flex items-center gap-2.5">
            <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
            </svg>
            {t.danger}
          </span>
        </summary>
        <p className="text-[.82rem] leading-snug text-ink-soft">{t.dangerHint}</p>
        <div className="mt-2 flex flex-col gap-2">
          <input type="password" autoComplete="current-password" aria-label={t.password} placeholder={t.password} value={pw} onChange={(e) => setPw(e.target.value)} aria-invalid={msg?.text === t.wrongPw} aria-describedby={msg ? "privacy-msg" : undefined} className="rounded-[12px] border border-cream-deep bg-field px-3 py-2 text-[.92rem] text-ink placeholder:text-ink-soft focus:border-rev" />
          <input aria-label={t.typeDelete} placeholder={t.typeDelete} autoComplete="off" autoCapitalize="characters" spellCheck={false} value={confirm} onChange={(e) => setConfirm(e.target.value)} className="rounded-[12px] border border-cream-deep bg-field px-3 py-2 text-[.92rem] text-ink placeholder:text-ink-soft focus:border-rev" />
          {blockers.includes("wallet_balance") && (
            <label className="flex items-center gap-2 text-[.84rem] text-ink">
              <input type="checkbox" className="accent-[#e5486f]" checked={forfeit} onChange={(e) => setForfeit(e.target.checked)} />
              {t.forfeit(walletLeft)}
            </label>
          )}
          {blockers.length > 0 && (
            <ul className="list-inside list-disc text-[.82rem] text-rev">
              {blockers.map((b) => (
                <li key={b}>{t.blockers[b] || b}</li>
              ))}
            </ul>
          )}
          {msg && (
            <p id="privacy-msg" role="alert" className={`text-[.84rem] ${msg.ok ? "text-ok" : "text-rev"}`}>
              {msg.text}
            </p>
          )}
          <button type="button" disabled={!pw || confirm !== "DELETE" || busy === "delete"} aria-busy={busy === "delete"} onClick={del} className="min-h-[44px] rounded-full border border-rev bg-card-bg px-4 py-2 text-[.9rem] text-rev transition-colors hover:bg-rev-bg disabled:cursor-not-allowed disabled:opacity-50">
            {busy === "delete" ? t.deleting : t.deleteBtn}
          </button>
        </div>
      </details>
      {doc && <LegalModal doc={doc} onClose={() => setDoc(null)} />}
    </div>
  );
}
