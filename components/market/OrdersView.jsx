"use client";

/* Lab 7 + 9 — รายการคำสั่งซื้อ และหน้ารายละเอียดออเดอร์ (ใช้ร่วมกันทั้งผู้ซื้อและผู้ขาย)
   ปุ่มที่แสดงมาจาก order.actions ที่เซิร์ฟเวอร์คำนวณให้ — หน้าเว็บไม่ต้องรู้กฎเอง */

import { useCallback, useEffect, useRef, useState } from "react";
import { market } from "@/lib/marketApi";
import { errorText } from "@/lib/marketText";
import { useMarket, useMarketText } from "@/context/MarketContext";
import { useWallet } from "@/context/WalletContext";
import { Badge, Button, Card, ConfirmButton, Empty, Field, Input, Loading, Notice, Select, Textarea, Tokens, fmtDate, shortId } from "./ui";

export function OrderRow({ o, onOpen }) {
  const { m, lang } = useMarketText();
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-[16px] border border-cream-deep bg-card-bg p-3 text-left shadow-chip transition-transform hover:-translate-y-px"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display text-ink">#{shortId(o.id)}</span>
          <Badge status={o.status}>{m.status[o.status]}</Badge>
          {o.return && ["requested", "approved", "shipped_back"].includes(o.return.status) && (
            <Badge status="disputed">
              {m.returnBadge} · {m.returnStatus[o.return.status]}
            </Badge>
          )}
        </div>
        <p className="truncate text-[.85rem] text-ink-soft">
          {o.shop?.name} · {o.items.map((i) => `${i.title} ×${i.qty}`).join(", ")}
        </p>
        <p className="text-[.78rem] text-ink-soft">{fmtDate(o.createdAt, lang)}</p>
      </div>
      <Tokens n={o.total ?? o.subtotal} className="font-display text-ink" />
    </button>
  );
}

export default function OrdersView() {
  const { go } = useMarket();
  const { m, lang } = useMarketText();
  const [orders, setOrders] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let alive = true; // ออกจากหน้า/โหลดซ้ำ → ไม่ใช้ผลที่มาช้า
    setErr("");
    market.orders().then((r) => {
      if (!alive) return;
      if (r.ok) setOrders(r.data.orders);
      else setErr(errorText(lang, r));
    });
    return () => {
      alive = false;
    };
  }, [lang]);

  if (err) return <Notice type="error">{err}</Notice>;
  if (!orders) return <Loading text={m.loading} />;
  if (!orders.length) return <Empty>{m.noOrders}</Empty>;
  return (
    <div className="flex flex-col gap-2.5">
      {orders.map((o) => (
        <OrderRow key={o.id} o={o} onOpen={() => go("order", o.id)} />
      ))}
    </div>
  );
}

function StarPicker({ value, onChange }) {
  return (
    <div className="flex gap-1" role="radiogroup">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n}`}
          onClick={() => onChange(n)}
          className={`text-[1.7rem] leading-none transition-transform hover:scale-110 ${n <= value ? "text-gold" : "text-cream-deep"}`}
        >
          ★
        </button>
      ))}
    </div>
  );
}

function ReviewForm({ order, onDone }) {
  const { m, lang } = useMarketText();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [err, setErr] = useState("");
  async function send() {
    const r = await market.review(order.id, { rating, comment });
    if (r.ok) onDone();
    else setErr(errorText(lang, r));
  }
  return (
    <Card className="flex flex-col gap-2 p-4">
      <h4 className="font-display text-ink">{m.actions.review}</h4>
      <StarPicker value={rating} onChange={setRating} />
      <Textarea placeholder={m.comment} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
      <Notice type="error">{err}</Notice>
      <Button variant="primary" className="self-end" disabled={!rating} onClick={send}>
        {m.send}
      </Button>
    </Card>
  );
}

function DisputeForm({ order, onDone, onCancel }) {
  const { meta } = useMarket();
  const { m, lang } = useMarketText();
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState("");
  const [err, setErr] = useState("");
  async function send() {
    const r = await market.dispute(order.id, { reason, detail });
    if (r.ok) onDone();
    else setErr(errorText(lang, r));
  }
  return (
    <Card className="flex flex-col gap-2 p-4">
      <h4 className="font-display text-ink">{m.disputeTitle}</h4>
      <Select value={reason} onChange={(e) => setReason(e.target.value)}>
        <option value="">—</option>
        {(meta?.disputeReasons || []).map((k) => (
          <option key={k} value={k}>
            {m.disputeReasons[k] || k}
          </option>
        ))}
      </Select>
      <Textarea placeholder={m.disputeDetail} maxLength={2000} value={detail} onChange={(e) => setDetail(e.target.value)} />
      <Notice type="error">{err}</Notice>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          {m.cancel}
        </Button>
        <Button variant="primary" disabled={!reason || detail.trim().length < 10} onClick={send}>
          {m.send}
        </Button>
      </div>
    </Card>
  );
}

function DisputeBox({ order, onChanged }) {
  const { m, lang } = useMarketText();
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const d = order.dispute;
  if (!d) return null;
  const isSeller = order.roles.includes("seller");

  async function respond() {
    const r = await market.respond(order.id, text);
    if (r.ok) onChanged();
    else setErr(errorText(lang, r));
  }

  return (
    <Card className="flex flex-col gap-2 border-rev p-4">
      <div className="flex items-center gap-2">
        <h4 className="font-display text-ink">{m.disputeTitle}</h4>
        <Badge status={d.status === "open" ? "disputed" : "completed"}>{m.disputeReasons[d.reason] || d.reason}</Badge>
      </div>
      {d.status === "open" && <Notice>{m.disputeOpen}</Notice>}
      <p className="whitespace-pre-line text-[.92rem] text-ink">{d.detail}</p>
      {d.sellerResponse && (
        <div className="rounded-[12px] bg-surface-soft p-3">
          <p className="text-[.8rem] text-ink-soft">{m.sellerResponse}</p>
          <p className="whitespace-pre-line text-[.92rem] text-ink">{d.sellerResponse}</p>
        </div>
      )}
      {isSeller && d.status === "open" && !d.sellerResponse && (
        <>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} />
          <Notice type="error">{err}</Notice>
          <Button variant="primary" className="self-end" disabled={text.trim().length < 5} onClick={respond}>
            {m.respond}
          </Button>
        </>
      )}
      {d.resolution && (
        <p className="text-[.88rem] text-ink-soft">
          {m.resolution}: {d.resolution} ({fmtDate(d.resolvedAt, lang)})
        </p>
      )}
    </Card>
  );
}

// เลขพัสดุ + ปุ่มคัดลอก + ลิงก์หน้าติดตามของบริษัทขนส่ง (หน้าทางการที่ตรวจแล้ว)
function TrackingBox({ tracking }) {
  const { m } = useMarketText();
  const [copied, setCopied] = useState(false);
  if (!tracking) return null;
  async function copy() {
    try {
      await navigator.clipboard.writeText(tracking.trackingNo);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* เบราว์เซอร์ไม่อนุญาต */
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-[12px] bg-surface-soft p-3 text-[.9rem]">
      <span className="text-ink-soft">🚚 {tracking.carrierName || m.carrier}</span>
      <span className="font-mono text-ink">{tracking.trackingNo}</span>
      <button type="button" onClick={copy} className="rounded-full border border-cream-deep px-2.5 py-0.5 text-[.78rem] text-ink-soft hover:text-ink">
        {copied ? m.copied : m.copy}
      </button>
      {tracking.trackingPage && (
        <a href={tracking.trackingPage} target="_blank" rel="noopener noreferrer" className="text-[.82rem] text-accent-deep underline-offset-2 hover:underline">
          {m.trackOn(tracking.carrierName)} ↗
        </a>
      )}
    </div>
  );
}

function CarrierFields({ value, onChange }) {
  const { meta } = useMarket();
  const { m } = useMarketText();
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Field label={m.carrier}>
        <Select value={value.carrier} onChange={(e) => onChange({ ...value, carrier: e.target.value })}>
          <option value="">—</option>
          {(meta?.carriers || []).map((c) => (
            <option key={c.key} value={c.key}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={m.trackingNumber}>
        <Input value={value.trackingNo} onChange={(e) => onChange({ ...value, trackingNo: e.target.value })} maxLength={40} />
      </Field>
    </div>
  );
}

function ReturnForm({ order, onDone, onCancel }) {
  const { meta } = useMarket();
  const { m, lang } = useMarketText();
  const [type, setType] = useState("refund_only");
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState("");
  const [qty, setQty] = useState(() => Object.fromEntries(order.items.map((i) => [i.id, 0])));
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const picked = order.items.filter((i) => qty[i.id] > 0);
  const amount = picked.reduce((sum, i) => sum + i.unitPrice * qty[i.id], 0);
  const full = order.items.every((i) => qty[i.id] === i.qty);
  const refund = amount + (full ? order.shippingFee || 0 : 0);
  const types = order.needsShipping ? meta?.returnTypes || ["refund_only", "return_refund"] : ["refund_only"];

  async function send() {
    setBusy(true);
    setErr("");
    const r = await market.requestReturn(order.id, { type, reason, detail, items: picked.map((i) => ({ orderItemId: i.id, qty: qty[i.id] })) });
    setBusy(false);
    if (r.ok) onDone();
    else setErr(errorText(lang, r));
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <h4 className="font-display text-ink">{m.returnTitle}</h4>
      <div className="flex flex-col gap-1.5">
        {types.map((t) => (
          <label key={t} className="flex items-center gap-2 text-[.9rem] text-ink">
            <input type="radio" name="rtype" className="accent-[#ec4f80]" checked={type === t} onChange={() => setType(t)} />
            {m.returnTypes[t]}
          </label>
        ))}
      </div>
      <div>
        <p className="mb-1 text-[.85rem] text-ink-soft">{m.returnPick}</p>
        <ul className="flex flex-col divide-y divide-cream-deep rounded-[12px] border border-cream-deep bg-card-bg px-3">
          {order.items.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 py-2 text-[.9rem]">
              <span className="min-w-0 text-ink">
                {i.title}
                {i.variantName && <span className="text-ink-soft"> · {i.variantName}</span>}
              </span>
              <Select className="w-[72px]" value={qty[i.id]} onChange={(e) => setQty({ ...qty, [i.id]: Number(e.target.value) })}>
                {Array.from({ length: i.qty + 1 }, (_, n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </li>
          ))}
        </ul>
      </div>
      <Select value={reason} onChange={(e) => setReason(e.target.value)} aria-label={m.reason}>
        <option value="">{m.reason}…</option>
        {(meta?.returnReasons || []).map((r) => (
          <option key={r} value={r}>
            {m.returnReasons[r] || r}
          </option>
        ))}
      </Select>
      <Textarea placeholder={m.disputeDetail} maxLength={2000} value={detail} onChange={(e) => setDetail(e.target.value)} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-display text-ink">{m.returnAmount(refund)}</span>
        <span className="text-[.78rem] text-ink-soft">{m.returnShipNote}</span>
      </div>
      <Notice type="error">{err}</Notice>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          {m.cancel}
        </Button>
        <Button variant="primary" disabled={busy || !picked.length || !reason || detail.trim().length < 10} onClick={send}>
          {m.send}
        </Button>
      </div>
    </Card>
  );
}

function ReturnBox({ order, onChanged }) {
  const { m, lang } = useMarketText();
  const ret = order.return;
  const [note, setNote] = useState("");
  const [ship, setShip] = useState({ carrier: "", trackingNo: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  if (!ret) return null;

  async function act(action) {
    setBusy(true);
    setErr("");
    const body = action === "ship" ? ship : { note };
    const r = await market.actReturn(ret.id, action, body);
    setBusy(false);
    if (r.ok) onChanged();
    else setErr(errorText(lang, r));
  }

  const tone = ret.status === "refunded" ? "completed" : ret.status === "rejected" ? "rejected" : ret.status === "cancelled" ? "cancelled" : "pending";
  return (
    <Card className="flex flex-col gap-2 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="font-display text-ink">{m.returnTitle}</h4>
        <Badge status={tone}>{m.returnStatus[ret.status]}</Badge>
        <span className="text-[.82rem] text-ink-soft">{m.returnTypes[ret.type]}</span>
      </div>
      <ul className="text-[.88rem] text-ink">
        {ret.items.map((l) => (
          <li key={l.orderItemId}>
            {l.title}
            {l.variantName ? " · " + l.variantName : ""} × {l.qty}
          </li>
        ))}
      </ul>
      <p className="text-[.88rem] text-ink-soft">
        {m.returnReasons[ret.reason] || ret.reason} — <span className="whitespace-pre-line text-ink">{ret.detail}</span>
      </p>
      <p className="font-display text-ink">{m.returnAmount(ret.amount + ret.shippingRefund)}</p>
      {ret.sellerNote && <p className="rounded-[12px] bg-surface-soft p-2 text-[.86rem] text-ink">{ret.sellerNote}</p>}
      {ret.tracking && <TrackingBox tracking={ret.tracking} />}
      {ret.dueAt && <p className="text-[.8rem] text-ink-soft">{m.returnDue(fmtDate(ret.dueAt, lang))}</p>}
      {ret.status === "rejected" && order.roles.includes("buyer") && <Notice>{m.returnRejectedHint}</Notice>}

      {ret.actions.includes("ship") && <CarrierFields value={ship} onChange={setShip} />}
      {ret.actions.includes("reject") && <Textarea rows={2} placeholder={m.reason} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />}
      <Notice type="error">{err}</Notice>
      {ret.actions.length > 0 && (
        <div className="flex flex-wrap justify-end gap-2">
          {ret.actions.map((a) =>
            ["reject", "cancel"].includes(a) ? (
              <ConfirmButton key={a} variant="danger" disabled={busy || (a === "reject" && note.trim().length < 5)} confirmText={m.confirmAction} onConfirm={() => act(a)}>
                {m.returnActions[a]}
              </ConfirmButton>
            ) : (
              <Button key={a} variant="primary" disabled={busy || (a === "ship" && (!ship.carrier || ship.trackingNo.length < 6))} onClick={() => act(a)}>
                {m.returnActions[a]}
              </Button>
            )
          )}
        </div>
      )}
    </Card>
  );
}

export function OrderDetail({ id }) {
  const { m, lang } = useMarketText();
  const { refresh: refreshWallet } = useWallet();
  const [order, setOrder] = useState(null);
  const [err, setErr] = useState("");
  const [actErr, setActErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [shipInfo, setShipInfo] = useState({ carrier: "", trackingNo: "" });
  const [form, setForm] = useState(null); // "dispute" | "return" | null

  // คำขอล่าสุดเท่านั้นที่ได้อัปเดตหน้าจอ (สลับออเดอร์เร็ว ๆ แล้วผลเก่ามาทีหลัง → ทิ้ง)
  const seq = useRef(0);
  const load = useCallback(async () => {
    const mine = ++seq.current;
    const r = await market.order(id);
    if (mine !== seq.current) return;
    if (r.ok) {
      setErr("");
      setOrder(r.data.order);
    } else setErr(errorText(lang, r));
  }, [id, lang]);
  useEffect(() => {
    setOrder(null);
    setErr("");
    load();
    const counter = seq; // ตัวนับคำขอ (ref object) — คัดลอกไว้ใช้ตอน cleanup
    return () => {
      counter.current++; // ออกจากหน้า → ผลที่ค้างอยู่ใช้ไม่ได้แล้ว
    };
  }, [load]);

  if (err) return <Notice type="error">{err}</Notice>;
  if (!order) return <Loading text={m.loading} />;

  const isSeller = order.roles.includes("seller");
  const isBuyer = order.roles.includes("buyer");
  const isAdmin = order.roles.includes("admin"); // แอดมินดูได้ทุกอย่าง (ซัพพอร์ต/ตัดสินข้อพิพาท) แต่ไม่มีปุ่มสั่งงาน
  const noteText = (n) => m.disputeReasons[n] || m.historyNotes[n] || n;

  async function act(action) {
    setBusy(true);
    setActErr("");
    const r = await market.act(order.id, action, action === "ship" ? shipInfo : {});
    setBusy(false);
    if (r.ok) {
      setOrder(r.data.order);
      if (action === "cancel") refreshWallet(); // ผู้ซื้อได้เงินคืน
    } else {
      setActErr(errorText(lang, r));
      load();
    }
  }

  // การกระทำที่ย้อนไม่ได้ต้องกดยืนยันสองครั้ง
  const risky = new Set(["cancel", "complete"]);
  const buttons = order.actions.filter((a) => !["dispute", "review", "return"].includes(a));

  return (
    <div className="flex flex-col gap-4 text-left">
      <Card className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-[1.3rem] text-ink">
            {m.orderNo} #{shortId(order.id)}
          </h2>
          <Badge status={order.status}>{m.status[order.status]}</Badge>
        </div>
        <p className="text-[.85rem] text-ink-soft">
          {order.shop?.name} · {fmtDate(order.createdAt, lang)}
          {(isSeller || isAdmin) && ` · ${m.buyer}: ${isAdmin && order.buyerEmail ? order.buyerEmail : order.buyer}`}
        </p>

        <ul className="flex flex-col divide-y divide-cream-deep">
          {order.items.map((it) => (
            <li key={it.id} className="flex items-center justify-between gap-3 py-2">
              <span className="text-ink">
                {it.title}
                {it.variantName && <span className="text-ink-soft"> · {it.variantName}</span>} <span className="text-ink-soft">×{it.qty}</span>
              </span>
              <Tokens n={it.lineTotal} className="text-ink" />
            </li>
          ))}
        </ul>

        <div className="flex flex-col gap-1 border-t border-cream-deep pt-2 text-[.92rem]">
          {order.needsShipping && (
            <div className="flex justify-between text-ink-soft">
              <span>
                {m.shippingFee}
                {order.shippingMethod && ` · ${m.shipMethods[order.shippingMethod] || order.shippingMethod}`}
              </span>
              {order.shippingFee ? <Tokens n={order.shippingFee} /> : <span className="text-ok">{m.free}</span>}
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-ink-soft">{m.grandTotal}</span>
            <Tokens n={order.total ?? order.subtotal} className="font-display text-[1.1rem] text-ink" />
          </div>
          {order.refundedAmount > 0 && (
            <div className="flex justify-between text-ok">
              <span>{m.returnStatus.refunded}</span>
              <span>
                − <Tokens n={order.refundedAmount} />
              </span>
            </div>
          )}
          {(isSeller || isAdmin) && (
            <>
              <div className="flex justify-between text-ink-soft">
                <span>{m.fee}</span>
                <span>
                  − <Tokens n={order.fee} />
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-soft">{m.sellerNet}</span>
                <Tokens n={order.sellerNet} className="text-ok" />
              </div>
            </>
          )}
        </div>

        {order.shipping && (isSeller || isBuyer || isAdmin) && (
          <div className="rounded-[12px] bg-surface-soft p-3 text-[.9rem]">
            <p className="text-[.8rem] text-ink-soft">{m.shipping}</p>
            <p className="text-ink">
              {order.shipping.name} · {order.shipping.phone}
            </p>
            <p className="whitespace-pre-line text-ink">
              {order.shipping.address} {order.shipping.province} {order.shipping.postcode}
            </p>
          </div>
        )}
        <TrackingBox tracking={order.tracking} />
        {order.note && <p className="whitespace-pre-line text-[.9rem] italic text-ink-soft">“{order.note}”</p>}
        {order.autoCancelAt && <Notice>{m.autoCancel(fmtDate(order.autoCancelAt, lang))}</Notice>}
        {order.autoCompleteAt && isBuyer && <Notice>{m.autoComplete(fmtDate(order.autoCompleteAt, lang))}</Notice>}

        {buttons.includes("ship") && <CarrierFields value={shipInfo} onChange={setShipInfo} />}
        <Notice type="error">{actErr}</Notice>
        {(buttons.length > 0 || order.actions.includes("dispute") || order.actions.includes("return")) && (
          <div className="flex flex-wrap justify-end gap-2">
            {order.actions.includes("return") && !form && (
              <Button onClick={() => setForm("return")}>{m.actions.return}</Button>
            )}
            {order.actions.includes("dispute") && !form && (
              <Button variant="danger" onClick={() => setForm("dispute")}>
                {m.actions.dispute}
              </Button>
            )}
            {buttons.map((a) =>
              risky.has(a) ? (
                <ConfirmButton key={a} disabled={busy} confirmText={m.confirmAction} variant={a === "cancel" ? "danger" : "primary"} onConfirm={() => act(a)}>
                  {m.actions[a]}
                </ConfirmButton>
              ) : (
                <Button key={a} variant="primary" disabled={busy || (a === "ship" && (!shipInfo.carrier || shipInfo.trackingNo.length < 6))} onClick={() => act(a)}>
                  {m.actions[a]}
                </Button>
              )
            )}
          </div>
        )}
      </Card>

      {form === "dispute" && (
        <DisputeForm
          order={order}
          onCancel={() => setForm(null)}
          onDone={() => {
            setForm(null);
            load();
          }}
        />
      )}
      {form === "return" && (
        <ReturnForm
          order={order}
          onCancel={() => setForm(null)}
          onDone={() => {
            setForm(null);
            load();
          }}
        />
      )}
      <ReturnBox
        order={order}
        onChanged={() => {
          load();
          refreshWallet();
        }}
      />
      <DisputeBox order={order} onChanged={load} />
      {order.actions.includes("review") && <ReviewForm order={order} onDone={load} />}
      {order.review && (
        <Card className="p-4">
          <p className="text-[.85rem] text-ink-soft">{m.yourReview}</p>
          <p className="text-gold">{"★".repeat(order.review.rating)}</p>
          {order.review.comment && <p className="text-ink">{order.review.comment}</p>}
        </Card>
      )}

      <section>
        <h3 className="mb-2 font-display text-ink">{m.history}</h3>
        <ol className="flex flex-col gap-2 border-l-2 border-cream-deep pl-4">
          {order.history.map((h, i) => (
            <li key={i} className="relative text-[.88rem]">
              <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-gold" aria-hidden="true" />
              <span className="text-ink">{m.status[h.status]}</span>
              <span className="text-ink-soft"> · {fmtDate(h.at, lang)}</span>
              {h.note && <span className="block text-ink-soft">{noteText(h.note)}</span>}
              {isAdmin && h.by && <span className="block text-[.75rem] text-ink-soft">by {h.by}</span>}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

// ผู้ขายใช้ในแดชบอร์ด: รายการออเดอร์ของร้าน กรองตามสถานะ
export function ShopOrders() {
  const { go } = useMarket();
  const { m, lang } = useMarketText();
  const [status, setStatus] = useState("");
  const [orders, setOrders] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let alive = true; // เปลี่ยนตัวกรองเร็ว ๆ → ใช้เฉพาะผลของตัวกรองล่าสุด
    setOrders(null);
    setErr("");
    market.sellerOrders(status).then((r) => {
      if (!alive) return;
      if (r.ok) setOrders(r.data.orders);
      else setErr(errorText(lang, r));
    });
    return () => {
      alive = false;
    };
  }, [status, lang]);

  return (
    <div className="flex flex-col gap-3">
      <Select className="sm:w-60" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">{m.filterAll}</option>
        {Object.entries(m.status).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </Select>
      <Notice type="error">{err}</Notice>
      {!orders ? (
        <Loading text={m.loading} />
      ) : orders.length ? (
        orders.map((o) => <OrderRow key={o.id} o={o} onOpen={() => go("order", o.id)} />)
      ) : (
        <Empty>{m.noOrders}</Empty>
      )}
    </div>
  );
}

