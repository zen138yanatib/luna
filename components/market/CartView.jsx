"use client";

/* Lab 5 + 6 + 14 + 15 — ตะกร้า (แยกตามร้าน) และชำระเงินด้วยโทเคน
   • ราคา/สต็อก/ค่าส่ง/ปัญหาของแต่ละรายการมาจากเซิร์ฟเวอร์ทุกครั้ง
   • 1 ร้าน = 1 ออเดอร์ — กดจ่ายทีละร้าน · สินค้ามีตัวเลือก แยกบรรทัดตามตัวเลือก
   • ที่อยู่: เลือกจากสมุดที่อยู่ หรือกรอกใหม่ (ติ๊กบันทึกได้) · เลือกส่งธรรมดา/ด่วน
   • idempotency key สร้างครั้งเดียวต่อการจ่าย 1 ครั้ง: เน็ตหลุดแล้วกดใหม่ใช้ key เดิม
     เซิร์ฟเวอร์จึงคืนออเดอร์เดิมแทนการตัดเงินซ้ำ */

import { useEffect, useRef, useState } from "react";
import { market, newIdempotencyKey } from "@/lib/marketApi";
import { errorText } from "@/lib/marketText";
import { useMarket, useMarketText } from "@/context/MarketContext";
import { useWallet } from "@/context/WalletContext";
import { Button, Card, Empty, Field, Input, Loading, Notice, ProductImage, Select, Textarea, Tokens } from "./ui";
import { track } from "@/lib/analytics";

function problemText(m, item) {
  const p = m.problems[item.problem];
  return typeof p === "function" ? p(item.available) : p;
}

const EMPTY_ADDR = { label: "", name: "", phone: "", address: "", province: "", postcode: "" };

// เลือกที่อยู่จากสมุด หรือกรอกใหม่ — onChange({ addressId } | { shipping, saveAddress })
function AddressPicker({ onChange }) {
  const { m } = useMarketText();
  const [list, setList] = useState(null);
  const [choice, setChoice] = useState(null); // address id | "new"
  const [draft, setDraft] = useState(EMPTY_ADDR);
  const [save, setSave] = useState(true);

  useEffect(() => {
    let alive = true; // ปิดฟอร์มชำระเงินก่อนโหลดเสร็จ → ไม่อัปเดตคอมโพเนนต์ที่หายไปแล้ว
    market.addresses().then((r) => {
      if (!alive) return;
      const xs = r.ok ? r.data.addresses : [];
      setList(xs);
      setChoice(xs.find((a) => a.isDefault)?.id || xs[0]?.id || "new");
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!choice) return;
    onChange(choice === "new" ? { shipping: draft, saveAddress: save } : { addressId: choice });
  }, [choice, draft, save, onChange]);

  if (!list) return <Loading text={m.loading} />;
  const set = (k) => (e) => setDraft((d) => ({ ...d, [k]: e.target.value }));

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-display text-ink">{m.shipping}</legend>
      {list.map((a) => (
        <label
          key={a.id}
          className={`flex cursor-pointer items-start gap-2.5 rounded-[14px] border p-3 text-[.9rem] transition-colors ${
            choice === a.id ? "border-accent-deep bg-accent/10" : "border-cream-deep bg-card-bg hover:border-gold"
          }`}
        >
          <input type="radio" name="addr" className="mt-1 accent-[#d2366a]" checked={choice === a.id} onChange={() => setChoice(a.id)} />
          <span className="min-w-0">
            <span className="text-ink">
              {a.name} · {a.phone}
              {a.label && <span className="ml-1.5 rounded-full bg-gold/20 px-2 text-[.75rem]">{a.label}</span>}
              {a.isDefault && <span className="ml-1.5 text-[.75rem] text-accent-deep">{m.defaultTag}</span>}
            </span>
            <span className="block text-ink-soft">
              {a.address} {a.province} {a.postcode}
            </span>
          </span>
        </label>
      ))}
      <label
        className={`flex cursor-pointer items-center gap-2.5 rounded-[14px] border p-3 text-[.9rem] ${
          choice === "new" ? "border-accent-deep bg-accent/10" : "border-cream-deep bg-card-bg hover:border-gold"
        }`}
      >
        <input type="radio" name="addr" className="accent-[#d2366a]" checked={choice === "new"} onChange={() => setChoice("new")} />
        <span className="text-ink">{list.length ? m.newAddress : m.shipping}</span>
      </label>
      {choice === "new" && (
        <div className="grid animate-fade-in gap-2 sm:grid-cols-2">
          <Field label={m.shipName}>
            <Input autoComplete="name" value={draft.name} onChange={set("name")} maxLength={80} />
          </Field>
          <Field label={m.shipPhone}>
            <Input autoComplete="tel" inputMode="tel" value={draft.phone} onChange={set("phone")} maxLength={20} />
          </Field>
          <Field label={m.shipAddress} className="sm:col-span-2">
            <Textarea rows={2} autoComplete="street-address" value={draft.address} onChange={set("address")} maxLength={300} />
          </Field>
          <Field label={m.province}>
            <Input autoComplete="address-level1" value={draft.province} onChange={set("province")} maxLength={60} />
          </Field>
          <Field label={m.postcode}>
            <Input autoComplete="postal-code" inputMode="numeric" value={draft.postcode} onChange={set("postcode")} maxLength={5} />
          </Field>
          <Field label={m.addrLabel}>
            <Input value={draft.label} onChange={set("label")} maxLength={30} />
          </Field>
          <label className="flex items-center gap-2 self-end pb-2 text-[.86rem] text-ink">
            <input type="checkbox" className="accent-[#d2366a]" checked={save} onChange={(e) => setSave(e.target.checked)} />
            {m.saveThisAddress}
          </label>
        </div>
      )}
    </fieldset>
  );
}

function CheckoutForm({ group, onDone }) {
  const { m, lang } = useMarketText();
  const { wallet, refresh: refreshWallet } = useWallet();
  const { refreshCart } = useMarket();
  const [dest, setDest] = useState(null);
  const [method, setMethod] = useState(group.shippingOptions[0]?.method || null);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const keyRef = useRef(newIdempotencyKey());

  const fee = group.needsShipping ? group.shippingOptions.find((o) => o.method === method)?.fee ?? 0 : 0;
  const total = group.subtotal + fee;
  const balance = wallet?.balance ?? 0;
  const short = balance < total;

  const paying = useRef(false); // กันกดจ่ายซ้ำก่อน state busy อัปเดต
  async function pay() {
    if (paying.current) return;
    paying.current = true;
    setBusy(true);
    setErr("");
    const r = await market.checkout(
      { shopId: group.shop.id, ...(group.needsShipping ? { ...dest, shippingMethod: method } : {}), note },
      keyRef.current
    );
    paying.current = false;
    setBusy(false);
    if (r.ok) {
      if (!r.data.replay) track("order_placed");
      refreshWallet();
      refreshCart();
      onDone(r.data.order.id);
      return;
    }
    // ข้อผิดพลาดที่ "แก้แล้วลองใหม่" ได้ (เช่น กรอกที่อยู่ผิด) ต้องใช้ key ใหม่
    // เพราะเซิร์ฟเวอร์ไม่ได้สร้างออเดอร์ — แต่ถ้าเป็นปัญหาเครือข่าย (status 0) ให้ใช้ key เดิม
    if (r.status !== 0) keyRef.current = newIdempotencyKey();
    setErr(errorText(lang, r));
    if (r.data?.error === "cart_has_problems") refreshCart();
  }

  return (
    <div className="flex flex-col gap-3 border-t border-cream-deep pt-3 text-left">
      {group.needsShipping && (
        <>
          <AddressPicker onChange={setDest} />
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1 font-display text-ink">{m.shippingMethod}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {group.shippingOptions.map((o) => (
                <label
                  key={o.method}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-[14px] border p-3 text-[.9rem] ${
                    method === o.method ? "border-accent-deep bg-accent/10" : "border-cream-deep bg-card-bg hover:border-gold"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <input type="radio" name="ship" className="accent-[#d2366a]" checked={method === o.method} onChange={() => setMethod(o.method)} />
                    <span>
                      <span className="text-ink">{m.shipMethods[o.method] || o.method}</span>
                      <span className="block text-[.78rem] text-ink-soft">{m.days(o.days)}</span>
                    </span>
                  </span>
                  {o.fee === 0 ? <span className="text-ok">{m.free}</span> : <Tokens n={o.fee} className="text-ink" />}
                </label>
              ))}
            </div>
          </fieldset>
        </>
      )}
      <Field label={m.note}>
        <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </Field>

      <div className="rounded-[14px] bg-surface-soft px-4 py-3 text-[.92rem]">
        <div className="flex justify-between text-ink-soft">
          <span>{m.subtotal}</span>
          <Tokens n={group.subtotal} />
        </div>
        {group.needsShipping && (
          <div className="flex justify-between text-ink-soft">
            <span>{m.shippingFee}</span>
            {fee === 0 ? <span className="text-ok">{m.free}</span> : <Tokens n={fee} />}
          </div>
        )}
        <div className="mt-1 flex justify-between border-t border-cream-deep pt-1 font-display text-[1.1rem] text-ink">
          <span>{m.grandTotal}</span>
          <Tokens n={total} />
        </div>
      </div>
      <Notice>{m.escrowNote}</Notice>
      <Notice type="error">{err}</Notice>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className={`text-[.88rem] ${short ? "text-rev" : "text-ink-soft"}`}>{m.balance(balance)}</span>
        <Button variant="primary" disabled={busy || short || (group.needsShipping && !dest)} onClick={pay} className="px-6 py-2.5">
          {m.pay(total)}
        </Button>
      </div>
    </div>
  );
}

export default function CartView() {
  const { cart, go, removeFromCart, setCartItems } = useMarket();
  const { m } = useMarketText();
  const [open, setOpen] = useState(null); // shopId ที่กำลังกรอกฟอร์มจ่าย
  const [paidId, setPaidId] = useState(null);

  if (!cart) return <Loading text={m.loading} />;
  if (paidId)
    return (
      <Card className="flex flex-col items-center gap-3 p-8">
        <p className="font-display text-[1.3rem] text-ink">{m.paid}</p>
        <div className="flex gap-2">
          <Button variant="primary" onClick={() => go("order", paidId)}>
            {m.orderNo} →
          </Button>
          <Button onClick={() => setPaidId(null)}>{m.nav.cart}</Button>
        </div>
      </Card>
    );
  if (!cart.groups.length) return <Empty>{m.cartEmpty}</Empty>;

  const allItems = cart.groups.flatMap((g) => g.items.map(({ productId, variantId, qty }) => ({ productId, variantId, qty })));
  const changeQty = (item, qty) =>
    setCartItems(allItems.map((i) => (i.productId === item.productId && (i.variantId || null) === (item.variantId || null) ? { ...i, qty } : i)));

  return (
    <div className="flex flex-col gap-4 text-left">
      {cart.groups.map((g) => (
        <Card key={g.shop?.id || "na"} className="flex flex-col gap-3 p-4">
          {g.shop && (
            <button type="button" onClick={() => go("shop", g.shop.slug)} className="self-start font-display text-[1.05rem] text-ink hover:text-accent-deep">
              {g.shop.name}
            </button>
          )}
          <ul className="flex flex-col divide-y divide-cream-deep">
            {g.items.map((it) => (
              <li key={`${it.productId}:${it.variantId || ""}`} className="flex items-center gap-3 py-2.5">
                <ProductImage src={it.product?.images?.[0]} alt="" className="h-14 w-14 flex-none rounded-[10px]" />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => it.product && go("product", it.productId)}
                    className="block truncate text-left text-[.95rem] text-ink hover:text-accent-deep"
                  >
                    {it.product?.title || "—"}
                  </button>
                  {it.variantName && <span className="text-[.8rem] text-ink-soft">{m.option}: {it.variantName}</span>}
                  {it.problem ? (
                    <span className="block text-[.8rem] text-rev">{problemText(m, it)}</span>
                  ) : (
                    <Tokens n={it.unitPrice} className="block text-[.85rem] text-ink-soft" />
                  )}
                </div>
                {!["unavailable", "own_product", "out_of_stock", "choose_variant"].includes(it.problem) && (
                  <Select className="w-[72px]" aria-label={m.qty} value={it.qty} onChange={(e) => changeQty(it, Number(e.target.value))}>
                    {Array.from({ length: Math.min(20, it.available ?? 20) || 1 }, (_, i) => i + 1)
                      .concat(it.qty > Math.min(20, it.available ?? 20) ? [it.qty] : [])
                      .map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                  </Select>
                )}
                <Button variant="ghost" className="px-2" onClick={() => removeFromCart(it.productId, it.variantId)} aria-label={m.remove}>
                  ✕
                </Button>
              </li>
            ))}
          </ul>
          {g.shop && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-ink-soft">
                {m.subtotal} <Tokens n={g.subtotal} className="ml-1 font-display text-[1.1rem] text-ink" />
              </span>
              {open !== g.shop.id && (
                <Button variant="primary" disabled={!g.ok || g.subtotal === 0} onClick={() => setOpen(g.shop.id)}>
                  {m.checkoutShop}
                </Button>
              )}
            </div>
          )}
          {g.shop && open === g.shop.id && g.ok && (
            <CheckoutForm
              group={g}
              onDone={(id) => {
                setOpen(null);
                setPaidId(id);
              }}
            />
          )}
        </Card>
      ))}
    </div>
  );
}
