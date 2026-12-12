"use client";

/* ส่วนหัวของหน้า "วันนี้": คำทักทายตามเวลา + ชื่อ · วันที่ (ปฏิทินพุทธศักราชสำหรับภาษาไทย) · ดวงจันทร์คืนนี้ · วันต่อเนื่อง */

import { CalendarDays, Flame, Moon } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { TODAY_TEXT } from "@/lib/todayText";
import { CALENDAR_TEXT } from "@/lib/calendarText";
import { lunarDate } from "@/lib/thaiCalendar";
import { localeOf } from "@/lib/i18n";
import MoonPhase, { useMoon } from "../fx/MoonPhase";
import { partOfDay } from "./todayLogic";

function formatDate(now, lang) {
  const loc = lang === "th" ? "th-TH-u-ca-buddhist" : localeOf(lang);
  try {
    return new Intl.DateTimeFormat(loc, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
  } catch {
    return now.toDateString();
  }
}

const PILL = "inline-flex min-h-[34px] items-center gap-2 rounded-full bg-raised/75 px-3.5 py-1.5 text-caption font-medium text-ink shadow-e1 backdrop-blur";

export default function GreetingHero({ name, now, streak }) {
  const { lang } = useApp();
  const tx = TODAY_TEXT[lang];
  const moon = useMoon(lang);
  const part = partOfDay(now.getHours());
  const first = String(name || "").trim().split(/\s+/)[0];
  // วันพระ (ปฏิทินจันทรคติไทย — lib/thaiCalendar.js)
  const holy = !!lunarDate(now.getFullYear(), now.getMonth() + 1, now.getDate())?.holy;

  return (
    <section
      aria-labelledby="today-hello"
      className="relative overflow-hidden rounded-[28px] bg-card-bg px-5 py-5 shadow-e2 backdrop-blur-xl sm:px-8 sm:py-7"
      data-today-hero
    >
      {/* แสงฟ้ายามค่ำ — ตกแต่งเท่านั้น */}
      <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(closest-side,rgba(236,79,128,.22),transparent)]" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-28 right-24 h-64 w-64 rounded-full bg-[radial-gradient(closest-side,rgba(139,92,246,.2),transparent)]" />
      <span aria-hidden="true" className="pointer-events-none absolute -left-20 -top-20 h-56 w-56 rounded-full bg-[radial-gradient(closest-side,rgba(255,196,107,.16),transparent)]" />

      <div className="relative flex items-center justify-between gap-4 sm:gap-8">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-caption font-medium text-ink-soft sm:text-sm2">
            <CalendarDays aria-hidden="true" className="h-4 w-4 flex-none" strokeWidth={1.9} />
            <span data-today-date>{formatDate(now, lang)}</span>
          </p>
          <h1 id="today-hello" className="mt-1.5 font-display text-[1.65rem] font-semibold leading-[1.25] tracking-[-0.015em] text-ink sm:text-display">
            {tx.greetName(tx.greet[part], first)}
          </h1>
          <p className="mt-1 hidden max-w-[52ch] text-body text-ink-soft sm:block">{tx.sub[part]}</p>

          <div className="mt-3.5 flex flex-wrap items-center gap-2 sm:mt-5">
            {streak != null && (
              <span className={PILL} data-today-streak>
                <Flame aria-hidden="true" className="h-4 w-4 text-[#e0582f] dark:text-[#ff9a6b]" strokeWidth={2} />
                <span className="tabular-nums">{tx.streak(streak)}</span>
              </span>
            )}
            {holy && (
              <span className={`${PILL} !bg-[#fff1d6] !text-[#734500] dark:!bg-[#3d2c0c] dark:!text-[#ffd58a]`} data-today-holy-pill>
                <Moon aria-hidden="true" className="h-4 w-4 fill-[#f5b13d] text-[#c27c0e]" strokeWidth={2} />
                {CALENDAR_TEXT[lang].holyToday}
              </span>
            )}
            <span className={PILL}>
              <span aria-hidden="true" className="flex flex-none">
                <MoonPhase moon={moon} size={18} glow={false} />
              </span>
              <span>
                <span className="sr-only sm:not-sr-only">{tx.moonLabel} · </span>
                {moon?.label || " "}
              </span>
            </span>
          </div>
        </div>

        {/* ดวงจันทร์ใหญ่ (ตกแต่ง — ข้อความอยู่ในป้ายด้านซ้ายแล้ว) */}
        <div aria-hidden="true" className="relative hidden flex-none sm:block">
          <span className="absolute inset-[-30%] rounded-full bg-[radial-gradient(closest-side,rgba(255,200,240,.35),transparent)] motion-safe:animate-pulse-soft" />
          <MoonPhase moon={moon} size={120} className="relative lg:h-[136px] lg:w-[136px]" />
        </div>
        <div aria-hidden="true" className="relative flex-none self-start sm:hidden">
          <MoonPhase moon={moon} size={58} />
        </div>
      </div>
    </section>
  );
}
