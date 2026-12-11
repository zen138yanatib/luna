"use client";

/* =====================================================================
   kit.jsx — ชิ้นส่วน UI พื้นฐานของระบบดีไซน์ v2 ("Celestial minimal")
   ---------------------------------------------------------------------
   หลักการ
   • สีไล่ (gradient) ใช้เฉพาะปุ่มหลัก "หนึ่งปุ่มต่อหน้า" (Button variant="primary")
   • ปุ่มรอง/ชิป = พื้นเรียบ + เส้นขอบบาง · ชิปที่เลือก = พื้นกลับสี (inverse) อ่านชัดทั้งสองธีม
   • พื้นผิว 3 ระดับ: ฉากหลัง → Card (กระจก) → raised (ทึบ เช่น เมนูลอย)
   • ไอคอนชุดเดียวทั้งแอป: lucide-react (เส้น 1.75)
   ===================================================================== */

import { forwardRef } from "react";
import { colorOf, navOf } from "../shell/navItems";

const cx = (...a) => a.filter(Boolean).join(" ");

const BTN_BASE =
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium outline-none transition-[transform,background-color,box-shadow,color,opacity] duration-200 ease-out active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100";
const BTN_VARIANT = {
  primary: "btn-shine bg-accent-grad text-white shadow-accent-btn enabled:hover:-translate-y-px enabled:hover:shadow-accent-btn-hover",
  secondary: "bg-raised text-ink shadow-e1 enabled:hover:bg-hover enabled:hover:shadow-e2",
  ghost: "text-ink-soft enabled:hover:bg-hover enabled:hover:text-ink",
  inverse: "bg-inverse text-on-inverse shadow-e1 enabled:hover:-translate-y-px enabled:hover:shadow-e2",
  danger: "bg-[#c8324f] text-white shadow-e1 enabled:hover:bg-[#b02a45]",
};
const BTN_SIZE = {
  sm: "min-h-[36px] px-3.5 text-sm2",
  md: "min-h-[44px] px-5 text-body",
  lg: "min-h-[52px] px-7 text-h3",
};

export const Button = forwardRef(function Button(
  { variant = "secondary", size = "md", block = false, icon: Icon, iconRight: IconRight, loading = false, className = "", children, type = "button", ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-busy={loading || undefined}
      className={cx(BTN_BASE, BTN_VARIANT[variant], BTN_SIZE[size], block && "w-full", className)}
      {...rest}
    >
      {loading ? <Spinner /> : Icon ? <Icon aria-hidden="true" className="h-[1.1em] w-[1.1em] flex-none" strokeWidth={1.9} /> : null}
      {children}
      {IconRight && <IconRight aria-hidden="true" className="h-[1.1em] w-[1.1em] flex-none" strokeWidth={1.9} />}
    </button>
  );
});

// ปุ่มไอคอนอย่างเดียว — ต้องมี label (ชื่อที่โปรแกรมอ่านหน้าจออ่าน) เสมอ
export const IconButton = forwardRef(function IconButton({ icon: Icon, label, variant = "ghost", size = 40, className = "", ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cx(BTN_BASE, BTN_VARIANT[variant], "flex-none p-0", className)}
      style={{ width: size, height: size }}
      {...rest}
    >
      <Icon aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.9} />
    </button>
  );
});

export function Spinner({ className = "h-4 w-4" }) {
  return <span aria-hidden="true" className={cx("inline-block animate-spin rounded-full border-2 border-current border-r-transparent", className)} />;
}

// ชิปตัวกรอง/ตัวเลือก — aria-pressed บอกสถานะ
export function Chip({ selected = false, icon: Icon, className = "", children, ...rest }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cx(
        "inline-flex min-h-[38px] flex-none items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm2 font-medium outline-none transition-[background-color,color,box-shadow] duration-200",
        selected ? "bg-inverse text-on-inverse shadow-e2" : "bg-raised/80 text-ink-soft shadow-e1 hover:bg-hover hover:text-ink",
        className
      )}
      {...rest}
    >
      {Icon && <Icon aria-hidden="true" className="h-4 w-4 flex-none" strokeWidth={1.9} />}
      {children}
    </button>
  );
}

// การ์ดกระจก (พื้นผิวระดับ 1) · as = แท็กที่ต้องการ (section/article/div)
export function Card({ as: Tag = "div", pad = "p-5 sm:p-6", className = "", children, ...rest }) {
  return (
    <Tag className={cx("fx-card rounded-[24px] bg-card-bg shadow-e2 backdrop-blur-xl", pad, className)} {...rest}>
      {children}
    </Tag>
  );
}

// ไอคอนประจำหมวดบนพื้นไล่สีของหมวดนั้น
export function DeckIcon({ deck, size = 44, iconSize = 22, className = "" }) {
  const c = colorOf(deck);
  const Icon = navOf(deck).icon;
  return (
    <span
      aria-hidden="true"
      className={cx("flex flex-none items-center justify-center rounded-[14px] shadow-e1", className)}
      style={{ width: size, height: size, background: c.grad, color: c.ink, boxShadow: `0 8px 22px -8px ${c.glow}` }}
    >
      <Icon style={{ width: iconSize, height: iconSize }} strokeWidth={1.9} />
    </span>
  );
}

// หัวหน้าแบบกระชับ (แทนส่วนหัวใหญ่เดิม): ไอคอนหมวด + ชื่อ + คำอธิบายสั้น + ปุ่ม/ตัวเลือกทางขวา
export function PageHeader({ deck, title, subtitle, actions, className = "" }) {
  return (
    <header className={cx("relative z-[1] mx-auto flex w-full max-w-[1080px] flex-wrap items-end justify-between gap-x-6 gap-y-4 px-5 pb-5 pt-5 text-left sm:px-8 md:pt-8", className)}>
      <div className="flex min-w-0 items-center gap-3.5">
        {/* ไอคอนหน้า: วงแสงหมุน + ดาวโคจร (สีของหน้า — app/styles/themes.css) */}
        <span className="relative isolate flex-none">
          <span aria-hidden="true" className="deck-halo" />
          <span aria-hidden="true" className="deck-orbit" />
          <DeckIcon deck={deck} />
        </span>
        <div className="min-w-0">
          <h1 className="deck-title font-display text-title">{title}</h1>
          {subtitle && <p className="mt-0.5 max-w-[60ch] text-sm2 text-ink-soft">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-none items-center gap-2">{actions}</div>}
    </header>
  );
}

// ตัวเลือกแบบแบ่งช่อง (segmented) — กลุ่มปุ่ม aria-pressed ในกล่องเดียว
export function Segmented({ options, value, onChange, label, size = "md", className = "" }) {
  return (
    <div role="group" aria-label={label} className={cx("inline-flex gap-1 rounded-full bg-raised/80 p-1 shadow-e1", className)}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.id)}
            className={cx(
              "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-medium outline-none transition-[background-color,color,box-shadow] duration-200",
              size === "sm" ? "min-h-[32px] px-3 text-caption" : "min-h-[38px] px-4 text-sm2",
              on ? "bg-inverse text-on-inverse shadow-e2" : "text-ink-soft hover:text-ink"
            )}
          >
            {o.icon && <o.icon aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// หัวข้อย่อยในหน้า (overline + ชื่อ)
export function SectionTitle({ overline, title, action, className = "" }) {
  return (
    <div className={cx("mb-3 flex items-end justify-between gap-3", className)}>
      <div>
        {overline && <p className="text-overline uppercase text-ink-soft">{overline}</p>}
        <h2 className="font-display text-h2 text-ink">{title}</h2>
      </div>
      {action}
    </div>
  );
}
