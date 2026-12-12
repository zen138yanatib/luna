"use client";

/* Lab 10 — จัดการตลาด (เฉพาะแอดมิน)
   ภาพรวม/ยอดเงิน · อนุมัติ-ระงับร้าน · ตัดสินข้อพิพาท · จัดการรายงาน · โอนเงินถอน · audit log */

import { useCallback, useEffect, useState } from "react";
import { Inbox } from "lucide-react";
import { market } from "@/lib/marketApi";
import { errorText } from "@/lib/marketText";
import { categoryLabel, useMarket, useMarketText } from "@/context/MarketContext";
import { Badge, Button, Card, Empty, Input, Loading, Notice, Stat, Tabs, Tokens, fmtDate, shortId } from "./ui";
import { AdminReviews, useReviewText } from "./Reviews";

// แถวที่มีช่องเหตุผล + ปุ่มการกระทำหลายปุ่ม
function Decide({ actions, onAct, needNote = [] }) {
  const { m } = useMarketText();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input className="min-w-[160px] flex-1" placeholder={m.reasonPrompt} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
      {actions.map(([key, label, variant]) => (
        <Button
          key={key}
          variant={variant || "soft"}
          disabled={busy || (needNote.includes(key) && !note.trim())}
          onClick={async () => {
            setBusy(true);
            await onAct(key, note);
            setBusy(false);
          }}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}

// ตัวกรองประวัติของคิวงาน (ค่าเริ่มต้น = เรื่องที่ยังเปิดอยู่)
const HIST = {
  en: {
    open: "Open",
    resolved_refund: "Refunded to buyer",
    resolved_release: "Released to seller",
    actioned: "Listing removed",
    dismissed: "Dismissed",
    requested: "Requested",
    paid: "Paid",
    rejected: "Rejected",
  },
  th: {
    open: "เปิดอยู่",
    resolved_refund: "คืนเงินผู้ซื้อแล้ว",
    resolved_release: "จ่ายให้ร้านแล้ว",
    actioned: "ถอดสินค้าแล้ว",
    dismissed: "ไม่ผิด / ปิดเรื่อง",
    requested: "รอโอน",
    paid: "โอนแล้ว",
    rejected: "ปฏิเสธ",
  },
  zh: { open: "处理中", resolved_refund: "已退款给买家", resolved_release: "已结算给店铺", actioned: "商品已下架", dismissed: "已驳回", requested: "待转账", paid: "已转账", rejected: "已拒绝" },
  ja: { open: "対応中", resolved_refund: "購入者に返金済み", resolved_release: "ショップに支払済み", actioned: "出品を削除済み", dismissed: "却下", requested: "振込待ち", paid: "振込済み", rejected: "拒否" },
};
function HistTabs({ value, onChange, options }) {
  const { lang } = useMarketText();
  const L = HIST[lang] || HIST.en;
  return <Tabs value={value} onChange={onChange} tabs={options.map((k) => [k, L[k] || k])} />;
}

function useList(fetcher, deps) {
  const { lang } = useMarketText();
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const r = await fetcher();
    if (r.ok) {
      setRows(r.data);
      setErr("");
    } else setErr(errorText(lang, r));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, ...deps]);
  useEffect(() => {
    load();
  }, [load]);
  return { rows, err, load, setErr };
}

function Stats() {
  const { m } = useMarketText();
  const { rows: s, err } = useList(() => market.admin.stats(), []);
  if (err) return <Notice type="error">{err}</Notice>;
  if (!s) return <Loading text={m.loading} />;
  const max = Math.max(1, ...s.daily.map((d) => d.gmv));
  return (
    <div className="flex flex-col gap-3">
      <Notice type={s.money.balanced ? "ok" : "error"}>{s.money.balanced ? m.moneyOk : m.moneyBad}</Notice>
      <div className="flex flex-wrap gap-2.5">
        <Stat label={m.gmv} value={<Tokens n={s.gmv} />} />
        <Stat label={m.fees} value={<Tokens n={s.fees} />} tone="text-ok" />
        <Stat label={m.pendingEscrow} value={<Tokens n={s.money.escrowHeld} />} />
        <Stat label={m.openDisputes} value={s.openDisputes} tone={s.openDisputes ? "text-rev" : "text-ink"} />
        <Stat label={m.openReports} value={s.openReports} />
        <Stat label={m.pendingPayouts} value={s.pendingPayouts} />
      </div>
      <Card className="p-4">
        <p className="mb-3 text-left text-sm2 text-ink-soft">{m.gmv} · 14d</p>
        <div className="flex h-[140px] items-end gap-1.5">
          {s.daily.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${d.date}: ${d.gmv} (${d.orders})`}>
              <div className="w-full rounded-t-[6px]" style={{ height: `${Math.max(2, (d.gmv / max) * 110)}px`, background: "linear-gradient(180deg,#38bdf8,#4f46e5)" }} />
              <span className="text-[.66rem] text-ink-soft">{d.date.slice(8)}</span>
            </div>
          ))}
        </div>
      </Card>
      <Card className="grid grid-cols-2 gap-x-4 gap-y-1 p-4 text-left text-sm2 sm:grid-cols-3">
        {Object.entries(s.orders).map(([k, v]) => (
          <span key={k} className="text-ink-soft">
            {m.status[k] || k}: <span className="text-ink">{v}</span>
          </span>
        ))}
      </Card>
    </div>
  );
}

function Shops({ onChange }) {
  const { meta } = useMarket();
  const { m, lang } = useMarketText();
  const [status, setStatus] = useState("pending");
  const { rows, err, load, setErr } = useList(() => market.admin.shops(status), [status]);

  async function act(id, action, reason) {
    const r = await market.admin.moderateShop(id, action, reason);
    if (r.ok) (load(), onChange?.());
    else setErr(errorText(lang, r));
  }

  return (
    <div className="flex flex-col gap-3">
      <Tabs value={status} onChange={setStatus} tabs={["pending", "approved", "suspended", "rejected"].map((s) => [s, s])} />
      <Notice type="error">{err}</Notice>
      {!rows ? (
        <Loading text={m.loading} />
      ) : !rows.shops.length ? (
        <Empty icon={Inbox}>{m.nothingHere}</Empty>
      ) : (
        rows.shops.map((s) => (
          <Card key={s.id} className="flex flex-col gap-2 p-4 text-left">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-ink">{s.name}</span>
              <Badge status={s.status}>{s.status}</Badge>
              <span className="text-caption text-ink-soft">
                {categoryLabel(meta, s.category, lang)} · {s.ownerEmail} · {fmtDate(s.createdAt, lang)} · {s.productCount} items
              </span>
            </div>
            {s.description && <p className="whitespace-pre-line text-sm2 text-ink">{s.description}</p>}
            {s.statusReason && <p className="text-sm2 text-rev">{s.statusReason}</p>}
            {s.status === "pending" && (
              <Decide needNote={["reject"]} onAct={(a, n) => act(s.id, a, n)} actions={[["approve", m.approve, "primary"], ["reject", m.reject, "danger"]]} />
            )}
            {s.status === "approved" && <Decide needNote={["suspend"]} onAct={(a, n) => act(s.id, a, n)} actions={[["suspend", m.suspend, "danger"]]} />}
            {s.status === "suspended" && <Decide onAct={(a, n) => act(s.id, a, n)} actions={[["reinstate", m.reinstate, "primary"]]} />}
          </Card>
        ))
      )}
    </div>
  );
}

function Disputes({ onChange }) {
  const { m, lang } = useMarketText();
  const [status, setStatus] = useState("open");
  const { rows, err, load, setErr } = useList(() => market.admin.disputes(status), [status]);
  async function act(id, outcome, note) {
    const r = await market.admin.resolveDispute(id, outcome, note);
    if (r.ok) (load(), onChange?.());
    else setErr(errorText(lang, r));
  }
  return (
    <div className="flex flex-col gap-3">
      <HistTabs value={status} onChange={setStatus} options={["open", "resolved_refund", "resolved_release"]} />
      <Notice type="error">{err}</Notice>
      {!rows && <Loading text={m.loading} />}
      {rows && !rows.disputes.length && <Empty icon={Inbox}>{m.nothingHere}</Empty>}
      {rows?.disputes.map((d) => (
        <Card key={d.id} className="flex flex-col gap-2 p-4 text-left">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-ink">#{shortId(d.orderId)}</span>
            <Badge status="disputed">{m.disputeReasons[d.reason] || d.reason}</Badge>
            {d.order && (
              <span className="text-sm2 text-ink-soft">
                {d.order.shop?.name} · {d.order.buyerEmail} · <Tokens n={d.order.subtotal} />
              </span>
            )}
          </div>
          <p className="whitespace-pre-line text-sm2 text-ink">{d.detail}</p>
          {d.sellerResponse && (
            <p className="whitespace-pre-line rounded-[16px] bg-raised/70 p-2 text-sm2 text-ink">
              <span className="text-ink-soft">{m.sellerResponse}: </span>
              {d.sellerResponse}
            </p>
          )}
          {d.order && (
            <p className="text-caption text-ink-soft">
              {d.order.history.map((h) => `${m.status[h.status]} ${fmtDate(h.at, lang)}`).join(" → ")}
              {d.order.trackingNo && ` · ${m.trackingNo}: ${d.order.trackingNo}`}
            </p>
          )}
          {d.status === "open" ? (
            <Decide needNote={["refund", "release"]} onAct={(a, n) => act(d.id, a, n)} actions={[["refund", m.refund, "danger"], ["release", m.release, "primary"]]} />
          ) : (
            <Resolution by={d.resolvedBy} note={d.resolution || d.note} at={d.updatedAt} />
          )}
        </Card>
      ))}
    </div>
  );
}

function Reports({ onChange }) {
  const { m, lang } = useMarketText();
  const { go } = useMarket();
  const [status, setStatus] = useState("open");
  const { rows, err, load, setErr } = useList(() => market.admin.reports(status), [status]);
  async function act(id, action, note) {
    const r = await market.admin.resolveReport(id, action, note);
    if (r.ok) (load(), onChange?.());
    else setErr(errorText(lang, r));
  }
  return (
    <div className="flex flex-col gap-3">
      <HistTabs value={status} onChange={setStatus} options={["open", "actioned", "dismissed"]} />
      <Notice type="error">{err}</Notice>
      {!rows && <Loading text={m.loading} />}
      {rows && !rows.reports.length && <Empty icon={Inbox}>{m.nothingHere}</Empty>}
      {rows?.reports.map((r) => (
        <Card key={r.id} className="flex flex-col gap-2 p-4 text-left">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => go("product", r.productId)} className="font-display text-ink hover:underline">
              {r.product?.title || r.productId}
            </button>
            <Badge status="open">{m.reportReasons[r.reason] || r.reason}</Badge>
            <span className="text-caption text-ink-soft">
              {r.shop?.name} · {r.reporterEmail} · {fmtDate(r.createdAt, lang)}
            </span>
          </div>
          {r.detail && <p className="text-sm2 text-ink">{r.detail}</p>}
          {r.status === "open" ? (
            <Decide onAct={(a, n) => act(r.id, a, n)} actions={[["dismiss", m.dismiss], ["remove", m.removeListing, "danger"]]} />
          ) : (
            <Resolution by={r.resolvedBy} note={r.note} at={r.updatedAt} />
          )}
        </Card>
      ))}
    </div>
  );
}

function Payouts({ onChange }) {
  const { m, lang } = useMarketText();
  const [status, setStatus] = useState("requested");
  const { rows, err, load, setErr } = useList(() => market.admin.payouts(status), [status]);
  async function act(id, action, note) {
    const r = await market.admin.processPayout(id, action, note);
    if (r.ok) (load(), onChange?.());
    else setErr(errorText(lang, r));
  }
  return (
    <div className="flex flex-col gap-3">
      <HistTabs value={status} onChange={setStatus} options={["requested", "paid", "rejected"]} />
      <Notice type="error">{err}</Notice>
      {!rows && <Loading text={m.loading} />}
      {rows && !rows.payouts.length && <Empty icon={Inbox}>{m.nothingHere}</Empty>}
      {rows?.payouts.map((p) => (
        <Card key={p.id} className="flex flex-col gap-2 p-4 text-left">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-display text-ink">{p.shop?.name}</span>
            <Tokens n={p.amount} className="font-display text-h2 text-ink" />
          </div>
          <p className="text-sm2 text-ink">
            {p.payoutInfo?.bankName} · {p.payoutInfo?.accountName} · <span className="font-mono">{p.payoutInfo?.accountNo}</span>
          </p>
          <p className="text-caption text-ink-soft">
            {p.requestedBy} · {fmtDate(p.createdAt, lang)}
          </p>
          {p.status === "requested" ? (
            <Decide needNote={["reject"]} onAct={(a, n) => act(p.id, a, n)} actions={[["reject", m.reject, "danger"], ["paid", m.markPaid, "primary"]]} />
          ) : (
            <Resolution by={p.processedBy} note={p.note} at={p.updatedAt} />
          )}
        </Card>
      ))}
    </div>
  );
}

function Audit() {
  const { m, lang } = useMarketText();
  const { rows, err } = useList(() => market.admin.audit(), []);
  if (err) return <Notice type="error">{err}</Notice>;
  if (!rows) return <Loading text={m.loading} />;
  if (!rows.audit.length) return <Empty icon={Inbox}>{m.nothingHere}</Empty>;
  return (
    <Card className="overflow-x-auto p-2">
      <table className="w-full text-left text-sm2">
        <tbody>
          {rows.audit.map((a) => (
            <tr key={a.id} className="border-b border-line last:border-0">
              <td className="whitespace-nowrap px-2 py-1.5 text-ink-soft">{fmtDate(a.at, lang)}</td>
              <td className="px-2 py-1.5 text-ink">{a.actor}</td>
              <td className="px-2 py-1.5 font-mono text-[#7c4ddf] dark:text-[#c4b5fd]">{a.action}</td>
              <td className="px-2 py-1.5 font-mono text-ink-soft">{a.target}</td>
              <td className="px-2 py-1.5 text-ink-soft">
                {Object.entries(a.detail || {})
                  .filter(([, v]) => v !== "" && v !== undefined)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(" · ")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

// ผลการตัดสินของเรื่องที่ปิดแล้ว
function Resolution({ by, note, at }) {
  const { lang } = useMarketText();
  if (!by && !note) return null;
  return (
    <p className="rounded-[16px] bg-raised/70 px-3 py-2 text-sm2 text-ink-soft">
      {by && <span className="text-ink">{by}</span>}
      {at && <> · {fmtDate(at, lang)}</>}
      {note && <span className="block italic">“{note}”</span>}
    </p>
  );
}

export default function AdminMarket({ initialTab, onChange }) {
  const { m } = useMarketText();
  const { t: rt } = useReviewText();
  // แท็บรีวิว (คิวรีวิวที่ถูกรายงาน) ต่อท้ายรายงานสินค้า
  const T = Object.fromEntries(Object.entries(m.adminTabs).flatMap(([k, v]) => (k === "reports" ? [[k, v], ["reviews", rt.adminTab]] : [[k, v]])));
  const [tab, setTab] = useState(initialTab && T[initialTab] ? initialTab : "stats");
  const View = { stats: Stats, shops: Shops, disputes: Disputes, reports: Reports, reviews: AdminReviews, payouts: Payouts, audit: Audit }[tab];
  return (
    <div className="flex flex-col gap-4">
      <Tabs value={tab} onChange={setTab} tabs={Object.keys(T).map((k) => [k, T[k]])} />
      <View onChange={onChange} />
    </div>
  );
}
