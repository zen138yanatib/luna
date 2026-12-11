"use client";

/* ✨ ผู้ช่วยเลือกของมงคล — ผู้ใช้เล่าเรื่องที่อยากเสริม (หรือส่งคำทำนายมาจากหน้าดูดวง)
   แล้ว AI เลือกสินค้าที่ขายอยู่จริงในตลาดพร้อมเหตุผล
   backend ตรวจผลซ้ำว่าเป็นสินค้าที่มีจริงและเปิดขายอยู่ (src/market/ai.js) */

import { useCallback, useEffect, useRef, useState } from "react";
import { market } from "@/lib/marketApi";
import { errorText } from "@/lib/marketText";
import { useAiModel } from "@/context/ConfigContext";
import { useMarket, useMarketText } from "@/context/MarketContext";
import { useWallet } from "@/context/WalletContext";
import { BILLING_TEXT } from "@/lib/billing";
import { Button, Notice, ProductImage, Textarea, Tokens } from "./ui";

function SkeletonCard() {
  return (
    <div className="flex animate-pulse gap-3 rounded-[18px] border border-cream-deep bg-card-bg p-3">
      <div className="h-24 w-24 flex-none rounded-[12px] bg-cream-deep" />
      <div className="flex flex-1 flex-col gap-2 py-1">
        <div className="h-4 w-3/4 rounded bg-cream-deep" />
        <div className="h-3 w-1/3 rounded bg-cream-deep" />
        <div className="mt-auto h-3 w-full rounded bg-cream-deep" />
        <div className="h-3 w-5/6 rounded bg-cream-deep" />
      </div>
    </div>
  );
}

function PickCard({ pick, index }) {
  const { go, addToCart } = useMarket();
  const { m, lang } = useMarketText();
  const [added, setAdded] = useState(null);
  const p = pick.product;

  async function add() {
    const r = await addToCart(p.id, 1);
    setAdded(r.ok ? "ok" : errorText(lang, r));
  }

  return (
    <article
      className="flex animate-pop-in flex-col gap-3 rounded-[18px] border border-cream-deep bg-card-bg p-3 text-left shadow-chip sm:flex-row"
      style={{ animationDelay: `${index * 90}ms` }}
    >
      <button type="button" onClick={() => go("product", p.id)} className="flex-none overflow-hidden rounded-[12px]">
        <ProductImage src={p.images?.[0]} alt={p.title} className="h-40 w-full sm:h-28 sm:w-28" />
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <button type="button" onClick={() => go("product", p.id)} className="text-left font-display text-[1.02rem] leading-snug text-ink hover:text-accent-deep">
          {p.title}
        </button>
        <span className="text-[.8rem] text-ink-soft">
          {p.shop?.name} · {m.type[p.type]}
        </span>
        {pick.reason && (
          <p className="relative mt-1 rounded-[12px] bg-surface-soft px-3 py-2 text-[.88rem] leading-relaxed text-ink">
            <span className="mr-1 text-gold" aria-hidden="true">
              ✦
            </span>
            {pick.reason}
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
          <Tokens n={p.price} className="font-display text-[1.1rem] text-ink" />
          <div className="flex gap-1.5">
            <Button onClick={() => go("product", p.id)} className="px-3 py-1.5 text-[.85rem]">
              {m.viewItem}
            </Button>
            <Button variant="primary" onClick={add} disabled={added === "ok"} className="px-3 py-1.5 text-[.85rem]">
              {added === "ok" ? "✓" : m.addToCart}
            </Button>
          </div>
        </div>
        {added && added !== "ok" && <span className="text-[.8rem] text-rev">{added}</span>}
      </div>
    </article>
  );
}

export default function AdvisorView() {
  const { advisorSeed, setAdvisorSeed } = useMarket();
  const { model: aiModel } = useAiModel();
  const { refresh } = useWallet();
  const inFlight = useRef(false); // กันกดถามซ้ำระหว่างรอ
  const { m, lang } = useMarketText();
  const [question, setQuestion] = useState("");
  const [reading, setReading] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState("");
  const ran = useRef(false);

  const ask = useCallback(
    async (q, r) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setBusy(true);
      setErr("");
      setResult(null);
      // ไม่เรียก charge("ai") แล้ว — /api/wallet/spend ปฏิเสธ action "ai" (ค่าใช้จ่าย AI คิดฝั่ง server)
      const res = await market.aiRecommend({ question: q, reading: r, lang, model: aiModel });
      inFlight.current = false;
      setBusy(false);
      if (res.ok) setResult(res.data);
      else setErr(res.data?.error === "insufficient_tokens" ? BILLING_TEXT[lang].notEnough : errorText(lang, res));
      refresh();
    },
    [refresh, lang, aiModel]
  );

  // มาจากหน้าดูดวงพร้อมคำทำนาย → ถามให้เลยครั้งเดียว
  useEffect(() => {
    if (!advisorSeed || ran.current) return;
    ran.current = true;
    setReading(advisorSeed.reading || "");
    setQuestion(advisorSeed.question || "");
    ask(advisorSeed.question || "", advisorSeed.reading || "");
    setAdvisorSeed(null);
  }, [advisorSeed, setAdvisorSeed, ask]);

  const canAsk = !busy && (question.trim().length >= 3 || reading.trim().length >= 3);

  return (
    <div className="flex flex-col gap-4 text-left">
      <section className="relative overflow-hidden rounded-[22px] border border-cream-deep bg-surface p-5 shadow-card sm:p-6">
        <span aria-hidden="true" className="pointer-events-none absolute -right-6 -top-8 select-none text-[7rem] leading-none text-gold/15">
          ☾
        </span>
        <h2 className="font-display text-[1.45rem] text-ink">{m.advisorTitle}</h2>
        <p className="mt-1 max-w-[560px] text-[.95rem] text-ink-soft">{m.advisorIntro}</p>

        {reading && (
          <details className="mt-3 rounded-[14px] border border-gold/40 bg-card-bg px-3 py-2">
            <summary className="cursor-pointer text-[.85rem] text-accent-deep">🔮 {m.advisorFromReading}</summary>
            <p className="mt-2 whitespace-pre-line text-[.88rem] leading-relaxed text-ink-soft">{reading}</p>
          </details>
        )}

        <div className="mt-4 flex flex-col gap-2.5">
          <Textarea
            rows={3}
            value={question}
            maxLength={1000}
            placeholder={m.advisorPlaceholder}
            onChange={(e) => setQuestion(e.target.value)}
            aria-label={m.advisorTitle}
          />
          <div className="flex flex-wrap gap-1.5">
            {m.advisorChips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setQuestion(chip.replace(/^\S+\s/, ""))}
                className="rounded-full border border-cream-deep bg-card-bg px-3 py-1 text-[.82rem] text-ink-soft transition-colors hover:border-gold hover:text-ink"
              >
                {chip}
              </button>
            ))}
          </div>
          <Button variant="primary" disabled={!canAsk} onClick={() => ask(question, reading)} className="self-end px-6 py-2.5">
            {busy ? m.advisorThinking : m.advisorAsk}
          </Button>
        </div>
      </section>

      <Notice type="error">{err}</Notice>

      {busy && (
        <div className="flex flex-col gap-3">
          <p className="animate-pulse-soft text-center text-ink-soft">☾ {m.advisorThinking}</p>
          <div className="grid gap-3 md:grid-cols-2">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        </div>
      )}

      {result && (
        <section className="flex flex-col gap-3">
          {result.empty ? (
            <Notice>{m.advisorEmpty}</Notice>
          ) : (
            <>
              {result.intro && (
                <div className="flex animate-fade-in-lg items-start gap-3">
                  <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-gold text-[1.1rem] text-[#3a2400] shadow-gold">
                    ✨
                  </span>
                  <p className="rounded-[18px] rounded-tl-[6px] border border-cream-deep bg-card-bg px-4 py-3 text-[.98rem] leading-relaxed text-ink shadow-chip">
                    {result.intro}
                  </p>
                </div>
              )}
              {result.picks.length ? (
                <div className="grid gap-3 md:grid-cols-2">
                  {result.picks.map((pick, i) => (
                    <PickCard key={pick.product.id} pick={pick} index={i} />
                  ))}
                </div>
              ) : (
                <Notice>{m.advisorNone}</Notice>
              )}
            </>
          )}
          <p className="text-center text-[.78rem] italic text-ink-soft">{m.advisorDisclaimer}</p>
        </section>
      )}
    </div>
  );
}
