"use client";

/* ดูดวงวันเดือนปีเกิด — เลข 3 หลัก + สัตว์ประจำตัวจากตาราง 8 สัตว์ */

import { useEffect, useRef, useState } from "react";
import BirthCalendar from "./BirthCalendar";
import { useApp } from "@/context/AppContext";
import { trackEvent } from "@/lib/api";
import { ANIMALS, BIRTH_TEXT, computeCode, pickAnimals, ZODIAC } from "@/lib/birthday";
import { STORE } from "@/lib/config";

function Reading({ reading, gender, lang }) {
  const t = BIRTH_TEXT[lang];
  const c = computeCode(reading.day, reading.month, reading.year);
  const pick = pickAnimals(reading, gender);
  const hitPos = pick.animals.map((a) => a.pos);

  // คำอธิบายของแต่ละหลัก
  const zName = lang === "th" ? t.yearOf + ZODIAC[c.zi].th : t.yearOf + " " + ZODIAC[c.zi].en;
  const parts = [
    { n: c.d1, label: zName },
    { n: c.d2, label: t.months[reading.month - 1] },
    { n: c.d3, label: (lang === "th" ? "วัน" : "") + t.dows[c.dow] },
  ];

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
          {t.bornOn} {t.dows[c.dow]}
        </span>
        <span className="rounded-full bg-gold px-4 py-[5px] font-display text-[.95rem] text-white shadow-gold-md">
          {t.ageLine(pick.age, pick.count)}
        </span>
      </div>

      {pick.animals.length > 1 && (
        <p className="mb-2.5 text-[.85rem] italic text-accent-deep">{t.overlapNote}</p>
      )}

      <div className="flex flex-col gap-3">
        {pick.animals.map((a) => (
          <div
            key={a.id}
            className="flex items-center gap-4 rounded-[20px] border border-cream-deep bg-surface-soft px-[22px] py-5 text-left shadow-card"
          >
            <span className="flex-none animate-pulse-slow text-[3.4rem] leading-none">{a.emoji}</span>
            <div>
              <span className="mb-1 block font-display text-[1.5rem] text-ink">{a.name[lang]}</span>
              <p className="text-[1.02rem] leading-[1.55] text-ink">{a.desc[lang]}</p>
            </div>
          </div>
        ))}
      </div>

      <h3 className="mb-3 mt-6 font-display text-[1.1rem] font-semibold text-accent-deep">
        {t.tableTitle}
      </h3>

      {/* ตาราง 3x3 : ช่องกลางเว้นว่าง */}
      <div className="mx-auto grid max-w-[340px] grid-cols-3 gap-2.5">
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
              <span className="text-[.88rem] text-ink">{a.name[lang]}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function BirthdaySection() {
  const { lang } = useApp();
  const t = BIRTH_TEXT[lang];

  const [selected, setSelected] = useState(null);
  const [reading, setReading] = useState(null);
  const [gender, setGender] = useState("f");
  const [needDate, setNeedDate] = useState(false);
  const resultRef = useRef(null);

  useEffect(() => {
    const saved = localStorage.getItem(STORE.gender);
    if (saved === "m" || saved === "f") setGender(saved);
  }, []);

  function chooseGender(g) {
    setGender(g);
    localStorage.setItem(STORE.gender, g);
  }

  function reveal(e) {
    e?.preventDefault(); // กันไม่ให้ฟอร์มโหลดหน้าใหม่ (กรณีกด Enter)
    if (!selected) {
      setReading(null);
      setNeedDate(true);
      return;
    }
    setNeedDate(false);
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
          <label className="pl-1 text-[.82rem] text-ink-soft">{t.birthdate}</label>
          <BirthCalendar selected={selected} onSelect={setSelected} />
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="pl-1 text-[.82rem] text-ink-soft">{t.genderLabel}</span>
          <div className="inline-flex gap-1 rounded-full bg-cream p-1 dark:bg-field">
            {[
              { g: "f", label: t.female },
              { g: "m", label: t.male },
            ].map((o) => (
              <button
                key={o.g}
                type="button"
                onClick={() => chooseGender(o.g)}
                className={`rounded-full px-5 py-[7px] text-[.94rem] transition-all duration-200 ${
                  gender === o.g
                    ? "bg-accent-deep text-white shadow-[0_3px_10px_rgba(217,154,134,.4)]"
                    : "text-ink-soft"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          className="mt-4 w-full rounded-[14px] bg-accent-grad p-[13px] font-display text-[1.1rem] text-white shadow-accent-btn [transition:transform_.15s_ease,box-shadow_.2s_ease] hover:-translate-y-0.5 hover:shadow-accent-btn-hover active:translate-y-0 active:scale-[.98]"
        >
          {t.reveal}
        </button>
      </form>

      <div ref={resultRef}>
        {needDate && <p className="mt-5 p-2 italic text-ink-soft">{t.needDate}</p>}
        {reading && <Reading reading={reading} gender={gender} lang={lang} />}
      </div>
    </section>
  );
}
