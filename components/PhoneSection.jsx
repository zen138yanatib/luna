"use client";

/* ดูดวงเบอร์โทร — ให้คะแนนคู่เลขที่ติดกันตามตารางใน lib/phone.js แล้วสรุปเป็นคะแนนเต็ม 100
   จอใหญ่: ฟอร์มซ้าย (ติดจอ) ผลขวา · มือถือ: ช่องกรอกก่อน แล้วผลต่อด้านล่าง */

import { useEffect, useRef, useState } from "react";
import { Circle, CircleCheck, CircleMinus, CircleX, Info, Phone, Sparkles, TriangleAlert, X } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useWallet } from "@/context/WalletContext";
import TokenShort from "./ui/TokenShort";
import { SavedToHistory } from "./history/HistoryHost";
import { ShareButton } from "./share/ShareSheet";
import { Button, Card, DeckIcon, SectionTitle } from "./ui/kit";
import { trackEvent } from "@/lib/api";
import { saveHistory } from "@/lib/historyApi";
import { analyzePhone, formatPhone, formatTyping, isValidPhone, normalizePhone, PHONE_TEXT, SCORE } from "@/lib/phone";

// สีคงที่ทั้งสองธีม — ใช้กับเส้น/แถบ/ไอคอน ส่วนตัวหนังสือใช้สี ink เสมอ (คอนทราสต์ผ่านทั้งสองธีม)
const RATING_COLOR = { good: "#0ea371", fair: "#e0951a", neutral: "#94a3b8", bad: "#e5484d" };
const RATING_ICON = { good: CircleCheck, fair: CircleMinus, neutral: Circle, bad: CircleX };
const GRADE_COLOR = { excellent: "#0ea371", good: "#14b8a6", fair: "#e0951a", poor: "#e5484d" };
const GRADE_ICON = { excellent: Sparkles, good: CircleCheck, fair: CircleMinus, poor: TriangleAlert };
const ORDER = ["good", "fair", "neutral", "bad"];

const tint = (c, pct = 16) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// ป้ายระดับ: ไอคอน + ข้อความ (ไม่พึ่งสีอย่างเดียว)
function RatingBadge({ rating, children }) {
  const Icon = RATING_ICON[rating];
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-caption font-semibold text-ink" style={{ background: tint(RATING_COLOR[rating], 18) }}>
      <Icon aria-hidden="true" className="h-3.5 w-3.5" style={{ color: RATING_COLOR[rating] }} strokeWidth={2.2} />
      {children}
    </span>
  );
}

/* มาตรวัดวงแหวน 270° — เส้นวิ่งจาก 0 ถึงคะแนน + ตัวเลขนับขึ้น (ลดการเคลื่อนไหว = แสดงค่าสุดท้ายทันที) */
function ScoreGauge({ score, color, label }) {
  const [shown, setShown] = useState(() => (reducedMotion() ? score : 0));
  const [drawn, setDrawn] = useState(() => reducedMotion());

  useEffect(() => {
    if (reducedMotion()) {
      setShown(score);
      setDrawn(true);
      return;
    }
    let raf;
    const t0 = performance.now();
    const DUR = 1100;
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / DUR);
      const e = 1 - Math.pow(1 - p, 3); // ease-out
      setShown(Math.round(score * e));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    const start = requestAnimationFrame(() => {
      setDrawn(true);
      raf = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(start);
      cancelAnimationFrame(raf);
    };
  }, [score]);

  const R = 84;
  const LEN = 2 * Math.PI * R;
  const ARC = LEN * 0.75; // 270°
  const value = drawn ? (ARC * score) / 100 : 0;

  return (
    <div className="relative mx-auto h-[220px] w-[220px]" role="img" aria-label={label}>
      <svg viewBox="0 0 200 200" className="h-full w-full -rotate-[225deg]" aria-hidden="true">
        <circle cx="100" cy="100" r={R} fill="none" strokeWidth="14" strokeLinecap="round" className="stroke-line-strong" strokeDasharray={`${ARC} ${LEN}`} />
        <circle
          cx="100"
          cy="100"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={`${value} ${LEN}`}
          style={{ transition: "stroke-dasharray 1.1s cubic-bezier(.2,.7,.2,1)", filter: `drop-shadow(0 4px 10px ${tint(color, 55)})` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
        <span className="font-display text-[3.6rem] font-semibold leading-none tabular-nums text-ink">{shown}</span>
        <span className="mt-1 text-caption tabular-nums text-ink-soft">/ 100</span>
      </div>
    </div>
  );
}

function Result({ r, lang, historyId }) {
  const t = PHONE_TEXT[lang];
  const gc = GRADE_COLOR[r.grade];
  const GradeIcon = GRADE_ICON[r.grade];
  const debtPairs = [...new Set(r.pairs.filter((p) => p.debt).map((p) => p.pair))];
  const total = r.pairs.length;
  const pct = (k) => (total ? Math.round((r.count[k] / total) * 100) : 0);

  return (
    <div className="flex flex-col gap-5 text-left">
      {/* ---- ฮีโร่: เบอร์ + มาตรวัดคะแนน ---- */}
      <Card as="section" aria-labelledby="phone-score-title" className="relative overflow-hidden text-center motion-safe:animate-fade-in-lg">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 h-56 w-[120%] -translate-x-1/2 rounded-full"
          style={{ background: `radial-gradient(closest-side, ${tint(gc, 26)}, transparent)` }}
        />
        <div className="relative">
          <p className="text-overline uppercase text-ink-soft">{t.resultOverline}</p>
          <h2 id="phone-score-title" className="mt-1 font-display text-[1.6rem] font-semibold tabular-nums tracking-[.04em] text-ink">
            {formatPhone(r.digits)}
          </h2>
          <div className="mt-3">
            <ScoreGauge score={r.score} color={gc} label={`${t.scoreLabel}: ${t.scoreOutOf(r.score)} · ${t.grades[r.grade]}`} />
          </div>
          <p className="-mt-3 text-caption text-ink-soft">{t.scoreLabel}</p>
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-display text-h3 text-ink" style={{ background: tint(gc, 20) }}>
            <GradeIcon aria-hidden="true" className="h-[18px] w-[18px]" style={{ color: gc }} strokeWidth={2} />
            {t.grades[r.grade]}
          </p>
          <p className="mx-auto mt-3 max-w-[44ch] text-body text-ink">{t.gradeNotes[r.grade]}</p>

          <div className="mt-5 flex justify-center">
            <ShareButton getEntry={() => ({ type: "phone", data: { n: r.digits } })} />
          </div>
          <SavedToHistory id={historyId} className="mt-3" />

          {r.debt && (
            <p role="note" className="mx-auto mt-4 flex max-w-[52ch] items-start gap-2 rounded-[16px] px-4 py-3 text-left text-sm2 text-ink" style={{ background: tint(RATING_COLOR.bad, 12), boxShadow: `inset 0 0 0 1px ${tint(RATING_COLOR.bad, 45)}` }}>
              <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 flex-none" style={{ color: RATING_COLOR.bad }} strokeWidth={2} />
              <span>
                {t.debtWarn} · {t.debtPairs} <b className="tabular-nums">{debtPairs.join(", ")}</b>
              </span>
            </p>
          )}
        </div>
      </Card>

      {/* ---- สัดส่วนคู่เลขแต่ละระดับ ---- */}
      <Card as="section" aria-labelledby="phone-breakdown" data-reveal="">
        <SectionTitle overline={t.summaryTitle} title={<span id="phone-breakdown">{t.breakdownTitle}</span>} />
        <div className="flex h-3 w-full gap-[3px] overflow-hidden rounded-full bg-line" aria-hidden="true">
          {ORDER.filter((k) => r.count[k]).map((k) => (
            <span
              key={k}
              className="h-full rounded-full motion-safe:origin-left motion-safe:animate-[barGrow_.8s_cubic-bezier(.2,.7,.2,1)_both]"
              style={{ width: `${(r.count[k] / total) * 100}%`, background: RATING_COLOR[k] }}
            />
          ))}
        </div>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {ORDER.map((k) => {
            const Icon = RATING_ICON[k];
            const n = r.count[k];
            return (
              <li key={k} className={`flex items-center gap-2.5 rounded-[14px] bg-raised/60 px-3.5 py-2.5 text-sm2 shadow-e1 ${n ? "text-ink" : "text-ink-soft"}`}>
                <Icon aria-hidden="true" className="h-[18px] w-[18px] flex-none" style={{ color: RATING_COLOR[k], opacity: n ? 1 : 0.5 }} strokeWidth={2} />
                <span className="flex-1 font-medium">{t.ratings[k]}</span>
                <span className="tabular-nums text-ink-soft">
                  {n} {t.pairUnit}
                </span>
                <span className="w-11 text-right font-semibold tabular-nums">{pct(k)}%</span>
              </li>
            );
          })}
        </ul>
      </Card>

      {/* ---- คู่เลขทีละคู่ ---- */}
      <Card as="section" aria-labelledby="phone-pairs" data-reveal="">
        <SectionTitle title={<span id="phone-pairs">{t.pairsTitle}</span>} />
        <p className="-mt-1 mb-4 text-caption text-ink-soft">{t.pairsNote}</p>
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
          {r.pairs.map((p, i) => (
            <li
              key={i}
              className="flex flex-col items-center gap-1.5 rounded-[18px] bg-raised/70 px-2 pb-3 pt-3.5 text-center shadow-e1 motion-safe:animate-pop-in"
              style={{ boxShadow: `inset 0 3px 0 ${RATING_COLOR[p.rating]}`, animationDelay: `${i * 45}ms` }}
            >
              <span className="font-display text-[1.9rem] font-semibold leading-none tabular-nums tracking-[.08em] text-ink">{p.pair}</span>
              <RatingBadge rating={p.rating}>
                {t.ratings[p.rating]} · <span className="tabular-nums">{SCORE[p.rating]}</span>
              </RatingBadge>
              <span className="text-caption text-ink-soft">{p.groups.length ? t.groupOf(p.groups) : t.notInTable}</span>
              {p.debt && (
                <span className="inline-flex items-center gap-1 text-caption font-medium text-ink">
                  <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5" style={{ color: RATING_COLOR.bad }} strokeWidth={2} />
                  {t.debtPairs.replace(/[:：]$/, "")}
                </span>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {/* ---- วิธีคิดคะแนน ---- */}
      <Card as="section" pad="p-5" data-reveal="" className="flex items-start gap-3">
        <Info aria-hidden="true" className="mt-0.5 h-5 w-5 flex-none text-ink-soft" strokeWidth={1.9} />
        <div>
          <h3 className="font-display text-h3 text-ink">{t.howTitle}</h3>
          <p className="mt-1 text-sm2 text-ink-soft">{t.how}</p>
        </div>
      </Card>
    </div>
  );
}

export default function PhoneSection() {
  const { lang } = useApp();
  const { charge } = useWallet();
  const t = PHONE_TEXT[lang];

  const [input, setInput] = useState("");
  const [result, setResult] = useState(null);
  const [invalid, setInvalid] = useState(false);
  const [noTokens, setNoTokens] = useState(false);
  const [busy, setBusy] = useState(false);
  const [historyId, setHistoryId] = useState(null);
  const charging = useRef(false);
  const saveSeq = useRef(0);
  const resultRef = useRef(null);
  const inputRef = useRef(null);

  // จัดรูปแบบระหว่างพิมพ์ แล้ววางเคอร์เซอร์ไว้หลังตัวเลขตัวเดิม (ไม่กระโดดไปท้ายเมื่อแก้กลางเบอร์)
  function onType(e) {
    const el = e.target;
    const raw = el.value;
    const caret = el.selectionStart ?? raw.length;
    const digitsBefore = raw.slice(0, caret).replace(/\D/g, "").length;
    const next = formatTyping(raw);
    setInput(next);
    if (invalid) setInvalid(false);
    requestAnimationFrame(() => {
      if (document.activeElement !== el) return;
      let pos = next.length;
      if (digitsBefore === 0) pos = next.startsWith("+") && raw.startsWith("+") ? 1 : 0;
      else {
        let seen = 0;
        for (let i = 0; i < next.length; i++) {
          if (/\d/.test(next[i]) && ++seen === digitsBefore) {
            pos = i + 1;
            break;
          }
        }
      }
      el.setSelectionRange(pos, pos);
    });
  }

  function clear() {
    setInput("");
    setInvalid(false);
    inputRef.current?.focus();
  }

  async function reveal(e) {
    e?.preventDefault();
    const digits = normalizePhone(input);
    if (!isValidPhone(digits)) {
      setResult(null);
      setInvalid(true);
      return;
    }
    setInvalid(false);

    // หักโทเคนก่อนเปิดผล (ระบบคิดเงินปิดอยู่จะข้ามไป)
    if (charging.current) return; // กันกดซ้ำระหว่างรอหักโทเคน
    charging.current = true;
    setBusy(true);
    const paid = await charge("phone");
    charging.current = false;
    setBusy(false);
    if (!paid) {
      setResult(null);
      setNoTokens(true);
      return;
    }
    setNoTokens(false);
    setResult(analyzePhone(digits));
    // บันทึกลงประวัติ (ไม่รอ — ผลแสดงทันที)
    const my = ++saveSeq.current;
    setHistoryId(null);
    saveHistory({ type: "phone", data: { n: digits }, lang }).then((item) => my === saveSeq.current && setHistoryId(item?.id || null));
    navigator.vibrate?.(10);
    trackEvent("phone");
    setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }

  return (
    <section className="relative z-[1] mx-auto w-full max-w-[1080px] px-5 pb-12 sm:px-8 motion-safe:animate-fade-in-lg">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <form onSubmit={reveal} noValidate className="lg:sticky lg:top-6">
          <Card pad="p-4 sm:p-6" className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 text-left">
              <label htmlFor="phone-input" className="pl-1 text-sm2 font-medium text-ink-soft">
                {t.label}
              </label>
              <div
                className={`flex min-h-[60px] items-center gap-2 rounded-[16px] bg-field pl-3.5 pr-1.5 shadow-e1 transition-shadow duration-200 focus-within:ring-2 focus-within:ring-[#7c5ce0]/55 ${
                  invalid ? "ring-2 ring-rev" : ""
                }`}
              >
                <Phone aria-hidden="true" className="h-5 w-5 flex-none text-ink-soft" strokeWidth={1.9} />
                <input
                  ref={inputRef}
                  id="phone-input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  value={input}
                  onChange={onType}
                  placeholder={t.placeholder}
                  aria-invalid={invalid}
                  aria-describedby={invalid ? "phone-invalid" : undefined}
                  className="min-w-0 flex-1 bg-transparent py-3 font-display text-[1.45rem] tabular-nums tracking-[.06em] text-ink outline-none placeholder:font-body placeholder:text-body placeholder:tracking-normal placeholder:text-ink-soft focus-visible:outline-none"
                />
                {input && (
                  <button
                    type="button"
                    onClick={clear}
                    aria-label={t.clear}
                    className="flex h-10 w-10 flex-none items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-hover hover:text-ink"
                  >
                    <X aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} />
                  </button>
                )}
              </div>
              {invalid && (
                <p id="phone-invalid" role="alert" className="flex items-start gap-1.5 pl-1 text-sm2 text-ink">
                  <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 flex-none text-rev" strokeWidth={2} />
                  {t.invalid}
                </p>
              )}
            </div>

            <Button type="submit" variant="primary" size="lg" block icon={Sparkles} loading={busy} disabled={busy}>
              {t.reveal}
            </Button>
          </Card>
        </form>

        <div ref={resultRef} className="min-w-0 scroll-mt-24">
          {noTokens && <TokenShort className="mb-4 p-2" />}
          {result ? (
            <Result key={result.digits} r={result} lang={lang} historyId={historyId} />
          ) : (
            <Card className="hidden flex-col items-center px-8 py-14 text-center lg:flex">
              <DeckIcon deck="phone" size={56} iconSize={26} />
              <h2 className="mt-4 font-display text-h2 text-ink">{t.emptyTitle}</h2>
              <p className="mt-1.5 max-w-[44ch] text-sm2 text-ink-soft">{t.emptyBody}</p>
              <div aria-hidden="true" className="skel mt-6 h-[120px] w-[120px] !rounded-full" />
            </Card>
          )}
        </div>
      </div>
    </section>
  );
}
