"use client";

/* Lab 4 — แคตตาล็อก: แถบค้นหา+ตัวกรองติดบน · ชิปหมวดหมู่ (ไอคอน lucide) · กริดการ์ดเน้นรูป
   จอเล็ก/กลาง: ตัวกรองรอง (ประเภท/เรียง/ราคา) อยู่ในแผ่น "ตัวกรอง" · จอใหญ่: อยู่ในแถบเลย
   ตัวกรอง + ผลลัพธ์ + ตำแหน่งเลื่อน ถูกจำไว้ (ระดับโมดูล) — เปิดสินค้าแล้วย้อนกลับมาเจอที่เดิม */

import { useEffect, useLayoutEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Package, Search, SearchX, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { market } from "@/lib/marketApi";
import { errorText } from "@/lib/marketText";
import { categoryLabel, useMarket, useMarketText } from "@/context/MarketContext";
import { Chip, Segmented } from "../ui/kit";
import { CompactRating } from "./Reviews";
import {
  Button,
  Empty,
  Input,
  Notice,
  PREVIEW,
  ProductImage,
  ScrollRow,
  Select,
  Sheet,
  Skeleton,
  StickyBar,
  Tokens,
  categoryIcon,
  hero,
  heroName,
  useUiText,
  withViewTransition,
} from "./ui";

const DEFAULT_Q = { q: "", category: "", type: "", min: "", max: "", sort: "new", page: 1 };
// จำสถานะของหน้าเลือกซื้อไว้ข้ามการสลับหน้า (หน้าสินค้า → ย้อนกลับ)
const SAVED = { q: DEFAULT_Q, typed: "", res: null, scrollY: 0, restore: false };
const HINT_KEY = "market_advisor_hint";

// เปิดหน้าสินค้าจากการ์ด: จำข้อมูลย่อไว้โชว์ทันที + ให้รูปการ์ด "บิน" ไปเป็นรูปใหญ่
function openProduct(e, p, onOpen) {
  PREVIEW.set(p.id, p);
  hero.id = null;
  const img = e.currentTarget.querySelector(".market-card-img");
  if (img) img.style.viewTransitionName = heroName(p.id);
  withViewTransition(() => {
    onOpen();
    window.scrollTo({ top: 0, behavior: "instant" });
  });
}

export function ProductCard({ p, onOpen }) {
  const { m } = useMarketText();
  const soldOut = p.stock === 0;
  const TypeIcon = p.type === "service" ? Sparkles : Package;
  return (
    <button
      type="button"
      onClick={(e) => openProduct(e, p, onOpen)}
      className="market-card group flex min-w-0 flex-col gap-2.5 rounded-[22px] text-left outline-none focus-visible:ring-[3px] focus-visible:ring-[#0284c7]/50"
    >
      <span className="relative block overflow-hidden rounded-[20px] bg-hover shadow-e1">
        <ProductImage
          src={p.images?.[0]}
          alt={p.title}
          style={hero.id === p.id ? { viewTransitionName: heroName(p.id) } : undefined}
          className={`market-card-img block aspect-[4/5] w-full ${soldOut ? "opacity-55 grayscale" : ""}`}
        />
        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-raised/90 py-[3px] pl-1.5 pr-2 text-caption font-medium text-ink shadow-e1 backdrop-blur-md">
          <TypeIcon aria-hidden="true" className="h-3.5 w-3.5 text-[#0369a1] dark:text-[#7dd3fc]" strokeWidth={2} />
          {m.type[p.type]}
        </span>
        {soldOut && (
          <span className="absolute inset-x-2 bottom-2 rounded-full bg-[rgba(20,12,40,.78)] py-1 text-center text-caption font-medium text-white backdrop-blur-md">
            {m.outOfStock}
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 px-1">
        <span className="line-clamp-2 text-sm2 font-medium text-ink">{p.title}</span>
        {p.shop && <span className="truncate text-caption text-ink-soft">{p.shop.name}</span>}
        <span className="mt-1 flex items-center justify-between gap-2">
          <span className="flex items-baseline gap-1">
            {p.hasVariants && <span className="text-caption text-ink-soft">{m.from}</span>}
            <Tokens n={p.price} className="text-body font-semibold text-ink" />
          </span>
          {p.ratingCount > 0 ? (
            <CompactRating avg={p.ratingAvg} count={p.ratingCount} />
          ) : p.soldCount > 0 ? (
            <span className="text-caption tabular-nums text-ink-soft">{m.sold(p.soldCount)}</span>
          ) : null}
        </span>
      </span>
    </button>
  );
}

// โครงการ์ดระหว่างโหลด (สัดส่วนเดียวกับการ์ดจริง — หน้าไม่กระโดด)
export function GridSkeleton({ n = 8 }) {
  return (
    <div data-market-skeleton="" aria-hidden="true" className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex flex-col gap-2.5">
          <Skeleton className="aspect-[4/5] w-full !rounded-[20px]" delay={(i % 4) * 0.1} />
          <div className="flex flex-col gap-1.5 px-1">
            <Skeleton className="h-3.5 w-4/5" delay={(i % 4) * 0.1 + 0.05} />
            <Skeleton className="h-3 w-1/2" delay={(i % 4) * 0.1 + 0.1} />
            <Skeleton className="mt-1 h-4 w-14" delay={(i % 4) * 0.1 + 0.15} />
          </div>
        </div>
      ))}
    </div>
  );
}

// แบนเนอร์ผู้ช่วย AI แบบบาง — ซ่อนได้ (จำไว้ในเครื่อง)
function AdvisorHint() {
  const { go } = useMarket();
  const { m } = useMarketText();
  const u = useUiText();
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      setShow(localStorage.getItem(HINT_KEY) !== "0");
    } catch {
      setShow(true);
    }
  }, []);
  if (!show) return null;
  const hide = () => {
    setShow(false);
    try {
      localStorage.setItem(HINT_KEY, "0");
    } catch {}
  };
  return (
    <div className="flex items-center gap-1 rounded-[20px] bg-card-bg p-1.5 shadow-e1 backdrop-blur-xl">
      <button
        type="button"
        onClick={() => go("advisor")}
        className="group flex min-h-[44px] min-w-0 flex-1 items-center gap-3 rounded-[16px] py-1 pl-1 pr-2 text-left outline-none transition-colors hover:bg-hover"
      >
        <span aria-hidden="true" className="market-empty-icon flex h-9 w-9 flex-none items-center justify-center rounded-[12px]">
          <Sparkles className="h-[18px] w-[18px]" strokeWidth={1.9} />
        </span>
        <span className="min-w-0 flex-1 text-sm2">
          <span className="font-medium text-ink sm:hidden">{u.advisorShort}</span>
          <span className="hidden font-medium text-ink sm:inline">{m.bannerTitle} </span>
          <span className="hidden text-ink-soft md:inline">{m.bannerText}</span>
        </span>
        <span className="hidden flex-none items-center gap-1 text-sm2 font-medium text-[#5b3fc4] dark:text-[#c4b5fd] sm:flex">
          {m.bannerCta}
        </span>
        <ChevronRight aria-hidden="true" className="h-4 w-4 flex-none text-ink-soft transition-transform group-hover:translate-x-0.5" strokeWidth={2} />
      </button>
      <button
        type="button"
        onClick={hide}
        aria-label={u.dismiss}
        title={u.dismiss}
        className="flex h-10 w-10 flex-none items-center justify-center rounded-full text-ink-soft outline-none hover:bg-hover hover:text-ink"
      >
        <X aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
      </button>
    </div>
  );
}

function CategoryChips({ chips, value, onPick, className = "", label, wrap = false }) {
  const list = chips.map(([key, text]) => (
    <Chip key={key || "all"} selected={value === key} icon={categoryIcon(key)} onClick={() => onPick(key)}>
      {text}
    </Chip>
  ));
  if (wrap)
    return (
      <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
        {list}
      </div>
    );
  return (
    <ScrollRow className={`-mx-5 -my-2 px-5 py-2 sm:-mx-1 sm:px-1 ${className}`}>
      <div role="group" aria-label={label} className="flex w-max gap-1.5">
        {list}
      </div>
    </ScrollRow>
  );
}

const PriceInputs = ({ q, set, m, compact }) => (
  <div className="flex items-center gap-2">
    <Input
      className={compact ? "w-[104px]" : "flex-1"}
      type="number"
      min="0"
      inputMode="numeric"
      placeholder={m.minPrice}
      value={q.min}
      onChange={(e) => set({ min: e.target.value })}
      aria-label={m.minPrice}
    />
    <span aria-hidden="true" className="text-ink-soft">
      –
    </span>
    <Input
      className={compact ? "w-[104px]" : "flex-1"}
      type="number"
      min="0"
      inputMode="numeric"
      placeholder={m.maxPrice}
      value={q.max}
      onChange={(e) => set({ max: e.target.value })}
      aria-label={m.maxPrice}
    />
  </div>
);

export default function Catalog({ bar }) {
  const { meta, go } = useMarket();
  const { m, lang } = useMarketText();
  const u = useUiText();
  const [q, setQ] = useState(SAVED.q);
  const [typed, setTyped] = useState(SAVED.typed);
  const [res, setRes] = useState(SAVED.res);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [sheet, setSheet] = useState(false);

  // กลับมาจากหน้าสินค้า → เลื่อนไปตำแหน่งเดิมทันที (ก่อนวาดจอ ไม่กระพริบ)
  useLayoutEffect(() => {
    if (SAVED.restore) {
      SAVED.restore = false;
      window.scrollTo({ top: SAVED.scrollY, behavior: "instant" });
    }
  }, []);

  // พิมพ์ค้นหาแล้วรอ 300ms ค่อยยิง ไม่ยิงทุกตัวอักษร
  useEffect(() => {
    SAVED.typed = typed;
    const t = setTimeout(() => setQ((s) => (s.q === typed ? s : { ...s, q: typed, page: 1 })), 300);
    return () => clearTimeout(t);
  }, [typed]);

  useEffect(() => {
    let alive = true;
    SAVED.q = q;
    setErr("");
    setLoading(true);
    market.products({ ...q, limit: 24 }).then((r) => {
      if (!alive) return;
      setLoading(false);
      if (r.ok) {
        setRes(r.data);
        SAVED.res = r.data;
      } else setErr(errorText(lang, r));
    });
    return () => {
      alive = false;
    };
  }, [q, lang]);

  const set = (patch) => setQ((s) => ({ ...s, ...patch, page: patch.page ?? 1 }));
  const filtered = !!(q.q || q.category || q.type || q.min || q.max);
  const secondary = [q.type, q.min, q.max, q.sort !== "new" ? q.sort : ""].filter(Boolean).length;
  const clearAll = () => {
    setTyped("");
    setQ((s) => ({ ...s, q: "", category: "", type: "", min: "", max: "", sort: "new", page: 1 }));
  };
  const chips = [["", m.allChip], ...(meta?.categories || []).map((c) => [c.key, categoryLabel(meta, c.key, lang)])];
  const typeOptions = [
    { id: "", label: u.allTypesShort },
    { id: "product", label: m.type.product },
    { id: "service", label: m.type.service },
  ];
  const open = (p) => {
    SAVED.scrollY = window.scrollY;
    SAVED.restore = true;
    go("product", p.id);
  };
  const turn = (page) => {
    set({ page });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="flex flex-col gap-4">
      <StickyBar>
        {bar}
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 z-[1] h-[18px] w-[18px] -translate-y-1/2 text-ink-soft" strokeWidth={2} />
            <Input
              className="w-full !rounded-full !pl-10 shadow-e1"
              type="search"
              enterKeyHint="search"
              placeholder={m.search}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              aria-label={m.search}
            />
          </div>
          {/* จอใหญ่: ตัวกรองรองอยู่ในแถบเลย */}
          <div className="hidden flex-none items-center gap-2 lg:flex">
            <Segmented size="sm" label={u.typeLabel} value={q.type} onChange={(type) => set({ type })} options={typeOptions} />
            <Select className="w-[190px]" value={q.sort} onChange={(e) => set({ sort: e.target.value })} aria-label={m.sortBy}>
              {Object.entries(m.sort).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            <PriceInputs q={q} set={set} m={m} compact />
          </div>
          <button
            type="button"
            onClick={() => setSheet(true)}
            aria-haspopup="dialog"
            aria-expanded={sheet}
            data-market-filters=""
            className="relative inline-flex min-h-[44px] flex-none items-center gap-1.5 rounded-full bg-raised/90 px-4 text-sm2 font-medium text-ink shadow-e1 outline-none transition-colors hover:bg-hover lg:hidden"
          >
            <SlidersHorizontal aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
            <span className="max-[359px]:sr-only">{u.filters}</span>
            {secondary > 0 && (
              <>
                <span aria-hidden="true" className="min-w-[20px] rounded-full bg-inverse px-1.5 text-center text-caption font-semibold tabular-nums leading-[20px] text-on-inverse">
                  {secondary}
                </span>
                <span className="sr-only">{u.filtersActive(secondary)}</span>
              </>
            )}
          </button>
        </div>
        <CategoryChips chips={chips} value={q.category} onPick={(category) => set({ category })} label={m.category} className="hidden sm:block" />
      </StickyBar>

      {/* มือถือ: ชิปหมวดไม่ติดบน (ประหยัดที่จอ) — ในแผ่นตัวกรองก็มี */}
      <CategoryChips chips={chips} value={q.category} onPick={(category) => set({ category })} label={m.category} className="-mt-2 sm:hidden" />

      <AdvisorHint />

      <Notice type="error">{err}</Notice>

      {!res && loading && <GridSkeleton />}

      {res && (
        <div className="flex flex-col gap-4">
          <p aria-live="polite" className="flex min-h-[20px] items-center gap-2 text-left text-caption text-ink-soft">
            {res.total > 0 && <span className="tabular-nums">{m.results(res.total)}</span>}
            {loading && <span aria-hidden="true" className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-r-transparent" />}
          </p>
          {res.items.length === 0 ? (
            <Empty
              icon={SearchX}
              title={u.noResultsTitle}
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
            <div
              data-market-grid=""
              className={`grid grid-cols-2 gap-x-3 gap-y-6 transition-opacity duration-200 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4 ${loading ? "opacity-60" : ""}`}
            >
              {res.items.map((p) => (
                <ProductCard key={p.id} p={p} onOpen={() => open(p)} />
              ))}
            </div>
          )}
          {res.pages > 1 && (
            <nav aria-label={u.pageNav} className="flex items-center justify-center gap-3 pt-2">
              <Button icon={ChevronLeft} disabled={res.page <= 1} onClick={() => turn(res.page - 1)}>
                {m.prev}
              </Button>
              <span className="text-sm2 tabular-nums text-ink-soft">{m.page(res.page, res.pages)}</span>
              <Button iconRight={ChevronRight} disabled={res.page >= res.pages} onClick={() => turn(res.page + 1)}>
                {m.next}
              </Button>
            </nav>
          )}
        </div>
      )}

      {sheet && (
        <Sheet
          title={u.filtersTitle}
          onClose={() => setSheet(false)}
          footer={
            <>
              <Button variant="ghost" onClick={clearAll} disabled={!filtered && q.sort === "new"}>
                {u.reset}
              </Button>
              <Button variant="primary" block onClick={() => setSheet(false)}>
                {res && res.total > 0 ? `${u.showResults} · ${m.results(res.total)}` : u.showResults}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-5 pt-1">
            <section className="flex flex-col gap-2">
              <h3 className="text-overline uppercase text-ink-soft">{u.typeLabel}</h3>
              <Segmented label={u.typeLabel} value={q.type} onChange={(type) => set({ type })} options={typeOptions} className="self-start" />
            </section>
            <section className="flex flex-col gap-2">
              <h3 className="text-overline uppercase text-ink-soft">{m.sortBy}</h3>
              <div role="group" aria-label={m.sortBy} className="flex flex-wrap gap-1.5">
                {Object.entries(m.sort).map(([k, v]) => (
                  <Chip key={k} selected={q.sort === k} onClick={() => set({ sort: k })}>
                    {v}
                  </Chip>
                ))}
              </div>
            </section>
            <section className="flex flex-col gap-2">
              <h3 className="text-overline uppercase text-ink-soft">{u.price}</h3>
              <PriceInputs q={q} set={set} m={m} />
            </section>
            <section className="flex flex-col gap-2">
              <h3 className="text-overline uppercase text-ink-soft">{m.category}</h3>
              <CategoryChips chips={chips} value={q.category} onPick={(category) => set({ category })} label={m.category} wrap />
            </section>
          </div>
        </Sheet>
      )}
    </div>
  );
}
