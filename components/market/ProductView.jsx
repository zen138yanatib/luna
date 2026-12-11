"use client";

/* Lab 4 + 5 + 9 — หน้าสินค้า: รูป · รายละเอียด · ใส่ตะกร้า · รีวิว · รายงาน
   และหน้าร้าน (ShopView) */

import { useEffect, useState } from "react";
import { market } from "@/lib/marketApi";
import { errorText } from "@/lib/marketText";
import { categoryLabel, useMarket, useMarketText } from "@/context/MarketContext";
import { ProductCard } from "./Catalog";
import { Button, Card, Empty, Field, Loading, Notice, ProductImage, Select, Stars, Textarea, Tokens, fmtDate } from "./ui";
import { track } from "@/lib/analytics";

function Reviews({ reviews }) {
  const { m, lang } = useMarketText();
  if (!reviews?.length) return <p className="text-left text-[.9rem] italic text-ink-soft">{m.noReviews}</p>;
  return (
    <ul className="flex flex-col divide-y divide-cream-deep text-left">
      {reviews.map((r) => (
        <li key={r.id} className="py-3">
          <div className="flex items-center justify-between gap-2">
            <Stars value={r.rating} />
            <span className="text-[.78rem] text-ink-soft">
              {r.buyer} · {fmtDate(r.createdAt, lang)}
            </span>
          </div>
          {r.comment && <p className="mt-1 whitespace-pre-line text-[.92rem] text-ink">{r.comment}</p>}
        </li>
      ))}
    </ul>
  );
}

function ReportForm({ productId, onDone }) {
  const { meta } = useMarket();
  const { m, lang } = useMarketText();
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState("");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    const r = await market.report(productId, { reason, detail });
    setBusy(false);
    if (r.ok) {
      setMsg({ type: "ok", text: m.reportSent });
      setTimeout(onDone, 1200);
    } else setMsg({ type: "error", text: errorText(lang, r) });
  }

  return (
    <Card className="flex flex-col gap-2 p-4 text-left">
      <h4 className="font-display text-[1rem] text-ink">{m.reportTitle}</h4>
      <Select value={reason} onChange={(e) => setReason(e.target.value)}>
        <option value="">—</option>
        {(meta?.reportReasons || []).map((k) => (
          <option key={k} value={k}>
            {m.reportReasons[k] || k}
          </option>
        ))}
      </Select>
      <Textarea placeholder={m.detail} maxLength={1000} value={detail} onChange={(e) => setDetail(e.target.value)} />
      <Notice type={msg?.type}>{msg?.text}</Notice>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          {m.cancel}
        </Button>
        <Button variant="primary" disabled={!reason || busy} onClick={send}>
          {m.send}
        </Button>
      </div>
    </Card>
  );
}

export default function ProductView({ id }) {
  const { meta, go, addToCart } = useMarket();
  const { m, lang } = useMarketText();
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [img, setImg] = useState(0);
  const [qty, setQty] = useState(1);
  const [msg, setMsg] = useState(null);
  const [reporting, setReporting] = useState(false);
  const [variantId, setVariantId] = useState(null);

  useEffect(() => {
    let alive = true; // เปิดสินค้าชิ้นใหม่ก่อนชิ้นเก่าโหลดเสร็จ → ทิ้งผลของชิ้นเก่า
    setData(null);
    setErr("");
    setImg(0);
    setVariantId(null);
    setMsg(null);
    market.product(id).then((r) => {
      if (!alive) return;
      if (r.ok) {
        setData(r.data);
        track("market_product_view");
      } else setErr(errorText(lang, r));
    });
    return () => {
      alive = false;
    };
  }, [id, lang]);

  if (err) return <Notice type="error">{err}</Notice>;
  if (!data) return <Loading text={m.loading} />;

  const { product: p, shop, reviews, isOwner } = data;
  // สินค้ามีตัวเลือก: ราคา/สต็อกตามตัวเลือกที่เลือก (ยังไม่เลือก = ราคาเริ่มต้น + สต็อกรวม)
  const variants = p.variants || [];
  const chosen = variants.find((v) => v.id === variantId) || null;
  const stock = chosen ? chosen.stock : p.stock;
  const soldOut = stock === 0;
  const needChoice = p.hasVariants && !chosen;
  const maxQty = Math.min(meta?.limits?.qtyPerItem?.[1] || 99, stock ?? 99);

  async function add() {
    setMsg(null);
    const r = await addToCart(p.id, qty, chosen?.id || null);
    setMsg(r.ok ? { type: "ok", text: m.added } : { type: "error", text: errorText(lang, r) });
  }

  return (
    <div className="flex flex-col gap-5 text-left">
      <div className="grid gap-5 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <ProductImage src={p.images[img]} alt={p.title} className="aspect-square w-full rounded-[18px] border border-cream-deep" />
          {p.images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto">
              {p.images.map((src, i) => (
                <button key={src} type="button" onClick={() => setImg(i)} className={`flex-none overflow-hidden rounded-[10px] border-2 ${i === img ? "border-accent-deep" : "border-transparent"}`}>
                  <ProductImage src={src} alt="" className="h-16 w-16" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <span className="text-[.8rem] uppercase tracking-[.08em] text-ink-soft">
            {categoryLabel(meta, p.category, lang)} · {m.type[p.type]}
          </span>
          <h2 className="font-display text-[1.6rem] leading-tight text-ink">{p.title}</h2>
          <div className="flex flex-wrap items-center gap-3 text-[.88rem] text-ink-soft">
            {p.ratingCount > 0 && <Stars value={p.ratingAvg} count={p.ratingCount} />}
            {p.soldCount > 0 && <span>{m.sold(p.soldCount)}</span>}
            <span>{soldOut ? m.outOfStock : stock === null ? m.unlimited : m.inStock(stock)}</span>
          </div>
          <div className="flex items-baseline gap-2">
            {needChoice && <span className="text-[.9rem] text-ink-soft">{m.from}</span>}
            <Tokens n={chosen ? chosen.price : p.price} className="font-display text-[2rem] text-ink" />
          </div>

          {variants.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[.85rem] text-ink-soft">{m.chooseOption}</span>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={m.chooseOption}>
                {variants.map((v) => {
                  const out = v.stock === 0;
                  const on = v.id === variantId;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      disabled={out}
                      onClick={() => {
                        setVariantId(v.id);
                        setQty(1);
                      }}
                      className={`rounded-[12px] border px-3 py-1.5 text-[.9rem] transition-all disabled:cursor-not-allowed disabled:line-through disabled:opacity-50 ${
                        on ? "border-accent-deep bg-accent/20 text-ink shadow-accent" : "border-cream-deep bg-card-bg text-ink hover:border-gold"
                      }`}
                    >
                      {v.name}
                      <span className="ml-1.5 text-[.78rem] text-ink-soft">✦{v.price.toLocaleString("en-US")}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {isOwner ? (
            <Notice>{m.ownProduct}</Notice>
          ) : (
            <div className="flex flex-wrap items-end gap-2">
              <Field label={m.qty} className="w-24">
                <Select value={qty} onChange={(e) => setQty(Number(e.target.value))} disabled={soldOut || needChoice}>
                  {Array.from({ length: Math.max(1, Math.min(maxQty, 20)) }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </Select>
              </Field>
              <Button variant="primary" disabled={soldOut || needChoice} onClick={add} className="px-6 py-2.5">
                {soldOut ? m.outOfStock : needChoice ? m.chooseOption : m.addToCart}
              </Button>
              {msg?.type === "ok" && (
                <Button variant="ghost" onClick={() => go("cart")}>
                  {m.nav.cart} →
                </Button>
              )}
            </div>
          )}
          <Notice type={msg?.type}>{msg?.text}</Notice>

          {p.description && <p className="whitespace-pre-line text-[.95rem] leading-relaxed text-ink">{p.description}</p>}

          <Card className="flex items-center justify-between gap-3 p-3">
            <div className="min-w-0">
              <p className="truncate font-display text-ink">{shop.name}</p>
              {shop.ratingCount > 0 && <Stars value={shop.ratingAvg} count={shop.ratingCount} size="text-[.8rem]" />}
            </div>
            <Button onClick={() => go("shop", shop.slug)}>{m.visitShop}</Button>
          </Card>
        </div>
      </div>

      <section className="flex flex-col gap-2">
        <h3 className="font-display text-[1.15rem] text-ink">{m.reviews}</h3>
        <Reviews reviews={reviews} />
      </section>

      {!isOwner &&
        (reporting ? (
          <ReportForm productId={p.id} onDone={() => setReporting(false)} />
        ) : (
          <button type="button" onClick={() => setReporting(true)} className="self-start text-[.82rem] text-ink-soft underline-offset-2 hover:underline">
            ⚑ {m.report}
          </button>
        ))}
    </div>
  );
}

export function ShopView({ slug }) {
  const { meta, go } = useMarket();
  const { m, lang } = useMarketText();
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let alive = true;
    setData(null);
    setErr("");
    market.shop(slug).then((r) => {
      if (!alive) return;
      if (r.ok) setData(r.data);
      else setErr(errorText(lang, r));
    });
    return () => {
      alive = false;
    };
  }, [slug, lang]);

  if (err) return <Notice type="error">{err}</Notice>;
  if (!data) return <Loading text={m.loading} />;
  const { shop, products, reviews } = data;

  return (
    <div className="flex flex-col gap-5 text-left">
      <Card className="flex flex-col gap-1 bg-surface p-5">
        <span className="text-[.8rem] uppercase tracking-[.08em] text-ink-soft">{categoryLabel(meta, shop.category, lang)}</span>
        <h2 className="font-display text-[1.6rem] text-ink">{shop.name}</h2>
        {shop.ratingCount > 0 && <Stars value={shop.ratingAvg} count={shop.ratingCount} />}
        {shop.description && <p className="mt-2 whitespace-pre-line text-[.95rem] text-ink">{shop.description}</p>}
      </Card>
      <section className="flex flex-col gap-3">
        <h3 className="font-display text-[1.15rem] text-ink">{m.shopProducts}</h3>
        {products.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {products.map((p) => (
              <ProductCard key={p.id} p={p} onOpen={() => go("product", p.id)} />
            ))}
          </div>
        ) : (
          <Empty>{m.noProducts}</Empty>
        )}
      </section>
      <section className="flex flex-col gap-2">
        <h3 className="font-display text-[1.15rem] text-ink">{m.reviews}</h3>
        <Reviews reviews={reviews} />
      </section>
    </div>
  );
}
