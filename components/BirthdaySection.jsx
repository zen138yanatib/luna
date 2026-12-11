"use client";

/* ดูดวงวันเดือนปีเกิด — เลข 3 หลัก + สัตว์ประจำตัวจากตาราง 8 สัตว์ */

import { useEffect, useRef, useState } from "react";
import BirthCalendar from "./BirthCalendar";
import BirthdayShare from "./BirthdayShare";
import DayMatch from "./DayMatch";
import { useApp } from "@/context/AppContext";
import { useWallet } from "@/context/WalletContext";
import TokenShort from "./ui/TokenShort";
import { trackEvent } from "@/lib/api";
import { ANIMALS, BIRTH_TEXT, computeCode, NUMBER_MEANING, PAIR, pickAnimals, shiftCode, ZODIAC } from "@/lib/birthday";
import { STORE } from "@/lib/config";
import { tr } from "@/lib/i18n";

// จุดกึ่งกลางของช่อง 1-9 ในพิกัด viewBox 0-340 (ตาราง max-w 340px, gap 10px)
const CELL = (340 - 2 * 10) / 3;
function cellCenter(pos) {
  const col = (pos - 1) % 3;
  const row = Math.floor((pos - 1) / 3);
  return [col * (CELL + 10) + CELL / 2, row * (CELL + 10) + CELL / 2];
}

function Reading({ reading, gender, lang }) {
  const t = BIRTH_TEXT[lang];
  const c = computeCode(reading.day, reading.month, reading.year);
  const pick = pickAnimals(reading, gender);
  const shifted = shiftCode(c, pick.pair); // บวกตามสัตว์คู่ ไม่ใช่ตัวหลัก
  const hitPos = pick.animals.map((a) => a.pos);

  // คำอธิบายของแต่ละหลัก
  const zName = t.yearLabel(tr(ZODIAC[c.zi], lang));
  const parts = [
    { n: c.d1, label: zName },
    { n: c.d2, label: t.months[reading.month - 1] },
    { n: c.d3, label: t.dayLabel(t.dows[c.dow]) },
  ];

  // ข้อมูลสำหรับวาดการ์ดแชร์ (lib/shareCard.js)
  const shareData = () => ({
    lang,
    code: c.code,
    parts,
    codeLabel: t.codeLabel,
    bornLine: t.bornLine({ dow: t.dows[c.dow], day: reading.day, month: t.months[reading.month - 1], year: reading.year }),
    animal: { emoji: pick.main.emoji, name: tr(pick.main.name, lang), desc: tr(pick.main.desc, lang) },
    pairLabel: t.pairsLabel,
    pair: { emoji: pick.pair.emoji, name: tr(pick.pair.name, lang) },
    codes: shifted.codes,
  });

  return (
    <div className="mt-5">
      {/* เลข 3 หลัก */}
      <div className="mb-5 text-center">
        <span className="text-[.82rem] tracking-[.04em] text-ink-soft">{t.codeLabel}</span>
        <div className="mb-2.5 mt-2 flex justify-center gap-2">
          {c.code.split("").map((d, i) => (
            <span
              key={i}
              className="min-w-[58px] rounded-[14px] border border-cream-deep bg-surface py-2.5 font-display text-[2.2rem] leading-none text-ink shadow-card"
            >
              {d}
            </span>
          ))}
        </div>
        <div className="flex flex-wrap justify-center gap-x-[14px] gap-y-1.5 text-[.86rem] text-ink-soft">
          {parts.map((p, i) => (
            <span key={i}>
              <b className="mr-[3px] font-display font-semibold text-accent-deep">{p.n}</b>
              {p.label}
            </span>
          ))}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-center gap-2.5">
        <span className="text-[.98rem] text-ink-soft">
          {t.bornDay(t.dows[c.dow])}
        </span>
        <span className="rounded-full bg-gold px-4 py-[5px] font-display text-[.95rem] text-[#3a2400] shadow-gold-md">
          {t.ageLine(pick.age, pick.count)}
        </span>
      </div>

      {pick.animals.length > 1 && (
        <p className="mb-2.5 text-[.85rem] italic text-accent-deep">{t.overlapNote} {t.mainNote}</p>
      )}

      <div className="flex flex-col gap-3">
        {pick.animals.map((a) => {
          const isMain = a.id === pick.main.id;
          return (
          <div
            key={a.id}
            data-reveal=""
            className={`flex items-center gap-4 rounded-[20px] border bg-surface-soft px-[22px] py-5 text-left shadow-card ${
              isMain ? "border-gold" : "border-cream-deep opacity-70"
            }`}
          >
            <span className="flex-none animate-pulse-slow text-[3.4rem] leading-none">{a.emoji}</span>
            <div>
              <span className="mb-1 flex items-center gap-2 font-display text-[1.5rem] text-ink">
                {tr(a.name, lang)}
                {isMain && pick.animals.length > 1 && (
                  <span className="rounded-full bg-gold px-2.5 py-0.5 font-body text-[.75rem] text-[#3a2400]">
                    {t.mainLabel}
                  </span>
                )}
              </span>
              <p className="text-[1.02rem] leading-[1.55] text-ink">{tr(a.desc, lang)}</p>
              {isMain && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[.86rem] text-ink-soft">
                  <span>{t.pairsLabel}</span>
                  <span className="rounded-full border border-gold/60 bg-gold/15 px-2.5 py-0.5 text-ink">
                    {pick.pair.emoji} {tr(pick.pair.name, lang)}
                  </span>
                </div>
              )}
            </div>
          </div>
          );
        })}
      </div>

      <div className="mt-4 flex justify-center">
        <BirthdayShare lang={lang} buildData={shareData} />
      </div>

      {/* วันเกิดถูกกับวันไหน + เลขมงคล + วิธีทำบุญ (เลขวันอยู่ในหลักที่ 3 ของรหัสอยู่แล้ว) */}
      <DayMatch key={c.d3} d3={c.d3} lang={lang} />

      {/* เลขวันเกิด + เลขของสัตว์คู่ (วนอยู่ใน 1-7) */}
      <div className="mt-6 text-center">
        <span className="text-[.82rem] tracking-[.04em] text-ink-soft">{t.shiftLabel}</span>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2 font-display text-ink">
          <span className="text-[1.3rem] tracking-[.12em] text-ink-soft">{c.code}</span>
          <span className="rounded-full bg-gold/15 px-3 py-1 text-[1rem] text-accent-deep">
            + {shifted.add} {pick.pair.emoji} {tr(pick.pair.name, lang)}
          </span>
        </div>
        {/* 3 เลข : เลขหลังบวกคู่ แล้ว +1 อีก 2 รอบ */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 font-display text-ink">
          {shifted.codes.map((code, i) => (
            <span key={i} className="flex items-center gap-2">
              {i > 0 && <span className="text-[.95rem] text-ink-soft">+1 →</span>}
              <span className="rounded-[12px] border border-gold bg-surface px-3 py-2 text-[1.8rem] leading-none tracking-[.12em] shadow-card">
                {code}
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* ความหมายของแต่ละหลัก ครบทั้ง 3 เลข */}
      {shifted.codes.map((code) => (
        <div
          key={code}
          data-reveal=""
          className="mt-4 rounded-[20px] border border-cream-deep bg-surface-soft px-[22px] py-5 text-left shadow-card"
        >
          <h4 className="mb-3 font-display text-[1.05rem] font-semibold text-accent-deep">
            {t.meaningTitle(code)}
          </h4>
          <div className="flex flex-col gap-3.5">
            {code.split("").map((d, i) => (
              <div key={i} className="flex items-start gap-3">
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-gold font-display text-[1.3rem] text-[#3a2400] shadow-gold-sm">
                  {d}
                </span>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {tr(NUMBER_MEANING[d], lang).map((m) => (
                    <span
                      key={m}
                      className="rounded-full border border-cream-deep bg-surface px-2.5 py-0.5 text-[.88rem] text-ink"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      <h3 className="mb-3 mt-6 font-display text-[1.1rem] font-semibold text-accent-deep">
        {t.tableTitle}
      </h3>

      {/* ตาราง 3x3 : ช่องกลางเว้นว่าง + เส้นโยงสัตว์คู่ทับด้านบน */}
      <div data-reveal="" className="relative mx-auto grid max-w-[340px] grid-cols-3 gap-2.5">
        {Array.from({ length: 9 }, (_, i) => i + 1).map((pos) => {
          if (pos === 5) {
            return (
              <div
                key={pos}
                className="aspect-square rounded-2xl border border-dashed border-[rgba(255,215,120,.35)] opacity-40"
              />
            );
          }
          const a = ANIMALS.find((x) => x.pos === pos);
          const on = hitPos.includes(pos);
          return (
            <div
              key={pos}
              className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border px-1 py-2 [transition:transform_.2s_ease,box-shadow_.2s_ease] ${
                on
                  ? "-translate-y-[3px] border-gold bg-animal-on shadow-gold-lg"
                  : "border-cream-deep bg-card-bg"
              }`}
            >
              <span className="text-[1.5rem] leading-none">{a.emoji}</span>
              <span className="text-[.88rem] text-ink">{tr(a.name, lang)}</span>
            </div>
          );
        })}

        <svg
          viewBox="0 0 340 340"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            {["mine", "other"].map((k) => (
              <marker
                key={k}
                id={"arrow-" + k}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M0 0 L10 5 L0 10 z" className={k === "mine" ? "fill-gold" : "fill-ink-soft"} />
              </marker>
            ))}
          </defs>
          {Object.entries(PAIR).map(([x, y]) => {
            const [x1, y1] = cellCenter(ANIMALS.find((a) => a.id === x).pos);
            let [x2, y2] = cellCenter(ANIMALS.find((a) => a.id === y).pos);
            // หยุดหัวลูกศรก่อนถึงกลางช่องปลายทาง จะได้ไม่ทับ emoji
            const len = Math.hypot(x2 - x1, y2 - y1);
            x2 -= ((x2 - x1) / len) * 34;
            y2 -= ((y2 - y1) / len) * 34;
            const mine = x === pick.main.id;
            return (
              <line
                key={x}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                markerEnd={`url(#arrow-${mine ? "mine" : "other"})`}
                className={mine ? "stroke-gold" : "stroke-ink-soft"}
                strokeWidth={mine ? 3 : 1.5}
                strokeOpacity={mine ? 0.9 : 0.35}
                strokeDasharray={mine ? undefined : "4 4"}
                strokeLinecap="round"
              />
            );
          })}
        </svg>
      </div>
      <p className="mt-3 text-center text-[.82rem] text-ink-soft">{t.pairsNote}</p>
    </div>
  );
}

export default function BirthdaySection() {
  const { lang } = useApp();
  const { charge } = useWallet();
  const t = BIRTH_TEXT[lang];

  const [selected, setSelected] = useState(null);
  const [reading, setReading] = useState(null);
  const [gender, setGender] = useState("f");
  const [needDate, setNeedDate] = useState(false);
  const [noTokens, setNoTokens] = useState(false);
  const [busy, setBusy] = useState(false);
  const charging = useRef(false);
  const resultRef = useRef(null);

  useEffect(() => {
    const saved = localStorage.getItem(STORE.gender);
    if (saved === "m" || saved === "f") setGender(saved);
  }, []);

  function chooseGender(g) {
    setGender(g);
    localStorage.setItem(STORE.gender, g);
  }

  async function reveal(e) {
    e?.preventDefault(); // กันไม่ให้ฟอร์มโหลดหน้าใหม่ (กรณีกด Enter)
    if (!selected) {
      setReading(null);
      setNeedDate(true);
      return;
    }
    setNeedDate(false);

    // หักโทเคนก่อนเปิดคำทำนาย (ระบบคิดเงินปิดอยู่จะข้ามไป)
    if (charging.current) return; // กันกดซ้ำระหว่างรอหักโทเคน
    charging.current = true;
    setBusy(true);
    const paid = await charge("birthday");
    charging.current = false;
    setBusy(false);
    if (!paid) {
      setReading(null);
      setNoTokens(true);
      return;
    }
    setNoTokens(false);
    setReading({ day: selected.day, month: selected.month, year: selected.year });
    trackEvent("birthday"); // เก็บสถิติการดูดวง
    setTimeout(
      () => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
      0
    );
  }

  return (
    // z-10 (ไม่ใช่ z-1 เหมือนส่วนอื่น) เพราะปฏิทินที่เด้งลงมาต้องอยู่เหนือ footer
    // ถ้าใช้ z-1 เท่ากัน footer จะอยู่หลังใน DOM เลยทับปฏิทินแล้วกินคลิกวันที่ไปด้วย
    <section className="relative z-10 mx-auto mt-6 max-w-reading animate-fade-in-lg px-5 pb-10">
      <form
        onSubmit={reveal}
        noValidate
        className="rounded-[22px] border border-cream-deep bg-surface px-[22px] py-6 shadow-form"
      >
        <div className="flex flex-col gap-1.5 text-left">
          <span id="birth-label" className="pl-1 text-[.82rem] text-ink-soft">
            {t.birthdate}
          </span>
          <BirthCalendar selected={selected} onSelect={setSelected} labelledBy="birth-label" invalid={needDate} />
        </div>

        <div className="mt-4 flex flex-col gap-1.5">
          <span id="gender-label" className="pl-1 text-left text-[.82rem] text-ink-soft">{t.genderLabel}</span>
          <div role="group" aria-labelledby="gender-label" className="grid grid-cols-2 gap-1 rounded-full border border-cream-deep bg-field p-1">
            {[
              { g: "f", label: t.female },
              { g: "m", label: t.male },
            ].map((o) => (
              <button
                key={o.g}
                type="button"
                onClick={() => chooseGender(o.g)}
                aria-pressed={gender === o.g}
                className={`min-h-[40px] rounded-full px-5 py-[7px] text-[.94rem] transition-all duration-200 ${
                  gender === o.g ? "bg-accent-grad font-medium text-white shadow-accent" : "text-ink-soft hover:text-ink"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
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
        {needDate && <p id="birth-need" role="alert" className="mt-5 p-2 italic text-ink-soft">{t.needDate}</p>}
        {noTokens && <TokenShort className="mt-5 p-2" />}
        {reading && <Reading reading={reading} gender={gender} lang={lang} />}
      </div>
    </section>
  );
}
