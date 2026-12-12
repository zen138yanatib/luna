"use client";

/* ปฏิทินมงคลของวันนี้ (หน้า "วันนี้"): วันขึ้น/แรม · ป้ายวันพระ/วันสำคัญ/กาลโยค · สีมงคล · คะแนนฤกษ์
   ปุ่มเปิดปฏิทินทั้งเดือน (AuspiciousCalendar — โหลดเมื่อกดเท่านั้น) */

import { useState } from "react";
import dynamic from "next/dynamic";
import { CalendarDays, Moon } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { CALENDAR_TEXT } from "@/lib/calendarText";
import { dayInfo, nextHolyDay } from "@/lib/thaiCalendar";
import { Button, Card, SectionTitle } from "../ui/kit";
import { Badge, DayBadges, LuckyColors, lunarText, Stars } from "./auspiciousUi";

const AuspiciousCalendar = dynamic(() => import("./AuspiciousCalendar"), { ssr: false });

export default function AuspiciousCard({ now }) {
  const { lang } = useApp();
  const tx = CALENDAR_TEXT[lang];
  const [open, setOpen] = useState(false);
  const today = { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
  const info = dayInfo(today.y, today.m, today.d);
  const next = info.holy ? null : nextHolyDay(today.y, today.m, today.d);

  return (
    <Card as="section" aria-labelledby="today-cal-title" className="relative overflow-hidden" data-today-calendar>
      <span aria-hidden="true" className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full bg-[radial-gradient(closest-side,rgba(245,177,61,.2),transparent)]" />

      <div className="relative grid gap-5 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:gap-8">
        <div className="min-w-0">
          <SectionTitle overline={tx.overline} title={<span id="today-cal-title">{lunarText(info.lunar, tx)}</span>} className="!mb-2" />
          {info.lunar && <p className="text-caption text-ink-soft">{tx.animals[info.lunar.animal]}</p>}

          <div className="mt-3 flex flex-wrap gap-1.5">
            {info.holy ? (
              <Badge tone="holy" icon={Moon} className="!text-sm2" data-today-holy>
                {tx.holyToday}
              </Badge>
            ) : info.holyEve ? (
              <Badge tone="holy" icon={Moon}>
                {tx.holyTomorrow}
              </Badge>
            ) : next ? (
              <span className="inline-flex min-h-[28px] items-center gap-1.5 rounded-full bg-raised/80 px-2.5 py-1 text-caption font-medium text-ink-soft shadow-e1">
                <Moon aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
                {tx.nextHoly(next.inDays)}
              </span>
            ) : null}
          </div>
          {(info.holidays.length > 0 || Object.values(info.flags).some(Boolean)) && (
            <div className="mt-1.5">
              <DayBadges info={{ ...info, holy: false }} tx={tx} />
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-overline uppercase text-ink-soft">{tx.ratingTitle}</span>
            <Stars value={info.rating} tx={tx} />
          </div>

          <Button variant="secondary" size="sm" icon={CalendarDays} onClick={() => setOpen(true)} className="mt-4" data-today-calendar-open>
            {tx.openCalendar}
          </Button>
        </div>

        <div className="min-w-0">
          <p className="mb-2 text-overline uppercase text-ink-soft">{tx.colorsTitle}</p>
          <LuckyColors colors={info.colors} lang={lang} tx={tx} compact />
          <p className="mt-3 text-caption text-ink-soft">{tx.disclaimer}</p>
        </div>
      </div>

      {open && <AuspiciousCalendar today={today} onClose={() => setOpen(false)} />}
    </Card>
  );
}
