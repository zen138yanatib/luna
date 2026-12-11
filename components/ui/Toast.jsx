"use client";

/* =====================================================================
   Toast — แถบแจ้งผลสั้น ๆ ลอยด้านล่างจอ (คัดลอกแล้ว / บันทึกแล้ว / เลิกทำ …)
   ---------------------------------------------------------------------
   const toast = useToast();
   toast({ message, tone: "ok" | "error" | "info", action: { label, onClick }, duration })
   • ซ้อนกันได้หลายอัน (สูงสุด 4) · หายเองตามเวลา · ชี้เมาส์/โฟกัสค้างไว้ = หยุดนับเวลา
   • role="status" ให้โปรแกรมอ่านหน้าจออ่านให้ฟัง · ลดการเคลื่อนไหวตามค่าเครื่อง
   ===================================================================== */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useApp } from "@/context/AppContext";

const ToastContext = createContext(null);
const MAX = 4;

const TONE = {
  ok: "border-ok/40 text-ink",
  error: "border-rev/50 text-ink",
  info: "border-cream-deep text-ink",
};
const ICON = { ok: "✓", error: "!", info: "✦" };
const ICON_TONE = { ok: "bg-ok-bg text-ok", error: "bg-rev-bg text-rev", info: "bg-cream text-accent-deep" };

function ToastItem({ item, onDone, closeLabel }) {
  const timer = useRef(null);
  const start = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onDone(item.id), item.duration);
  }, [item.id, item.duration, onDone]);
  const pause = () => clearTimeout(timer.current);

  useEffect(() => {
    start();
    return () => clearTimeout(timer.current);
  }, [start]);

  return (
    <div
      onMouseEnter={pause}
      onMouseLeave={start}
      onFocus={pause}
      onBlur={start}
      className={`pointer-events-auto flex w-full max-w-[420px] animate-pop-in items-center gap-2.5 rounded-[16px] border bg-popover px-3.5 py-2.5 text-left text-[.92rem] shadow-popover motion-reduce:animate-none ${TONE[item.tone] || TONE.info}`}
    >
      <span aria-hidden="true" className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-[.8rem] font-semibold ${ICON_TONE[item.tone] || ICON_TONE.info}`}>
        {ICON[item.tone] || ICON.info}
      </span>
      <span className="flex-1 leading-snug">{item.message}</span>
      {item.action && (
        <button
          type="button"
          onClick={() => {
            item.action.onClick();
            onDone(item.id);
          }}
          className="min-h-[36px] flex-none rounded-full px-3 font-semibold text-accent-deep hover:bg-hover"
        >
          {item.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={() => onDone(item.id)}
        aria-label={closeLabel}
        className="flex h-9 w-9 flex-none items-center justify-center rounded-full text-ink-soft hover:bg-hover hover:text-ink"
      >
        <span aria-hidden="true">✕</span>
      </button>
    </div>
  );
}

export function ToastProvider({ children }) {
  const { t } = useApp();
  const [items, setItems] = useState([]);
  const [mounted, setMounted] = useState(false);
  const nextId = useRef(1);

  useEffect(() => setMounted(true), []);

  const dismiss = useCallback((id) => setItems((list) => list.filter((x) => x.id !== id)), []);

  const toast = useCallback((opts) => {
    const o = typeof opts === "string" ? { message: opts } : opts || {};
    const id = nextId.current++;
    const item = {
      id,
      message: o.message || "",
      tone: o.tone || "info",
      action: o.action || null,
      // มีปุ่ม "เลิกทำ" → ให้เวลานานขึ้น
      duration: o.duration || (o.action ? 7000 : 3800),
    };
    setItems((list) => [...list.slice(-(MAX - 1)), item]);
    return id;
  }, []);

  const value = useMemo(() => Object.assign(toast, { dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {mounted &&
        createPortal(
          <div
            data-toast-region=""
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed inset-x-0 bottom-0 z-[80] flex flex-col items-center gap-2 px-3 pb-[max(16px,env(safe-area-inset-bottom))]"
          >
            {items.map((item) => (
              <ToastItem key={item.id} item={item} onDone={dismiss} closeLabel={t.close} />
            ))}
          </div>,
          document.body
        )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
