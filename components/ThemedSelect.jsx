"use client";

/* ตัวเลือกแบบเข้าธีม — ใช้แทน <select> ของเบราว์เซอร์ (รายการที่เด้งลงมาของ <select> เป็นสีขาวตามระบบ แต่งไม่ได้)
   - ปุ่มกระจก + แผงตัวเลือกแบบตาราง (columns) เลื่อนดูได้ ไฮไลต์ตัวที่เลือกด้วยสีไล่ชมพู-ม่วง
   - เปิดแล้วเลื่อนไปที่ตัวที่เลือกอยู่ให้เอง
   - คีย์บอร์ด: ↑↓←→ เลื่อน · Enter/Space เลือก · Esc ปิด · Home/End · พิมพ์ตัวเลข/ตัวอักษรเพื่อกระโดดไปหา
   - ARIA: ปุ่ม = combobox, แผง = listbox, ตัวเลือก = option (โปรแกรมอ่านหน้าจอใช้ได้) */

import { useEffect, useId, useRef, useState } from "react";

// panelWidth: ความกว้างแผงตัวเลือก (ค่าเริ่มต้น = กว้างเท่าปุ่ม) · align: ชิดซ้าย/ขวาของปุ่ม เมื่อแผงกว้างกว่าปุ่ม
export default function ThemedSelect({ value, options, onChange, ariaLabel, columns = 1, maxHeight = 232, panelWidth, align = "left", className = "", disabled = false, id }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0); // ตัวที่กำลังชี้อยู่ (ตอนใช้คีย์บอร์ด)
  const wrapRef = useRef(null);
  const listRef = useRef(null);
  const typed = useRef({ text: "", at: 0 });
  const uid = useId().replace(/:/g, "");
  // เทียบเป็นข้อความ — บางที่ส่งค่าเป็นตัวเลข (จำนวนชิ้น) แต่ตัวเลือกเป็นข้อความ
  const selectedIndex = Math.max(0, options.findIndex((o) => String(o.value) === String(value)));
  const current = options[selectedIndex];

  // คลิกที่อื่น → ปิด
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  // เปิดแล้ว: ชี้ที่ตัวที่เลือกอยู่ และเลื่อนให้อยู่กลางแผง
  useEffect(() => {
    if (!open) return;
    setActive(selectedIndex);
    requestAnimationFrame(() => {
      const list = listRef.current;
      const el = list?.querySelector(`[data-index="${selectedIndex}"]`);
      if (list && el) list.scrollTop = el.offsetTop - list.clientHeight / 2 + el.offsetHeight / 2;
    });
  }, [open, selectedIndex]);

  // ตัวที่ชี้อยู่ต้องมองเห็นเสมอ (ตอนกดลูกศร)
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function choose(i) {
    onChange(options[i].value);
    setOpen(false);
  }

  function onKeyDown(e) {
    const last = options.length - 1;
    const move = (to) => {
      e.preventDefault();
      if (!open) setOpen(true);
      setActive(Math.min(last, Math.max(0, to)));
    };
    switch (e.key) {
      case "ArrowDown":
        return move((open ? active : selectedIndex) + columns);
      case "ArrowUp":
        return move((open ? active : selectedIndex) - columns);
      case "ArrowRight":
        return open && columns > 1 ? move(active + 1) : undefined;
      case "ArrowLeft":
        return open && columns > 1 ? move(active - 1) : undefined;
      case "Home":
        return open ? move(0) : undefined;
      case "End":
        return open ? move(last) : undefined;
      case "Enter":
      case " ":
        e.preventDefault();
        if (open) choose(active);
        else setOpen(true);
        return;
      case "Escape":
        if (open) {
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
        }
        return;
      case "Tab":
        setOpen(false);
        return;
      default:
        // พิมพ์เพื่อกระโดดหา (เช่น พิมพ์ "199" ไปที่ปี 1999 / "มี" ไปที่มีนาคม)
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const now = Date.now();
          typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + e.key.toLowerCase(), at: now };
          const i = options.findIndex((o) => String(o.label).toLowerCase().startsWith(typed.current.text));
          if (i >= 0) move(i);
        }
    }
  }

  return (
    <div ref={wrapRef} className={`relative min-w-0 ${open ? "z-30" : ""} ${className}`}>
      <button
        type="button"
        role="combobox"
        id={id}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${uid}-list`}
        aria-activedescendant={open ? `${uid}-opt-${active}` : undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onKeyDown}
        className={`flex min-h-[40px] w-full items-center justify-between gap-1.5 rounded-[12px] border bg-field px-3 py-[7px] text-left font-body text-[.92rem] text-ink transition-[border-color,box-shadow] duration-200 disabled:cursor-not-allowed disabled:opacity-55 ${
          open ? "border-accent-deep shadow-[0_0_0_3px_rgba(236,79,128,.18)]" : "border-cream-deep hover:border-accent"
        }`}
      >
        <span className="truncate">{current?.label}</span>
        <svg
          viewBox="0 0 20 20"
          aria-hidden="true"
          className={`h-4 w-4 flex-none text-ink-soft transition-transform duration-300 ${open ? "rotate-180 text-accent-deep" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m5 8 5 5 5-5" />
        </svg>
      </button>

      {open && !disabled && (
        <div
          id={`${uid}-list`}
          ref={listRef}
          role="listbox"
          aria-label={ariaLabel}
          tabIndex={-1}
          className="themed-scroll absolute top-[calc(100%+6px)] z-[20] animate-pop-in-fast overflow-y-auto overscroll-contain rounded-[16px] border border-cream-deep bg-popover p-1.5 shadow-popover"
          style={{
            maxHeight,
            display: "grid",
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            gap: 3,
            ...(panelWidth ? { width: panelWidth, maxWidth: "calc(100vw - 32px)" } : {}),
            ...(align === "right" ? { right: 0, left: panelWidth ? "auto" : 0 } : { left: 0, right: panelWidth ? "auto" : 0 }),
          }}
        >
          {options.map((o, i) => {
            const on = i === selectedIndex;
            const hot = i === active;
            return (
              <div
                key={o.value}
                id={`${uid}-opt-${i}`}
                data-index={i}
                role="option"
                aria-selected={on}
                onPointerEnter={() => setActive(i)}
                onClick={(e) => {
                  e.preventDefault(); // อยู่ใน <label> → กันไม่ให้ label ส่งคลิกต่อไปที่ปุ่มแล้วแผงเปิดซ้ำ
                  choose(i);
                }}
                className={`cursor-pointer select-none truncate rounded-[10px] py-[7px] text-[.88rem] transition-colors duration-150 ${
                  columns > 1 ? "px-2 text-center" : "px-3 text-left"
                } ${
                  on
                    ? "bg-accent-grad font-semibold text-white shadow-accent"
                    : hot
                      ? "bg-hover text-ink"
                      : "text-ink-soft"
                }`}
              >
                {o.label}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
