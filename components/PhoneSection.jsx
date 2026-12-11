"use client";

/* ดูดวงเบอร์โทร — ให้คะแนนคู่เลขที่ติดกันตามตารางใน lib/phone.js แล้วสรุปเป็น % */

import { useEffect, useRef, useState } from "react";
import { useApp } from "@/context/AppContext";
import { useWallet } from "@/context/WalletContext";
import TokenShort from "./ui/TokenShort";
import { trackEvent } from "@/lib/api";
import { analyzePhone, formatPhone, isValidPhone, normalizePhone, PHONE_TEXT, SCORE } from "@/lib/phone";

// สีคงที่ทั้งสองธีม (ผ่าน validator ของ dataviz ทั้งพื้นสว่าง/มืด — เทาคือ "กลาง ๆ" ตั้งใจให้เป็นกลาง)
const RATING_COLOR = { good: "#0ea371", fair: "#e0951a", neutral: "#94a3b8", bad: "#e5484d" };
const GRADE_COLOR = { excellent: "#0ea371", good: "#2dd4bf", fair: "#e0951a", poor: "#e5484d" };
const ORDER = ["good", "fair", "neutral", "bad"];
// สีตัวหนังสือบนป้ายสี — พื้นสว่าง (เขียว/มิ้นต์/ส้ม/เทา) ใช้ตัวเข้ม ให้อ่านชัดทั้งสองธีม
const BADGE_INK = { "#0ea371": "#03261b", "#2dd4bf": "#032e29", "#e0951a": "#2b1800", "#94a3b8": "#0f172a", "#e5484d": "#ffffff" };

// พิกัดบนวงกลม (องศา 0 = 12 นาฬิกา หมุนตามเข็ม)
function polar(cx, cy, r, deg) {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}
// เส้นทางชิ้นโดนัทจากมุม a0 → a1
function arcPath(cx, cy, ro, ri, a0, a1) {
  const big = a1 - a0 > 180 ? 1 : 0;
  const [x0, y0] = polar(cx, cy, ro, a0);
  const [x1, y1] = polar(cx, cy, ro, a1);
  const [x2, y2] = polar(cx, cy, ri, a1);
  const [x3, y3] = polar(cx, cy, ri, a0);
  return `M${x0} ${y0} A${ro} ${ro} 0 ${big} 1 ${x1} ${y1} L${x2} ${y2} A${ri} ${ri} 0 ${big} 0 ${x3} ${y3} Z`;
}

/* แผนภูมิวงกลม (โดนัท) — สัดส่วนคู่เลขแต่ละระดับ + คะแนนรวมตรงกลาง
   ชี้/แตะชิ้นไหนจะขยายชิ้นนั้นและแสดงรายละเอียดตรงกลางแทน */
function PairDonut({ r, t, gradeColor }) {
  const [hover, setHover] = useState(null);
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setGrown(true)); // วาดค่อย ๆ กางออกตอนแสดงผล
    return () => cancelAnimationFrame(id);
  }, []);

  const total = r.pairs.length;
  const slices = [];
  let start = 0;
  for (const k of ORDER) {
    const n = r.count[k];
    if (!n) continue;
    const sweep = (n / total) * 360;
    slices.push({ k, n, pct: Math.round((n / total) * 100), a0: start, a1: start + sweep });
    start += sweep;
  }
  const C = 100;
  const GAP = 1.2; // องศาที่เว้นแต่ละข้าง = ช่องว่าง ~2px ระหว่างชิ้น (พื้นหลังโปร่งแสง จึงใช้เส้นขอบแทนไม่ได้)
  const active = slices.find((s) => s.k === hover);

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-8">
      <div className="relative">
        <svg
          viewBox="0 0 200 200"
          className="h-[210px] w-[210px] drop-shadow-[0_10px_24px_rgba(139,92,246,.18)]"
          role="img"
          aria-label={`${t.scoreLabel} ${r.score}/100 · ` + slices.map((s) => `${t.ratings[s.k]} ${s.n}`).join(", ")}
          onMouseLeave={() => setHover(null)}
        >
          {/* แหวนรองด้านหลัง */}
          <circle cx={C} cy={C} r="78" fill="none" strokeWidth="30" className="stroke-cream-deep" opacity=".5" />
          <g
            style={{
              transform: grown ? "rotate(0deg) scale(1)" : "rotate(-90deg) scale(.6)",
              transformOrigin: "100px 100px",
              opacity: grown ? 1 : 0,
              transition: "transform .9s cubic-bezier(.2,.7,.2,1), opacity .5s ease",
            }}
          >
            {slices.map((s) => {
              const on = hover === s.k;
              const full = s.a1 - s.a0 >= 359.99;
              const d = full
                ? null
                : arcPath(C, C, on ? 97 : 93, on ? 59 : 63, s.a0 + GAP, s.a1 - GAP);
              const common = {
                fill: RATING_COLOR[s.k],
                className: "cursor-pointer",
                style: { transition: "d .25s ease, opacity .25s ease", opacity: hover && !on ? 0.45 : 1 },
                onMouseEnter: () => setHover(s.k),
                onClick: () => setHover(on ? null : s.k),
              };
              return full ? (
                // ทุกคู่ระดับเดียวกัน → วงเต็ม (path โค้ง 360° วาดไม่ได้)
                <circle
                  key={s.k}
                  cx={C}
                  cy={C}
                  r="78"
                  fill="none"
                  stroke={RATING_COLOR[s.k]}
                  strokeWidth={on ? 38 : 30}
                  className="cursor-pointer"
                  style={{ transition: "stroke-width .25s ease" }}
                  onMouseEnter={common.onMouseEnter}
                  onClick={common.onClick}
                />
              ) : (
                <path key={s.k} d={d} {...common} />
              );
            })}
          </g>
        </svg>

        {/* ตรงกลาง: คะแนนรวม หรือรายละเอียดชิ้นที่ชี้อยู่ */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          {active ? (
            <>
              <span className="font-display text-[2rem] font-semibold leading-none text-ink">{active.pct}%</span>
              <span className="mt-1 text-[.84rem] text-ink-soft">
                {t.ratings[active.k]} · {active.n}/{total}
              </span>
            </>
          ) : (
            <>
              <span className="font-display text-[2.6rem] font-semibold leading-none" style={{ color: gradeColor }}>
                {r.score}
                <span className="text-[1.2rem]">%</span>
              </span>
              <span className="mt-1 text-[.78rem] text-ink-soft">{t.scoreLabel}</span>
            </>
          )}
        </div>
      </div>

      {/* คำอธิบายสี — ตัวหนังสือใช้สีปกติ จุดสีบอกว่าเป็นชิ้นไหน */}
      <ul className="flex min-w-[200px] flex-col gap-2 text-left">
        {ORDER.map((k) => {
          const s = slices.find((x) => x.k === k);
          const n = s ? s.n : 0;
          return (
            <li
              key={k}
              onMouseEnter={() => n && setHover(k)}
              onMouseLeave={() => setHover(null)}
              className={`flex items-center gap-2.5 rounded-[12px] px-3 py-1.5 text-[.92rem] transition-colors ${
                hover === k ? "bg-hover" : ""
              } ${n ? "text-ink" : "text-ink-soft opacity-50"}`}
            >
              <span className="h-3 w-3 flex-none rounded-[4px]" style={{ background: RATING_COLOR[k] }} />
              <span className="flex-1">{t.ratings[k]}</span>
              <span className="tabular-nums text-ink-soft">{n} {t.pairUnit}</span>
              <span className="w-10 text-right font-semibold tabular-nums">{s ? s.pct : 0}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Result({ r, lang }) {
  const t = PHONE_TEXT[lang];
  const gc = GRADE_COLOR[r.grade];
  const debtPairs = [...new Set(r.pairs.filter((p) => p.debt).map((p) => p.pair))];

  return (
    <div className="mt-5">
      <div
        data-reveal=""
        className="flex flex-col items-center gap-2 rounded-[22px] border border-cream-deep bg-surface-soft px-[22px] py-6 shadow-card"
      >
        <span className="font-display text-[1.5rem] tracking-[.06em] text-ink">{formatPhone(r.digits)}</span>
        <div className="my-2">
          <PairDonut r={r} t={t} gradeColor={gc} />
        </div>
        <span className="rounded-full px-4 py-[5px] font-display text-[1rem] font-medium" style={{ background: gc, color: BADGE_INK[gc] || "#fff" }}>
          {t.grades[r.grade]}
        </span>
        <p className="max-w-[40ch] text-[.98rem] leading-relaxed text-ink">{t.gradeNotes[r.grade]}</p>

        {r.debt && (
          <p className="mt-2 rounded-[12px] border border-[#e5484d]/40 bg-[#e5484d]/10 px-3 py-2 text-[.9rem] text-ink">
            ⚠ {t.debtWarn} · {t.debtPairs} <b>{debtPairs.join(", ")}</b>
          </p>
        )}
      </div>

      <h3 className="mb-1 mt-6 font-display text-[1.1rem] font-semibold text-accent-deep">{t.pairsTitle}</h3>
      <p className="mb-3 text-[.82rem] text-ink-soft">{t.pairsNote}</p>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {r.pairs.map((p, i) => (
          <div
            key={i}
            data-reveal=""
            className="flex flex-col items-center gap-1 rounded-2xl border bg-surface-soft px-2 py-3 shadow-card"
            style={{ borderColor: RATING_COLOR[p.rating] + "99" }}
          >
            <span className="font-display text-[1.8rem] leading-none tracking-[.08em] text-ink">{p.pair}</span>
            <span className="rounded-full px-2.5 py-0.5 text-[.8rem] font-medium" style={{ background: RATING_COLOR[p.rating], color: BADGE_INK[RATING_COLOR[p.rating]] || "#fff" }}>
              {t.ratings[p.rating]} · {SCORE[p.rating]}
            </span>
            <span className="text-[.74rem] text-ink-soft">{p.groups.length ? t.groupOf(p.groups) : t.notInTable}</span>
            {p.debt && <span className="text-[.74rem] text-[#e5484d]">⚠ {t.debtPairs.replace(/:$/, "")}</span>}
          </div>
        ))}
      </div>

      <div className="mt-5 rounded-[18px] border border-cream-deep bg-surface px-[18px] py-4 text-left">
        <h4 className="mb-1 font-display text-[.98rem] font-semibold text-accent-deep">{t.howTitle}</h4>
        <p className="text-[.88rem] leading-relaxed text-ink-soft">{t.how}</p>
      </div>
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
  const charging = useRef(false);
  const resultRef = useRef(null);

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
    trackEvent("phone");
    setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 0);
  }

  return (
    <section className="relative z-[1] mx-auto mt-6 max-w-reading animate-fade-in-lg px-5 pb-10">
      <form
        onSubmit={reveal}
        noValidate
        className="rounded-[22px] border border-cream-deep bg-surface px-[22px] py-6 shadow-form"
      >
        <div className="flex flex-col gap-1.5 text-left">
          <label htmlFor="phone-input" className="pl-1 text-[.82rem] text-ink-soft">
            {t.label}
          </label>
          <input
            id="phone-input"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            value={input}
            onChange={(e) => setInput(e.target.value.replace(/[^\d+\-\s]/g, "").slice(0, 16))}
            placeholder={t.placeholder}
            aria-invalid={invalid}
            aria-describedby={invalid ? "phone-invalid" : undefined}
            className="w-full rounded-[14px] border border-cream-deep bg-field px-4 py-3 text-center font-display text-[1.4rem] tracking-[.08em] text-ink transition-shadow placeholder:text-[1rem] placeholder:tracking-normal placeholder:text-ink-soft focus:shadow-[0_0_0_3px_rgba(236,79,128,.25)]"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="mt-4 w-full disabled:opacity-70 rounded-[14px] bg-accent-grad p-[13px] font-display text-[1.1rem] text-white shadow-accent-btn [transition:transform_.15s_ease,box-shadow_.2s_ease] hover:-translate-y-0.5 hover:shadow-accent-btn-hover active:translate-y-0 active:scale-[.98]"
        >
          {t.reveal}
        </button>
      </form>

      <div ref={resultRef}>
        {invalid && <p id="phone-invalid" role="alert" className="mt-5 p-2 italic text-ink-soft">{t.invalid}</p>}
        {noTokens && <TokenShort className="mt-5 p-2" />}
        {result && <Result key={result.digits} r={result} lang={lang} />}
      </div>
    </section>
  );
}
