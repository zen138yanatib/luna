"use client";

/* คำทำนายจาก AI — ส่งไพ่ที่เปิดได้ไปให้ backend (/api/ai/interpret) แล้วสตรีมข้อความกลับมา
   API key อยู่ฝั่ง server ผู้ใช้จึงไม่ต้องกรอกเอง
   ทำนายเสร็จแล้วส่งต่อคำทำนายไปให้ "ผู้ช่วยเลือกของมงคล" ในตลาดได้ในคลิกเดียว */

import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, RotateCw, ShoppingBag, Sparkles } from "lucide-react";
import { reducedMotion } from "./fx/motion";
import { colorOf } from "./shell/navItems";
import { Button, Card } from "./ui/kit";
import TokenShort from "./ui/TokenShort";
import { useToast } from "./ui/Toast";
import { useApp } from "@/context/AppContext";
import { useAiModel, useConfig } from "@/context/ConfigContext";
import { useMarket } from "@/context/MarketContext";
import { useWallet } from "@/context/WalletContext";
import { BILLING_TEXT } from "@/lib/billing";
import { CARDS_TEXT } from "@/lib/cardsText";
import { isAbortError, streamReading } from "@/lib/api";
import { MARKET_TEXT, errorText } from "@/lib/marketText";
import { SPREAD_LABELS } from "@/lib/tarotDeck";
import { LANG_META, localeOf, tr } from "@/lib/i18n";

// สร้างคำอธิบายไพ่ที่เปิดได้ เพื่อส่งให้ Claude วิเคราะห์
function buildPrompt(picks, deck, lang) {
  const labels = tr(SPREAD_LABELS[picks.length], lang);
  const deckName = deck === "poker" ? "playing-card (cartomancy)" : "tarot";
  const lines = picks.map((item, i) => {
    const c = item.card;
    const meaning = (item.reversed ? c.rev : c.up).en;
    const orient = c.type === "poker" ? "" : item.reversed ? " (reversed)" : " (upright)";
    return `${i + 1}. [${labels[i]}] ${c.name.en}${orient} — ${meaning}`;
  });
  const langName = (LANG_META[lang] || LANG_META.en).ai;
  return (
    `A querent has drawn a ${deckName} spread. The cards are:\n\n` +
    lines.join("\n") +
    `\n\nGive a warm, encouraging fortune reading in ${langName}. ` +
    `Weave the cards together into one flowing story (don't just list them), ` +
    `relate each card to its position, and end with one gentle piece of guidance. ` +
    `Keep it to about 3 short paragraphs.`
  );
}

// ตัดข้อความเป็นคำ — Intl.Segmenter ตัดคำภาษาไทยได้ถูกต้อง (ไทยไม่มีเว้นวรรคระหว่างคำ)
// เบราว์เซอร์เก่าที่ไม่มี Segmenter → ตัดตามช่องว่างแทน
function splitWords(text, lang) {
  if (!text) return [];
  if (typeof Intl !== "undefined" && Intl.Segmenter) {
    const seg = new Intl.Segmenter(localeOf(lang), { granularity: "word" });
    return Array.from(seg.segment(text), (x) => x.segment);
  }
  return text.split(/(\s+)/).filter(Boolean);
}

/* ข้อความที่ค่อย ๆ ปรากฏทีละคำ (เบลอ → คมชัด + เรืองชมพูแวบหนึ่ง)
   ข้อความจาก AI ไหลมาเป็นก้อน ๆ ส่วนนี้คอยปล่อยคำออกมาด้วยจังหวะสม่ำเสมอ
   ถ้าค้างอยู่เยอะก็เร่งให้ทัน — onCaughtUp บอกว่าแสดงครบแล้วหรือยัง
   ประสิทธิภาพ: คำที่เล่นอนิเมชันจบแล้วรวมเป็นข้อความก้อนเดียว (โหนดเดียว)
   เหลือเป็น <span> แยกเฉพาะ "หาง" ที่เพิ่งโผล่ — ไม่ต้องวาด span เป็นพัน ๆ ทุก 45ms */
const TICK_MS = 45;
const SETTLE_TICKS = 18; // ~0.8 วินาที (ยาวกว่าอนิเมชัน wordIn 0.7s)

export function TypeReveal({ text, lang, live, error, onCaughtUp }) {
  const words = useMemo(() => splitWords(text, lang), [text, lang]);
  const total = words.length;
  const [view, setView] = useState(() => (reducedMotion() ? { count: Infinity, base: Infinity } : { count: 0, base: 0 }));
  const countRef = useRef(view.count);
  const hist = useRef([]); // จำนวนคำที่แสดงในแต่ละ tick ย้อนหลัง → ใช้หาว่าคำไหนเล่นอนิเมชันจบแล้ว
  const done = view.count >= total;

  useEffect(() => {
    if (done) {
      // แสดงครบแล้ว → รอให้อนิเมชันคำท้าย ๆ จบ แล้วรวมเป็นก้อนเดียว
      const tm = setTimeout(() => setView((v) => (v.base >= v.count ? v : { ...v, base: v.count })), SETTLE_TICKS * TICK_MS);
      return () => clearTimeout(tm);
    }
    const id = setInterval(() => {
      const c = countRef.current;
      const count = Math.min(total, c + Math.max(1, Math.ceil((total - c) / 14)));
      countRef.current = count;
      hist.current.push(count);
      if (hist.current.length > SETTLE_TICKS) hist.current.shift();
      const base = hist.current.length >= SETTLE_TICKS ? hist.current[0] : 0;
      setView((v) => ({ count, base: Math.max(v.base === Infinity ? 0 : v.base, base) }));
    }, TICK_MS);
    return () => clearInterval(id);
  }, [done, total]);

  useEffect(() => {
    onCaughtUp?.(done);
  }, [done, onCaughtUp]);

  const shownCount = Math.min(view.count, total);
  const base = Math.min(view.base, shownCount);
  const settled = base > 0 ? words.slice(0, base).join("") : "";
  const tail = words.slice(base, shownCount);
  return (
    <p className={`whitespace-pre-wrap text-[1.05rem] leading-[1.85] ${error ? "text-[#b3204f] dark:text-[#ffb3c8]" : "text-ink"}`}>
      {settled}
      {tail.map((w, i) =>
        /^\s+$/.test(w) ? (
          w
        ) : (
          <span key={base + i} className="ai-word">
            {w}
          </span>
        )
      )}
      {(live || !done) && <span className="ai-caret" aria-hidden="true" />}
    </p>
  );
}

// ระหว่างรอ AI: ลูกแก้วมีดาว 3 ดวงโคจรรอบ + แถบข้อความระยิบ
export function Thinking({ label }) {
  return (
    <div role="status" className="flex flex-col items-center gap-4 py-2">
      <div aria-hidden="true" className="relative h-16 w-16">
        <span className="absolute inset-2 rounded-full bg-accent-grad opacity-90 shadow-accent-xl" />
        <span className="absolute inset-2 animate-pulse-soft rounded-full bg-[radial-gradient(circle_at_35%_30%,rgba(255,255,255,.85),transparent_55%)]" />
        {[0, 1, 2].map((i) => (
          <span key={i} className="ai-orbit absolute inset-0" style={{ animationDelay: `${-i * 0.8}s`, animationDuration: `${2.2 + i * 0.5}s` }}>
            <span
              className="absolute left-1/2 top-0 -translate-x-1/2 text-[.8rem] leading-none"
              style={{ color: ["#ffe28a", "#ff8cc8", "#c084fc"][i], textShadow: "0 0 8px currentColor" }}
            >
              ✦
            </span>
          </span>
        ))}
      </div>
      <p className="animate-pulse-soft text-[.95rem] text-ink-soft">{label} …</p>
      <div aria-hidden="true" className="flex w-full flex-col gap-2.5">
        <div className="ai-skeleton h-3 w-11/12 rounded-full" />
        <div className="ai-skeleton h-3 w-4/5 rounded-full [animation-delay:.15s]" />
        <div className="ai-skeleton h-3 w-3/5 rounded-full [animation-delay:.3s]" />
      </div>
    </div>
  );
}

// แปลง error จากสตรีม AI เป็นข้อความ (insufficient_tokens แยกไปแสดงพร้อมปุ่มเติมโทเคน)
export function aiErrorText(lang, err) {
  return errorText(lang, { status: err?.status ?? 0, data: { error: err?.code || "unknown" } });
}

// onDone(text) — เรียกเมื่อได้คำทำนายครบ (หน้าดูไพ่ใช้แนบคำทำนายเข้าประวัติ)
// prompt = ส่งคำขอที่ประกอบเองมาแทนไพ่ (เช่น หมวดดวงดาว) · labels = เปลี่ยนข้อความปุ่ม/หัวข้อ
export default function AiSection({ picks = [], deck, extra = null, onDone, prompt = null, labels = null }) {
  const { lang, t, setDeck } = useApp();
  const { refresh, wallet } = useWallet();
  const { config } = useConfig();
  const { model: aiModel, label: modelLabel } = useAiModel();
  const { go, setAdvisorSeed } = useMarket();
  const toast = useToast();
  const mt = MARKET_TEXT[lang];
  const c = CARDS_TEXT[lang];
  const L = { button: c.aiButton, again: c.aiAgain, thinking: c.aiThinking, title: c.aiTitle, cost: c.aiCost, ...labels };
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [status, setStatus] = useState("idle"); // idle | thinking | streaming | done | error
  const [short, setShort] = useState(false); // โทเคนไม่พอ
  const [caughtUp, setCaughtUp] = useState(false); // แสดงคำทำนายครบทุกคำแล้วหรือยัง
  const [announce, setAnnounce] = useState(""); // ข้อความที่ให้โปรแกรมอ่านหน้าจออ่าน (ครั้งเดียวตอนจบ)
  const busy = status === "thinking" || status === "streaming";
  const aiOff = config.aiEnabled === false;
  const inFlight = useRef(false);
  const ctrl = useRef(null);
  const panelRef = useRef(null);

  // เปิดกล่องคำทำนายแล้วเลื่อนให้เห็น
  useEffect(() => {
    if (open) panelRef.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "nearest" });
  }, [open]);

  // ออกจากหน้า / เริ่มรอบใหม่ → ยกเลิกคำขอที่ค้าง (server หยุดเรียก AI และคืนโทเคนถ้ายังไม่ได้ส่งอะไรมา)
  useEffect(() => () => ctrl.current?.abort(), []);

  async function interpret() {
    if (inFlight.current || aiOff) return;
    setOpen(true);
    setShort(false);
    setAnnounce("");

    if (!prompt && !picks.length) {
      setStatus("error");
      setText(t.aiNoCards);
      setAnnounce(t.aiNoCards);
      return;
    }

    inFlight.current = true;
    const ac = new AbortController();
    ctrl.current = ac;
    setStatus("thinking");
    setText("");
    let reply = "";
    try {
      // ค่าใช้จ่ายถูกหักฝั่ง server (ห้ามเรียก charge("ai") ซ้ำ)
      await streamReading(prompt || buildPrompt(picks, deck, lang), aiModel, (chunk) => {
        reply += chunk;
        setStatus("streaming");
        setText(reply);
      }, ac.signal);
      if (reply.trim()) {
        setStatus("done");
        setAnnounce(reply);
        onDone?.(reply);
      } else {
        const msg = aiErrorText(lang, { status: 500, code: "ai_empty" });
        setStatus("error");
        setText(msg);
        setAnnounce(msg);
      }
    } catch (err) {
      if (isAbortError(err)) return; // ผู้ใช้ออกจากหน้า — ไม่ต้องแจ้ง
      const msg = err?.code === "insufficient_tokens" ? BILLING_TEXT[lang].notEnough : err?.code === "ai_disabled" ? t.aiUnavailable : aiErrorText(lang, err);
      setShort(err?.code === "insufficient_tokens");
      setStatus("error");
      setText(msg);
      setAnnounce(msg);
    } finally {
      if (ctrl.current === ac) ctrl.current = null;
      inFlight.current = false;
      refresh(); // ยอดโทเคนเปลี่ยน (หัก/คืน) → อัปเดตชิปยอดเงิน
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast({ tone: "ok", message: t.copied });
    } catch {
      toast({ tone: "error", message: t.copyFailed });
    }
  }

  function shopForReading() {
    setAdvisorSeed({ reading: text, question: "" });
    setDeck("market");
    go("advisor");
  }

  const cost = wallet?.enabled ? wallet?.costs?.ai : 0;
  const tint = colorOf(deck);

  return (
    <div className="relative z-[1] mt-6">
      {/* ปุ่ม AI (ปุ่มรองแบบเข้ม — ปุ่มไล่สีมีปุ่มเดียวคือ "สับไพ่") + ปุ่มอื่นที่ส่งมา (เช่น สับใหม่) */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button
          variant="inverse"
          size="lg"
          icon={status === "done" ? RotateCw : Sparkles}
          loading={busy}
          onClick={interpret}
          disabled={busy || aiOff}
          aria-describedby={aiOff ? "ai-off-note" : undefined}
          data-ai-button=""
        >
          {busy ? L.thinking + "…" : status === "done" ? L.again : L.button}
        </Button>
        {extra}
      </div>
      {cost > 0 && !aiOff && <p className="mt-2 text-center text-caption tabular-nums text-ink-soft">{L.cost(cost)}</p>}
      {aiOff && (
        <p id="ai-off-note" className="mt-2.5 text-center text-sm2 text-ink-soft">
          {t.aiUnavailable}
        </p>
      )}

      {/* อ่านให้ฟังครั้งเดียวตอนจบ — ไม่อ่านทีละคำระหว่างสตรีม */}
      <p className="sr-only-live" role="status" aria-live="polite">
        {announce}
      </p>

      {open && (
        <Card ref={panelRef} pad="" className="mx-auto mt-5 scroll-mb-24 max-w-[760px] animate-pop-in-slow overflow-hidden text-left">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5 sm:px-7">
            <h3 className="flex items-center gap-2.5 font-display text-h3 text-ink">
              <span
                aria-hidden="true"
                className={`flex h-8 w-8 flex-none items-center justify-center rounded-[10px] ${busy ? "animate-pulse-soft" : ""}`}
                style={{ background: tint.grad, color: tint.ink }}
              >
                <Sparkles className="h-4 w-4" strokeWidth={1.9} />
              </span>
              {L.title}
            </h3>
            <span className="rounded-full border border-line px-2.5 py-0.5 text-caption text-ink-soft">
              {mt.aiBy} {modelLabel}
            </span>
          </div>

          <div className="px-5 py-5 sm:px-7 sm:py-6" aria-busy={busy}>
            {status === "thinking" ? (
              <Thinking label={L.thinking} />
            ) : (
              <div aria-hidden={status === "streaming" ? "true" : undefined} className="max-w-[65ch]">
                <TypeReveal text={text} lang={lang} live={status === "streaming"} error={status === "error"} onCaughtUp={setCaughtUp} />
              </div>
            )}
            {short && <TokenShort className="mt-3 !justify-start" />}
          </div>

          {status === "done" && caughtUp && (
            <div className="flex animate-fade-in-lg flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3 sm:px-7">
              <Button variant="ghost" size="sm" icon={Copy} onClick={copy}>
                {c.copy}
              </Button>
              <Button variant="secondary" size="sm" icon={ShoppingBag} onClick={shopForReading}>
                {mt.readingShop}
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
