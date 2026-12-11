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
import { CircleCheck, ShoppingCart, Store, Trash2, Truck, Wallet } from "lucide-react";
import { Button, Card, Empty, Field, Input, Loading, Notice, ProductImage, QtyStepper, Textarea, Tokens, useUiText } from "./ui";
import { track } from "@/lib/analytics";

function problemText(m, item) {
  const p = m.problems[item.problem];
  return typeof p === "function" ? p(item.available) : p;
}

// กล่องตัวเลือก (ที่อยู่/วิธีส่ง) — ที่เลือกมีวงขอบสีชัด ไม่ใช่สีอย่างเดียว (มีปุ่มวิทยุด้วย)
const OPTION = "flex cursor-pointer gap-3 rounded-[16px] p-3.5 text-sm2 transition-[background-color,box-shadow] duration-200";
const OPTION_ON = "bg-raised shadow-[0_0_0_2px_#4f46e5] dark:shadow-[0_0_0_2px_#a5b4fc]";
const OPTION_OFF = "bg-raised/60 shadow-e1 hover:bg-raised";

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
      <legend className="mb-2 font-display text-h3 text-ink">{m.shipping}</legend>
      {list.map((a) => (
        <label key={a.id} className={`${OPTION} items-start ${choice === a.id ? OPTION_ON : OPTION_OFF}`}>
          <input type="radio" name="addr" className="mt-1 h-4 w-4 accent-[#4f46e5]" checked={choice === a.id} onChange={() => setChoice(a.id)} />
          <span className="min-w-0">
            <span className="text-ink">
              {a.name} · {a.phone}
              {a.label && <span className="ml-1.5 rounded-full bg-hover px-2 text-caption">{a.label}</span>}
              {a.isDefault && <span className="ml-1.5 rounded-full bg-inverse px-2 text-caption text-on-inverse">{m.defaultTag}</span>}
            </span>
            <span className="block text-ink-soft">
              {a.address} {a.province} {a.postcode}
            </span>
          </span>
        </label>
      ))}
      <label className={`${OPTION} items-center ${choice === "new" ? OPTION_ON : OPTION_OFF}`}>
        <input type="radio" name="addr" className="h-4 w-4 accent-[#4f46e5]" checked={choice === "new"} onChange={() => setChoice("new")} />
        <span className="text-ink">{list.length ? m.newAddress : m.shipping}</span>
      </label>
      {choice === "new" && (
        <div className="grid animate-fade-in gap-3 pt-1 sm:grid-cols-2">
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
          <label className="flex min-h-[44px] items-center gap-2.5 self-end text-sm2 text-ink">
            <input type="checkbox" className="h-4 w-4 accent-[#4f46e5]" checked={save} onChange={(e) => setSave(e.target.checked)} />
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
    <div className="flex flex-col gap-5 border-t border-line pt-5 text-left">
      {group.needsShipping && (
        <>
          <AddressPicker onChange={setDest} />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-display text-h3 text-ink">{m.shippingMethod}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {group.shippingOptions.map((o) => (
                <label key={o.method} className={`${OPTION} items-center justify-between ${method === o.method ? OPTION_ON : OPTION_OFF}`}>
                  <span className="flex items-center gap-3">
                    <input type="radio" name="ship" className="h-4 w-4 accent-[#4f46e5]" checked={method === o.method} onChange={() => setMethod(o.method)} />
                    <Truck aria-hidden="true" className="h-[18px] w-[18px] flex-none text-ink-soft" strokeWidth={1.9} />
                    <span>
                      <span className="font-medium text-ink">{m.shipMethods[o.method] || o.method}</span>
                      <span className="block text-caption text-ink-soft">{m.days(o.days)}</span>
                    </span>
                  </span>
                  {o.fee === 0 ? <span className="font-medium text-ok">{m.free}</span> : <Tokens n={o.fee} className="text-ink" />}
                </label>
              ))}
            </div>
          </fieldset>
        </>
      )}
      <Field label={m.note}>
        <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </Field>

      <div className="flex flex-col gap-1.5 rounded-[20px] bg-raised/70 px-4 py-3.5 text-sm2 shadow-e1">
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
        <div className="mt-1 flex items-baseline justify-between border-t border-line pt-2 text-ink">
          <span className="font-medium">{m.grandTotal}</span>
          <Tokens n={total} className="font-display text-h2" />
        </div>
      </div>
      <Notice>{m.escrowNote}</Notice>
      <Notice type="error">{err}</Notice>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span className={`flex items-center gap-1.5 text-sm2 tabular-nums ${short ? "font-medium text-rev" : "text-ink-soft"}`}>
          <Wallet aria-hidden="true" className="h-4 w-4 flex-none" strokeWidth={1.9} />
          {m.balance(balance)}
        </span>
        <Button variant="primary" size="lg" loading={busy} disabled={busy || short || (group.needsShipping && !dest)} onClick={pay} className="w-full sm:w-auto">
          {m.pay(total)}
        </Button>
      </div>
    </div>
  );
}

const PROBLEM_NO_QTY = ["unavailable", "own_product", "out_of_stock", "choose_variant"];

export default function CartView() {
  const { cart, go, removeFromCart, setCartItems } = useMarket();
  const { m } = useMarketText();
  const u = useUiText();
  const [open, setOpen] = useState(null); // shopId ที่กำลังกรอกฟอร์มจ่าย
  const [paidId, setPaidId] = useState(null);

  if (!cart) return <Loading text={m.loading} />;
  if (paidId)
    return (
      <Card className="mx-auto flex w-full max-w-[520px] flex-col items-center gap-4 p-8 text-center">
        <span aria-hidden="true" className="flex h-16 w-16 items-center justify-center rounded-full bg-ok-bg text-ok">
          <CircleCheck className="h-8 w-8" strokeWidth={1.8} />
        </span>
        <p role="status" className="font-display text-title text-ink">
          {m.paid}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="primary" onClick={() => go("order", paidId)}>
            {u.viewOrder}
          </Button>
          <Button onClick={() => go("browse")}>{u.keepShopping}</Button>
        </div>
      </Card>
    );
  if (!cart.groups.length)
    return (
      <Empty
        icon={ShoppingCart}
        title={u.yourCart}
        action={
          <Button onClick={() => go("browse")} className="mt-1">
            {u.browse}
          </Button>
        }
      >
        {m.cartEmpty}
      </Empty>
    );

  const allItems = cart.groups.flatMap((g) => g.items.map(({ productId, variantId, qty }) => ({ productId, variantId, qty })));
  const changeQty = (item, qty) =>
    setCartItems(allItems.map((i) => (i.productId === item.productId && (i.variantId || null) === (item.variantId || null) ? { ...i, qty } : i)));

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-4 text-left">
      {cart.groups.map((g) => (
        <Card key={g.shop?.id || "na"} className="flex flex-col gap-2 p-4 sm:p-5">
          {g.shop && (
            <button
              type="button"
              onClick={() => go("shop", g.shop.slug)}
              className="-ml-1 inline-flex min-h-[40px] items-center gap-2 self-start rounded-full pl-1 pr-3 font-display text-h3 text-ink outline-none hover:bg-hover"
            >
              <Store aria-hidden="true" className="h-[18px] w-[18px] text-[#0369a1] dark:text-[#7dd3fc]" strokeWidth={1.9} />
              {g.shop.name}
            </button>
          )}
          <ul className="flex flex-col divide-y divide-line">
            {g.items.map((it) => {
              const cap = Math.min(20, it.available ?? 20) || 1;
              return (
                <li key={`${it.productId}:${it.variantId || ""}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                  <ProductImage src={it.product?.images?.[0]} alt="" className="h-16 w-16 flex-none rounded-[16px]" />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => it.product && go("product", it.productId)}
                      className="line-clamp-2 text-left text-sm2 font-medium text-ink hover:underline"
                    >
                      {it.product?.title || "—"}
                    </button>
                    {it.variantName && (
                      <span className="block text-caption text-ink-soft">
                        {m.option}: {it.variantName}
                      </span>
                    )}
                    {it.problem ? (
                      <span className="block text-caption font-medium text-rev">{problemText(m, it)}</span>
                    ) : (
                      <Tokens n={it.unitPrice} className="block text-sm2 text-ink-soft" />
                    )}
                  </div>
                  <div className="ml-auto flex items-center gap-1">
                    {!PROBLEM_NO_QTY.includes(it.problem) && (
                      <QtyStepper size="sm" value={it.qty} max={Math.max(cap, it.qty)} onChange={(n) => changeQty(it, n)} />
                    )}
                    <button
                      type="button"
                      onClick={() => removeFromCart(it.productId, it.variantId)}
                      aria-label={m.remove}
                      title={m.remove}
                      className="flex h-10 w-10 flex-none items-center justify-center rounded-full text-ink-soft outline-none transition-colors hover:bg-rev-bg hover:text-rev"
                    >
                      <Trash2 aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.9} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          {g.shop && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
              <span className="flex items-baseline gap-2 text-sm2 text-ink-soft">
                {m.subtotal}
                <Tokens n={g.subtotal} className="font-display text-h2 text-ink" />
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
