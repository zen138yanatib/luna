"use client";

/* ตัวเลือกภาษา — ปุ่มลูกโลก + ชื่อภาษาปัจจุบัน → รายการภาษาทั้งหมด (เขียนด้วยภาษานั้นเอง
   ผู้ใช้จึงหาภาษาตัวเองเจอแม้อ่านภาษาที่แสดงอยู่ไม่ออก)
   ARIA: ปุ่ม aria-haspopup="listbox" · รายการ role="listbox" · ↑↓ Home End เลื่อน · Enter/Space เลือก · Esc ปิดแล้วคืนโฟกัส */

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Globe } from "lucide-react";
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
        className={`inline-flex h-10 items-center gap-1.5 rounded-full bg-raised/85 pl-2.5 pr-2.5 text-sm2 font-medium text-ink shadow-e1 backdrop-blur-xl transition-[background-color,box-shadow] duration-200 hover:bg-hover hover:shadow-e2 ${
          compact ? "max-sm:w-10 max-sm:justify-center max-sm:px-0" : ""
        } ${open ? "bg-hover shadow-e2" : ""}`}
      >
        <Globe aria-hidden="true" className="h-[18px] w-[18px] flex-none text-ink-soft" strokeWidth={1.8} />
        {/* ชื่อปุ่ม = "ภาษา: English (EN)" — มีตัวย่อที่ตาเห็นอยู่ในชื่อ (WCAG 2.5.3) */}
        <span className="sr-only">
          {t.languageAria}: <span lang={LANG_META[lang].html}>{LANG_META[lang].label}</span>{" "}
        </span>
        <span lang={LANG_META[lang].html} className={compact ? "max-sm:sr-only" : ""}>
          {LANG_META[lang].short}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 flex-none text-ink-soft transition-transform duration-200 ${open ? "rotate-180" : ""} ${compact ? "max-sm:hidden" : ""}`}
          strokeWidth={2.2}
        />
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
          className="absolute right-0 top-[calc(100%+8px)] z-[70] w-[196px] origin-top-right animate-menu-in rounded-[20px] bg-raised p-1.5 text-left shadow-e3 outline-none backdrop-blur-xl motion-reduce:animate-none"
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
                className={`flex min-h-[44px] cursor-pointer select-none items-center justify-between gap-2 rounded-[14px] px-3 text-sm2 transition-colors duration-150 ${
                  i === active ? "bg-ink/[0.07] text-ink" : "text-ink"
                } ${on ? "font-semibold" : ""}`}
              >
                {LANG_META[code].label}
                {on && <Check aria-hidden="true" className="h-4 w-4 flex-none text-accent-deep" strokeWidth={2.6} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
