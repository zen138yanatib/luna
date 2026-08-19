"use client";

/* ปฏิทินเลือกวันเกิด — ปุ่มแสดงวันที่ + ป็อปอัปเลือกเดือน/ปี/วัน */

import { useEffect, useRef, useState } from "react";
import { useApp } from "@/context/AppContext";
import { BIRTH_TEXT, MIN_YEAR } from "@/lib/birthday";

// ความสูงที่กันไว้ให้แถบปุ่ม (user chip / แอดมิน / ตั้งค่า / ภาษา) ที่ fixed อยู่มุมบนขวา
const TOP_BAR_SAFE = 76;

export default function BirthCalendar({ selected, onSelect }) {
  const { lang } = useApp();
  const t = BIRTH_TEXT[lang];

  const [open, setOpen] = useState(false);
  const [view, setView] = useState({ y: 2000, m: 0 });
  const wrapRef = useRef(null);
  const popRef = useRef(null);
  const maxYear = new Date().getFullYear();

  // ปิดป็อปอัปเมื่อคลิกที่อื่น
  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("click", onDocClick);
    return () => document.removeEventListener("click", onDocClick);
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

  function toggle() {
    if (!open && selected) setView({ y: selected.year, m: selected.month - 1 });
    setOpen((v) => !v);
  }

  function prevMonth() {
    setView((v) =>
      v.m === 0 ? { y: Math.max(MIN_YEAR, v.y - 1), m: 11 } : { ...v, m: v.m - 1 }
    );
  }
  function nextMonth() {
    setView((v) =>
      v.m === 11 ? { y: Math.min(maxYear, v.y + 1), m: 0 } : { ...v, m: v.m + 1 }
    );
  }

  const firstDow = new Date(view.y, view.m, 1).getDay(); // 0 = อาทิตย์
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();

  const label = selected
    ? `${selected.day} ${t.months[selected.month - 1]} ${selected.year}`
    : t.pickPrompt;

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={toggle}
        aria-haspopup="dialog"
        className="flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-[14px] border border-cream-deep bg-field px-3.5 py-3 text-left text-[.98rem] text-ink outline-none transition-colors duration-200 focus:border-accent"
      >
        <span>{label}</span>
        <span aria-hidden="true" className="flex-none text-[1.05rem] opacity-85">📅</span>
      </button>

      {open && (
        <div
          ref={popRef}
          role="dialog"
          aria-label="Choose date"
          className="absolute inset-x-0 top-[calc(100%+8px)] z-[15] animate-pop-in-fast rounded-[18px] border border-cream-deep bg-surface p-3.5 shadow-popover"
        >
          <div className="mb-3 flex items-center gap-1.5">
            <button
              type="button" onClick={prevMonth} aria-label="Previous month"
              className="h-8 w-8 flex-none rounded-full bg-cream text-[1.3rem] leading-none text-ink transition-colors duration-200 hover:bg-accent hover:text-white dark:bg-field"
            >
              ‹
            </button>
            <select
              aria-label="Month" value={view.m}
              onChange={(e) => setView((v) => ({ ...v, m: parseInt(e.target.value, 10) }))}
              className="min-w-0 flex-1 cursor-pointer rounded-[10px] border border-cream-deep bg-field px-2 py-[7px] font-body text-[.92rem] text-ink outline-none focus:border-accent"
            >
              {t.months.map((m, i) => (
                <option key={i} value={i}>{m}</option>
              ))}
            </select>
            <select
              aria-label="Year" value={view.y}
              onChange={(e) => setView((v) => ({ ...v, y: parseInt(e.target.value, 10) }))}
              className="min-w-0 flex-1 cursor-pointer rounded-[10px] border border-cream-deep bg-field px-2 py-[7px] font-body text-[.92rem] text-ink outline-none focus:border-accent"
            >
              {Array.from({ length: maxYear - MIN_YEAR + 1 }, (_, i) => maxYear - i).map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <button
              type="button" onClick={nextMonth} aria-label="Next month"
              className="h-8 w-8 flex-none rounded-full bg-cream text-[1.3rem] leading-none text-ink transition-colors duration-200 hover:bg-accent hover:text-white dark:bg-field"
            >
              ›
            </button>
          </div>

          <div className="grid grid-cols-7 gap-[3px]">
            {t.weekShort.map((w, i) => (
              <span key={i} className="py-1 text-center text-[.72rem] text-ink-soft">{w}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-[3px]">
            {Array.from({ length: firstDow }, (_, i) => (
              <span key={`e-${i}`} className="aspect-square" />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
              const on =
                selected &&
                selected.year === view.y &&
                selected.month === view.m + 1 &&
                selected.day === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    onSelect({ day: d, month: view.m + 1, year: view.y });
                    setOpen(false);
                  }}
                  className={`flex aspect-square items-center justify-center rounded-full text-[.9rem] [transition:background_.15s_ease,color_.15s_ease,transform_.15s_ease] ${
                    on
                      ? "bg-accent-deep text-white shadow-[0_4px_12px_rgba(217,154,134,.45)]"
                      : "text-ink hover:scale-[1.08] hover:bg-accent hover:text-white"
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
