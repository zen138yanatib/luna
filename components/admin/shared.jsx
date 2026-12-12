"use client";

/* ชิ้นส่วนที่คอนโซลแอดมินใช้ร่วมกัน: ตารางธุรกรรม, ลิ้นชักด้านข้าง, การ์ดตัวเลข */

import { useRef } from "react";
import { useDialogFocus } from "./kit";
import { useApp } from "@/context/AppContext";
import { CONSOLE_TEXT } from "@/lib/adminConsoleText";
import { Tokens, fmtDate, shortId } from "@/components/market/ui";

export function useConsoleText() {
  const { lang } = useApp();
  return { c: CONSOLE_TEXT[lang] || CONSOLE_TEXT.en, lang };
}

const GROUP_TONE = {
  wallet: "bg-gold/20 text-ink",
  market: "bg-accent/25 text-ink",
  platform: "bg-ok-bg text-ok",
  payout: "bg-cream-deep text-ink",
};

export function TypeChip({ row }) {
  const { c } = useConsoleText();
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2 py-[2px] text-[.74rem] ${GROUP_TONE[row.group] || "bg-cream-deep text-ink-soft"}`}>
      {c.types[row.type] || row.type}
    </span>
  );
}

export function Amount({ n, settled = true }) {
  const tone = !settled ? "text-ink-soft line-through" : n > 0 ? "text-ok" : n < 0 ? "text-rev" : "text-ink-soft";
  return (
    <span className={`whitespace-nowrap font-display tabular-nums ${tone}`}>
      {n > 0 ? "+" : n < 0 ? "−" : ""}
      {Math.abs(n).toLocaleString("en-US")}
    </span>
  );
}

// ตารางธุรกรรม — คลิกบัญชีเพื่อเปิดข้อมูลผู้ใช้, คลิกออเดอร์เพื่อเปิดรายละเอียดออเดอร์
export function TxTable({ rows, onUser, onOrder, compact = false }) {
  const { c, lang } = useConsoleText();
  if (!rows.length) return <p className="py-6 text-center italic text-ink-soft">{c.noTx}</p>;
  return (
    <div className="overflow-x-auto rounded-[14px] border border-cream-deep bg-card-bg">
      <table className="w-full border-collapse text-left text-[.85rem]">
        <thead>
          <tr className="text-[.76rem] text-ink-soft">
            <th className="border-b border-cream-deep px-3 py-2 font-semibold">{c.colTime}</th>
            <th className="border-b border-cream-deep px-3 py-2 font-semibold">{c.colType}</th>
            {!compact && <th className="border-b border-cream-deep px-3 py-2 font-semibold">{c.colAccount}</th>}
            <th className="border-b border-cream-deep px-3 py-2 text-right font-semibold">{c.colAmount}</th>
            <th className="border-b border-cream-deep px-3 py-2 font-semibold">{c.colRef}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="align-top transition-colors hover:bg-hover [&:last-child>td]:border-b-0">
              <td className="whitespace-nowrap border-b border-cream-deep px-3 py-2 text-ink-soft">{fmtDate(new Date(r.ts).toISOString(), lang)}</td>
              <td className="border-b border-cream-deep px-3 py-2">
                <TypeChip row={r} />
                {!r.settled && <span className="ml-1 text-[.72rem] text-ink-soft">({c.notSettled})</span>}
                {r.status && !["done", "paid"].includes(r.status) && r.settled && (
                  <span className="ml-1 text-[.72rem] text-ink-soft">({r.status})</span>
                )}
              </td>
              {!compact && (
                <td className="max-w-[240px] border-b border-cream-deep px-3 py-2">
                  {r.email && onUser ? (
                    <button type="button" onClick={() => onUser(r.email)} className="truncate text-left text-ink underline-offset-2 hover:text-accent-deep hover:underline">
                      {r.accountLabel}
                    </button>
                  ) : (
                    <span className="text-ink">{r.accountLabel}</span>
                  )}
                </td>
              )}
              <td className="border-b border-cream-deep px-3 py-2 text-right">
                <Amount n={r.tokens} settled={r.settled} />
              </td>
              <td className="border-b border-cream-deep px-3 py-2 text-[.8rem] text-ink-soft">
                {r.orderId &&
                  (onOrder ? (
                    <button type="button" onClick={() => onOrder(r.orderId)} className="font-mono text-accent-deep hover:underline">
                      #{shortId(r.orderId)}
                    </button>
                  ) : (
                    <span className="font-mono">#{shortId(r.orderId)}</span>
                  ))}
                {r.action && <span>{r.action}</span>}
                {r.amount !== null && r.type === "topup" && <span> ฿{r.amount}</span>}
                {r.by && <span className="block">by {r.by}</span>}
                {r.note && <span className="block italic">“{r.note}”</span>}
                <span className="block font-mono text-[.7rem] opacity-60">{r.id}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Stat({ label, value, tone = "text-ink", sub }) {
  return (
    <div className="flex-1 basis-[150px] rounded-2xl border border-cream-deep bg-card-bg p-3.5 text-center">
      <span className={`block font-display text-[1.45rem] ${tone}`}>{value}</span>
      <span className="text-[.8rem] text-ink-soft">{label}</span>
      {sub && <span className="block text-[.72rem] text-ink-soft">{sub}</span>}
    </div>
  );
}

export const T = ({ n }) => <Tokens n={n} />;

// ลิ้นชักเลื่อนจากขวา — ปิดด้วยปุ่ม ✕, คลิกพื้นหลัง หรือปุ่ม Esc
// โฟกัสถูกขังไว้ในลิ้นชัก · Esc ปิดเฉพาะลิ้นชัก (ไม่ปิดคอนโซลข้างหลัง) · ปิดแล้วคืนโฟกัสให้ปุ่มที่กดเปิด
export function Drawer({ onClose, children, title }) {
  const { c } = useConsoleText();
  const ref = useRef(null);
  useDialogFocus(ref, onClose);
  return (
    <div
      className="fixed inset-0 z-[60] flex animate-fade-in justify-end bg-[rgba(12,8,36,.42)] backdrop-blur-[6px]"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <aside
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex h-full w-full max-w-[720px] flex-col overflow-y-auto bg-page shadow-modal outline-none"
      >
        <div className="sticky top-0 z-[1] flex items-center justify-between gap-3 border-b border-cream-deep bg-card-bg px-5 py-3">
          <h3 className="truncate font-display text-[1.15rem] text-ink">{title}</h3>
          <button type="button" onClick={onClose} aria-label={c.close} className="flex h-11 w-11 flex-none items-center justify-center rounded-full text-ink-soft hover:bg-cream hover:text-ink">
            ✕
          </button>
        </div>
        <div className="flex flex-col gap-4 p-5">{children}</div>
      </aside>
    </div>
  );
}
