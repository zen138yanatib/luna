"use client";

/* Lab 7 + 9 — รายการคำสั่งซื้อ และหน้ารายละเอียดออเดอร์ (ใช้ร่วมกันทั้งผู้ซื้อและผู้ขาย)
   ปุ่มที่แสดงมาจาก order.actions ที่เซิร์ฟเวอร์คำนวณให้ — หน้าเว็บไม่ต้องรู้กฎเอง */

import { useCallback, useEffect, useRef, useState } from "react";
import { market } from "@/lib/marketApi";
import { errorText } from "@/lib/marketText";
import { useMarket, useMarketText } from "@/context/MarketContext";
import { useWallet } from "@/context/WalletContext";
import { ChevronRight, Copy, ExternalLink, Package, Receipt, Star, Truck } from "lucide-react";
import { Badge, Button, Card, ConfirmButton, Empty, Field, Input, Loading, Notice, Select, Textarea, Tokens, fmtDate, shortId, useUiText } from "./ui";

export function OrderRow({ o, onOpen }) {
  const { m, lang } = useMarketText();
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full items-center gap-3.5 rounded-[20px] bg-card-bg p-3.5 text-left shadow-e1 outline-none backdrop-blur-xl transition-[box-shadow,transform] duration-200 hover:shadow-e2 motion-safe:hover:-translate-y-px"
    >
      <span aria-hidden="true" className="flex h-12 w-12 flex-none items-center justify-center rounded-[16px] bg-hover text-ink-soft">
        <Package className="h-5 w-5" strokeWidth={1.8} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium tabular-nums text-ink">#{shortId(o.id)}</span>
          <Badge status={o.status}>{m.status[o.status]}</Badge>
          {o.return && ["requested", "approved", "shipped_back"].includes(o.return.status) && (
            <Badge status="disputed">
              {m.returnBadge} · {m.returnStatus[o.return.status]}
            </Badge>
          )}
        </div>
        <p className="mt-0.5 truncate text-sm2 text-ink">
          {o.shop?.name} <span className="text-ink-soft">· {o.items.map((i) => `${i.title} ×${i.qty}`).join(", ")}</span>
        </p>
        <p className="text-caption text-ink-soft">{fmtDate(o.createdAt, lang)}</p>
      </div>
      <Tokens n={o.total ?? o.subtotal} className="font-semibold text-ink" />
      <ChevronRight aria-hidden="true" className="h-4 w-4 flex-none text-ink-soft transition-transform group-hover:translate-x-0.5" strokeWidth={2} />
    </button>
  );
}

export default function OrdersView() {
  const { go } = useMarket();
  const { m, lang } = useMarketText();
  const u = useUiText();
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
  if (!orders.length)
    return (
      <Empty
        icon={Receipt}
        title={u.emptyTitle}
        action={
          <Button onClick={() => go("browse")} className="mt-1">
            {u.browse}
          </Button>
        }
      >
        {m.noOrders}
      </Empty>
    );
  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-2.5">
      {orders.map((o) => (
        <OrderRow key={o.id} o={o} onOpen={() => go("order", o.id)} />
      ))}
    </div>
  );
}

function StarPicker({ value, onChange }) {
  return (
    <div className="-ml-2 flex" role="radiogroup">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n}`}
          onClick={() => onChange(n)}
          className="flex h-11 w-11 items-center justify-center rounded-full outline-none transition-transform hover:scale-110"
        >
          <Star aria-hidden="true" className={`h-7 w-7 ${n <= value ? "fill-gold text-gold" : "text-line-strong"}`} strokeWidth={1.6} />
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
    <Card className="flex flex-col gap-3 p-5">
      <h3 className="font-display text-h3 text-ink">{m.actions.review}</h3>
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
    <Card className="flex flex-col gap-3 p-5">
      <h3 className="font-display text-h3 text-ink">{m.disputeTitle}</h3>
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
    <Card className="flex flex-col gap-2 p-5 ring-1 ring-rev/40">
      <div className="flex items-center gap-2">
        <h3 className="font-display text-h3 text-ink">{m.disputeTitle}</h3>
        <Badge status={d.status === "open" ? "disputed" : "completed"}>{m.disputeReasons[d.reason] || d.reason}</Badge>
      </div>
      {d.status === "open" && <Notice>{m.disputeOpen}</Notice>}
      <p className="whitespace-pre-line text-sm2 text-ink">{d.detail}</p>
      {d.sellerResponse && (
        <div className="rounded-[16px] bg-raised/70 p-3">
          <p className="text-caption text-ink-soft">{m.sellerResponse}</p>
          <p className="whitespace-pre-line text-sm2 text-ink">{d.sellerResponse}</p>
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
        <p className="text-sm2 text-ink-soft">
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
    <div className="flex flex-wrap items-center gap-2 rounded-[16px] bg-raised/70 p-3 text-sm2">
      <span className="flex items-center gap-1.5 text-ink-soft">
        <Truck aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
        {tracking.carrierName || m.carrier}
      </span>
      <span className="font-mono text-ink">{tracking.trackingNo}</span>
      <Button size="sm" variant="soft" icon={Copy} onClick={copy}>
        {copied ? m.copied : m.copy}
      </Button>
      {tracking.trackingPage && (
        <a href={tracking.trackingPage} target="_blank" rel="noopener noreferrer" className="text-sm2 text-[#7c4ddf] dark:text-[#c4b5fd] underline-offset-2 hover:underline">
          {m.trackOn(tracking.carrierName)}
          <ExternalLink aria-hidden="true" className="ml-1 inline h-3.5 w-3.5 align-[-2px]" strokeWidth={2} />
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
    <Card className="flex flex-col gap-3 p-5">
      <h3 className="font-display text-h3 text-ink">{m.returnTitle}</h3>
      <div className="flex flex-col gap-1.5">
        {types.map((t) => (
          <label key={t} className="flex items-center gap-2 text-sm2 text-ink">
            <input type="radio" name="rtype" className="accent-[#4f46e5]" checked={type === t} onChange={() => setType(t)} />
            {m.returnTypes[t]}
          </label>
        ))}
      </div>
      <div>
        <p className="mb-1 text-sm2 text-ink-soft">{m.returnPick}</p>
        <ul className="flex flex-col divide-y divide-line rounded-[16px] border border-line bg-card-bg px-3">
          {order.items.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 py-2 text-sm2">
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
        <span className="text-caption text-ink-soft">{m.returnShipNote}</span>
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
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-display text-h3 text-ink">{m.returnTitle}</h3>
        <Badge status={tone}>{m.returnStatus[ret.status]}</Badge>
        <span className="text-sm2 text-ink-soft">{m.returnTypes[ret.type]}</span>
      </div>
      <ul className="text-sm2 text-ink">
        {ret.items.map((l) => (
          <li key={l.orderItemId}>
            {l.title}
            {l.variantName ? " · " + l.variantName : ""} × {l.qty}
          </li>
        ))}
      </ul>
      <p className="text-sm2 text-ink-soft">
        {m.returnReasons[ret.reason] || ret.reason} — <span className="whitespace-pre-line text-ink">{ret.detail}</span>
      </p>
      <p className="font-display text-ink">{m.returnAmount(ret.amount + ret.shippingRefund)}</p>
      {ret.sellerNote && <p className="rounded-[16px] bg-raised/70 p-2 text-sm2 text-ink">{ret.sellerNote}</p>}
      {ret.tracking && <TrackingBox tracking={ret.tracking} />}
      {ret.dueAt && <p className="text-caption text-ink-soft">{m.returnDue(fmtDate(ret.dueAt, lang))}</p>}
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
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-4 text-left">
      <Card className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-h2 tabular-nums text-ink">
            {m.orderNo} #{shortId(order.id)}
          </h2>
          <Badge status={order.status}>{m.status[order.status]}</Badge>
        </div>
        <p className="text-sm2 text-ink-soft">
          {order.shop?.name} · {fmtDate(order.createdAt, lang)}
          {(isSeller || isAdmin) && ` · ${m.buyer}: ${isAdmin && order.buyerEmail ? order.buyerEmail : order.buyer}`}
        </p>

        <ul className="flex flex-col divide-y divide-line">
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

        <div className="flex flex-col gap-1 border-t border-line pt-2 text-sm2">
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
            <Tokens n={order.total ?? order.subtotal} className="font-display text-h2 text-ink" />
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
          <div className="rounded-[16px] bg-raised/70 p-3 text-sm2">
            <p className="text-caption text-ink-soft">{m.shipping}</p>
            <p className="text-ink">
              {order.shipping.name} · {order.shipping.phone}
            </p>
            <p className="whitespace-pre-line text-ink">
              {order.shipping.address} {order.shipping.province} {order.shipping.postcode}
            </p>
          </div>
        )}
        <TrackingBox tracking={order.tracking} />
        {order.note && <p className="whitespace-pre-line text-sm2 italic text-ink-soft">“{order.note}”</p>}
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
        <Card className="p-5">
          <p className="text-sm2 text-ink-soft">{m.yourReview}</p>
          <p className="my-1 flex gap-0.5" role="img" aria-label={`${order.review.rating} / 5`}>
            {Array.from({ length: 5 }, (_, i) => (
              <Star key={i} aria-hidden="true" className={`h-4 w-4 ${i < order.review.rating ? "fill-gold text-gold" : "text-line-strong"}`} strokeWidth={1.8} />
            ))}
          </p>
          {order.review.comment && <p className="text-ink">{order.review.comment}</p>}
        </Card>
      )}

      <section>
        <h3 className="mb-3 font-display text-h3 text-ink">{m.history}</h3>
        <ol className="ml-1.5 flex flex-col gap-3 border-l-2 border-line pl-5">
          {order.history.map((h, i) => (
            <li key={i} className="relative text-sm2">
              <span className={`absolute -left-[27px] top-1 h-3 w-3 rounded-full ${i === order.history.length - 1 ? "bg-[#4f46e5]" : "bg-line-strong"}`} aria-hidden="true" />
              <span className="text-ink">{m.status[h.status]}</span>
              <span className="text-ink-soft"> · {fmtDate(h.at, lang)}</span>
              {h.note && <span className="block text-ink-soft">{noteText(h.note)}</span>}
              {isAdmin && h.by && <span className="block text-caption text-ink-soft">by {h.by}</span>}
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
      <Select className="sm:w-60" aria-label={m.filterAll} value={status} onChange={(e) => setStatus(e.target.value)}>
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
        <Empty icon={Receipt}>{m.noOrders}</Empty>
      )}
    </div>
  );
}

