"use client";

/* ชิ้นส่วน UI ที่หน้า Marketplace ใช้ซ้ำ (ดีไซน์ v2) — สร้างบน components/ui/kit.jsx
   ใช้โทเคนสีชุดเดียวกับทั้งแอป (bg-card-bg / border-line / text-ink …) จึงสลับธีมมืด-สว่างได้เอง */

import { Children, useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import {
  Ban,
  BadgeCheck,
  CircleAlert,
  CircleCheck,
  CirclePause,
  Clock,
  EyeOff,
  Flame,
  Gem,
  Hourglass,
  Info,
  LayoutGrid,
  Layers,
  Minus,
  MoonStar,
  Package,
  PackageCheck,
  PencilLine,
  Plus,
  Shield,
  Sparkles,
  Flower2,
  Star,
  Tag,
  Trash2,
  TriangleAlert,
  Truck,
  Undo2,
  X,
} from "lucide-react";
import { imageUrl } from "@/lib/marketApi";
import { MARKET_UI_TEXT } from "@/lib/marketText";
import { useMarketText } from "@/context/MarketContext";
import { Button as KitButton } from "../ui/kit";
import ThemedSelect from "../ThemedSelect";
import useScrollEdge from "../ui/useScrollEdge";
import { localeOf } from "@/lib/i18n";

const cx = (...a) => a.filter(Boolean).join(" ");

// ข้อความ UI v2 ของตลาด
export function useUiText() {
  const { lang } = useMarketText();
  return MARKET_UI_TEXT[lang] || MARKET_UI_TEXT.en;
}

// ไอคอนประจำหมวดสินค้า (key จาก /api/market/meta) — "" = ทั้งหมด
export const CATEGORY_ICON = {
  "": LayoutGrid,
  reading: MoonStar,
  amulet: Shield,
  worship: Flame,
  crystal: Gem,
  tarot_deck: Layers,
  ritual: Flower2,
  other: Tag,
};
export const categoryIcon = (key) => CATEGORY_ICON[key] || Tag;

export function Tokens({ n, className = "" }) {
  return (
    <span className={`whitespace-nowrap tabular-nums ${className}`}>
      <span className="mr-[.2em] text-[.85em] text-gold" aria-hidden="true">
        ✦
      </span>
      {Number(n || 0).toLocaleString("en-US")}
    </span>
  );
}

export function Stars({ value = 0, count, size = "text-sm2" }) {
  const full = Math.round(value);
  return (
    <span className={`inline-flex items-center gap-1 ${size}`} role="img" aria-label={`${value} / 5`}>
      <span className="inline-flex items-center gap-[1px]" aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => (
          <Star key={i} className={cx("h-[.95em] w-[.95em]", i < full ? "fill-gold text-gold" : "text-line-strong")} strokeWidth={1.8} />
        ))}
      </span>
      {count !== undefined && <span className="text-caption tabular-nums text-ink-soft">({count})</span>}
    </span>
  );
}

// ปุ่มของตลาด = ปุ่มจาก kit · soft → secondary · danger แบบนุ่ม (ไม่ใช่พื้นแดงทึบ)
const VARIANT = { primary: "primary", soft: "secondary", secondary: "secondary", ghost: "ghost", inverse: "inverse", danger: "secondary" };
export function Button({ variant = "soft", size = "md", className = "", ...props }) {
  return (
    <KitButton
      variant={VARIANT[variant] || "secondary"}
      size={size}
      className={cx(variant === "danger" && "!text-rev enabled:hover:!bg-rev-bg", className)}
      {...props}
    />
  );
}

// ปุ่มที่ต้องกดสองครั้ง (สำหรับการกระทำที่ย้อนไม่ได้) — ไม่ใช้ window.confirm
export function ConfirmButton({ children, confirmText, onConfirm, variant = "soft", ...props }) {
  const [armed, setArmed] = useState(false);
  return (
    <Button
      variant={armed ? (variant === "danger" ? "inverse" : "primary") : variant}
      onBlur={() => setArmed(false)}
      onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}
      {...props}
    >
      {armed ? confirmText : children}
    </Button>
  );
}

// การ์ดกระจก (พื้นผิวระดับ 1) — padding ส่งมากับ className
export function Card({ as: Tag = "div", className = "", ...props }) {
  return <Tag {...props} className={cx("rounded-[24px] bg-card-bg shadow-e2 backdrop-blur-xl", className)} />;
}

export function Field({ label, hint, children, className = "" }) {
  return (
    <label className={`flex flex-col gap-1.5 text-left ${className}`}>
      <span className="text-caption font-medium text-ink-soft">{label}</span>
      {children}
      {hint && <span className="text-caption text-ink-soft">{hint}</span>}
    </label>
  );
}

const INPUT =
  "min-h-[44px] rounded-[14px] border border-line bg-field px-3.5 py-2 text-body text-ink outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-ink-soft hover:border-line-strong focus:border-[#7c4ddf] focus:ring-[3px] focus:ring-[#7c4ddf]/20";
// กว้างเต็มช่องเป็นค่าเริ่มต้น — แต่ถ้าส่ง w-… มาเอง ต้องไม่ใส่ w-full ซ้อน
// (ไม่งั้น w-full ชนะเพราะลำดับใน CSS แล้วช่องจะกว้างเต็มแถวทับของข้าง ๆ)
const field = (cls = "") => `${INPUT} ${/(^|\s)w-/.test(cls) ? "" : "w-full"} ${cls}`;
export const Input = (props) => <input {...props} className={field(props.className)} />;
export const Textarea = (props) => <textarea rows={3} {...props} className={`${field(props.className)} resize-y leading-relaxed`} />;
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

const NOTICE = {
  error: ["bg-rev-bg text-rev", CircleAlert],
  ok: ["bg-ok-bg text-ok", CircleCheck],
  info: ["bg-raised/70 text-ink-soft shadow-e1", Info],
};
export function Notice({ type = "info", children }) {
  if (!children) return null;
  const [tone, Icon] = NOTICE[type] || NOTICE.info;
  return (
    <p role={type === "error" ? "alert" : "status"} className={`flex items-start gap-2.5 rounded-[16px] px-3.5 py-2.5 text-left text-sm2 ${tone}`}>
      <Icon aria-hidden="true" className="mt-[3px] h-4 w-4 flex-none" strokeWidth={2} />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

// สถานะว่าง: ไอคอนในวงกลมสีหมวด + หัวข้อ + คำอธิบาย + ปุ่ม
export function Empty({ children, title, icon: Icon = Package, action }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[24px] border border-dashed border-line-strong px-6 py-12 text-center">
      <span aria-hidden="true" className="market-empty-icon flex h-16 w-16 items-center justify-center rounded-[20px]">
        <Icon className="h-7 w-7" strokeWidth={1.75} />
      </span>
      {title && <p className="font-display text-h3 text-ink">{title}</p>}
      <p className="max-w-[42ch] text-sm2 text-ink-soft">{children}</p>
      {action}
    </div>
  );
}

/* ระหว่างโหลด: โครงรายการจาง ๆ มีแถบแสงกวาดผ่าน (แทนข้อความ "กำลังโหลด…" เฉย ๆ)
   rows = จำนวนแถว, ข้อความยังอ่านได้ด้วยโปรแกรมอ่านหน้าจอ */
export function Skeleton({ className = "", delay = 0 }) {
  return <div aria-hidden="true" className={`skel ${className}`} style={{ "--skel-delay": `${delay}s` }} />;
}

export function Loading({ text, rows = 3 }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-3 py-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3.5 rounded-[20px] bg-card-bg p-4 shadow-e1" style={{ opacity: 1 - i * 0.18 }}>
          <Skeleton className="h-12 w-12 flex-none !rounded-[14px]" delay={i * 0.12} />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-3/5" delay={i * 0.12 + 0.05} />
            <Skeleton className="h-3 w-11/12" delay={i * 0.12 + 0.1} />
          </div>
          <Skeleton className="hidden h-7 w-16 flex-none !rounded-full sm:block" delay={i * 0.12 + 0.15} />
        </div>
      ))}
      <span className="sr-only">{text}</span>
    </div>
  );
}

/* ป้ายสถานะ: สี + ไอคอน (ไม่สื่อด้วยสีอย่างเดียว)
   เขียว = จบดี · แดง = มีปัญหา · อำพัน = รอใครสักคน · ฟ้า = กำลังดำเนินการ · เทา = ปิด/ซ่อน */
const TONE = {
  ok: "bg-ok-bg text-ok",
  wait: "bg-gold/20 text-ink",
  go: "bg-[#0284c7]/[.12] text-ink",
  off: "bg-hover text-ink-soft",
  bad: "bg-rev-bg text-rev",
};
const STATUS = {
  completed: ["ok", CircleCheck],
  approved: ["ok", BadgeCheck],
  active: ["ok", CircleCheck],
  delivered: ["ok", PackageCheck],
  refunded: ["ok", Undo2],
  paid: ["wait", Clock],
  requested: ["wait", Clock],
  pending: ["wait", Hourglass],
  open: ["wait", Clock],
  accepted: ["go", PackageCheck],
  shipped: ["go", Truck],
  shipped_back: ["go", Truck],
  in_service: ["go", Sparkles],
  cancelled: ["off", Ban],
  hidden: ["off", EyeOff],
  draft: ["off", PencilLine],
  disputed: ["bad", TriangleAlert],
  rejected: ["bad", Ban],
  suspended: ["bad", CirclePause],
  removed: ["bad", Trash2],
};
// kind="payout": "paid" ของการถอนเงิน = โอนแล้ว (จบดี) ไม่ใช่ "รอร้าน"
export function Badge({ status, kind, children }) {
  const [tone, Icon] = kind === "payout" && status === "paid" ? ["ok", CircleCheck] : STATUS[status] || ["go", Info];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full py-[3px] pl-2 pr-2.5 text-caption font-medium ${TONE[tone]}`}>
      <Icon aria-hidden="true" className="h-3.5 w-3.5 flex-none" strokeWidth={2} />
      {children}
    </span>
  );
}

export function ProductImage({ src, alt, className = "", style, eager = false }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={imageUrl(src)}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      style={style}
      className={`bg-hover object-cover ${className}`}
    />
  ) : (
    <div aria-hidden="true" style={style} className={`market-ph flex items-center justify-center ${className}`}>
      <Gem className="h-[28%] max-h-12 w-[28%] max-w-12" strokeWidth={1.4} />
    </div>
  );
}

/* ปุ่มสลับมุมมอง (ไม่ใช่ tablist เต็มรูปแบบ เพราะไม่มี tabpanel/ลูกศร) → ใช้ aria-pressed
   หน้าตาแบบ segmented ของ kit · แถวเลื่อนซ้าย-ขวาได้บนจอแคบ */
export function Tabs({ tabs, value, onChange, label }) {
  return (
    <ScrollRow className="-mx-1 -my-2 px-1 py-2">
      <div role="group" aria-label={label} className="inline-flex gap-1 rounded-full bg-raised/80 p-1 shadow-e1">
        {tabs.map(([id, text, badge]) => {
          const on = value === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(id)}
              className={cx(
                "inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm2 font-medium outline-none transition-[background-color,color,box-shadow] duration-200",
                on ? "bg-inverse text-on-inverse shadow-e2" : "text-ink-soft hover:text-ink"
              )}
            >
              {text}
              {badge > 0 && <span className="min-w-[20px] rounded-full bg-gold px-1.5 text-center text-caption tabular-nums text-[#3a2400]">{badge}</span>}
            </button>
          );
        })}
      </div>
    </ScrollRow>
  );
}

// แถวที่เลื่อนซ้าย-ขวาได้ ขอบจางบอกว่ายังมีต่อ (เว้นขอบบน-ล่างให้เงาไม่ถูกตัด)
export function ScrollRow({ className = "", children, ...rest }) {
  const ref = useRef(null);
  useScrollEdge(ref);
  return (
    <div ref={ref} className={cx("scroll-fade-x overflow-x-auto", className)} {...rest}>
      {children}
    </div>
  );
}

/* แถบติดบนของตลาด — โปร่งตอนอยู่ที่เดิม เป็นกระจกเมื่อเลื่อนลง (data-stuck)
   จอกลางขึ้นไป ปุ่มมุมขวาบน (กระเป๋าเงิน/ธีม/บัญชี) ลอยทับแถวแรก → แถวแรกต้องเว้นที่ขวา */
export function StickyBar({ children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const check = () => {
      raf = 0;
      const top = parseFloat(getComputedStyle(el).top) || 0;
      const stuck = window.scrollY > 4 && el.getBoundingClientRect().top <= top + 0.5;
      if (el.dataset.stuck !== String(stuck)) el.dataset.stuck = String(stuck);
    };
    const on = () => raf || (raf = requestAnimationFrame(check));
    check();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
      cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <div
      ref={ref}
      data-stuck="false"
      data-market-bar=""
      className="market-sticky sticky top-0 z-[6] -mx-5 flex flex-col gap-2.5 px-5 pb-3 pt-[max(10px,env(safe-area-inset-top))] sm:-mx-8 sm:px-8 md:pt-3"
    >
      {children}
    </div>
  );
}

// สินค้าที่เพิ่งกดจากการ์ด — ให้หน้าสินค้าโชว์รูป/ชื่อ/ราคาได้ทันทีระหว่างโหลดรายละเอียด
export const PREVIEW = new Map();
// สินค้าที่รูปควร "บิน" กลับไปหาการ์ดตอนกดย้อนกลับ
export const hero = { id: null };

// ช่องสถิติ (แดชบอร์ดผู้ขาย/แอดมิน)
export function Stat({ label, value, tone = "text-ink", icon: Icon }) {
  return (
    <div className="flex min-w-0 flex-1 basis-[140px] flex-col gap-1 rounded-[20px] bg-card-bg p-4 text-left shadow-e1">
      <span className="flex items-center gap-1.5 text-caption text-ink-soft">
        {Icon && <Icon aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />}
        {label}
      </span>
      <span className={`font-display text-[1.45rem] font-semibold tabular-nums leading-tight ${tone}`}>{value}</span>
    </div>
  );
}

// ตัวเพิ่ม-ลดจำนวน (−  n  +)
export function QtyStepper({ value, min = 1, max = 99, onChange, disabled = false, size = "md" }) {
  const u = useUiText();
  const h = size === "sm" ? "h-9 w-9" : "h-11 w-11";
  const btn = cx(
    h,
    "flex flex-none items-center justify-center rounded-full text-ink outline-none transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40"
  );
  return (
    <div role="group" aria-label={u.qtyOf(value)} className="inline-flex flex-none items-center rounded-full bg-raised/80 p-0.5 shadow-e1">
      <button type="button" className={btn} aria-label={u.decrease} disabled={disabled || value <= min} onClick={() => onChange(value - 1)}>
        <Minus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
      </button>
      <span aria-live="polite" className="min-w-[1.75rem] text-center text-body font-semibold tabular-nums text-ink">
        {value}
      </span>
      <button type="button" className={btn} aria-label={u.increase} disabled={disabled || value >= max} onClick={() => onChange(value + 1)}>
        <Plus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
      </button>
    </div>
  );
}

/* แผ่นล่าง (มือถือ) / กล่องกลางจอ (จอกลางขึ้นไป) — Esc ปิด · โฟกัสวนในแผ่น · ปิดแล้วโฟกัสกลับที่เดิม */
export function Sheet({ title, onClose, children, footer }) {
  const u = useUiText();
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement;
    const box = ref.current;
    (box?.querySelector("[data-autofocus]") || box)?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        closeRef.current();
      } else if (e.key === "Tab" && box) {
        const f = [...box.querySelectorAll("button:not([disabled]),input,textarea,[tabindex]:not([tabindex='-1'])")].filter((el) => el.offsetParent);
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus());
        else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
      }
    };
    document.addEventListener("keydown", onKey);
    const html = document.documentElement;
    const lock = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      html.style.overflow = lock;
      prev?.focus?.({ preventScroll: true });
    };
  }, []);
  // วาดที่ body (พ้นจากกล่องที่มี transform ของหน้า — position: fixed จึงอิงจอจริง)
  return createPortal(
    <div className="fixed inset-0 z-[45] flex items-end justify-center text-left sm:items-center sm:p-6" role="presentation">
      <button type="button" aria-label={u.close} tabIndex={-1} onClick={onClose} className="absolute inset-0 animate-fade-in bg-[rgba(10,6,30,.42)] backdrop-blur-[2px]" />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="sheet-enter market-sheet relative flex max-h-[88vh] w-full flex-col rounded-t-[28px] bg-raised shadow-e3 outline-none sm:max-w-[480px] sm:rounded-[28px]"
      >
        <span aria-hidden="true" className="mx-auto mt-3 block h-1.5 w-10 rounded-full bg-line-strong sm:hidden" />
        <div className="flex items-center justify-between px-5 pb-2 pt-3 sm:pt-5">
          <h2 className="font-display text-h2 text-ink">{title}</h2>
          <button type="button" onClick={onClose} aria-label={u.close} className="flex h-10 w-10 items-center justify-center rounded-full text-ink-soft outline-none hover:bg-hover hover:text-ink">
            <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.9} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
        {footer && <div className="flex gap-2 border-t border-line px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 sm:pb-5">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

// ตรงกับ media query ไหม (อัปเดตเมื่อหมุนจอ/ปรับขนาด)
export function useMedia(query) {
  const [on, setOn] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setOn(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return on;
}

/* เปลี่ยนหน้าแบบ View Transitions (รูปการ์ดค่อย ๆ ขยายเป็นรูปสินค้า)
   — ตรวจว่าเบราว์เซอร์รองรับ และผู้ใช้ไม่ได้ขอลดภาพเคลื่อนไหว ไม่งั้นเปลี่ยนตรง ๆ */
export function withViewTransition(update) {
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (typeof document === "undefined" || !document.startViewTransition || reduce) return update();
  const html = document.documentElement;
  try {
    html.classList.add("market-vt");
    const vt = document.startViewTransition(() => flushSync(update));
    // ทรานซิชันถูกยกเลิกได้ (เช่น ขนาดจอเปลี่ยน) — DOM ยังอัปเดตครบ จึงกลืน error ไว้
    const done = () => html.classList.remove("market-vt");
    vt.ready?.catch(() => {});
    vt.updateCallbackDone?.catch(() => {});
    vt.finished.then(done, done);
  } catch {
    html.classList.remove("market-vt");
    update();
  }
}
export const heroName = (id) => `mk-${String(id).replace(/[^a-zA-Z0-9_-]/g, "")}`;

export const fmtDate = (iso, lang) =>
  iso
    ? new Date(iso).toLocaleString(localeOf(lang), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : "-";

export const shortId = (id) => (id || "").split("_")[1]?.slice(0, 8).toUpperCase() || id;
