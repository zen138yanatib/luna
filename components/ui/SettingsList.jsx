"use client";

/* รายการตั้งค่าแบบกลุ่ม (คล้ายหน้า Settings ของ iOS) — ใช้ในหน้าต่างตั้งค่า
   • Group  — หัวข้อเล็ก (overline) + กล่องโค้งที่มีเส้นคั่นระหว่างแถว
   • Row    — ไอคอนบนพื้นสี + ชื่อ + คำอธิบาย + ตัวควบคุมด้านขวา (หรือด้านล่างเมื่อ stacked)
   • RowButton — แถวที่กดได้ทั้งแถว (ปุ่มจริง)
   • DisclosureRow — แถวที่กางเนื้อหาได้ (<details> ของเบราว์เซอร์: คีย์บอร์ด/โปรแกรมอ่านหน้าจอใช้ได้ทันที) */

import { forwardRef } from "react";
import { ChevronRight } from "lucide-react";

const cx = (...a) => a.filter(Boolean).join(" ");

// สีพื้นไอคอน (ไอคอนขาวบนพื้นเข้ม — คอนทราสต์ ≥ 3:1 ทั้งสองธีม)
export const TINTS = {
  violet: "bg-[#7c4ddf]",
  sky: "bg-[#0f7fb8]",
  amber: "bg-[#b86a00]",
  green: "bg-[#0e8a6a]",
  pink: "bg-[#c2366a]",
  slate: "bg-[#5b5875]",
  red: "bg-[#c8324f]",
};

// สีตัวหนังสือสำหรับข้อความอันตราย/ผิดพลาด (ธีมสว่างเข้มขึ้นให้ผ่าน AA)
export const DANGER_TEXT = "text-[#b8284a] dark:text-rev";

export function Group({ title, danger = false, children, className = "" }) {
  return (
    <section className={cx("mt-6 first:mt-1", className)}>
      {title && <h3 className={cx("mb-2 px-1 text-overline uppercase", danger ? DANGER_TEXT : "text-ink-soft")}>{title}</h3>}
      <div
        className={cx(
          "overflow-hidden rounded-[20px] [&>*+*]:border-t [&>*+*]:border-line",
          danger ? "bg-rev-bg/50 shadow-[0_0_0_1px_rgb(229_72_111/.28)]" : "bg-ink/[0.035] shadow-[0_0_0_1px_var(--line)]"
        )}
      >
        {children}
      </div>
    </section>
  );
}

export function RowIcon({ icon: Icon, tint = "slate" }) {
  return (
    <span aria-hidden="true" className={cx("flex h-[30px] w-[30px] flex-none items-center justify-center rounded-[9px] text-white", TINTS[tint])}>
      <Icon className="h-[17px] w-[17px]" strokeWidth={2} />
    </span>
  );
}

function RowText({ label, hint, labelId, danger }) {
  return (
    <span className="min-w-0 flex-1">
      <span id={labelId} className={cx("block text-sm2 font-medium", danger ? DANGER_TEXT : "text-ink")}>
        {label}
      </span>
      {hint && <span className="mt-0.5 block text-caption text-ink-soft">{hint}</span>}
    </span>
  );
}

export function Row({ icon, tint, label, hint, labelId, stacked = false, children, className = "" }) {
  if (stacked)
    return (
      <div className={cx("px-4 py-3.5", className)}>
        <div className="flex items-center gap-3">
          {icon && <RowIcon icon={icon} tint={tint} />}
          <RowText label={label} hint={hint} labelId={labelId} />
        </div>
        <div className="mt-3 sm:pl-[42px]">{children}</div>
      </div>
    );
  return (
    <div className={cx("flex min-h-[56px] items-center gap-3 px-4 py-2.5", className)}>
      {icon && <RowIcon icon={icon} tint={tint} />}
      <RowText label={label} hint={hint} labelId={labelId} />
      {children && <span className="flex flex-none items-center">{children}</span>}
    </div>
  );
}

export const RowButton = forwardRef(function RowButton({ icon, tint, label, hint, trailing, danger, className = "", ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className={cx(
        "flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left outline-offset-[-3px] transition-colors duration-150 hover:bg-ink/[0.04] disabled:cursor-wait disabled:opacity-60",
        className
      )}
      {...rest}
    >
      {icon && <RowIcon icon={icon} tint={tint} />}
      <RowText label={label} hint={hint} danger={danger} />
      {trailing ?? <ChevronRight aria-hidden="true" className="h-4 w-4 flex-none text-ink-soft" strokeWidth={2.2} />}
    </button>
  );
});

export const DisclosureRow = forwardRef(function DisclosureRow({ icon, tint, label, badge, danger, open, onToggle, children }, ref) {
  return (
    <details ref={ref} open={open} onToggle={onToggle} className="group/d">
      <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-3 px-4 py-2.5 outline-offset-[-3px] transition-colors duration-150 hover:bg-ink/[0.04] [&::-webkit-details-marker]:hidden">
        {icon && <RowIcon icon={icon} tint={tint} />}
        <span className={cx("min-w-0 flex-1 text-sm2 font-medium", danger ? DANGER_TEXT : "text-ink")}>
          {label}
          {badge}
        </span>
        <ChevronRight aria-hidden="true" className="h-4 w-4 flex-none text-ink-soft transition-transform duration-200 group-open/d:rotate-90" strokeWidth={2.2} />
      </summary>
      <div className="animate-fade-in px-4 pb-4 pt-1">{children}</div>
    </details>
  );
});
