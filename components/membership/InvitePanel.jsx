"use client";

/* ชวนเพื่อน — ลิงก์/รหัส · คัดลอก · แชร์ (Web Share / LINE) · ความคืบหน้า (อีเมลเพื่อนถูกปิดบังจากเซิร์ฟเวอร์แล้ว)
   ข้อมูลทั้งหมดจาก GET /api/referral · รางวัลให้ฝั่งเซิร์ฟเวอร์เมื่อเพื่อนยืนยันอีเมล + ซื้อครั้งแรก */

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Gift, RotateCcw, Share2, Users } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { INVITE_TEXT } from "@/lib/plusText";
import { localeOf } from "@/lib/i18n";
import { Skeleton } from "../market/ui";
import { Button } from "../ui/kit";
import { useToast } from "../ui/Toast";

const TONE = {
  earned: "bg-ok-bg text-[#0b7a5f] dark:text-ok",
  pending: "bg-gold/20 text-[#7a4a00] dark:text-gold",
  ineligible: "bg-ink/[0.07] text-ink-soft",
};

export default function InvitePanel() {
  const { lang } = useApp();
  const t = INVITE_TEXT[lang];
  const toast = useToast();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef(null);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);

  const load = useCallback(async () => {
    setErr(false);
    const r = await api("/api/referral", { auth: true });
    if (!alive.current) return;
    if (r.ok) setData(r.data);
    else setErr(true);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (err)
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-ink/[0.035] px-4 py-3 text-sm2 text-ink-soft shadow-[0_0_0_1px_var(--line)]">
        <span>{t.loadError}</span>
        <Button size="sm" icon={RotateCcw} onClick={load}>
          {t.retry}
        </Button>
      </div>
    );
  if (!data)
    return (
      <div role="status" aria-label={t.title} className="flex flex-col gap-3">
        <Skeleton className="h-[132px] !rounded-[24px]" />
        <Skeleton className="h-16 !rounded-[20px]" delay={0.1} />
      </div>
    );

  const shareText = `${t.shareText} ${data.link}`;
  const lineUrl = `https://line.me/R/share?text=${encodeURIComponent(shareText)}`;
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  async function copy() {
    try {
      await navigator.clipboard.writeText(data.link);
      setCopied(true);
      toast({ tone: "ok", message: t.copied });
      setTimeout(() => alive.current && setCopied(false), 2000);
    } catch {
      inputRef.current?.select();
      toast({ tone: "error", message: t.copyFail });
    }
  }
  async function share() {
    try {
      await navigator.share({ title: "Selene", text: t.shareText, url: data.link });
    } catch {
      /* ผู้ใช้ยกเลิก */
    }
  }

  return (
    <div className="flex flex-col gap-4" data-invite-panel>
      <div className="relative overflow-hidden rounded-[24px] bg-ink/[0.035] px-5 pb-5 pt-4 shadow-[0_0_0_1px_var(--line)]">
        <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-[radial-gradient(circle,rgba(139,92,246,.22),transparent_70%)]" />
        <p className="relative flex items-center gap-2 font-display text-h2 text-ink">
          <Gift aria-hidden="true" className="h-5 w-5 text-[#7c4ddf] dark:text-[#b69cff]" strokeWidth={2} />
          {t.title}
        </p>
        <p className="relative mt-1 text-sm2 text-ink-soft">{t.body(data.rewards.referrer, data.rewards.referee)}</p>

        {!data.enabled ? (
          <p className="relative mt-3 rounded-[14px] bg-ink/[0.05] px-3.5 py-2.5 text-sm2 text-ink-soft">{t.disabled}</p>
        ) : (
          <>
            <label htmlFor="invite-link" className="relative mt-4 block text-caption font-medium text-ink-soft">
              {t.yourLink} · {t.yourCode} <span className="font-mono font-semibold tracking-wider text-ink" data-invite-code>{data.code}</span>
            </label>
            <input
              ref={inputRef}
              id="invite-link"
              readOnly
              value={data.link}
              onFocus={(e) => e.target.select()}
              className="relative mt-1.5 w-full rounded-[14px] bg-raised px-3.5 py-2.5 font-mono text-[.82rem] text-ink shadow-[0_0_0_1px_var(--line)] outline-none focus-visible:shadow-[0_0_0_2px_var(--inverse)]"
            />
            <div className="relative mt-3 flex flex-wrap gap-2">
              <Button variant="primary" size="sm" icon={copied ? Check : Copy} onClick={copy}>
                {copied ? t.copied : t.copy}
              </Button>
              {canShare && (
                <Button size="sm" icon={Share2} onClick={share}>
                  {t.share}
                </Button>
              )}
              <a
                href={lineUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center gap-2 rounded-full bg-[#06c755] px-3.5 text-sm2 font-medium text-white shadow-e1 transition-transform active:scale-[.98]"
              >
                <span aria-hidden="true" className="font-display text-[.72rem] font-bold tracking-tight">LINE</span>
                {t.shareLine}
              </a>
            </div>
          </>
        )}
      </div>

      {data.referredBy && (
        <p className="rounded-[16px] bg-ok-bg px-4 py-3 text-sm2 text-ink">
          {data.referredBy.status === "rewarded" ? t.referredDone(data.referredBy.tokens) : data.referredBy.status === "pending" ? t.referredPending : null}
        </p>
      )}

      <div>
        <div className="mb-2.5 flex flex-wrap items-end justify-between gap-2 px-1">
          <h3 className="text-overline uppercase text-ink-soft">{t.progress}</h3>
          <span className="text-caption tabular-nums text-ink-soft">
            {t.earned(data.stats.tokensTotal)} · {t.capLeft(data.stats.capLeft, data.rewards.monthlyCap)}
          </span>
        </div>
        {!data.friends.length ? (
          <p className="flex items-center gap-2.5 rounded-[18px] bg-ink/[0.035] px-4 py-4 text-sm2 text-ink-soft shadow-[0_0_0_1px_var(--line)]">
            <Users aria-hidden="true" className="h-4 w-4 flex-none" strokeWidth={2} />
            {t.empty}
          </p>
        ) : (
          <ul className="overflow-hidden rounded-[20px] bg-ink/[0.035] shadow-[0_0_0_1px_var(--line)] [&>*+*]:border-t [&>*+*]:border-line" data-invite-list>
            {data.friends.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <span className="block truncate font-mono text-sm2 text-ink">{f.email}</span>
                  <span className="text-caption text-ink-soft">
                    {new Date(f.at).toLocaleDateString(localeOf(lang), { day: "numeric", month: "short" })}
                    {f.waiting && ` · ${t.waiting[f.waiting]}`}
                  </span>
                </div>
                <span className={`flex-none rounded-full px-2.5 py-0.5 text-caption font-semibold ${TONE[f.status]}`} data-invite-status={f.status}>
                  {t.status[f.status]}
                  {f.status === "earned" && f.tokens > 0 && ` +${f.tokens}`}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 px-1 text-caption text-ink-soft">{t.rules}</p>
      </div>
    </div>
  );
}
