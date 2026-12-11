"use client";

/* Lab 4 — แคตตาล็อก: แบนเนอร์ผู้ช่วย AI · ชิปหมวดหมู่ · ค้นหา · กรองประเภท/ราคา · เรียง · แบ่งหน้า */

import { useEffect, useRef, useState } from "react";
import useScrollEdge from "../ui/useScrollEdge";
import { market } from "@/lib/marketApi";
import { errorText } from "@/lib/marketText";
import { categoryLabel, useMarket, useMarketText } from "@/context/MarketContext";
import { Button, Card, Empty, Input, Notice, ProductImage, Select, Stars, Tokens, Skeleton } from "./ui";

export const CATEGORY_ICON = {
  reading: "🔮",
  amulet: "🪬",
  worship: "🪔",
  crystal: "💎",
  tarot_deck: "🃏",
  ritual: "🕯️",
  other: "✦",
};

export function ProductCard({ p, onOpen }) {
  const { m } = useMarketText();
  const soldOut = p.stock === 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex flex-col overflow-hidden rounded-[18px] border border-cream-deep bg-card-bg text-left shadow-chip transition-all duration-200 hover:-translate-y-1 hover:shadow-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-deep"
    >
      <div className="relative overflow-hidden">
        <ProductImage
          src={p.images?.[0]}
          alt={p.title}
          className={`aspect-square w-full transition-transform duration-500 group-hover:scale-[1.04] ${soldOut ? "opacity-50 grayscale" : ""}`}
        />
        <span className="absolute left-2 top-2 rounded-full bg-card-bg px-2 py-[2px] text-[.72rem] text-ink-soft shadow-chip backdrop-blur-sm">
          {p.type === "service" ? "🔮 " : "📦 "}
          {m.type[p.type]}
        </span>
        {soldOut && (
          <span className="absolute inset-x-0 bottom-0 bg-[rgba(43,36,32,.72)] py-1 text-center text-[.8rem] text-white">{m.outOfStock}</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <span className="line-clamp-2 text-[.95rem] leading-snug text-ink group-hover:text-accent-deep">{p.title}</span>
        {p.shop && <span className="truncate text-[.78rem] text-ink-soft">{p.shop.name}</span>}
        <div className="mt-auto flex items-end justify-between gap-2 pt-1">
          <span className="flex items-baseline gap-1">
            {p.hasVariants && <span className="text-[.72rem] text-ink-soft">{m.from}</span>}
            <Tokens n={p.price} className="font-display text-[1.08rem] text-ink" />
          </span>
          {p.ratingCount > 0 ? (
            <Stars value={p.ratingAvg} size="text-[.75rem]" />
          ) : p.soldCount > 0 ? (
            <span className="text-[.72rem] text-ink-soft">{m.sold(p.soldCount)}</span>
          ) : null}
        </div>
      </div>
    </button>
  );
}

function AdvisorBanner() {
  const { go } = useMarket();
  const { m } = useMarketText();
  return (
    <section className="relative flex flex-col items-start gap-3 overflow-hidden rounded-[22px] border border-gold/50 bg-surface p-5 text-left shadow-card sm:flex-row sm:items-center sm:justify-between">
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-10 -left-4 select-none text-[8rem] leading-none text-gold/10">
        ✦
      </span>
      <div className="relative">
        <p className="font-display text-[1.15rem] text-ink">{m.bannerTitle}</p>
        <p className="mt-0.5 max-w-[520px] text-[.92rem] text-ink-soft">{m.bannerText}</p>
      </div>
      <Button variant="primary" onClick={() => go("advisor")} className="relative flex-none px-5 py-2.5">
        {m.bannerCta}
      </Button>
    </section>
  );
}

export default function Catalog() {
  const { meta, go } = useMarket();
  const { m, lang } = useMarketText();
  const [q, setQ] = useState({ q: "", category: "", type: "", min: "", max: "", sort: "new", page: 1 });
  const [typed, setTyped] = useState("");
  const [res, setRes] = useState(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  // พิมพ์ค้นหาแล้วรอ 300ms ค่อยยิง ไม่ยิงทุกตัวอักษร
  useEffect(() => {
    const t = setTimeout(() => setQ((s) => (s.q === typed ? s : { ...s, q: typed, page: 1 })), 300);
    return () => clearTimeout(t);
  }, [typed]);

  useEffect(() => {
    let alive = true;
    setErr("");
    setLoading(true);
    market.products({ ...q, limit: 24 }).then((r) => {
      if (!alive) return;
      setLoading(false);
      if (r.ok) setRes(r.data);
      else setErr(errorText(lang, r));
    });
    return () => {
      alive = false;
    };
  }, [q, lang]);

  const set = (patch) => setQ((s) => ({ ...s, ...patch, page: patch.page ?? 1 }));
  const chipsRef = useRef(null);
  useScrollEdge(chipsRef);
  const filtered = !!(q.q || q.category || q.type || q.min || q.max);
  const clearAll = () => {
    setTyped("");
    setQ((s) => ({ ...s, q: "", category: "", type: "", min: "", max: "", page: 1 }));
  };
  const chips = [["", m.allChip, "✦"], ...(meta?.categories || []).map((c) => [c.key, categoryLabel(meta, c.key, lang), CATEGORY_ICON[c.key]])];

  return (
    <div className="flex flex-col gap-4">
      <AdvisorBanner />

      {/* เว้นขอบบน-ล่างให้เงาของชิปไม่ถูกตัดเป็นสี่เหลี่ยม (overflow-x-auto ตัดทั้งสองแกน) */}
      <div ref={chipsRef} className="scroll-fade-x -mx-4 -my-3 flex gap-1.5 overflow-x-auto px-4 py-3" role="group" aria-label={m.category}>
        {chips.map(([key, label, icon]) => (
          <button
            key={key || "all"}
            type="button"
            aria-pressed={q.category === key}
            onClick={() => set({ category: key })}
            className={`flex-none whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[.88rem] transition-all ${
              q.category === key
                ? "border-accent-fill bg-accent-fill text-white shadow-accent"
                : "border-cream-deep bg-card-bg text-ink-soft hover:border-gold hover:text-ink"
            }`}
          >
            <span className="mr-1" aria-hidden="true">
              {icon}
            </span>
            {label}
          </button>
        ))}
      </div>

      <Card className="relative z-[3] grid grid-cols-2 gap-2 p-3 sm:grid-cols-12">
        <div className="relative col-span-2 sm:col-span-12">
          <svg aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 z-[1] h-[17px] w-[17px] -translate-y-1/2 text-ink-soft" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="11" cy="11" r="6.5" />
            <path d="m20 20-4.2-4.2" />
          </svg>
          <Input className="w-full !pl-10" type="search" placeholder={m.search} value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={m.search} />
        </div>
        <Select className="col-span-2 sm:col-span-4" value={q.type} onChange={(e) => set({ type: e.target.value })} aria-label={m.allTypes}>
          <option value="">{m.allTypes}</option>
          <option value="product">{m.type.product}</option>
          <option value="service">{m.type.service}</option>
        </Select>
        <Select className="col-span-2 sm:col-span-4" value={q.sort} onChange={(e) => set({ sort: e.target.value })} aria-label={m.sortBy}>
          {Object.entries(m.sort).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Input className="sm:col-span-2" type="number" min="0" inputMode="numeric" placeholder={m.minPrice} value={q.min} onChange={(e) => set({ min: e.target.value })} aria-label={m.minPrice} />
        <Input className="sm:col-span-2" type="number" min="0" inputMode="numeric" placeholder={m.maxPrice} value={q.max} onChange={(e) => set({ max: e.target.value })} aria-label={m.maxPrice} />
      </Card>

      <Notice type="error">{err}</Notice>

      {!res && loading && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="overflow-hidden rounded-[18px] border border-cream-deep bg-card-bg">
              <Skeleton className="aspect-square w-full !rounded-none" delay={(i % 4) * 0.1} />
              <div className="flex flex-col gap-2 p-3">
                <Skeleton className="h-4 w-4/5" delay={(i % 4) * 0.1 + 0.05} />
                <Skeleton className="h-3 w-1/2" delay={(i % 4) * 0.1 + 0.1} />
                <div className="mt-1 flex items-center justify-between">
                  <Skeleton className="h-4 w-14" delay={(i % 4) * 0.1 + 0.15} />
                  <Skeleton className="h-3 w-10" delay={(i % 4) * 0.1 + 0.2} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {res && (
        <div className={`flex flex-col gap-3 transition-opacity ${loading ? "opacity-60" : ""}`}>
          {res.total > 0 && <p className="text-left text-[.85rem] text-ink-soft">{m.results(res.total)}</p>}
          {res.items.length === 0 ? (
            <Empty
              icon="🔮"
              action={
                filtered && (
                  <Button onClick={clearAll} className="mt-1">
                    {m.clearFilters}
                  </Button>
                )
              }
            >
              {m.noResults}
            </Empty>
          ) : (
            <div data-reveal="" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {res.items.map((p) => (
                <ProductCard key={p.id} p={p} onOpen={() => go("product", p.id)} />
              ))}
            </div>
          )}
          {res.pages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <Button disabled={res.page <= 1} onClick={() => set({ page: res.page - 1 })}>
                {m.prev}
              </Button>
              <span className="text-[.88rem] text-ink-soft">{m.page(res.page, res.pages)}</span>
              <Button disabled={res.page >= res.pages} onClick={() => set({ page: res.page + 1 })}>
                {m.next}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
