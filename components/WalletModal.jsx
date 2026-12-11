"use client";

/* หน้าเติมโทเคน — ยอดคงเหลือ · แพ็กเกจ · ราคาต่อครั้ง · ประวัติ
   ระบบคิดเงินยังปิดอยู่ ปุ่มเติมเงินจึงถูกล็อกไว้พร้อมป้ายบอกสถานะ */

import { useApp } from "@/context/AppContext";
import { useWallet } from "@/context/WalletContext";
import { ACTION_LABELS, BILLING_TEXT, formatMoney } from "@/lib/billing";
import TopupPanel from "./TopupPanel";
import CountUp from "./fx/CountUp";
import { Skeleton } from "./market/ui";
import Modal from "./ui/Modal";
import { localeOf } from "@/lib/i18n";

function Balance({ balance, t }) {
  return (
    <div className="rounded-[18px] border border-cream-deep bg-surface-soft px-5 py-4 text-center">
      <span className="text-[.82rem] tracking-[.04em] text-ink-soft">{t.balanceLabel}</span>
      <div className="mt-1.5 flex items-baseline justify-center gap-2">
        <span className="bg-[linear-gradient(135deg,#ffd166,#ff8cc8,#c084fc)] bg-clip-text font-display text-[2.4rem] leading-none text-transparent [-webkit-background-clip:text]">✦</span>
        <CountUp value={balance} duration={1400} className="font-display text-[2.4rem] font-semibold leading-none text-ink" />
        <span className="text-[.95rem] text-ink-soft">{t.unit}</span>
      </div>
    </div>
  );
}

function Costs({ wallet, lang, t }) {
  const labels = ACTION_LABELS[lang];
  const rows = Object.keys(wallet.costs).filter((k) => labels[k]);

  return (
    <ul className="rounded-[16px] border border-cream-deep bg-card-bg px-4 py-1">
      {rows.map((key, i) => (
        <li
          key={key}
          className={`flex items-center justify-between gap-3 py-2.5 text-[.95rem] ${
            i > 0 ? "border-t border-cream-deep/60" : ""
          }`}
        >
          <span className="text-ink">{labels[key]}</span>
          <span className="flex-none tabular-nums text-ink-soft">
            {wallet.costs[key] === 0 ? (
              t.free
            ) : (
              <>
                <span className="mr-1 text-gold" aria-hidden="true">
                  ✦
                </span>
                {wallet.costs[key]}
              </>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

function History({ wallet, lang, t }) {
  if (!wallet.ledger.length)
    return <p className="px-1 py-2 text-[.88rem] italic text-ink-soft">{t.historyEmpty}</p>;

  const labels = ACTION_LABELS[lang];

  return (
    <ul className="flex flex-col">
      {wallet.ledger.map((row) => {
        const title =
          row.type === "spend" ? labels[row.action] || t.kind.spend : t.kind[row.type] || row.type;
        // ดูจากเครื่องหมายของยอดจริง (ซื้อของในตลาด = ติดลบ, คืนเงิน = บวก)
        const positive = row.tokens > 0;

        return (
          <li
            key={row.id}
            className="flex items-center justify-between gap-3 border-b border-cream-deep/60 py-2.5 last:border-b-0"
          >
            <div className="min-w-0">
              <span className="block truncate text-[.95rem] text-ink">{title}</span>
              <span className="text-[.78rem] text-ink-soft">
                {new Date(row.ts).toLocaleDateString(localeOf(lang), { day: "numeric", month: "short", year: "numeric" })} ·{" "}
                {t.status[row.status] || row.status}
                {row.type === "topup" && ` · ${formatMoney(row.amount, row.currency)}`}
              </span>
            </div>
            <span
              className={`flex-none tabular-nums text-[.95rem] ${
                positive ? "text-ok" : "text-ink-soft"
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
  const { wallet, loading, refresh } = useWallet();
  const t = BILLING_TEXT[lang];

  return (
    <Modal onClose={onClose} title={t.heading} closeLabel={ui.close} panelClassName="max-w-[480px] px-6 pb-[22px] pt-[26px]">

        {!wallet ? (
          <div className="py-8 text-center text-[.95rem] text-ink-soft">
            {loading ? (
              <div role="status" aria-label={t.loading} className="-mt-8 flex flex-col gap-3 text-left">
                <div className="flex flex-col items-center gap-2.5 rounded-[18px] border border-cream-deep bg-surface-soft px-5 py-5">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-10 w-40" delay={0.08} />
                </div>
                <Skeleton className="mt-3 h-4 w-28" delay={0.12} />
                <div className="grid grid-cols-2 gap-2.5">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="flex flex-col gap-2 rounded-[16px] border border-cream-deep bg-card-bg p-3.5">
                      <Skeleton className="h-6 w-16" delay={0.15 + i * 0.08} />
                      <Skeleton className="h-3 w-20" delay={0.2 + i * 0.08} />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <p>{t.loadError}</p>
                <button
                  type="button"
                  onClick={refresh}
                  className="mt-3 rounded-full border border-cream-deep px-4 py-1.5 text-[.88rem] text-ink-soft hover:border-accent-deep hover:text-accent-deep"
                >
                  {t.retry}
                </button>
              </>
            )}
          </div>
        ) : (
          <>
            <Balance balance={wallet.balance} t={t} />

            {/* ป้ายบอกว่าระบบยังไม่เปิด — ผู้ใช้จะได้ไม่เข้าใจผิดว่าต้องจ่ายเงินแล้ว */}
            {!wallet.enabled && (
              <div className="mt-3.5 rounded-[16px] border border-dashed border-gold/60 bg-gold/10 px-4 py-3">
                <span className="block font-display text-[1rem] text-ink">
                  <span className="mr-1.5 text-gold" aria-hidden="true">
                    ✧
                  </span>
                  {t.previewTitle}
                </span>
                <p className="mt-1 text-[.87rem] leading-[1.7] text-ink-soft">{t.previewBody}</p>
              </div>
            )}

            <h3 className="mb-2.5 mt-5 font-display text-[1.05rem] text-ink">{t.packagesTitle}</h3>
            <TopupPanel />

            <h3 className="mb-2.5 mt-6 font-display text-[1.05rem] text-ink">{t.costTitle}</h3>
            <Costs wallet={wallet} lang={lang} t={t} />

            <h3 className="mb-1 mt-6 font-display text-[1.05rem] text-ink">{t.historyTitle}</h3>
            <History wallet={wallet} lang={lang} t={t} />
          </>
        )}
    </Modal>
  );
}
