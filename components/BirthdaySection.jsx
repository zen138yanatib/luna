"use client";

/* ดูดวงวันเดือนปีเกิด — เลข 3 หลัก + สัตว์ประจำตัวจากตาราง 8 สัตว์
   จอใหญ่: ฟอร์มอยู่ซ้าย (ติดจอ) ผลอยู่ขวา · มือถือ: ฟอร์มก่อน แล้วผลต่อด้านล่าง */

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Mars, Plus, Sparkles, Venus } from "lucide-react";
import BirthCalendar from "./BirthCalendar";
import { SavedToHistory } from "./history/HistoryHost";
import { ShareButton } from "./share/ShareSheet";
import DayMatch from "./DayMatch";
import { useApp } from "@/context/AppContext";
import { useWallet } from "@/context/WalletContext";
import TokenShort from "./ui/TokenShort";
import { Button, Card, DeckIcon, SectionTitle, Segmented } from "./ui/kit";
import { trackEvent } from "@/lib/api";
import { ANIMALS, BIRTH_TEXT, computeCode, NUMBER_MEANING, PAIR, pickAnimals, SHARE_TEXT, shiftCode, ZODIAC } from "@/lib/birthday";
import { saveHistory } from "@/lib/historyApi";
import { STORE } from "@/lib/config";
import { tr } from "@/lib/i18n";

// ตัวเลขใหญ่ไล่สีฟ้า-เขียวของหมวดวันเกิด (ธีมมืดใช้โทนสว่างขึ้น)
const CODE_INK =
  "bg-[linear-gradient(160deg,#0b7a70,#0369a1)] bg-clip-text text-transparent dark:bg-[linear-gradient(160deg,#5eead4,#7dd3fc)]";

// จุดกึ่งกลางของช่อง 1-9 ในพิกัด viewBox 0-340 (ตาราง max-w 340px, gap 10px)
const CELL = (340 - 2 * 10) / 3;
function cellCenter(pos) {
  const col = (pos - 1) % 3;
  const row = Math.floor((pos - 1) / 3);
  return [col * (CELL + 10) + CELL / 2, row * (CELL + 10) + CELL / 2];
}

// ตัวเลขในวงกลมเล็ก (ใช้ในรายการความหมาย)
function Digit({ n, className = "" }) {
  return (
    <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-full bg-gold font-display text-[1.2rem] font-semibold tabular-nums text-[#3a2400] shadow-gold-sm ${className}`}>
      {n}
    </span>
  );
}

function Reading({ reading, gender, lang, historyId }) {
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
  const bornLine = t.bornLine({ dow: t.dows[c.dow], day: reading.day, month: t.months[reading.month - 1], year: reading.year });

  // ผลนี้ในรูปเดียวกับแถวในประวัติ → รูปแชร์ (components/share/)
  const shareEntry = () => ({ type: "birthday", data: { d: reading.day, m: reading.month, y: reading.year, g: gender } });

  return (
    <div className="flex flex-col gap-5 text-left">
      {/* ---- ฮีโร่: เลข 3 หลัก ---- */}
      <Card as="section" aria-labelledby="birth-code-title" className="relative overflow-hidden text-center motion-safe:animate-fade-in-lg">
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 left-1/2 h-56 w-[120%] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(45,212,191,.28),transparent)] dark:bg-[radial-gradient(closest-side,rgba(45,212,191,.2),transparent)]" />
        <div className="relative">
          <p className="text-overline uppercase text-ink-soft">{t.reportOverline}</p>
          <h2 id="birth-code-title" className="mt-1 font-display text-h3 text-ink">
            {t.codeLabel}
          </h2>
          <p className="mt-0.5 text-sm2 text-ink-soft">{bornLine}</p>

          <div className="mt-5 flex justify-center gap-2.5 sm:gap-3" aria-label={c.code} role="img">
            {c.code.split("").map((d, i) => (
              <span
                key={i}
                className="flex h-[92px] w-[76px] items-center justify-center rounded-[20px] bg-raised shadow-e1 motion-safe:animate-pop-in sm:h-[104px] sm:w-[84px]"
                style={{ animationDelay: `${120 + i * 110}ms` }}
              >
                <span className={`font-display text-[3.4rem] font-semibold leading-none tabular-nums sm:text-[3.9rem] ${CODE_INK}`}>{d}</span>
              </span>
            ))}
          </div>

          {/* ที่มาของแต่ละหลัก */}
          <ul className="mx-auto mt-4 grid max-w-[420px] grid-cols-3 gap-2">
            {parts.map((p, i) => (
              <li key={i} className="rounded-[14px] bg-raised/60 px-2 py-2 shadow-e1">
                <span className="block font-display text-h3 tabular-nums text-ink">{p.n}</span>
                <span className="block text-caption text-ink-soft">{p.label}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gold/20 px-3.5 py-1.5 text-sm2 font-medium text-ink">
              <Sparkles aria-hidden="true" className="h-4 w-4 text-[#a4650a] dark:text-gold" strokeWidth={1.9} />
              {t.ageLine(pick.age, pick.count)}
            </span>
          </div>

          <div className="mt-5 flex justify-center">
            <ShareButton getEntry={shareEntry} label={(SHARE_TEXT[lang] || SHARE_TEXT.en).button} />
          </div>
          <SavedToHistory id={historyId} className="mt-3" />
        </div>
      </Card>

      {/* ---- สัตว์ประจำตัว ---- */}
      <Card as="section" aria-labelledby="birth-animal-title" data-reveal="">
        <SectionTitle overline={t.bornDay(t.dows[c.dow])} title={<span id="birth-animal-title">{t.animalTitle}</span>} />
        {pick.animals.length > 1 && <p className="mb-3 text-sm2 text-ink-soft">{t.overlapNote} {t.mainNote}</p>}
        <div className="flex flex-col gap-3">
          {pick.animals.map((a) => {
            const isMain = a.id === pick.main.id;
            return (
              <div
                key={a.id}
                className={`flex items-start gap-4 rounded-[20px] p-4 sm:p-5 ${
                  isMain ? "bg-raised shadow-e2 ring-1 ring-gold/70" : "bg-raised/50 shadow-e1"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-[68px] w-[68px] flex-none items-center justify-center rounded-[18px] text-[2.6rem] leading-none ${
                    isMain ? "bg-[linear-gradient(160deg,#fff4d6,#ffe1b3)] dark:bg-[linear-gradient(160deg,#4a3410,#2c1f0a)]" : "bg-hover"
                  }`}
                >
                  {a.emoji}
                </span>
                <div className="min-w-0">
                  <h3 className="flex flex-wrap items-center gap-2 font-display text-h2 text-ink">
                    {tr(a.name, lang)}
                    {isMain && pick.animals.length > 1 && (
                      <span className="rounded-full bg-gold px-2.5 py-0.5 font-body text-caption font-semibold text-[#3a2400]">{t.mainLabel}</span>
                    )}
                  </h3>
                  <p className={`mt-1 text-body ${isMain ? "text-ink" : "text-ink-soft"}`}>{tr(a.desc, lang)}</p>
                  {isMain && (
                    <p className="mt-2.5 flex flex-wrap items-center gap-1.5 text-sm2 text-ink-soft">
                      {t.pairsLabel}
                      <span className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-2.5 py-0.5 font-medium text-ink">
                        <span aria-hidden="true">{pick.pair.emoji}</span> {tr(pick.pair.name, lang)}
                      </span>
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* วันเกิดถูกกับวันไหน + เลขมงคล + วิธีทำบุญ (เลขวันอยู่ในหลักที่ 3 ของรหัสอยู่แล้ว) */}
      <DayMatch key={c.d3} d3={c.d3} lang={lang} />

      {/* ---- เลขหลังบวกสัตว์คู่ + ความหมาย ---- */}
      <Card as="section" aria-labelledby="birth-num-title" data-reveal="">
        <SectionTitle overline={t.numbersOverline} title={<span id="birth-num-title">{t.shiftLabel}</span>} />
        <div className="flex flex-wrap items-center gap-2 text-sm2 text-ink-soft">
          <span className="font-display text-h3 tabular-nums tracking-[.12em] text-ink">{c.code}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-3 py-1 font-medium text-ink">
            <Plus aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.2} />
            <span className="tabular-nums">{shifted.add}</span>
            <span aria-hidden="true">{pick.pair.emoji}</span> {tr(pick.pair.name, lang)}
          </span>
        </div>

        {/* 3 เลข : เลขหลังบวกคู่ แล้ว +1 อีก 2 รอบ */}
        <ol className="mt-4 flex flex-wrap items-center gap-2">
          {shifted.codes.map((code, i) => (
            <li key={i} className="flex items-center gap-2">
              {i > 0 && (
                <span className="inline-flex items-center gap-0.5 text-caption text-ink-soft">
                  +1 <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
                </span>
              )}
              <span className="rounded-[14px] bg-raised px-3.5 py-2 font-display text-[1.6rem] font-semibold leading-none tabular-nums tracking-[.1em] text-ink shadow-e1">
                {code}
              </span>
            </li>
          ))}
        </ol>

        {/* ความหมายของแต่ละหลัก ครบทั้ง 3 เลข */}
        <div className="mt-5 grid gap-3">
          {shifted.codes.map((code) => (
            <div key={code} className="rounded-[20px] bg-raised/60 p-4 shadow-e1 sm:p-5">
              <h3 className="mb-3 font-display text-h3 text-ink">{t.meaningTitle(code)}</h3>
              <div className="flex flex-col gap-3">
                {code.split("").map((d, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <Digit n={d} />
                    <ul className="flex flex-wrap gap-1.5 pt-1.5">
                      {tr(NUMBER_MEANING[d], lang).map((m) => (
                        <li key={m} className="rounded-full bg-hover px-2.5 py-0.5 text-sm2 text-ink shadow-e1">
                          {m}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* ---- ตาราง 3x3 : ช่องกลางเว้นว่าง + เส้นโยงสัตว์คู่ทับด้านบน ---- */}
      <Card as="section" aria-labelledby="birth-table-title" data-reveal="">
        <SectionTitle overline={t.tableOverline} title={<span id="birth-table-title">{t.tableTitle}</span>} />
        <div className="relative mx-auto grid max-w-[340px] grid-cols-3 gap-2.5">
          {Array.from({ length: 9 }, (_, i) => i + 1).map((pos) => {
            if (pos === 5) {
              return (
                <div key={pos} aria-hidden="true" className="flex aspect-square items-center justify-center rounded-[18px] border border-dashed border-line-strong">
                  <DeckIcon deck="birthday" size={36} iconSize={18} className="opacity-70" />
                </div>
              );
            }
            const a = ANIMALS.find((x) => x.pos === pos);
            const on = hitPos.includes(pos);
            return (
              <div
                key={pos}
                className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-[18px] px-1 py-2 transition-transform duration-200 ${
                  on ? "-translate-y-[3px] bg-animal-on shadow-gold-lg ring-2 ring-gold" : "bg-raised/70 shadow-e1"
                }`}
              >
                <span aria-hidden="true" className="text-[1.6rem] leading-none">
                  {a.emoji}
                </span>
                <span className={`text-sm2 ${on ? "font-semibold text-[#2a1a00] dark:text-ink" : "text-ink"}`}>{tr(a.name, lang)}</span>
              </div>
            );
          })}

          <svg viewBox="0 0 340 340" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <defs>
              {["mine", "other"].map((k) => (
                <marker key={k} id={"arrow-" + k} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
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
                  strokeOpacity={mine ? 0.95 : 0.35}
                  strokeDasharray={mine ? undefined : "4 4"}
                  strokeLinecap="round"
                />
              );
            })}
          </svg>
        </div>
        <p className="mt-4 text-center text-caption text-ink-soft">{t.pairsNote}</p>
      </Card>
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
  const [historyId, setHistoryId] = useState(null);
  const charging = useRef(false);
  const saveSeq = useRef(0);
  const resultRef = useRef(null);

  useEffect(() => {
    const saved = localStorage.getItem(STORE.gender);
    if (saved === "m" || saved === "f") setGender(saved);
  }, []);

  function chooseGender(g) {
    setGender(g);
    localStorage.setItem(STORE.gender, g);
  }

  function pickDate(d) {
    setSelected(d);
    setNeedDate(false);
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
    // บันทึกลงประวัติ (ไม่รอ — ผลแสดงทันที)
    const my = ++saveSeq.current;
    setHistoryId(null);
    saveHistory({ type: "birthday", data: { d: selected.day, m: selected.month, y: selected.year, g: gender }, lang }).then(
      (item) => my === saveSeq.current && setHistoryId(item?.id || null)
    );
    navigator.vibrate?.(10);
    trackEvent("birthday"); // เก็บสถิติการดูดวง
    setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }

  return (
    // z-10 (ไม่ใช่ z-1 เหมือนส่วนอื่น) เพราะปฏิทินที่เด้งลงมาต้องอยู่เหนือ footer
    // ถ้าใช้ z-1 เท่ากัน footer จะอยู่หลังใน DOM เลยทับปฏิทินแล้วกินคลิกวันที่ไปด้วย
    <section className="relative z-10 mx-auto w-full max-w-[1080px] px-5 pb-12 sm:px-8 motion-safe:animate-fade-in-lg">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <form onSubmit={reveal} noValidate className="relative z-[2] lg:sticky lg:top-6">
          <Card pad="p-4 sm:p-6" className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 text-left">
              <span id="birth-label" className="pl-1 text-sm2 font-medium text-ink-soft">
                {t.birthdate}
              </span>
              <BirthCalendar selected={selected} onSelect={pickDate} labelledBy="birth-label" invalid={needDate} />
            </div>

            <div className="flex flex-col gap-2 text-left">
              <span id="gender-label" aria-hidden="true" className="pl-1 text-sm2 font-medium text-ink-soft">
                {t.genderLabel}
              </span>
              <Segmented
                label={t.genderLabel}
                value={gender}
                onChange={chooseGender}
                className="grid w-full grid-cols-2 [&>button]:justify-center"
                options={[
                  { id: "f", label: t.female, icon: Venus },
                  { id: "m", label: t.male, icon: Mars },
                ]}
              />
            </div>

            <Button type="submit" variant="primary" size="lg" block icon={Sparkles} loading={busy} disabled={busy}>
              {t.reveal}
            </Button>
          </Card>
        </form>

        <div ref={resultRef} className="min-w-0 scroll-mt-24">
          {needDate && (
            <p id="birth-need" role="alert" className="mb-4 rounded-[16px] bg-rev-bg px-4 py-3 text-sm2 text-ink shadow-e1">
              {t.needDate}
            </p>
          )}
          {noTokens && <TokenShort className="mb-4 p-2" />}
          {reading ? (
            <Reading reading={reading} gender={gender} lang={lang} historyId={historyId} />
          ) : (
            // ยังไม่ได้ดูดวง: จอใหญ่โชว์กรอบว่างที่ออกแบบไว้ · มือถือไม่ต้อง (ให้ฟอร์มเป็นจุดเด่น)
            <Card className="hidden flex-col items-center px-8 py-14 text-center lg:flex">
              <DeckIcon deck="birthday" size={56} iconSize={26} />
              <h2 className="mt-4 font-display text-h2 text-ink">{t.emptyTitle}</h2>
              <p className="mt-1.5 max-w-[44ch] text-sm2 text-ink-soft">{t.emptyBody}</p>
              <div aria-hidden="true" className="mt-6 flex gap-2.5">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="skel h-[72px] w-[60px] !rounded-[18px]" style={{ "--skel-delay": `${i * 0.18}s` }} />
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </section>
  );
}
