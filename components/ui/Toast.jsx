"use client";

/* =====================================================================
   Toast — แจ้งผลสั้น ๆ แบบซ้อนกัน (คัดลอกแล้ว / บันทึกแล้ว / เลิกทำ …) · v2
   ---------------------------------------------------------------------
   const toast = useToast();
   toast({ message, tone: "ok" | "error" | "info", action: { label, onClick }, duration })
   • มือถือ: ลอยเหนือแถบเมนูล่าง · จอกลาง/ใหญ่: มุมขวาบน ใต้ปุ่มมุมขวา
   • ซ้อนกันได้สูงสุด 4 อัน · หายเองตามเวลา · ชี้เมาส์/โฟกัสค้างไว้ = หยุดนับเวลา
   • role="status" ให้โปรแกรมอ่านหน้าจออ่านให้ฟัง · ลดการเคลื่อนไหวตามค่าเครื่อง
   ===================================================================== */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useApp } from "@/context/AppContext";

const ToastContext = createContext(null);
const MAX = 4;
const OUT_MS = 180;

const TONES = {
  ok: { Icon: CheckCircle2, tile: "bg-ok-bg text-ok" },
  error: { Icon: AlertCircle, tile: "bg-rev-bg text-rev" },
  info: { Icon: Info, tile: "bg-violet/15 text-violet dark:text-[#c4b5fd]" },
};

function ToastItem({ item, onDone, closeLabel }) {
  const timer = useRef(null);
  const [leaving, setLeaving] = useState(false);
  const leave = useCallback(() => {
    setLeaving(true);
    setTimeout(() => onDone(item.id), OUT_MS);
  }, [item.id, onDone]);
  const start = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(leave, item.duration);
  }, [item.duration, leave]);
  const pause = () => clearTimeout(timer.current);
  // หยุดนับเวลาตอนชี้ค้าง เฉพาะเครื่องที่มีเมาส์จริง — บนจอสัมผัส toast อาจโผล่ใต้นิ้วที่เพิ่งแตะ แล้วค้างไม่หายเอง
  const hoverPause = () => {
    if (window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) pause();
  };

  useEffect(() => {
    start();
    return () => clearTimeout(timer.current);
  }, [start]);

  const tone = TONES[item.tone] || TONES.info;
  return (
    <div
      data-toast=""
      data-tone={item.tone}
      onMouseEnter={hoverPause}
      onMouseLeave={start}
      onFocus={pause}
      onBlur={start}
      className={`pointer-events-auto flex w-full max-w-[400px] items-center gap-3 rounded-[18px] bg-raised py-2 pl-2.5 pr-1.5 text-left text-sm2 text-ink shadow-e3 backdrop-blur-xl ${
        leaving ? "toast-out" : "toast-in"
      }`}
    >
      <span aria-hidden="true" className={`flex h-8 w-8 flex-none items-center justify-center rounded-full ${tone.tile}`}>
        <tone.Icon className="h-[18px] w-[18px]" strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1 py-1 leading-snug">{item.message}</span>
      {item.action && (
        <button
          type="button"
          onClick={() => {
            item.action.onClick();
            leave();
          }}
          className="min-h-[40px] flex-none rounded-full px-3 font-semibold text-accent-deep transition-colors hover:bg-hover"
        >
          {item.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={leave}
        aria-label={closeLabel}
        title={closeLabel}
        className="flex h-10 w-10 flex-none items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-hover hover:text-ink"
      >
        <X aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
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
    if (item.tone === "error") navigator.vibrate?.(12);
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
            className="pointer-events-none fixed inset-x-0 bottom-[calc(92px+env(safe-area-inset-bottom))] z-[80] flex flex-col items-center gap-2 px-3 md:inset-x-auto md:bottom-auto md:right-[18px] md:top-[66px] md:w-[400px] md:items-end md:px-0"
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
