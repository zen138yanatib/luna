"use client";

/* ลิ้นชักออเดอร์ของแอดมิน: ข้อมูลครบทุกมุม + จัดการโดยตรง
   ผู้ซื้อ/ร้าน · เงินและ escrow · ยกเลิก (คืนเต็ม/บางส่วน) · ปล่อยเงินให้ร้าน · ตัดสินคำขอคืน · บันทึกภายใน · ledger · ประวัติแอดมิน
   ด้านล่างใช้ OrderDetail ตัวเดียวกับผู้ใช้ (สินค้า ที่อยู่ พัสดุ ข้อพิพาท ไทม์ไลน์) — รีโหลดใหม่ทุกครั้งที่แอดมินทำอะไร
   ทุกปุ่มต้องใส่เหตุผล และส่ง requestId เดิมถ้าลองซ้ำ → เซิร์ฟเวอร์ไม่ทำซ้ำ */

import { useRef, useState } from "react";
import { adminApi, newRequestId } from "@/lib/adminApi";
import { errorText, MARKET_TEXT } from "@/lib/marketText";
import { OPS_TEXT } from "@/lib/adminOpsText";
import { Button, Card, Input, Loading, Notice, Textarea, Tokens, fmtDate } from "@/components/market/ui";
import { OrderDetail } from "@/components/market/OrdersView";
import { TxTable, useConsoleText } from "./shared";
import { LinkButton, ReasonAction, Section, useLoad } from "./kit";

const ESC_TONE = { held: "bg-gold/20 text-ink", frozen: "bg-rev-bg text-rev", released: "bg-ok-bg text-ok", refunded: "bg-cream-deep text-ink" };

function Row({ label, children, strong }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1 text-[.9rem]">
      <span className="text-ink-soft">{label}</span>
      <span className={strong ? "font-display text-ink" : "text-ink"}>{children}</span>
    </div>
  );
}

export default function AdminOrder({ id, onUser }) {
  const { c, lang } = useConsoleText();
  const o = (OPS_TEXT[lang] || OPS_TEXT.en).ord;
  const m = MARKET_TEXT[lang];
  const det = useLoad(() => adminApi.order(id), [id]);
  const [version, setVersion] = useState(0);
  const [msg, setMsg] = useState(null);
  const [mode, setMode] = useState("full");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);
  // requestId ต่อ "ความตั้งใจ" หนึ่งครั้ง — ลองใหม่หลังเน็ตหลุดใช้ค่าเดิม สำเร็จแล้วค่อยออกค่าใหม่
  const rids = useRef({});
  const ridFor = (k) => (rids.current[k] ||= newRequestId());

  const d = det.data;

  async function run(key, call, okText = o.done) {
    setMsg(null);
    const r = await call(ridFor(key));
    if (!r.ok) {
      setMsg({ type: "error", text: errorText(lang, r) });
      if (r.status !== 0) delete rids.current[key]; // เซิร์ฟเวอร์ตอบแล้ว (ไม่ได้ทำ) → ครั้งหน้าใช้ค่าใหม่
      return false;
    }
    delete rids.current[key];
    det.setData(r.data.detail);
    setVersion((v) => v + 1);
    setMsg({ type: "ok", text: r.data.replay ? o.replay : okText });
    return true;
  }

  if (det.err && !d) return <Notice type="error">{det.err}</Notice>;
  if (!d) return <Loading text={c.loading} />;

  const money = d.money;
  const held = money.escrow.amount;
  const canCancel = d.adminActions.includes("cancel");
  const canRelease = d.adminActions.includes("release");
  const partialN = parseInt(amount, 10);
  const partialOk = Number.isInteger(partialN) && partialN >= 1 && partialN < held && String(partialN) === amount.trim();
  const refundN = mode === "full" ? held : partialOk ? partialN : 0;

  async function cancel(reason) {
    if (mode === "partial" && !partialOk) {
      setMsg({ type: "error", text: errorText(lang, { data: { error: "bad_refund_amount" } }) });
      return false;
    }
    return run("cancel", (requestId) => adminApi.cancelOrder(id, { reason, refund: mode === "partial" ? partialN : undefined, requestId }));
  }
  async function addNote(e) {
    e.preventDefault();
    if (note.trim().length < 3 || noteBusy) return;
    setNoteBusy(true);
    const ok = await run("note", (requestId) => adminApi.orderNote(id, { text: note.trim(), requestId }), o.noteSaved);
    setNoteBusy(false);
    if (ok) setNote("");
  }

  return (
    <div className="flex flex-col gap-4 text-left">
      <Card className="flex flex-col gap-4 border-2 border-accent/40 p-4">
        <h3 className="font-display text-[1.15rem] text-ink">🛡️ {o.adminTitle}</h3>
        <div aria-live="polite">{msg && <Notice type={msg.type}>{msg.text}</Notice>}</div>

        {/* ผู้ซื้อ / ร้าน */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-[12px] bg-surface-soft p-3">
            <p className="text-[.78rem] text-ink-soft">{o.buyer}</p>
            {d.buyer ? (
              <>
                <LinkButton onClick={() => onUser?.(d.buyer.email)} className="break-all font-medium">
                  👤 {d.buyer.name} · {d.buyer.email}
                </LinkButton>
                <p className="text-[.82rem] text-ink-soft">
                  {o.wallet}: <Tokens n={d.buyer.balance} /> · {o.ordersN(d.buyer.orders)}
                  {d.buyer.status !== "active" && <span className="ml-1 text-rev">({d.buyer.status})</span>}
                </p>
              </>
            ) : (
              <p className="text-ink-soft">—</p>
            )}
          </div>
          <div className="rounded-[12px] bg-surface-soft p-3">
            <p className="text-[.78rem] text-ink-soft">{o.shop}</p>
            {d.shop ? (
              <>
                <p className="font-medium text-ink">🏪 {d.shop.name}</p>
                <LinkButton onClick={() => onUser?.(d.shop.ownerEmail)} className="break-all text-[.85rem]">
                  {d.shop.ownerEmail}
                </LinkButton>
                <p className="text-[.82rem] text-ink-soft">
                  {o.shopBalance}: <Tokens n={d.shop.balance} /> · {m.shopStatus?.[d.shop.status] || d.shop.status}
                </p>
              </>
            ) : (
              <p className="text-ink-soft">—</p>
            )}
          </div>
        </div>

        {/* เงิน / escrow */}
        <div className="rounded-[12px] border border-cream-deep p-3">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[.85rem] font-semibold text-ink">{o.money}</span>
            <span className={`rounded-full px-2.5 py-[2px] text-[.78rem] ${ESC_TONE[money.escrow.status] || ""}`}>
              {o.escrow}: {o.escrowStatus[money.escrow.status] || money.escrow.status}
            </span>
          </div>
          <Row label={o.paid} strong>
            <Tokens n={held} />
          </Row>
          <Row label={o.goods}>
            <Tokens n={money.subtotal} />
          </Row>
          <Row label={o.shipping}>
            <Tokens n={money.shippingFee} />
          </Row>
          <Row label={`${o.fee} (${Math.round(money.commissionRate * 1000) / 10}%)`}>
            <Tokens n={money.fee} />
          </Row>
          <Row label={o.sellerNet}>
            <Tokens n={money.sellerNet} className="text-ok" />
          </Row>
          {money.refunded > 0 && (
            <Row label={o.refunded}>
              <Tokens n={money.refunded} className="text-ok" />
            </Row>
          )}
        </div>

        {/* การกระทำกับเงิน */}
        {canCancel || canRelease ? (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap gap-2">
              {canCancel && (
                <ReasonAction label={o.cancel} confirmLabel={o.cancelConfirm(refundN || "?")} placeholder={o.cancelPh} variant="danger" onSubmit={cancel}>
                  <fieldset className="flex flex-col gap-2 text-[.88rem]">
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {["full", "partial"].map((k) => (
                        <label key={k} className="flex min-h-[36px] cursor-pointer items-center gap-2 text-ink">
                          <input type="radio" name={`refund-${id}`} checked={mode === k} onChange={() => setMode(k)} className="h-4 w-4 accent-[rgb(var(--accent-deep-rgb))]" />
                          {k === "full" ? `${o.full} (✦ ${held})` : o.partial}
                        </label>
                      ))}
                    </div>
                    {mode === "partial" && (
                      <label className="flex flex-col gap-1 text-ink-soft">
                        {o.refundAmount(held - 1)}
                        <Input type="number" inputMode="numeric" min="1" max={held - 1} step="1" value={amount} onChange={(e) => setAmount(e.target.value)} className="sm:w-48" />
                        <span className="text-[.76rem]">{o.partialHint}</span>
                      </label>
                    )}
                  </fieldset>
                </ReasonAction>
              )}
              {canRelease && (
                <ReasonAction
                  label={o.release}
                  confirmLabel={o.releaseConfirm(money.sellerNet)}
                  placeholder={o.releasePh}
                  onSubmit={(reason) => run("release", (requestId) => adminApi.releaseOrder(id, { reason, requestId }))}
                />
              )}
            </div>
            {canCancel && !canRelease && d.activeReturnId && <p className="text-[.8rem] text-ink-soft">{o.releaseBlocked}</p>}
          </div>
        ) : (
          <Notice>{o.closed}</Notice>
        )}
      </Card>

      {/* คำขอคืนสินค้า (ทุกครั้ง ไม่ใช่แค่ล่าสุด) */}
      <Section title={o.returns}>
        {!d.returns.length ? (
          <p className="text-[.85rem] italic text-ink-soft">{o.noReturns}</p>
        ) : (
          d.returns.map((r) => (
            <Card key={r.id} className="flex flex-col gap-2 p-3 text-[.88rem]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-ink">
                  {m.returnTypes?.[r.type] || r.type} · {m.returnReasons?.[r.reason] || r.reason}
                </span>
                <span className="rounded-full bg-cream-deep px-2 py-[2px] text-[.76rem] text-ink">{m.returnStatus?.[r.status] || r.status}</span>
              </div>
              <p className="whitespace-pre-line text-ink-soft">{r.detail}</p>
              <ul className="text-ink-soft">
                {r.items.map((it) => (
                  <li key={it.orderItemId}>
                    {it.title}
                    {it.variantName ? ` · ${it.variantName}` : ""} ×{it.qty}
                  </li>
                ))}
              </ul>
              <p className="text-ink">
                {o.returnAmount}: <Tokens n={r.amount + r.shippingRefund} /> <span className="text-[.78rem] text-ink-soft">· {fmtDate(r.createdAt, lang)}</span>
              </p>
              {r.id === d.activeReturnId && (
                <div className="flex flex-wrap gap-2">
                  <ReasonAction
                    label={o.approve}
                    confirmLabel={o.approveConfirm(r.amount + r.shippingRefund)}
                    placeholder={o.returnPh}
                    variant="primary"
                    onSubmit={(reason) => run(`ret-approve-${r.id}`, (requestId) => adminApi.decideReturn(r.id, "approve", { reason, requestId }))}
                  />
                  <ReasonAction
                    label={o.reject}
                    confirmLabel={o.rejectConfirm}
                    placeholder={o.returnPh}
                    variant="danger"
                    onSubmit={(reason) => run(`ret-reject-${r.id}`, (requestId) => adminApi.decideReturn(r.id, "reject", { reason, requestId }))}
                  />
                </div>
              )}
            </Card>
          ))
        )}
      </Section>

      {/* บันทึกภายใน */}
      <Section title={o.notes}>
        <p className="text-[.8rem] text-ink-soft">{o.notesHint}</p>
        {d.notes.length ? (
          <ul className="flex flex-col gap-2">
            {d.notes.map((n) => (
              <li key={n.id} className="rounded-[12px] bg-surface-soft p-3 text-[.88rem]">
                <p className="whitespace-pre-line text-ink">{n.text}</p>
                <p className="mt-1 text-[.75rem] text-ink-soft">
                  {n.by} · {fmtDate(n.at, lang)}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[.85rem] italic text-ink-soft">{o.noNotes}</p>
        )}
        <form onSubmit={addNote} className="flex flex-col gap-2">
          <Textarea value={note} maxLength={2000} placeholder={o.notePh} onChange={(e) => setNote(e.target.value)} aria-label={o.notes} />
          <Button type="submit" variant="primary" className="self-end" disabled={note.trim().length < 3 || noteBusy}>
            {noteBusy ? c.working : o.addNote}
          </Button>
        </form>
      </Section>

      <Section title={o.ledger}>
        <TxTable rows={d.ledger} onUser={onUser} />
      </Section>

      <Section title={o.activity}>
        {d.audit.length ? (
          <ul className="flex flex-col divide-y divide-cream-deep rounded-[14px] border border-cream-deep bg-card-bg text-[.85rem]">
            {d.audit.map((a) => (
              <li key={a.id} className="flex flex-col gap-0.5 px-3 py-2">
                <span className="text-ink">{c.actions?.[a.action] || a.action}</span>
                <span className="text-[.78rem] text-ink-soft">
                  {a.actor} · {fmtDate(a.at, lang)}
                  {a.detail?.refund ? ` · ✦ ${a.detail.refund}` : ""}
                </span>
                {a.detail?.reason && <span className="italic text-ink-soft">“{a.detail.reason}”</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[.85rem] italic text-ink-soft">{o.noActivity}</p>
        )}
      </Section>

      <OrderDetail key={version} id={id} />
    </div>
  );
}
