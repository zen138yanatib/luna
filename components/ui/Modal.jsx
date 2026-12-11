"use client";

/* =====================================================================
   Modal — หน้าต่างซ้อนที่เข้าถึงได้ (ใช้ร่วมกันทั้งแอป) · v2
   ---------------------------------------------------------------------
   • iPhone (<640px): แผ่นล่าง (bottom sheet) มุมบนโค้ง มีที่จับ ลากลงเพื่อปิดได้ เว้นขอบล่างตาม safe-area
   • จอใหญ่กว่า: หน้าต่างกลางจอ เงา e3 · หัวหน้าต่าง = ชื่อ + ปุ่มปิด (ติดอยู่ด้านบนตอนเลื่อนเนื้อหา)
   • portal ไปที่ <body> · role="dialog" + aria-modal + aria-labelledby
   • เปิดแล้วย้ายโฟกัสเข้ามา · Tab วนอยู่ในหน้าต่าง · Esc ปิด · ปิดแล้วคืนโฟกัสให้ปุ่มที่กดเปิด
   • ล็อกการเลื่อนของ <body> แบบนับซ้อน (หน้าต่างซ้อนกันหลายชั้นได้)
   ===================================================================== */

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { IconButton } from "./kit";

const FOCUSABLE =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"]), [contenteditable="true"], summary';

const SIZES = { sm: "sm:max-w-[440px]", md: "sm:max-w-[480px]", lg: "sm:max-w-[560px]" };

// ลำดับหน้าต่างที่เปิดอยู่ (ตัวบนสุดอยู่ท้าย) — Esc / Tab ทำงานกับตัวบนสุดเท่านั้น
const stack = [];
let lockCount = 0;
let savedOverflow = "";
let savedPadding = "";

function lockScroll() {
  if (lockCount++ > 0) return;
  const body = document.body;
  savedOverflow = body.style.overflow;
  savedPadding = body.style.paddingRight;
  // ชดเชยความกว้างแถบเลื่อนที่หายไป ไม่ให้หน้าเว็บกระตุก
  const gap = window.innerWidth - document.documentElement.clientWidth;
  if (gap > 0) body.style.paddingRight = `${gap}px`;
  body.style.overflow = "hidden";
}
function unlockScroll() {
  if (--lockCount > 0) return;
  lockCount = 0;
  document.body.style.overflow = savedOverflow;
  document.body.style.paddingRight = savedPadding;
}

function focusables(root) {
  return Array.from(root.querySelectorAll(FOCUSABLE)).filter(
    (el) => !el.hasAttribute("inert") && (el.offsetParent !== null || el === document.activeElement)
  );
}

const isSheet = () => typeof window !== "undefined" && window.matchMedia?.("(max-width: 639.98px)").matches;

export default function Modal({
  onClose,
  title,
  closeLabel = "Close",
  size = "md", // sm 440 · md 480 · lg 560 (จอใหญ่)
  bodyClassName = "",
  overlayClassName = "",
  z = "z-[60]",
  initialFocus, // ref ของช่องที่อยากให้โฟกัสก่อน (ไม่ระบุ = ตัวแผงเอง)
  children,
}) {
  const [mounted, setMounted] = useState(false);
  const panelRef = useRef(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // ลากแผ่นล่างลงเพื่อปิด (เฉพาะมือถือ จับที่หัวแผ่น)
  const drag = useRef(null);
  const [dy, setDy] = useState(0);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted) return;
    const panel = panelRef.current;
    const opener = document.activeElement;
    const token = {};
    stack.push(token);
    lockScroll();

    const raf = requestAnimationFrame(() => {
      const target = initialFocus?.current || panel;
      target?.focus({ preventScroll: true });
    });

    const isTop = () => stack[stack.length - 1] === token;
    const onKey = (e) => {
      if (!isTop()) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        closeRef.current?.();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const list = focusables(panel);
      if (!list.length) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    // โฟกัสหลุดออกนอกหน้าต่าง → ดึงกลับ (ยกเว้นแถบแจ้งเตือน toast ที่ตั้งใจให้กดได้)
    const onFocusIn = (e) => {
      if (!isTop() || !panel || panel.contains(e.target)) return;
      if (e.target.closest?.("[data-toast-region]")) return;
      panel.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("focusin", onFocusIn);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("focusin", onFocusIn);
      const i = stack.indexOf(token);
      if (i !== -1) stack.splice(i, 1);
      unlockScroll();
      if (opener && typeof opener.focus === "function" && document.contains(opener)) {
        opener.focus({ preventScroll: true });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  if (!mounted) return null;

  const onDragStart = (e) => {
    if (!isSheet() || e.target.closest("button")) return;
    drag.current = { y: e.clientY, id: e.pointerId };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onDragMove = (e) => {
    if (!drag.current) return;
    setDy(Math.max(0, e.clientY - drag.current.y));
  };
  const onDragEnd = () => {
    if (!drag.current) return;
    drag.current = null;
    if (dy > 110) {
      navigator.vibrate?.(10);
      onClose();
    } else setDy(0);
  };

  return createPortal(
    <div
      className={`fixed inset-0 ${z} flex animate-fade-in items-end justify-center overflow-y-auto overscroll-contain bg-[rgba(12,8,36,.45)] backdrop-blur-[6px] sm:items-center sm:px-5 sm:py-8 ${overlayClassName}`}
      onMouseDown={(e) => {
        // ต้องกดลงและปล่อยบนพื้นหลังเอง — ลากเลือกข้อความจากในหน้าต่างออกมาแล้วปล่อยข้างนอกไม่นับ
        e.currentTarget.dataset.down = e.target === e.currentTarget ? "1" : "";
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && e.currentTarget.dataset.down === "1") onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        data-modal-panel=""
        style={dy ? { transform: `translateY(${dy}px)`, transition: "none" } : undefined}
        className={`modal-panel relative flex max-h-[calc(100dvh-max(16px,env(safe-area-inset-top)))] w-full flex-col overflow-hidden rounded-t-[28px] bg-raised text-left shadow-e3 outline-none backdrop-blur-xl transition-transform duration-200 sm:max-h-[min(880px,calc(100dvh-48px))] sm:rounded-[28px] ${SIZES[size] || size}`}
      >
        {/* หัวหน้าต่าง: ที่จับ (มือถือ) + ชื่อ + ปุ่มปิด */}
        <div
          className="flex-none touch-none select-none px-5 pt-2.5 sm:touch-auto sm:px-6 sm:pt-5"
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
        >
          <span aria-hidden="true" className="mx-auto mb-2 block h-1.5 w-10 rounded-full bg-line-strong sm:hidden" />
          <div className="flex min-h-[44px] items-center justify-between gap-3">
            {title ? (
              <h2 id={titleId} className="min-w-0 font-display text-h2 text-ink">
                {title}
              </h2>
            ) : (
              <span />
            )}
            <IconButton icon={X} label={closeLabel} onClick={onClose} className="-mr-2 sm:-mr-2.5" />
          </div>
        </div>
        <div
          className={`themed-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(24px,calc(env(safe-area-inset-bottom)+16px))] pt-3 sm:px-6 sm:pb-6 ${bodyClassName}`}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
