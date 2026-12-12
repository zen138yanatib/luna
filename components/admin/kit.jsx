"use client";

/* ชิ้นส่วนพื้นฐานของคอนโซลแอดมิน (ชุดที่ 2):
   useLoad · Pager · MiniBars (กราฟแท่งรายวัน) · ReasonAction · Toggle · Section · ตาราง · useDialogFocus */

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { errorText } from "@/lib/marketText";
import { Button, Input } from "@/components/market/ui";
import { useConsoleText } from "./shared";
import { localeOf } from "@/lib/i18n";

// ---------------------------------------------------------------- โหลดข้อมูล (กันคำตอบเก่ามาทับคำตอบใหม่)
export function useLoad(fn, deps) {
  const { lang } = useConsoleText();
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const load = useCallback(async () => {
    const my = ++seq.current;
    setLoading(true);
    const r = await fn();
    if (my !== seq.current) return; // มีคำขอใหม่กว่าแล้ว ทิ้งผลนี้
    setLoading(false);
    if (r.ok) {
      setData(r.data);
      setErr("");
    } else setErr(errorText(lang, r));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, ...deps]);
  useEffect(() => {
    load();
  }, [load]);
  return { data, err, load, loading, setData };
}

// ค่าที่พิมพ์ในช่องค้นหา → หน่วงก่อนยิง API
export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

// ---------------------------------------------------------------- เวลา
export function fmtWhen(v, lang) {
  if (v === null || v === undefined || v === "") return "—";
  const d = typeof v === "number" ? new Date(v) : new Date(v);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(localeOf(lang), { dateStyle: "medium", timeStyle: "short" });
}
export function fmtAgo(v, lang) {
  if (!v) return "—";
  const ms = Date.now() - (typeof v === "number" ? v : new Date(v).getTime());
  const rtf = new Intl.RelativeTimeFormat(localeOf(lang), { numeric: "auto" });
  const s = Math.round(ms / 1000);
  if (s < 60) return rtf.format(-s, "second");
  if (s < 3600) return rtf.format(-Math.round(s / 60), "minute");
  if (s < 86400) return rtf.format(-Math.round(s / 3600), "hour");
  return rtf.format(-Math.round(s / 86400), "day");
}
export const num = (n) => (Number(n) || 0).toLocaleString("en-US");
export const baht = (n) => `฿${(Number(n) || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

// ---------------------------------------------------------------- โครงหน้า
export function Section({ title, actions, children, className = "" }) {
  return (
    <section className={`flex flex-col gap-2.5 ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {title && <h3 className="text-left font-display text-[1.1rem] text-ink">{title}</h3>}
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export const TABLE_WRAP = "overflow-x-auto rounded-[14px] border border-cream-deep bg-card-bg";
export const TABLE = "w-full border-collapse text-left text-[.85rem]";
export const TH = "whitespace-nowrap border-b border-cream-deep px-3 py-2 text-[.76rem] font-semibold text-ink-soft";
export const TD = "border-b border-cream-deep px-3 py-2 align-top";
export const ROW = "transition-colors hover:bg-hover [&:last-child>td]:border-b-0";

export function EmptyRow({ cols, children }) {
  return (
    <tr>
      <td colSpan={cols} className="px-3 py-8 text-center italic text-ink-soft">
        {children}
      </td>
    </tr>
  );
}

// ปุ่มลิงก์ (เปิดผู้ใช้/ออเดอร์) — ขนาดกดง่ายแต่ดูเป็นข้อความ
export function LinkButton({ children, className = "", ...props }) {
  return (
    <button type="button" {...props} className={`text-left text-ink underline-offset-2 hover:text-accent-deep hover:underline ${className}`}>
      {children}
    </button>
  );
}

// ---------------------------------------------------------------- แบ่งหน้า
export function Pager({ page, pages, total, onPage }) {
  const { c } = useConsoleText();
  if (!pages || pages <= 1) return total !== undefined ? <p className="text-right text-[.8rem] text-ink-soft">{c.totalN(total)}</p> : null;
  return (
    <nav aria-label={c.pagination} className="flex flex-wrap items-center justify-end gap-2 text-[.85rem]">
      {total !== undefined && <span className="mr-auto text-ink-soft">{c.totalN(total)}</span>}
      <Button className="!px-3 !py-1.5" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        ‹ {c.prev}
      </Button>
      <span className="tabular-nums text-ink-soft" aria-live="polite">
        {c.pageOf(page, pages)}
      </span>
      <Button className="!px-3 !py-1.5" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        {c.next} ›
      </Button>
    </nav>
  );
}

// ---------------------------------------------------------------- กราฟแท่งรายวัน (1 ชุดข้อมูล/กราฟ — ไม่ใช้สองแกน)
// แท่งบางปลายมน ยึดฐาน · ช่องว่างระหว่างแท่ง · hover/โฟกัสแสดงค่า · มีตารางสำหรับโปรแกรมอ่านหน้าจอ
// labels (ถ้ามี) = ป้ายของแต่ละแท่งแทนวันที่ เช่น กราฟรายเดือน
export function MiniBars({ title, values, start, format = num, total, height = 84, labels }) {
  const { c, lang } = useConsoleText();
  const [hover, setHover] = useState(null);
  const id = useId();
  const max = Math.max(1, ...values);
  const DAY = 86400000;
  const dayLabel = (i) => (labels ? labels[i] : new Date(start + i * DAY).toLocaleDateString(localeOf(lang), { day: "numeric", month: "short" }));
  const sum = values.reduce((a, b) => a + b, 0);
  const last = values[values.length - 1] || 0;
  const shown = hover === null ? null : { i: hover, v: values[hover] };
  const n = values.length;
  const gap = n > 40 ? 1 : 2;

  return (
    <figure className="flex min-w-0 flex-col gap-1.5 rounded-2xl border border-cream-deep bg-card-bg p-3.5 text-left">
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="text-[.82rem] text-ink-soft">{title}</span>
        <span className="font-display text-[1.15rem] tabular-nums text-ink">{format(total ?? sum)}</span>
      </figcaption>
      <div className="relative" onMouseLeave={() => setHover(null)}>
        <div
          className="flex items-end"
          style={{ height, gap }}
          role="img"
          aria-labelledby={`${id}-sum`}
        >
          {values.map((v, i) => (
            <div
              key={i}
              className="flex h-full min-w-0 flex-1 items-end"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
            >
              <div
                className={`w-full rounded-t-[4px] transition-opacity ${hover === null || hover === i ? "opacity-100" : "opacity-45"}`}
                style={{
                  height: v > 0 ? `${Math.max(3, (v / max) * 100)}%` : 2,
                  background: v > 0 ? "rgb(var(--accent-deep-rgb))" : "var(--cream-deep)",
                }}
              />
            </div>
          ))}
        </div>
        {shown && (
          <div
            className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-[.74rem] text-page shadow-chip"
            style={{ left: `${((shown.i + 0.5) / n) * 100}%` }}
          >
            {dayLabel(shown.i)} · <b className="tabular-nums">{format(shown.v)}</b>
          </div>
        )}
      </div>
      <div className="flex justify-between text-[.7rem] tabular-nums text-ink-soft" aria-hidden="true">
        <span>{dayLabel(0)}</span>
        <span>{dayLabel(n - 1)}</span>
      </div>
      <p id={`${id}-sum`} className="sr-only">
        {c.chartSummary(title, format(sum), format(max), format(last), n)}
      </p>
      <details className="text-[.74rem] text-ink-soft">
        <summary className="cursor-pointer select-none hover:text-ink">{c.showTable}</summary>
        <table className="mt-1 w-full tabular-nums">
          <tbody>
            {values.map((v, i) => (
              <tr key={i}>
                <td className="pr-2">{dayLabel(i)}</td>
                <td className="text-right text-ink">{format(v)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

// แถบสัดส่วนแนวนอน (รุ่น / ฟีเจอร์) — ค่าเขียนเป็นตัวเลขเสมอ ไม่พึ่งสีอย่างเดียว
export function BarList({ rows, format = num, empty }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="py-3 text-center text-[.85rem] italic text-ink-soft">{empty}</p>;
  return (
    <ul className="flex flex-col gap-1.5">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 text-[.85rem]">
          <span className="truncate text-ink">{r.label ?? r.key}</span>
          <span className="tabular-nums text-ink">{format(r.value)}</span>
          <span className="col-span-2 h-[6px] rounded-full bg-cream-deep/60">
            <span className="block h-full rounded-full bg-accent-fill" style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- ปุ่มที่ต้องใส่เหตุผลก่อนทำ (ระงับบัญชี / เปลี่ยนสิทธิ์ ...)
export function ReasonAction({ label, confirmLabel, placeholder, variant = "soft", onSubmit, disabled, children }) {
  const { c } = useConsoleText();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);
  const ok = reason.trim().length >= 3;
  async function submit(e) {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true);
    const done = await onSubmit(reason.trim());
    setBusy(false);
    if (done !== false) {
      setOpen(false);
      setReason("");
    }
  }
  if (!open)
    return (
      <Button variant={variant} disabled={disabled} onClick={() => setOpen(true)}>
        {label}
      </Button>
    );
  return (
    <form onSubmit={submit} className="flex w-full flex-col gap-2 rounded-[14px] border border-cream-deep bg-surface-soft p-3">
      {children}
      <label className="flex flex-col gap-1 text-[.85rem] text-ink-soft">
        {c.reasonLabel}
        <Input ref={inputRef} value={reason} maxLength={300} placeholder={placeholder} onChange={(e) => setReason(e.target.value)} />
        <span className="text-[.74rem]">{c.reasonHint}</span>
      </label>
      <div className="flex flex-wrap justify-end gap-2">
        <Button onClick={() => (setOpen(false), setReason(""))}>{c.cancel}</Button>
        <Button type="submit" variant={variant === "danger" ? "danger" : "primary"} disabled={!ok || busy}>
          {busy ? c.working : confirmLabel || label}
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- สวิตช์เปิด/ปิด
export function Toggle({ checked, onChange, label, hint, tone = "accent", disabled }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <label htmlFor={id} className="flex min-w-0 flex-col text-left">
        <span className="text-[.95rem] text-ink">{label}</span>
        {hint && <span className="text-[.8rem] text-ink-soft">{hint}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-7 w-12 flex-none rounded-full transition-colors disabled:opacity-60 ${
          checked ? (tone === "danger" ? "bg-rev" : "bg-accent-fill") : "bg-cream-deep"
        }`}
      >
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-6" : "left-1"}`} />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- โฟกัสของหน้าต่างแอดมิน (คอนโซล / ลิ้นชัก)
// เปิดแล้วย้ายโฟกัสเข้า · Tab วนอยู่ข้างใน · Esc ปิดเฉพาะชั้นบนสุด · ปิดแล้วคืนโฟกัส
const layers = [];
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
export function useDialogFocus(ref, onClose) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const opener = document.activeElement;
    const token = {};
    layers.push(token);
    const raf = requestAnimationFrame(() => el.focus({ preventScroll: true }));
    const onKey = (e) => {
      if (layers[layers.length - 1] !== token) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const items = Array.from(el.querySelectorAll(FOCUSABLE)).filter((x) => x.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const lastEl = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      const i = layers.indexOf(token);
      if (i >= 0) layers.splice(i, 1);
      if (opener && typeof opener.focus === "function" && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, [ref]);
}
