"use client";

/* ชิ้นส่วน UI ที่หน้า Marketplace ใช้ซ้ำ — ใช้โทเคนสีชุดเดียวกับทั้งแอป
   (bg-card-bg / border-cream-deep / text-ink …) จึงสลับธีมมืด-สว่างได้เอง */

import { Children, useState } from "react";
import { imageUrl } from "@/lib/marketApi";
import ThemedSelect from "../ThemedSelect";
import { localeOf } from "@/lib/i18n";

export function Tokens({ n, className = "" }) {
  return (
    <span className={`whitespace-nowrap tabular-nums ${className}`}>
      <span className="mr-1 text-gold" aria-hidden="true">
        ✦
      </span>
      {Number(n || 0).toLocaleString("en-US")}
    </span>
  );
}

export function Stars({ value = 0, count, size = "text-[.9rem]" }) {
  const full = Math.round(value);
  return (
    <span className={`inline-flex items-center gap-1 ${size}`} aria-label={`${value} / 5`}>
      <span className="tracking-[.05em] text-gold">
        {"★".repeat(full)}
        <span className="text-cream-deep">{"★".repeat(5 - full)}</span>
      </span>
      {count !== undefined && <span className="text-[.8rem] text-ink-soft">({count})</span>}
    </span>
  );
}

const BTN = {
  primary:
    "bg-accent-grad text-white shadow-accent hover:-translate-y-px disabled:bg-none disabled:bg-cream-deep disabled:text-ink-soft disabled:shadow-none",
  soft: "bg-card-bg text-ink border border-cream-deep hover:bg-hover",
  ghost: "text-ink-soft hover:bg-cream hover:text-accent-deep",
  danger: "bg-card-bg text-rev border border-rev hover:bg-rev-bg",
};

export function Button({ variant = "soft", className = "", ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={`rounded-full px-4 py-2 text-[.92rem] transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0 ${BTN[variant]} ${className}`}
    />
  );
}

// ปุ่มที่ต้องกดสองครั้ง (สำหรับการกระทำที่ย้อนไม่ได้) — ไม่ใช้ window.confirm
export function ConfirmButton({ children, confirmText, onConfirm, variant = "soft", ...props }) {
  const [armed, setArmed] = useState(false);
  return (
    <Button
      variant={armed ? "primary" : variant}
      onBlur={() => setArmed(false)}
      onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}
      {...props}
    >
      {armed ? confirmText : children}
    </Button>
  );
}

export function Card({ className = "", ...props }) {
  return <div {...props} className={`rounded-[18px] border border-cream-deep bg-card-bg shadow-chip ${className}`} />;
}

export function Field({ label, hint, children, className = "" }) {
  return (
    <label className={`flex flex-col gap-1 text-left ${className}`}>
      <span className="text-[.85rem] text-ink-soft">{label}</span>
      {children}
      {hint && <span className="text-[.78rem] text-ink-soft">{hint}</span>}
    </label>
  );
}

const INPUT =
  "rounded-[12px] border border-cream-deep bg-field px-3 py-2 text-[.95rem] text-ink transition-colors placeholder:text-ink-soft focus:border-accent-deep focus:ring-2 focus:ring-accent/30";
// กว้างเต็มช่องเป็นค่าเริ่มต้น — แต่ถ้าส่ง w-… มาเอง ต้องไม่ใส่ w-full ซ้อน
// (ไม่งั้น w-full ชนะเพราะลำดับใน CSS แล้วช่องจะกว้างเต็มแถวทับของข้าง ๆ)
const field = (cls = "") => `${INPUT} ${/(^|\s)w-/.test(cls) ? "" : "w-full"} ${cls}`;
export const Input = (props) => <input {...props} className={field(props.className)} />;
export const Textarea = (props) => <textarea rows={3} {...props} className={`${field(props.className)} resize-y`} />;
// ตัวเลือกแบบเข้าธีม (แทน <select> ที่เบราว์เซอร์วาดแผงเป็นสีขาวเสมอ) — รับ <option> เหมือนเดิม
// และส่ง onChange เป็นรูป { target: { value } } ให้โค้ดเดิมใช้ต่อได้
export const Select = ({ children, value, onChange, className = "", disabled, id, ...rest }) => {
  const options = Children.toArray(children)
    .filter((c) => c?.props)
    .map((c) => ({ value: c.props.value ?? "", label: c.props.children }));
  return (
    <ThemedSelect
      id={id}
      value={value}
      options={options}
      disabled={disabled}
      ariaLabel={rest["aria-label"]}
      onChange={(v) => onChange?.({ target: { value: v } })}
      className={/(^|\s)w-/.test(className) ? className : `w-full ${className}`}
    />
  );
};

export function Notice({ type = "info", children }) {
  if (!children) return null;
  const tone =
    type === "error"
      ? "bg-rev-bg text-rev"
      : type === "ok"
        ? "bg-ok-bg text-ok"
        : "bg-surface-soft text-ink-soft border border-cream-deep";
  return (
    <p role={type === "error" ? "alert" : "status"} className={`rounded-[12px] px-3 py-2 text-left text-[.9rem] ${tone}`}>
      {children}
    </p>
  );
}

export function Empty({ children, icon = "✦", action }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[22px] border border-dashed border-cream-deep px-6 py-12 text-center">
      <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full bg-card-bg text-[1.4rem] text-gold shadow-chip">
        {icon}
      </span>
      <p className="max-w-[42ch] text-[.95rem] leading-relaxed text-ink-soft">{children}</p>
      {action}
    </div>
  );
}

/* ระหว่างโหลด: โครงรายการจาง ๆ มีแถบแสงชมพู-ม่วงกวาดผ่าน (แทนข้อความ "กำลังโหลด…" เฉย ๆ)
   rows = จำนวนแถว, ข้อความยังอ่านได้ด้วยโปรแกรมอ่านหน้าจอ */
export function Skeleton({ className = "", delay = 0 }) {
  return <div aria-hidden="true" className={`skel ${className}`} style={{ "--skel-delay": `${delay}s` }} />;
}

export function Loading({ text, rows = 3 }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-3 py-4">
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="flex items-center gap-3.5 rounded-[18px] border border-cream-deep bg-card-bg p-4"
          style={{ opacity: 1 - i * 0.18 }}
        >
          <Skeleton className="h-11 w-11 flex-none !rounded-full" delay={i * 0.12} />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-3/5" delay={i * 0.12 + 0.05} />
            <Skeleton className="h-3 w-11/12" delay={i * 0.12 + 0.1} />
          </div>
          <Skeleton className="hidden h-7 w-16 flex-none !rounded-full sm:block" delay={i * 0.12 + 0.15} />
        </div>
      ))}
      <p className="flex items-center justify-center gap-2 pt-1 text-[.82rem] text-ink-soft">
        <span aria-hidden="true" className="animate-pulse-soft bg-accent-grad bg-clip-text text-transparent [-webkit-background-clip:text]">
          ✦
        </span>
        {text}
      </p>
    </div>
  );
}

// สีป้ายสถานะ: เขียว = จบดี, แดง = มีปัญหา, ทอง = รอใครสักคน
const STATUS_TONE = {
  completed: "bg-ok-bg text-ok",
  approved: "bg-ok-bg text-ok",
  active: "bg-ok-bg text-ok",
  paid: "bg-gold/20 text-ink",
  requested: "bg-gold/20 text-ink",
  pending: "bg-gold/20 text-ink",
  open: "bg-gold/20 text-ink",
  cancelled: "bg-cream-deep text-ink-soft",
  hidden: "bg-cream-deep text-ink-soft",
  draft: "bg-cream-deep text-ink-soft",
  disputed: "bg-rev-bg text-rev",
  rejected: "bg-rev-bg text-rev",
  suspended: "bg-rev-bg text-rev",
  removed: "bg-rev-bg text-rev",
};
export function Badge({ status, children }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-[3px] text-[.76rem] ${STATUS_TONE[status] || "bg-accent/20 text-ink"}`}>
      {children}
    </span>
  );
}

export function ProductImage({ src, alt, className = "" }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={imageUrl(src)} alt={alt} loading="lazy" className={`object-cover ${className}`} />
  ) : (
    <div aria-hidden="true" className={`flex items-center justify-center bg-deck-back text-[2rem] text-gold/70 ${className}`}>
      ✦
    </div>
  );
}

// ปุ่มสลับมุมมอง (ไม่ใช่ tablist เต็มรูปแบบ เพราะไม่มี tabpanel/ลูกศร) → ใช้ aria-pressed
export function Tabs({ tabs, value, onChange, label }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {tabs.map(([id, label, badge]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`relative min-h-[36px] whitespace-nowrap rounded-full px-4 py-1.5 text-[.9rem] transition-all ${
            value === id ? "bg-accent-fill text-white shadow-accent" : "bg-card-bg text-ink-soft shadow-chip hover:text-ink"
          }`}
        >
          {label}
          {badge > 0 && (
            <span className="ml-1.5 rounded-full bg-gold px-1.5 text-[.72rem] text-[#3a2400]">{badge}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export const fmtDate = (iso, lang) =>
  iso
    ? new Date(iso).toLocaleString(localeOf(lang), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : "-";

export const shortId = (id) => (id || "").split("_")[1]?.slice(0, 8).toUpperCase() || id;
