"use client";

/* ปฏิทินเลือกวันเกิด — ปุ่มแสดงวันที่ + ป็อปอัปเลือกเดือน/ปี/วัน
   คีย์บอร์ด: ←→ ทีละวัน · ↑↓ ทีละสัปดาห์ · Home/End ต้น/ท้ายสัปดาห์ · PageUp/PageDown เปลี่ยนเดือน
   Enter/Space เลือก · Esc ปิดแล้วคืนโฟกัสให้ปุ่ม · วันในอนาคตเลือกไม่ได้ */

import { useEffect, useId, useRef, useState } from "react";
import { useApp } from "@/context/AppContext";
import { BIRTH_TEXT, MIN_YEAR } from "@/lib/birthday";
import ThemedSelect from "./ThemedSelect";

// ความสูงที่กันไว้ให้แถบปุ่ม (user chip / แอดมิน / ตั้งค่า / ภาษา) ที่ fixed อยู่มุมบนขวา
const TOP_BAR_SAFE = 76;

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export default function BirthCalendar({ selected, onSelect, labelledBy, invalid }) {
  const { lang } = useApp();
  const t = BIRTH_TEXT[lang];
  const uid = useId().replace(/:/g, "");

  const [open, setOpen] = useState(false);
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

  // ปิดป็อปอัปเมื่อกดที่อื่น — ใช้ pointerdown (ก่อน click) เพราะตอน click ตัวเลือกเดือน/ปีที่เพิ่งกด
  // ถูก React ลบออกจากหน้าไปแล้ว ทำให้ดูเหมือนกดนอกปฏิทินแล้วปฏิทินปิดเองทั้งที่ยังเลือกวันไม่เสร็จ
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  // ปฏิทินเด้งลงล่าง ถ้าเปิดตอนอยู่ใกล้ท้ายจอ แถวล่าง ๆ จะตกขอบจนกดไม่ได้
  // เลื่อนขึ้นเท่าที่จำเป็น และไม่เลื่อนจนหัวปฏิทินมุดใต้แถบปุ่มที่ลอยอยู่มุมบน
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => {
      const el = popRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const overflow = r.bottom - window.innerHeight + 12; // ล้นขอบล่างเท่าไร
      if (overflow <= 0) return;
      const room = r.top - TOP_BAR_SAFE; // เลื่อนขึ้นได้มากสุดแค่ไหน
      const by = Math.min(overflow, Math.max(0, room));
      if (by > 0) window.scrollBy({ top: by, behavior: "smooth" });
    });
    return () => cancelAnimationFrame(id);
  }, [open]);

  // ย้ายโฟกัสไปที่วันที่ต้องการ (หลัง React วาดเดือนใหม่แล้ว)
  useEffect(() => {
    if (!open || !wantFocus.current) return;
    wantFocus.current = false;
    popRef.current?.querySelector(`[data-day="${focusDay}"]`)?.focus({ preventScroll: true });
  }, [open, view, focusDay]);

  function toggle() {
    if (open) return close(false);
    if (selected) {
      setView({ y: selected.year, m: selected.month - 1 });
      setFocusDay(selected.day);
    } else {
      setFocusDay(1);
    }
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

  function onPopupKey(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    }
  }

  const firstDow = new Date(view.y, view.m, 1).getDay(); // 0 = อาทิตย์
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const fullDate = (d, m, y) => `${d} ${t.months[m]} ${y}`;
  const label = selected ? fullDate(selected.day, selected.month - 1, selected.year) : t.pickPrompt;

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
        className={`flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-[14px] border bg-field px-3.5 py-3 text-left text-[.98rem] text-ink transition-colors duration-200 focus:border-accent ${
          invalid ? "border-rev" : "border-cream-deep"
        }`}
      >
        <span className={selected ? "" : "text-ink-soft"}>{label}</span>
        <span aria-hidden="true" className="flex-none text-[1.05rem] opacity-85">
          📅
        </span>
      </button>

      {open && (
        <div
          ref={popRef}
          id={`${uid}-pop`}
          role="dialog"
          aria-label={t.calDialog}
          aria-describedby={`${uid}-hint`}
          onKeyDown={onPopupKey}
          className="absolute inset-x-0 top-[calc(100%+8px)] z-[15] animate-pop-in-fast rounded-[18px] border border-cream-deep bg-popover p-3 shadow-popover sm:p-3.5"
        >
          <p id={`${uid}-hint`} className="sr-only-live">
            {t.calHint}
          </p>
          <div className="mb-3 flex items-center gap-1">
            <button
              type="button"
              onClick={prevMonth}
              disabled={atStart}
              aria-label={t.calPrev}
              className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-cream text-[1.3rem] leading-none text-ink transition-colors duration-200 enabled:hover:bg-accent-fill enabled:hover:text-white disabled:opacity-40 dark:bg-field"
            >
              <span aria-hidden="true">‹</span>
            </button>
            <ThemedSelect
              ariaLabel={t.calMonth}
              value={view.m}
              columns={3}
              maxHeight={260}
              panelWidth="19rem"
              className="flex-[1.35]"
              options={t.months
                .map((m, i) => ({ value: i, label: m }))
                .filter((o) => !isFutureMonth(view.y, o.value))}
              onChange={(m) => showMonth(view.y, m)}
            />
            <ThemedSelect
              ariaLabel={t.calYear}
              value={view.y}
              columns={4}
              maxHeight={248}
              panelWidth="15rem"
              align="right"
              className="flex-1"
              options={Array.from({ length: maxYear - MIN_YEAR + 1 }, (_, i) => maxYear - i).map((y) => ({ value: y, label: String(y) }))}
              onChange={(y) => showMonth(y, view.m)}
            />
            <button
              type="button"
              onClick={nextMonth}
              disabled={atEnd}
              aria-label={t.calNext}
              className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-cream text-[1.3rem] leading-none text-ink transition-colors duration-200 enabled:hover:bg-accent-fill enabled:hover:text-white disabled:opacity-40 dark:bg-field"
            >
              <span aria-hidden="true">›</span>
            </button>
          </div>

          <div className="grid grid-cols-7 gap-[3px]" aria-hidden="true">
            {t.weekShort.map((w, i) => (
              <span key={i} className="py-1 text-center text-[.72rem] text-ink-soft">
                {w}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-[3px]" onKeyDown={onGridKey}>
            {Array.from({ length: firstDow }, (_, i) => (
              <span key={`e-${i}`} className="aspect-square" aria-hidden="true" />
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
                    onSelect({ day: d, month: view.m + 1, year: view.y });
                    close(true);
                  }}
                  className={`flex aspect-square min-h-[36px] items-center justify-center rounded-full text-[.9rem] [transition:background_.15s_ease,color_.15s_ease,transform_.15s_ease] disabled:cursor-not-allowed disabled:opacity-30 ${
                    on
                      ? "bg-accent-grad text-white shadow-accent"
                      : `text-ink enabled:hover:scale-[1.08] enabled:hover:bg-accent-fill enabled:hover:text-white ${isToday ? "ring-1 ring-accent-deep/50" : ""}`
                  }`}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
