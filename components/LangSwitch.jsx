"use client";

/* ตัวเลือกภาษา — ปุ่มลูกโลก + ชื่อภาษาปัจจุบัน → รายการภาษาทั้งหมด (เขียนด้วยภาษานั้นเอง
   ผู้ใช้จึงหาภาษาตัวเองเจอแม้อ่านภาษาที่แสดงอยู่ไม่ออก)
   ARIA: ปุ่ม aria-haspopup="listbox" · รายการ role="listbox" · ↑↓ Home End เลื่อน · Enter/Space เลือก · Esc ปิดแล้วคืนโฟกัส */

import { useEffect, useId, useRef, useState } from "react";
import { useApp } from "@/context/AppContext";
import { LANGS, LANG_META } from "@/lib/i18n";

export default function LangSwitch({ onChange, className = "", compact = false }) {
  const { lang, setLang, t } = useApp();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(LANGS.indexOf(lang));
  const wrapRef = useRef(null);
  const btnRef = useRef(null);
  const listRef = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    setActive(LANGS.indexOf(lang));
    requestAnimationFrame(() => listRef.current?.focus());
    const onDown = (e) => !wrapRef.current?.contains(e.target) && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open, lang]);

  const choose = (code) => {
    setOpen(false);
    btnRef.current?.focus();
    if (code !== lang) {
      setLang(code);
      onChange?.(code);
    }
  };

  const onListKey = (e) => {
    const last = LANGS.length - 1;
    const move = (i) => {
      e.preventDefault();
      setActive(Math.max(0, Math.min(last, i)));
    };
    if (e.key === "ArrowDown") move(active + 1);
    else if (e.key === "ArrowUp") move(active - 1);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(last);
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(LANGS[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      btnRef.current?.focus();
    } else if (e.key === "Tab") setOpen(false);
  };

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-card-bg px-3 text-[.86rem] text-ink shadow-chip backdrop-blur-md [transition:transform_.15s_ease,background_.2s_ease] hover:-translate-y-px hover:bg-hover ${
          open ? "bg-hover" : ""
        }`}
      >
        <svg className="h-[17px] w-[17px] flex-none text-ink-soft" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
        </svg>
        {/* ชื่อปุ่ม = "ภาษา: English (EN)" — มีตัวย่อที่ตาเห็นอยู่ในชื่อ (WCAG 2.5.3) */}
        <span className="sr-only">
          {t.languageAria}: <span lang={LANG_META[lang].html}>{LANG_META[lang].label}</span>{" "}
        </span>
        <span lang={LANG_META[lang].html} className={compact ? "max-sm:sr-only" : ""}>
          {LANG_META[lang].short}
        </span>
      </button>

      {open && (
        <ul
          ref={listRef}
          id={id}
          role="listbox"
          tabIndex={-1}
          aria-label={t.languageAria}
          aria-activedescendant={`${id}-${LANGS[active]}`}
          onKeyDown={onListKey}
          className="absolute right-0 top-[calc(100%+10px)] z-[70] w-[184px] origin-top-right animate-menu-in rounded-[18px] border border-cream-deep bg-popover p-1.5 text-left shadow-popover outline-none backdrop-blur-xl motion-reduce:animate-none"
        >
          {LANGS.map((code, i) => {
            const on = code === lang;
            return (
              <li
                key={code}
                id={`${id}-${code}`}
                role="option"
                aria-selected={on}
                lang={LANG_META[code].html}
                onPointerEnter={() => setActive(i)}
                onClick={() => choose(code)}
                className={`flex min-h-[44px] cursor-pointer select-none items-center justify-between gap-2 rounded-[12px] px-3 text-[.94rem] transition-colors duration-150 ${
                  i === active ? "bg-hover text-ink" : "text-ink"
                } ${on ? "font-semibold" : ""}`}
              >
                {LANG_META[code].label}
                {on && (
                  <svg className="h-4 w-4 flex-none text-accent-deep" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
