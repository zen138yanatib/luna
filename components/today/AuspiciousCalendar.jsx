"use client";

/* =====================================================================
   ปฏิทินมงคลไทยทั้งเดือน (หน้าต่างซ้อน — มือถือเป็นแผ่นล่าง)
   • ตารางวันที่ 7 คอลัมน์: วันขึ้น/แรม ทุกวัน · วันพระ (วงทอง + ดวงจันทร์) · วันสำคัญ (จุดม่วง)
     ธงชัย/อธิบดี (ขีดเขียว) · อุบาทว์/โลกาวินาศ (ขีดแดง)
   • เลือกวัน → รายละเอียดด้านล่าง (จันทรคติ ปีนักษัตร ประเภทปี กาลโยค สีมงคล คะแนนฤกษ์)
   • ปุ่มลูกศรเลื่อนวัน (roving tabindex) · ← → ↑ ↓ ข้ามเดือนได้ · Home/End = ต้น/ท้ายเดือน
   ===================================================================== */

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Moon } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { CALENDAR_TEXT } from "@/lib/calendarText";
import { CAL_RANGE, dayInfo, dayNumber, fromDayNumber } from "@/lib/thaiCalendar";
import { Button, IconButton } from "../ui/kit";
import Modal from "../ui/Modal";
import { DayBadges, formatDay, LuckyColors, lunarText, Stars } from "./auspiciousUi";

const cx = (...a) => a.filter(Boolean).join(" ");
const MIN_DAY = dayNumber(CAL_RANGE.from.y, CAL_RANGE.from.m, CAL_RANGE.from.d);
const MAX_DAY = dayNumber(CAL_RANGE.toYear, 10, 31);
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

function monthCells(y, m) {
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const cells = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= daysIn(y, m); d++) cells.push(dayInfo(y, m, d));
  return cells;
}

export default function AuspiciousCalendar({ today, onClose }) {
  const { lang } = useApp();
  const tx = CALENDAR_TEXT[lang];
  const [sel, setSel] = useState(today); // { y, m, d }
  const gridRef = useRef(null);
  const focusSel = useRef(false);

  const cells = useMemo(() => monthCells(sel.y, sel.m), [sel.y, sel.m]);
  const info = useMemo(() => dayInfo(sel.y, sel.m, sel.d), [sel]);
  const isToday = (c) => c && c.y === today.y && c.m === today.m && c.d === today.d;

  // หลังกดลูกศร ย้ายโฟกัสไปที่วันที่เลือกใหม่ (รวมถึงตอนข้ามเดือน)
  useEffect(() => {
    if (!focusSel.current) return;
    focusSel.current = false;
    gridRef.current?.querySelector('[aria-pressed="true"]')?.focus();
  }, [sel]);

  const goDay = (n) => {
    const c = Math.min(MAX_DAY, Math.max(MIN_DAY, n));
    setSel(fromDayNumber(c));
  };
  const shiftMonth = (k) => {
    const first = new Date(Date.UTC(sel.y, sel.m - 1 + k, 1));
    const y = first.getUTCFullYear();
    const m = first.getUTCMonth() + 1;
    goDay(dayNumber(y, m, Math.min(sel.d, daysIn(y, m))));
  };
  const onKey = (e) => {
    const n = dayNumber(sel.y, sel.m, sel.d);
    const map = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    let to = null;
    if (e.key in map) to = n + map[e.key];
    else if (e.key === "Home") to = dayNumber(sel.y, sel.m, 1);
    else if (e.key === "End") to = dayNumber(sel.y, sel.m, daysIn(sel.y, sel.m));
    else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      focusSel.current = true;
      return shiftMonth(e.key === "PageUp" ? -1 : 1);
    }
    if (to == null) return;
    e.preventDefault();
    focusSel.current = true;
    goDay(to);
  };

  const monthTitle = formatDay({ ...sel, d: 1 }, lang, { month: "long", year: "numeric" });
  const l = info.lunar;
  const atMin = dayNumber(sel.y, sel.m, 1) <= MIN_DAY;
  const atMax = dayNumber(sel.y, sel.m, daysIn(sel.y, sel.m)) >= MAX_DAY;

  return (
    <Modal onClose={onClose} title={tx.calendarTitle} closeLabel={lang === "th" ? "ปิด" : lang === "zh" ? "关闭" : lang === "ja" ? "閉じる" : "Close"} size="lg">
      <div data-cal-modal>
        {/* หัวเดือน */}
        <div className="flex items-center justify-between gap-2">
          <IconButton icon={ChevronLeft} label={tx.prevMonth} variant="secondary" onClick={() => shiftMonth(-1)} disabled={atMin} data-cal-prev />
          <p className="min-w-0 flex-1 text-center font-display text-h2 text-ink" aria-live="polite" data-cal-month>
            {monthTitle}
          </p>
          <IconButton icon={ChevronRight} label={tx.nextMonth} variant="secondary" onClick={() => shiftMonth(1)} disabled={atMax} data-cal-next />
        </div>
        <div className="mt-2 flex justify-center">
          <Button variant="ghost" size="sm" onClick={() => setSel(today)} data-cal-today>
            {tx.today}
          </Button>
        </div>

        {/* ตารางวัน */}
        <div className="mt-2 grid grid-cols-7 gap-1 text-center" aria-hidden="true">
          {tx.weekdaysShort.map((w, i) => (
            <span key={w + i} className={cx("py-1 text-caption font-semibold", i === 0 ? "text-[#c8324f] dark:text-[#ff8fa3]" : "text-ink-soft")}>
              {w}
            </span>
          ))}
        </div>
        <div ref={gridRef} role="group" aria-label={monthTitle} onKeyDown={onKey} className="grid grid-cols-7 gap-1" data-cal-grid>
          {cells.map((c, i) => {
            if (!c) return <span key={`b${i}`} />;
            const selected = c.d === sel.d;
            const good = c.flags.thongchai || c.flags.athibodi;
            const bad = c.flags.ubat || c.flags.lokawinat;
            const label = [
              formatDay(c, lang),
              c.lunar ? lunarText(c.lunar, tx) : "",
              c.holy ? tx.holyDay : "",
              ...c.holidays.map((h) => tx.holidays[h]),
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <button
                key={c.d}
                type="button"
                tabIndex={selected ? 0 : -1}
                aria-pressed={selected}
                aria-label={label}
                aria-current={isToday(c) ? "date" : undefined}
                onClick={() => setSel({ y: c.y, m: c.m, d: c.d })}
                data-cal-day={c.d}
                data-holy={c.holy ? c.lunar.holy : undefined}
                className={cx(
                  "relative flex min-h-[54px] flex-col items-center justify-start rounded-[12px] px-0.5 pb-1 pt-1.5 outline-none transition-[background-color,box-shadow] duration-150 sm:min-h-[60px]",
                  selected ? "bg-inverse text-on-inverse shadow-e2" : isToday(c) ? "bg-accent/15 text-ink shadow-[inset_0_0_0_1.5px_rgb(var(--accent-fill-rgb))]" : "text-ink hover:bg-hover",
                  !selected && c.holy && "shadow-[inset_0_0_0_1.5px_rgba(196,124,14,.55)] dark:shadow-[inset_0_0_0_1.5px_rgba(255,213,138,.5)]"
                )}
              >
                <span className={cx("text-sm2 font-semibold tabular-nums leading-none", !selected && c.weekday === 1 && "text-[#c8324f] dark:text-[#ff8fa3]")}>{c.d}</span>
                {c.lunar && (
                  <span className={cx("mt-1 whitespace-nowrap text-[10px] leading-none sm:text-[11px]", selected ? "text-on-inverse/80" : c.holy ? "font-semibold text-[#734500] dark:text-[#ffd58a]" : "text-ink-soft")}>
                    {tx.lunarShort(c.lunar.waxing, c.lunar.day)}
                  </span>
                )}
                <span className="mt-auto flex h-2 items-center gap-0.5 pt-1">
                  {c.holy && <Moon aria-hidden="true" className={cx("h-2.5 w-2.5", selected ? "text-on-inverse" : "fill-[#f5b13d] text-[#c27c0e]")} strokeWidth={2} />}
                  {c.holidays.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-[#7c4ddf] dark:bg-[#c4b0ff]" />}
                  {good && <span className="h-1 w-2 rounded-full bg-[#0e8a6a] dark:bg-[#6ee7c5]" />}
                  {bad && <span className="h-1 w-2 rounded-full bg-[#c8324f] dark:bg-[#ff8fa3]" />}
                </span>
              </button>
            );
          })}
        </div>

        {/* คำอธิบายสัญลักษณ์ */}
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-caption text-ink-soft">
          <li className="inline-flex items-center gap-1.5">
            <Moon aria-hidden="true" className="h-3 w-3 fill-[#f5b13d] text-[#c27c0e]" strokeWidth={2} />
            {tx.legendHoly}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#7c4ddf] dark:bg-[#c4b0ff]" />
            {tx.legendHoliday}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1 w-3 rounded-full bg-[#0e8a6a] dark:bg-[#6ee7c5]" />
            {tx.legendGood}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1 w-3 rounded-full bg-[#c8324f] dark:bg-[#ff8fa3]" />
            {tx.legendBad}
          </li>
        </ul>

        {/* รายละเอียดวันที่เลือก */}
        <section aria-live="polite" className="mt-5 rounded-[20px] bg-ink/[0.035] p-4 shadow-[0_0_0_1px_var(--line)] sm:p-5" data-cal-detail>
          <h3 className="font-display text-h3 text-ink">{formatDay(sel, lang)}</h3>
          <p className="mt-0.5 text-body font-semibold text-ink" data-cal-lunar>
            {lunarText(l, tx)}
          </p>
          {l && (
            <p className="mt-0.5 text-caption text-ink-soft">
              {tx.animals[l.animal]} · {tx.yearTypes[l.yearType]}
            </p>
          )}
          <div className="mt-3">
            <DayBadges info={info} tx={tx} />
          </div>
          {["thongchai", "athibodi", "ubat", "lokawinat"].some((k) => info.flags[k]) && (
            <ul className="mt-2 space-y-0.5 text-caption text-ink-soft">
              {["thongchai", "athibodi", "ubat", "lokawinat"]
                .filter((k) => info.flags[k])
                .map((k) => (
                  <li key={k}>
                    {tx.kalayoga[k]}: {tx.kalayogaHint[k]}
                  </li>
                ))}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-overline uppercase text-ink-soft">{tx.ratingTitle}</p>
            <Stars value={info.rating} tx={tx} />
          </div>
          <p className="mb-2 mt-4 text-overline uppercase text-ink-soft">{tx.colorsTitle}</p>
          <LuckyColors colors={info.colors} lang={lang} tx={tx} compact />
        </section>

        <p className="mt-4 text-caption text-ink-soft">{tx.disclaimer}</p>
      </div>
    </Modal>
  );
}
