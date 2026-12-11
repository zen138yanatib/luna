"use client";

/* =====================================================================
   Modal — หน้าต่างซ้อนที่เข้าถึงได้ (ใช้ร่วมกันทั้งแอป)
   ---------------------------------------------------------------------
   • portal ไปที่ <body> (ไม่ถูกขังในกล่องที่มี transform / backdrop-filter)
   • role="dialog" + aria-modal + aria-labelledby (หัวข้อ)
   • เปิดแล้วย้ายโฟกัสเข้ามา · Tab วนอยู่ในหน้าต่าง · Esc ปิด · ปิดแล้วคืนโฟกัสให้ปุ่มที่กดเปิด
   • ล็อกการเลื่อนของ <body> แบบนับซ้อน (หน้าต่างซ้อนกันหลายชั้นได้)
   • กดพื้นหลังเพื่อปิด · ปุ่มปิดขนาด 44px ขึ้นไป
   • ลดการเคลื่อนไหว: อนิเมชันถูกตัดโดยกฎ prefers-reduced-motion ใน globals.css
   ===================================================================== */

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

const FOCUSABLE =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"]), [contenteditable="true"], summary';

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
  // ชดเชยความกว้างแถบเลื่อนที่หายไป ไม่ให้หน้าเว็บกระตุกไปทางขวา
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

export default function Modal({
  onClose,
  title,
  titleClassName = "mb-[18px] pr-12 font-display text-[1.4rem] text-ink",
  closeLabel = "Close",
  panelClassName = "",
  overlayClassName = "",
  align = "start", // start = ชิดบน เลื่อนได้ทั้งหน้า · center = กึ่งกลางจอ
  z = "z-[60]",
  initialFocus, // ref ของช่องที่อยากให้โฟกัสก่อน (ไม่ระบุ = ตัวแผงเอง)
  children,
}) {
  const [mounted, setMounted] = useState(false);
  const panelRef = useRef(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted) return;
    const panel = panelRef.current;
    const opener = document.activeElement;
    const token = {};
    stack.push(token);
    lockScroll();

    // ย้ายโฟกัสเข้าหน้าต่าง (รอเฟรมหนึ่งให้เนื้อหาพร้อม)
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
    // โฟกัสหลุดออกนอกหน้าต่าง (เช่น คลิกพื้นที่ว่าง) → ดึงกลับ
    // ยกเว้นแถบแจ้งเตือน (toast) ที่ตั้งใจให้กดได้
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
      // คืนโฟกัสให้ปุ่มที่เปิดหน้าต่าง (ถ้ายังอยู่บนหน้า)
      if (opener && typeof opener.focus === "function" && document.contains(opener)) {
        opener.focus({ preventScroll: true });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  if (!mounted) return null;

  return createPortal(
    <div
      className={`fixed inset-0 ${z} flex animate-fade-in justify-center overflow-y-auto overscroll-contain bg-[rgba(12,8,36,.42)] px-4 py-8 backdrop-blur-[8px] sm:px-5 sm:py-10 ${
        align === "center" ? "items-center" : "items-start"
      } ${overlayClassName}`}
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
        className={`relative w-full animate-pop-in rounded-[22px] border border-cream-deep bg-popover text-left shadow-modal outline-none motion-reduce:animate-none ${panelClassName}`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          title={closeLabel}
          className="absolute right-2 top-2 z-[1] flex h-11 w-11 items-center justify-center rounded-full text-base leading-none text-ink-soft transition-colors hover:bg-hover hover:text-ink"
        >
          <span aria-hidden="true">✕</span>
        </button>
        {title && (
          <h2 id={titleId} className={titleClassName}>
            {title}
          </h2>
        )}
        {children}
      </div>
    </div>,
    document.body
  );
}
