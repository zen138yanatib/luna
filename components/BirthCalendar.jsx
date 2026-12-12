"use client";

/* ปฏิทินเลือกวันเกิด — ปุ่มแสดงวันที่ + ป็อปอัปเลือกวัน (กดหัวเดือนเพื่อสลับไปเลือกปี → เดือน)
   คีย์บอร์ด: ←→ ทีละวัน · ↑↓ ทีละสัปดาห์ · Home/End ต้น/ท้ายสัปดาห์ · PageUp/PageDown เปลี่ยนเดือน
   Enter/Space เลือก · Esc ปิด (ถ้าอยู่หน้าเลือกปี/เดือน = กลับไปหน้าวัน) · วันในอนาคตเลือกไม่ได้ */

import { useEffect, useId, useRef, useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { BIRTH_TEXT, MIN_YEAR } from "@/lib/birthday";

// ความสูงที่กันไว้ให้แถบด้านบนที่ลอยอยู่ (ไม่เลื่อนจนหัวปฏิทินมุดใต้แถบ)
const TOP_BAR_SAFE = 76;

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const cx = (...a) => a.filter(Boolean).join(" ");

// ปุ่มลูกศรเดือนก่อน/ถัดไป
const NAV_BTN =
  "flex h-10 w-10 flex-none items-center justify-center rounded-full text-ink-soft transition-colors duration-150 enabled:hover:bg-hover enabled:hover:text-ink disabled:opacity-35";

export default function BirthCalendar({ selected, onSelect, labelledBy, invalid }) {
  const { lang } = useApp();
  const t = BIRTH_TEXT[lang];
  const uid = useId().replace(/:/g, "");

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("days"); // days | years | months
  const [view, setView] = useState({ y: 2000, m: 0 });
  const [focusDay, setFocusDay] = useState(1); // วันที่โฟกัสอยู่ในเดือนที่แสดง (roving tabindex)
  const wantFocus = useRef(false); // ต้องย้ายโฟกัสไปที่ปุ่มวันหลังวาดใหม่ไหม (เฉพาะตอนใช้คีย์บอร์ด/เพิ่งเปิด)
  const wrapRef = useRef(null);
  const popRef = useRef(null);
  const triggerRef = useRef(null);

  const today = startOfDay(new Date());
  const maxYear = today.getFullYear();

  function close(returnFocus) {
    setOpen(false);
    if (returnFocus) requestAnimationFrame(() => triggerRef.current?.focus());
  }

  // ปิดป็อปอัปเมื่อกดที่อื่น — ใช้ pointerdown (ก่อน click) เพราะตอน click ปุ่มปี/เดือนที่เพิ่งกด
  // ถูก React ลบออกจากหน้าไปแล้ว ทำให้ดูเหมือนกดนอกปฏิทินแล้วปฏิทินปิดเอง
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  // ปฏิทินเด้งลงล่าง ถ้าเปิดตอนอยู่ใกล้ท้ายจอ เลื่อนขึ้นเท่าที่จำเป็น
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => {
      const el = popRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const overflow = r.bottom - window.innerHeight + 12;
      if (overflow <= 0) return;
      const room = r.top - TOP_BAR_SAFE;
      const by = Math.min(overflow, Math.max(0, room));
      if (by > 0) window.scrollBy({ top: by, behavior: "smooth" });
    });
    return () => cancelAnimationFrame(id);
  }, [open]);

  // ย้ายโฟกัสไปที่วันที่ต้องการ (หลัง React วาดเดือนใหม่แล้ว)
  useEffect(() => {
    if (!open || mode !== "days" || !wantFocus.current) return;
    wantFocus.current = false;
    popRef.current?.querySelector(`[data-day="${focusDay}"]`)?.focus({ preventScroll: true });
  }, [open, mode, view, focusDay]);

  // หน้าเลือกปี/เดือน: โฟกัสค่าที่เลือกอยู่ และเลื่อนรายการปีให้เห็นปีปัจจุบัน
  useEffect(() => {
    if (!open || mode === "days") return;
    const el = popRef.current?.querySelector(`[data-${mode === "years" ? "year" : "month"}="${mode === "years" ? view.y : view.m}"]`);
    if (!el) return;
    el.scrollIntoView?.({ block: "center" });
    el.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode]);

  function toggle() {
    if (open) return close(false);
    if (selected) {
      setView({ y: selected.year, m: selected.month - 1 });
      setFocusDay(selected.day);
    } else {
      setFocusDay(1);
    }
    setMode("days");
    wantFocus.current = true;
    setOpen(true);
  }

  // วันสุดท้ายของเดือนที่ยังเลือกได้ (เดือนปัจจุบัน = ถึงวันนี้)
  const lastSelectable = (y, m) => {
    const dim = new Date(y, m + 1, 0).getDate();
    return y === today.getFullYear() && m === today.getMonth() ? today.getDate() : dim;
  };
  const isFutureMonth = (y, m) => y > today.getFullYear() || (y === today.getFullYear() && m > today.getMonth());

  function showMonth(y, m) {
    if (y < MIN_YEAR) return;
    if (isFutureMonth(y, m)) {
      y = today.getFullYear();
      m = today.getMonth();
    }
    setView({ y, m });
    setFocusDay((d) => Math.min(d, lastSelectable(y, m)));
  }
  const prevMonth = () => (view.m === 0 ? showMonth(view.y - 1, 11) : showMonth(view.y, view.m - 1));
  const nextMonth = () => (view.m === 11 ? showMonth(view.y + 1, 0) : showMonth(view.y, view.m + 1));
  const atStart = view.y === MIN_YEAR && view.m === 0;
  const atEnd = view.y === today.getFullYear() && view.m === today.getMonth();

  // เลื่อนโฟกัสไป delta วัน (ข้ามเดือนได้) — ไม่เกินวันนี้ และไม่ก่อน 1 ม.ค. MIN_YEAR
  function moveBy(delta) {
    let d = new Date(view.y, view.m, focusDay + delta);
    if (d > today) d = today;
    if (d.getFullYear() < MIN_YEAR) d = new Date(MIN_YEAR, 0, 1);
    wantFocus.current = true;
    setView({ y: d.getFullYear(), m: d.getMonth() });
    setFocusDay(d.getDate());
  }
  function moveMonth(dir) {
    let y = view.y;
    let m = view.m + dir;
    if (m < 0) {
      m = 11;
      y--;
    } else if (m > 11) {
      m = 0;
      y++;
    }
    if (y < MIN_YEAR || isFutureMonth(y, m)) return;
    wantFocus.current = true;
    setView({ y, m });
    setFocusDay((d) => Math.min(d, lastSelectable(y, m)));
  }

  function onGridKey(e) {
    const dow = new Date(view.y, view.m, focusDay).getDay();
    const keys = {
      ArrowLeft: () => moveBy(-1),
      ArrowRight: () => moveBy(1),
      ArrowUp: () => moveBy(-7),
      ArrowDown: () => moveBy(7),
      Home: () => moveBy(-dow),
      End: () => moveBy(6 - dow),
      PageUp: () => moveMonth(-1),
      PageDown: () => moveMonth(1),
    };
    const fn = keys[e.key];
    if (!fn) return;
    e.preventDefault();
    fn();
  }

  // ลูกศรในตารางปี/เดือน: เลื่อนโฟกัสตามคอลัมน์ของตาราง
  function onPickKey(e, cols) {
    const map = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols };
    const step = map[e.key];
    if (!step) return;
    const items = [...e.currentTarget.querySelectorAll("button:not([disabled])")];
    const i = items.indexOf(document.activeElement);
    const next = items[Math.max(0, Math.min(items.length - 1, i + step))];
    if (!next) return;
    e.preventDefault();
    next.focus();
    next.scrollIntoView?.({ block: "nearest" });
  }

  function onPopupKey(e) {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    if (mode !== "days") {
      wantFocus.current = true;
      setMode("days");
      return;
    }
    close(true);
  }

  function pickYear(y) {
    showMonth(y, view.m);
    setMode("months");
  }
  function pickMonth(m) {
    showMonth(view.y, m);
    wantFocus.current = true;
    setMode("days");
  }

  const firstDow = new Date(view.y, view.m, 1).getDay(); // 0 = อาทิตย์
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const fullDate = (d, m, y) => `${d} ${t.months[m]} ${y}`;
  const label = selected ? fullDate(selected.day, selected.month - 1, selected.year) : t.pickPrompt;
  const years = Array.from({ length: maxYear - MIN_YEAR + 1 }, (_, i) => maxYear - i);

  return (
    <div className="relative" ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        id={`${uid}-trigger`}
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? `${uid}-pop` : undefined}
        aria-labelledby={labelledBy ? `${labelledBy} ${uid}-trigger` : undefined}
        aria-describedby={invalid ? "birth-need" : undefined}
        className={cx(
          "group flex min-h-[52px] w-full items-center gap-3 rounded-[14px] bg-field px-3.5 text-left text-body text-ink shadow-e1 outline-none transition-[box-shadow,background-color] duration-200 hover:bg-hover",
          invalid && "ring-2 ring-rev",
          open && "ring-2 ring-[#0f9488]/60"
        )}
      >
        <span aria-hidden="true" className="flex h-8 w-8 flex-none items-center justify-center rounded-[10px] bg-[#14b8a6]/15 text-[#0b7a70] dark:text-[#5eead4]">
          <CalendarDays className="h-[18px] w-[18px]" strokeWidth={1.9} />
        </span>
        <span className={cx("min-w-0 flex-1 truncate tabular-nums", !selected && "text-ink-soft")}>{label}</span>
        <ChevronDown
          aria-hidden="true"
          strokeWidth={1.9}
          className={cx("h-[18px] w-[18px] flex-none text-ink-soft transition-transform duration-200", open && "rotate-180")}
        />
      </button>

      {open && (
        <div
          ref={popRef}
          id={`${uid}-pop`}
          role="dialog"
          aria-label={t.calDialog}
          aria-describedby={`${uid}-hint`}
          onKeyDown={onPopupKey}
          className="absolute left-0 right-0 top-[calc(100%+8px)] z-[15] origin-top rounded-[20px] bg-popover p-3 shadow-e3 motion-safe:animate-pop-in-fast sm:right-auto sm:w-[352px] sm:p-4"
        >
          <p id={`${uid}-hint`} className="sr-only-live">
            {t.calHint}
          </p>

          {/* หัว: เดือนก่อน · ปุ่มสลับเลือกเดือน/ปี · เดือนถัดไป */}
          <div className="mb-2 flex items-center gap-1">
            <button type="button" onClick={prevMonth} disabled={atStart || mode !== "days"} aria-label={t.calPrev} className={NAV_BTN}>
              <ChevronLeft aria-hidden="true" className="h-5 w-5" strokeWidth={1.9} />
            </button>
            <button
              type="button"
              onClick={() => {
                if (mode === "days") setMode("years");
                else {
                  wantFocus.current = true;
                  setMode("days");
                }
              }}
              aria-expanded={mode !== "days"}
              aria-label={`${t.calSwitch}: ${t.months[view.m]} ${view.y}`}
              className="mx-auto inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 font-display text-h3 text-ink transition-colors duration-150 hover:bg-hover"
            >
              <span className="tabular-nums">
                {t.months[view.m]} {view.y}
              </span>
              <ChevronDown
                aria-hidden="true"
                strokeWidth={2}
                className={cx("h-4 w-4 text-ink-soft transition-transform duration-200", mode !== "days" && "rotate-180")}
              />
            </button>
            <button type="button" onClick={nextMonth} disabled={atEnd || mode !== "days"} aria-label={t.calNext} className={NAV_BTN}>
              <ChevronRight aria-hidden="true" className="h-5 w-5" strokeWidth={1.9} />
            </button>
          </div>

          {mode === "days" && (
            <>
              <div className="grid grid-cols-7 gap-1" aria-hidden="true">
                {t.weekShort.map((w, i) => (
                  <span key={i} className="py-1.5 text-center text-overline text-ink-soft">
                    {w}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1" onKeyDown={onGridKey}>
                {Array.from({ length: firstDow }, (_, i) => (
                  <span key={`e-${i}`} aria-hidden="true" />
                ))}
                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
                  const on = selected && selected.year === view.y && selected.month === view.m + 1 && selected.day === d;
                  const future = new Date(view.y, view.m, d) > today;
                  const isToday = !future && view.y === today.getFullYear() && view.m === today.getMonth() && d === today.getDate();
                  return (
                    <button
                      key={d}
                      type="button"
                      data-day={d}
                      tabIndex={d === focusDay ? 0 : -1}
                      disabled={future}
                      aria-pressed={!!on}
                      aria-current={isToday ? "date" : undefined}
                      aria-label={`${t.dows[(firstDow + d - 1) % 7]} ${fullDate(d, view.m, view.y)}`}
                      onFocus={() => setFocusDay(d)}
                      onClick={() => {
                        navigator.vibrate?.(10);
                        onSelect({ day: d, month: view.m + 1, year: view.y });
                        close(true);
                      }}
                      className={cx(
                        "relative flex h-10 items-center justify-center rounded-full text-sm2 tabular-nums transition-[background-color,color,transform] duration-150 disabled:cursor-not-allowed disabled:opacity-30",
                        on ? "bg-inverse font-semibold text-on-inverse shadow-e2" : "text-ink enabled:hover:bg-hover",
                        isToday && !on && "font-semibold text-[#0b7a70] ring-1 ring-inset ring-[#0f9488]/55 dark:text-[#5eead4] dark:ring-[#5eead4]/55"
                      )}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {mode === "years" && (
            <div
              role="group"
              aria-label={t.calYear}
              onKeyDown={(e) => onPickKey(e, 4)}
              className="themed-scroll grid max-h-[264px] grid-cols-4 gap-1 overflow-y-auto overscroll-contain pr-0.5"
            >
              {years.map((y) => (
                <button
                  key={y}
                  type="button"
                  data-year={y}
                  aria-pressed={y === view.y}
                  onClick={() => pickYear(y)}
                  className={cx(
                    "min-h-[40px] rounded-full text-sm2 tabular-nums transition-colors duration-150",
                    y === view.y ? "bg-inverse font-semibold text-on-inverse" : "text-ink hover:bg-hover"
                  )}
                >
                  {y}
                </button>
              ))}
            </div>
          )}

          {mode === "months" && (
            <div role="group" aria-label={t.calMonth} onKeyDown={(e) => onPickKey(e, 3)} className="grid grid-cols-3 gap-1.5">
              {t.months.map((name, m) => (
                <button
                  key={m}
                  type="button"
                  data-month={m}
                  aria-pressed={m === view.m}
                  disabled={isFutureMonth(view.y, m)}
                  onClick={() => pickMonth(m)}
                  className={cx(
                    "min-h-[44px] rounded-[14px] px-1 text-sm2 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-30",
                    m === view.m ? "bg-inverse font-semibold text-on-inverse" : "text-ink enabled:hover:bg-hover"
                  )}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
