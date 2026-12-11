"use client";

/* Lab 4 + 5 + 9 — หน้าสินค้า: แกลเลอรีปัดได้ · แผงซื้อ (ติดข้างบนจอใหญ่ / แถบล่างบนมือถือ) · รีวิว · รายงาน
   และหน้าร้าน (ShopView) · รูปการ์ด "บิน" มาเป็นรูปใหญ่ด้วย View Transitions (ดู ui.jsx) */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Flag, ShieldCheck, ShoppingCart, Store } from "lucide-react";
import { market } from "@/lib/marketApi";
import { errorText } from "@/lib/marketText";
import { categoryLabel, useMarket, useMarketText } from "@/context/MarketContext";
import { GridSkeleton, ProductCard } from "./Catalog";
import {
  Button,
  Card,
  Empty,
  Loading,
  Notice,
  PREVIEW,
  ProductImage,
  QtyStepper,
  Select,
  Skeleton,
  Stars,
  Textarea,
  Tokens,
  categoryIcon,
  fmtDate,
  heroName,
  useMedia,
  useUiText,
} from "./ui";
import { track } from "@/lib/analytics";

function Reviews({ reviews }) {
  const { m, lang } = useMarketText();
  if (!reviews?.length) return <p className="text-left text-sm2 text-ink-soft">{m.noReviews}</p>;
  return (
    <ul className="flex flex-col gap-2.5 text-left">
      {reviews.map((r) => (
        <li key={r.id} className="rounded-[20px] bg-card-bg p-4 shadow-e1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Stars value={r.rating} />
            <span className="text-caption text-ink-soft">
              {r.buyer} · {fmtDate(r.createdAt, lang)}
            </span>
          </div>
          {r.comment && <p className="mt-1.5 whitespace-pre-line text-sm2 text-ink">{r.comment}</p>}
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
    <Card className="flex flex-col gap-3 p-5 text-left">
      <h3 className="flex items-center gap-2 font-display text-h3 text-ink">
        <Flag aria-hidden="true" className="h-4 w-4 text-rev" strokeWidth={2} />
        {m.reportTitle}
      </h3>
      <Select value={reason} onChange={(e) => setReason(e.target.value)} aria-label={m.reportTitle}>
        <option value="">—</option>
        {(meta?.reportReasons || []).map((k) => (
          <option key={k} value={k}>
            {m.reportReasons[k] || k}
          </option>
        ))}
      </Select>
      <Textarea placeholder={m.detail} aria-label={m.detail} maxLength={1000} value={detail} onChange={(e) => setDetail(e.target.value)} />
      <Notice type={msg?.type}>{msg?.text}</Notice>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          {m.cancel}
        </Button>
        <Button variant="danger" disabled={!reason || busy} onClick={send}>
          {m.send}
        </Button>
      </div>
    </Card>
  );
}

// แกลเลอรี: ปัดซ้าย-ขวา (scroll-snap) · จุดบอกตำแหน่ง · รูปย่อ (กดเลือกได้)
function Gallery({ id, images, title }) {
  const u = useUiText();
  const track = useRef(null);
  const [idx, setIdx] = useState(0);
  const list = images?.length ? images : [null];
  const n = list.length;

  const onScroll = () => {
    const el = track.current;
    if (el) setIdx(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };
  const show = (i) => {
    const el = track.current;
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: i * el.clientWidth, behavior: reduce ? "auto" : "smooth" });
    setIdx(i);
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="relative overflow-hidden rounded-[24px] bg-hover shadow-e2">
        <div ref={track} onScroll={onScroll} className="market-gallery flex overflow-x-auto" role="group" aria-label={u.gallery}>
          {list.map((src, i) => (
            <ProductImage
              key={src || i}
              src={src}
              alt={i === 0 ? title : `${title} — ${u.photo(i + 1, n)}`}
              eager={i === 0}
              style={i === idx ? { viewTransitionName: heroName(id) } : undefined}
              className="aspect-[4/3] w-full flex-none sm:aspect-square"
            />
          ))}
        </div>
        {n > 1 && (
          <>
            <span aria-hidden="true" className="absolute right-3 top-3 rounded-full bg-[rgba(20,12,40,.6)] px-2.5 py-0.5 text-caption font-medium tabular-nums text-white backdrop-blur-md">
              {idx + 1}/{n}
            </span>
            <span aria-hidden="true" className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5 sm:hidden">
              {list.map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full bg-white shadow-e1 transition-all duration-300 ${i === idx ? "w-5" : "w-1.5 opacity-60"}`} />
              ))}
            </span>
          </>
        )}
      </div>
      {n > 1 && (
        <div className="hidden gap-2 overflow-x-auto p-0.5 sm:flex">
          {list.map((src, i) => (
            <button
              key={src || i}
              type="button"
              onClick={() => show(i)}
              aria-label={u.photo(i + 1, n)}
              aria-pressed={i === idx}
              className={`flex-none overflow-hidden rounded-[14px] outline-none ring-offset-2 ring-offset-transparent transition-[box-shadow,opacity] ${
                i === idx ? "ring-2 ring-[#0284c7]" : "opacity-70 hover:opacity-100"
              }`}
            >
              <ProductImage src={src} alt="" className="h-16 w-16" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ProductView({ id }) {
  const { meta, go, addToCart } = useMarket();
  const { m, lang } = useMarketText();
  const u = useUiText();
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [qty, setQty] = useState(1);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [variantId, setVariantId] = useState(null);
  const phone = useMedia("(max-width: 767px)");

  useEffect(() => {
    let alive = true; // เปิดสินค้าชิ้นใหม่ก่อนชิ้นเก่าโหลดเสร็จ → ทิ้งผลของชิ้นเก่า
    setData(null);
    setErr("");
    setVariantId(null);
    setQty(1);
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
  // ระหว่างโหลด: ใช้ข้อมูลย่อจากการ์ดที่กดมา (รูป/ชื่อ/ราคา) — รูปจึง "บิน" มาต่อได้ทันที
  const preview = PREVIEW.get(id);
  if (!data && !preview) return <Loading text={m.loading} />;

  const p = data?.product || preview;
  const { shop, reviews, isOwner } = data || {};
  // สินค้ามีตัวเลือก: ราคา/สต็อกตามตัวเลือกที่เลือก (ยังไม่เลือก = ราคาเริ่มต้น + สต็อกรวม)
  const variants = p.variants || [];
  const chosen = variants.find((v) => v.id === variantId) || null;
  const stock = chosen ? chosen.stock : p.stock;
  const soldOut = stock === 0;
  const needChoice = p.hasVariants && !chosen;
  const maxQty = Math.max(1, Math.min(meta?.limits?.qtyPerItem?.[1] || 99, stock ?? 99, 20));
  const price = chosen ? chosen.price : p.price;
  const CatIcon = categoryIcon(p.category);

  async function add() {
    setMsg(null);
    setBusy(true);
    const r = await addToCart(p.id, qty, chosen?.id || null);
    setBusy(false);
    if (r.ok) navigator.vibrate?.(10);
    setMsg(r.ok ? { type: "ok", text: m.added } : { type: "error", text: errorText(lang, r) });
  }

  const buyBar = (
                <div
                  data-market-buybar=""
                  className="fixed inset-x-0 bottom-[calc(63px+env(safe-area-inset-bottom))] z-[29] flex items-center text-left gap-2.5 border-t border-line bg-nav px-4 py-2.5 backdrop-blur-xl md:static md:z-auto md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none"
                >
                  <div className="min-w-0 flex-1 md:hidden">
                    {needChoice && <span className="block text-caption text-ink-soft">{m.from}</span>}
                    <Tokens n={price} className="block text-h3 font-semibold text-ink" />
                  </div>
                  {!(phone && (soldOut || needChoice)) && <QtyStepper value={qty} max={maxQty} onChange={setQty} disabled={soldOut || needChoice} size="sm" />}
                  <Button
                    variant="primary"
                    icon={ShoppingCart}
                    loading={busy}
                    disabled={soldOut || needChoice || busy}
                    onClick={add}
                    className="flex-none md:flex-1"
                  >
                    {soldOut ? m.outOfStock : needChoice ? m.chooseOption : m.addToCart}
                  </Button>
                </div>
  );

  const priceBlock = (
    <div className="flex items-baseline gap-2">
      {needChoice && <span className="text-sm2 text-ink-soft">{m.from}</span>}
      <Tokens n={price} className="font-display text-[2rem] font-semibold leading-none text-ink" />
    </div>
  );

  return (
    <div className={`flex flex-col gap-8 text-left ${data && !isOwner ? "pb-24 md:pb-0" : ""}`}>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1.08fr)_minmax(0,.92fr)] md:grid-rows-[auto_1fr] md:gap-x-8 lg:gap-x-12">
        <div className="md:col-start-1 md:row-start-1">
          <Gallery id={p.id} images={p.images} title={p.title} />
        </div>

        {/* แผงซื้อ — จอกลางขึ้นไปติดข้างบนขณะเลื่อนดูรายละเอียด */}
        <div className="flex flex-col gap-4 md:sticky md:top-[84px] md:col-start-2 md:row-span-2 md:row-start-1 md:self-start">
          <p className="flex items-center gap-1.5 text-overline uppercase text-ink-soft">
            <CatIcon aria-hidden="true" className="h-3.5 w-3.5 text-[#0369a1] dark:text-[#7dd3fc]" strokeWidth={2} />
            {categoryLabel(meta, p.category, lang)} · {m.type[p.type]}
          </p>
          <h2 className="font-display text-title text-ink">{p.title}</h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm2 text-ink-soft">
            {p.ratingCount > 0 && <Stars value={p.ratingAvg} count={p.ratingCount} />}
            {p.soldCount > 0 && <span className="tabular-nums">{m.sold(p.soldCount)}</span>}
            {data && <span className={soldOut ? "font-medium text-rev" : "tabular-nums"}>{soldOut ? m.outOfStock : stock === null ? m.unlimited : m.inStock(stock)}</span>}
          </div>
          {priceBlock}

          {!data ? (
            <div aria-hidden="true" className="flex flex-col gap-3 pt-1">
              <Skeleton className="h-11 w-full !rounded-full" />
              <Skeleton className="h-16 w-full !rounded-[20px]" delay={0.1} />
            </div>
          ) : (
            <>
              {variants.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="text-caption font-medium text-ink-soft">{m.chooseOption}</span>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={m.chooseOption}>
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
                          className={`inline-flex min-h-[44px] items-center gap-2 rounded-[14px] px-3.5 text-sm2 font-medium outline-none transition-[background-color,color,box-shadow] duration-200 disabled:cursor-not-allowed disabled:line-through disabled:opacity-50 ${
                            on ? "bg-inverse text-on-inverse shadow-e2" : "bg-raised/80 text-ink shadow-e1 hover:bg-hover"
                          }`}
                        >
                          {v.name}
                          <Tokens n={v.price} className={`text-caption ${on ? "opacity-80" : "text-ink-soft"}`} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {isOwner ? (
                <Notice>{m.ownProduct}</Notice>
              ) : (
                // มือถือ: แถบล่างลอยเหนือแถบเมนู (วาดที่ body ให้ fixed อิงจอจริง) · จอกลางขึ้นไป: อยู่ในแผงนี้
                phone ? createPortal(buyBar, document.body) : buyBar
              )}
              {msg && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <Notice type={msg.type}>{msg.text}</Notice>
                  </div>
                  {msg.type === "ok" && (
                    <Button size="sm" variant="soft" iconRight={ArrowRight} onClick={() => go("cart")}>
                      {m.nav.cart}
                    </Button>
                  )}
                </div>
              )}
              <p className="flex items-start gap-2 text-caption text-ink-soft">
                <ShieldCheck aria-hidden="true" className="mt-px h-4 w-4 flex-none text-ok" strokeWidth={2} />
                {u.secure}
              </p>

              <Card className="flex items-center gap-3 p-3.5">
                <span aria-hidden="true" className="market-empty-icon flex h-11 w-11 flex-none items-center justify-center rounded-[14px]">
                  <Store className="h-5 w-5" strokeWidth={1.9} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-caption text-ink-soft">{u.soldBy}</p>
                  <p className="truncate font-medium text-ink">{shop.name}</p>
                  {shop.ratingCount > 0 && <Stars value={shop.ratingAvg} count={shop.ratingCount} size="text-caption" />}
                </div>
                <Button size="sm" onClick={() => go("shop", shop.slug)}>
                  {m.visitShop}
                </Button>
              </Card>
            </>
          )}
        </div>

        {data && (
          <div className="flex min-w-0 flex-col gap-8 md:col-start-1 md:row-start-2">
            {p.description && (
              <section className="flex flex-col gap-2">
                <h3 className="font-display text-h2 text-ink">{u.description}</h3>
                <p className="max-w-[65ch] whitespace-pre-line text-body text-ink">{p.description}</p>
              </section>
            )}
            <section className="flex flex-col gap-3">
              <h3 className="flex items-baseline gap-2 font-display text-h2 text-ink">
                {m.reviews}
                {reviews?.length > 0 && <span className="text-sm2 font-normal tabular-nums text-ink-soft">({reviews.length})</span>}
              </h3>
              <Reviews reviews={reviews} />
            </section>
            {!isOwner &&
              (reporting ? (
                <ReportForm productId={p.id} onDone={() => setReporting(false)} />
              ) : (
                <Button variant="ghost" size="sm" icon={Flag} onClick={() => setReporting(true)} className="-ml-2 self-start">
                  {m.report}
                </Button>
              ))}
          </div>
        )}
      </div>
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
  if (!data)
    return (
      <div className="flex flex-col gap-6" role="status" aria-label={m.loading}>
        <Skeleton className="h-28 w-full !rounded-[24px]" />
        <GridSkeleton n={4} />
      </div>
    );
  const { shop, products, reviews } = data;
  const CatIcon = categoryIcon(shop.category);

  return (
    <div className="flex flex-col gap-8 text-left">
      <Card className="flex items-start gap-4 p-5 sm:p-6">
        <span aria-hidden="true" className="market-empty-icon flex h-14 w-14 flex-none items-center justify-center rounded-[18px]">
          <Store className="h-6 w-6" strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-overline uppercase text-ink-soft">
            <CatIcon aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
            {categoryLabel(meta, shop.category, lang)}
          </p>
          <h2 className="font-display text-title text-ink">{shop.name}</h2>
          {shop.ratingCount > 0 && <Stars value={shop.ratingAvg} count={shop.ratingCount} />}
          {shop.description && <p className="mt-2 max-w-[65ch] whitespace-pre-line text-sm2 text-ink">{shop.description}</p>}
        </div>
      </Card>
      <section className="flex flex-col gap-3">
        <h3 className="font-display text-h2 text-ink">{m.shopProducts}</h3>
        {products.length ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4">
            {products.map((p) => (
              <ProductCard key={p.id} p={p} onOpen={() => go("product", p.id)} />
            ))}
          </div>
        ) : (
          <Empty>{m.noProducts}</Empty>
        )}
      </section>
      <section className="flex flex-col gap-3">
        <h3 className="font-display text-h2 text-ink">{m.reviews}</h3>
        <Reviews reviews={reviews} />
      </section>
    </div>
  );
}
