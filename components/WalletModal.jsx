"use client";

/* หน้าเติมโทเคน — ยอดคงเหลือ · แพ็กเกจ · ราคาต่อครั้ง · ประวัติ
   ระบบคิดเงินยังปิดอยู่ ปุ่มเติมเงินจึงถูกล็อกไว้พร้อมป้ายบอกสถานะ
   แท็บ: โทเคน · Selene Plus (components/membership/PlusPanel) · ชวนเพื่อน (components/membership/InvitePanel) */

import { useState } from "react";

import { useApp } from "@/context/AppContext";
import { useWallet } from "@/context/WalletContext";
import { ACTION_LABELS, BILLING_TEXT, formatMoney } from "@/lib/billing";
import TopupPanel from "./TopupPanel";
import PlusPanel from "./membership/PlusPanel";
import InvitePanel from "./membership/InvitePanel";
import PlusBadge from "./membership/PlusBadge";
import { PLUS_TEXT } from "@/lib/plusText";
import CountUp from "./fx/CountUp";
import { Skeleton } from "./market/ui";
import Modal from "./ui/Modal";
import { Button, Segmented } from "./ui/kit";
import { localeOf } from "@/lib/i18n";
import { CHROME_TEXT } from "@/lib/chromeText";
import { Coins, Crown, Gift, History, RotateCcw, Users, WifiOff } from "lucide-react";

// ยอดคงเหลือแบบตัวเลขใหญ่ (จุดเด่นของหน้าต่างนี้)
function Balance({ balance, t, member }) {
  return (
    <div className="relative overflow-hidden rounded-[24px] bg-inverse px-5 pb-5 pt-4 text-on-inverse shadow-e2">
      <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-14 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(245,177,61,.45),transparent_70%)]" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-16 left-6 h-40 w-40 rounded-full bg-[radial-gradient(circle,rgba(139,92,246,.4),transparent_70%)]" />
      <span className="relative flex items-center justify-between gap-2">
        <span className="text-overline uppercase opacity-75">{t.balanceLabel}</span>
        {member && <PlusBadge />}
      </span>
      <div className="relative mt-2 flex items-center gap-3">
        <span aria-hidden="true" className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-[linear-gradient(135deg,#ffd166,#f5b13d)] text-[#4a2a00] shadow-gold-sm">
          <Coins className="h-6 w-6" strokeWidth={1.9} />
        </span>
        <CountUp value={balance} duration={1400} className="font-display text-[2.6rem] font-semibold leading-none tracking-[-0.02em] tabular-nums" />
        <span className="self-end pb-1 text-sm2 opacity-75">{t.unit}</span>
      </div>
    </div>
  );
}

function Costs({ wallet, lang, t }) {
  const labels = ACTION_LABELS[lang];
  const rows = Object.keys(wallet.costs).filter((k) => labels[k]);
  const p = PLUS_TEXT[lang];
  const base = wallet.baseCosts || wallet.costs; // สมาชิก: ราคาเต็มขีดฆ่า + ราคาสมาชิก

  return (
    <ul className="overflow-hidden rounded-[20px] bg-ink/[0.035] shadow-[0_0_0_1px_var(--line)] [&>*+*]:border-t [&>*+*]:border-line">
      {rows.map((key) => (
        <li key={key} className="flex min-h-[48px] items-center justify-between gap-3 px-4 py-2.5 text-sm2">
          <span className="text-ink">{labels[key]}</span>
          <span className="inline-flex flex-none items-center gap-1 tabular-nums text-ink-soft">
            {wallet.costs[key] === 0 ? (
              t.free
            ) : (
              <>
                {base[key] > wallet.costs[key] && (
                  <span className="mr-1 text-caption line-through opacity-70">
                    <span className="sr-only">{p.wasPrice(base[key])} · {p.memberPrice}</span>
                    <span aria-hidden="true">{base[key]}</span>
                  </span>
                )}
                <Coins aria-hidden="true" className="h-3.5 w-3.5 text-[#c2850f] dark:text-gold" strokeWidth={2} />
                <span data-cost={key}>{wallet.costs[key]}</span>
              </>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

function HistoryList({ wallet, lang, t }) {
  if (!wallet.ledger.length)
    return (
      <p className="flex items-center gap-2.5 rounded-[18px] bg-ink/[0.035] px-4 py-4 text-sm2 text-ink-soft shadow-[0_0_0_1px_var(--line)]">
        <History aria-hidden="true" className="h-4 w-4 flex-none" strokeWidth={2} />
        {t.historyEmpty}
      </p>
    );

  const labels = ACTION_LABELS[lang];
  const kinds = PLUS_TEXT[lang].kind;

  return (
    <ul className="overflow-hidden rounded-[20px] bg-ink/[0.035] shadow-[0_0_0_1px_var(--line)] [&>*+*]:border-t [&>*+*]:border-line">
      {wallet.ledger.map((row) => {
        const title =
          row.type === "spend" ? labels[row.action] || t.kind.spend : t.kind[row.type] || kinds[row.type] || row.type;
        // ดูจากเครื่องหมายของยอดจริง (ซื้อของในตลาด = ติดลบ, คืนเงิน = บวก)
        const positive = row.tokens > 0;

        return (
          <li
            key={row.id}
            className="flex items-center justify-between gap-3 px-4 py-2.5"
          >
            <div className="min-w-0">
              <span className="block truncate text-sm2 font-medium text-ink">{title}</span>
              <span className="text-caption text-ink-soft">
                {new Date(row.ts).toLocaleDateString(localeOf(lang), { day: "numeric", month: "short", year: "numeric" })} ·{" "}
                {t.status[row.status] || row.status}
                {(row.type === "topup" || row.type === "membership") && ` · ${formatMoney(row.amount, row.currency)}`}
              </span>
            </div>
            <span
              className={`flex-none font-display text-sm2 font-semibold tabular-nums ${
                positive ? "text-[#0b7a5f] dark:text-ok" : "text-ink-soft"
              }`}
            >
              {positive ? "+" : ""}
              {row.tokens}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export default function WalletModal({ onClose }) {
  const { lang, t: ui } = useApp();
  const { wallet, loading, refresh, walletOpen } = useWallet();
  const t = BILLING_TEXT[lang];
  const pt = PLUS_TEXT[lang];
  const [tab, setTab] = useState(() => (walletOpen === "plus" || walletOpen === "invite" ? walletOpen : "tokens"));
  const ct = CHROME_TEXT[lang];
  const h3 = "mb-2.5 mt-7 px-1 text-overline uppercase text-ink-soft";

  return (
    <Modal onClose={onClose} title={t.heading} closeLabel={ui.close} size="md">
      {!wallet ? (
        loading ? (
          <div role="status" aria-label={t.loading} className="flex flex-col gap-3">
            <div className="flex flex-col gap-2.5 rounded-[24px] bg-ink/[0.05] px-5 py-5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-10 w-40" delay={0.08} />
            </div>
            <Skeleton className="mt-4 h-3 w-28" delay={0.12} />
            <div className="grid grid-cols-2 gap-2.5">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-[104px] !rounded-[20px]" delay={0.15 + i * 0.08} />
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-rev-bg text-[#b8284a] dark:text-rev">
              <WifiOff className="h-6 w-6" strokeWidth={1.8} />
            </span>
            <p className="text-sm2 text-ink-soft">{t.loadError}</p>
            <Button size="sm" icon={RotateCcw} onClick={refresh}>
              {t.retry}
            </Button>
          </div>
        )
      ) : (
        <>
          <Balance balance={wallet.balance} t={t} member={!!wallet.membership?.active} />

          <Segmented
            label={pt.tabsLabel}
            value={tab}
            onChange={setTab}
            className="mt-4 flex w-full [&>button]:flex-1 [&>button]:justify-center [&>button]:px-2"
            options={[
              { id: "tokens", label: pt.tabs.tokens, icon: Coins },
              { id: "plus", label: pt.tabs.plus, icon: Crown },
              ...(wallet.referralEnabled !== false ? [{ id: "invite", label: pt.tabs.invite, icon: Users }] : []),
            ]}
          />

          {tab === "plus" && (
            <div className="mt-5">
              <PlusPanel />
            </div>
          )}
          {tab === "invite" && (
            <div className="mt-5">
              <InvitePanel />
            </div>
          )}
          {tab === "tokens" && (
          <>

          {/* ป้ายบอกว่าระบบยังไม่เปิด — ผู้ใช้จะได้ไม่เข้าใจผิดว่าต้องจ่ายเงินแล้ว */}
          {!wallet.enabled && (
            <div className="mt-3 flex items-start gap-3 rounded-[18px] bg-gold/15 px-4 py-3 shadow-[0_0_0_1px_rgb(245_177_61/.4)]">
              <Gift aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] flex-none text-[#9a5b00] dark:text-gold" strokeWidth={1.9} />
              <span>
                <span className="block font-display text-h3 text-ink">{t.previewTitle}</span>
                <span className="mt-0.5 block text-caption text-ink-soft">{t.previewBody}</span>
              </span>
            </div>
          )}

          <h3 className={h3}>{ct.choosePackage}</h3>
          <TopupPanel />

          <h3 className={h3}>{t.costTitle}</h3>
          <Costs wallet={wallet} lang={lang} t={t} />

          <h3 className={h3}>{t.historyTitle}</h3>
          <HistoryList wallet={wallet} lang={lang} t={t} />
          </>
          )}
        </>
      )}
    </Modal>
  );
}
