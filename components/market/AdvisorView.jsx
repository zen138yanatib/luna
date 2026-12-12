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
import { Check, MoonStar, ShoppingCart, Sparkles } from "lucide-react";
import { Chip } from "../ui/kit";
import { Button, Card, Notice, ProductImage, Skeleton, Textarea, Tokens } from "./ui";

function SkeletonCard({ delay = 0 }) {
  return (
    <div aria-hidden="true" className="flex gap-3 rounded-[24px] bg-card-bg p-3 shadow-e1">
      <Skeleton className="h-28 w-28 flex-none !rounded-[18px]" delay={delay} />
      <div className="flex flex-1 flex-col gap-2 py-1">
        <Skeleton className="h-4 w-3/4" delay={delay + 0.05} />
        <Skeleton className="h-3 w-1/3" delay={delay + 0.1} />
        <Skeleton className="mt-auto h-3 w-full" delay={delay + 0.15} />
        <Skeleton className="h-3 w-5/6" delay={delay + 0.2} />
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
    if (r.ok) navigator.vibrate?.(10);
    setAdded(r.ok ? "ok" : errorText(lang, r));
  }

  return (
    <article
      className="flex animate-pop-in flex-col gap-3 rounded-[24px] bg-card-bg p-3 text-left shadow-e2 backdrop-blur-xl sm:flex-row"
      style={{ animationDelay: `${index * 90}ms` }}
    >
      <button type="button" onClick={() => go("product", p.id)} className="market-card flex-none overflow-hidden rounded-[18px] outline-none" tabIndex={-1} aria-hidden="true">
        <ProductImage src={p.images?.[0]} alt="" className="market-card-img aspect-[4/3] w-full sm:aspect-square sm:h-32 sm:w-32" />
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-1 px-1 sm:px-0">
        <button type="button" onClick={() => go("product", p.id)} className="text-left font-display text-h3 text-ink outline-none hover:underline">
          {p.title}
        </button>
        <span className="text-caption text-ink-soft">
          {p.shop?.name} · {m.type[p.type]}
        </span>
        {pick.reason && (
          <p className="mt-1 flex gap-2 rounded-[16px] bg-raised/70 px-3 py-2 text-sm2 text-ink">
            <Sparkles aria-hidden="true" className="mt-[3px] h-4 w-4 flex-none text-[#7c4ddf] dark:text-[#c4b5fd]" strokeWidth={1.9} />
            <span>{pick.reason}</span>
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
          <Tokens n={p.price} className="text-h3 font-semibold text-ink" />
          <div className="flex gap-1.5">
            <Button size="sm" variant="ghost" onClick={() => go("product", p.id)}>
              {m.viewItem}
            </Button>
            <Button size="sm" icon={added === "ok" ? Check : ShoppingCart} onClick={add} disabled={added === "ok"}>
              {added === "ok" ? m.added : m.addToCart}
            </Button>
          </div>
        </div>
        {added && added !== "ok" && <span className="text-caption text-rev">{added}</span>}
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
    <div className="flex flex-col gap-5 text-left">
      <Card className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex items-start gap-3.5">
          <span aria-hidden="true" className="market-empty-icon flex h-11 w-11 flex-none items-center justify-center rounded-[14px]">
            <Sparkles className="h-5 w-5" strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-h2 text-ink">{m.advisorTitle}</h2>
            <p className="mt-0.5 max-w-[60ch] text-sm2 text-ink-soft">{m.advisorIntro}</p>
          </div>
        </div>

        {reading && (
          <details className="rounded-[16px] bg-raised/70 px-3.5 py-2.5 shadow-e1">
            <summary className="flex cursor-pointer items-center gap-2 text-sm2 font-medium text-ink">
              <MoonStar aria-hidden="true" className="h-4 w-4 text-[#7c4ddf] dark:text-[#c4b5fd]" strokeWidth={1.9} />
              {m.advisorFromReading}
            </summary>
            <p className="mt-2 whitespace-pre-line text-sm2 text-ink-soft">{reading}</p>
          </details>
        )}

        <Textarea
          rows={3}
          value={question}
          maxLength={1000}
          placeholder={m.advisorPlaceholder}
          onChange={(e) => setQuestion(e.target.value)}
          aria-label={m.advisorTitle}
        />
        <div className="flex flex-wrap gap-1.5">
          {m.advisorChips.map((chip) => {
            const text = chip.replace(/^\S+\s/, "");
            return (
              <Chip key={chip} selected={question === text} onClick={() => setQuestion(text)}>
                {text}
              </Chip>
            );
          })}
        </div>
        <Button variant="primary" icon={Sparkles} loading={busy} disabled={!canAsk} onClick={() => ask(question, reading)} className="self-stretch sm:self-end">
          {busy ? m.advisorThinking : m.advisorAsk}
        </Button>
      </Card>

      <Notice type="error">{err}</Notice>

      {busy && (
        <div role="status" className="flex flex-col gap-3">
          <p className="flex items-center justify-center gap-2 text-sm2 text-ink-soft">
            <MoonStar aria-hidden="true" className="h-4 w-4 motion-safe:animate-pulse" strokeWidth={1.9} />
            {m.advisorThinking}
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            <SkeletonCard />
            <SkeletonCard delay={0.15} />
          </div>
        </div>
      )}

      {result && (
        <section className="flex flex-col gap-4">
          {result.empty ? (
            <Notice>{m.advisorEmpty}</Notice>
          ) : (
            <>
              {result.intro && (
                <div className="flex animate-fade-in-lg items-start gap-3">
                  <span aria-hidden="true" className="market-empty-icon flex h-10 w-10 flex-none items-center justify-center rounded-full">
                    <Sparkles className="h-[18px] w-[18px]" strokeWidth={1.9} />
                  </span>
                  <p className="max-w-[65ch] rounded-[20px] rounded-tl-[6px] bg-card-bg px-4 py-3 text-body text-ink shadow-e1 backdrop-blur-xl">{result.intro}</p>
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
          <p className="text-center text-caption text-ink-soft">{m.advisorDisclaimer}</p>
        </section>
      )}
    </div>
  );
}
