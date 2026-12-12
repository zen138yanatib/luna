"use client";

/* ชิ้นส่วนที่ใช้ร่วมกันในหมวด "ดวงดาว" */

import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { PLANET_GLYPHS, PLANET_INFO, SIGN_GLYPHS, SIGNS } from "@/lib/astroData";
import { tr } from "@/lib/i18n";

export const cx = (...a) => a.filter(Boolean).join(" ");

// ฟอนต์สัญลักษณ์โหราศาสตร์ (มีในทุกระบบ — ต่อท้าย U+FE0E ไว้แล้วจึงไม่กลายเป็นอีโมจิ)
export const GLYPH_FONT = "'Segoe UI Symbol','Apple Symbols','Noto Sans Symbols 2','Noto Sans Symbols','DejaVu Sans',serif";

export const signName = (i, lang) => tr(SIGNS[i].name, lang);
export const planetName = (id, lang) => tr(PLANET_INFO[id].name, lang);

export function Glyph({ children, className = "" }) {
  return (
    <span aria-hidden="true" className={cx("inline-block leading-none", className)} style={{ fontFamily: GLYPH_FONT }}>
      {children}
    </span>
  );
}
export const SignGlyph = ({ sign, className }) => <Glyph className={className}>{SIGN_GLYPHS[sign]}</Glyph>;
export const PlanetGlyph = ({ id, className }) => <Glyph className={className}>{PLANET_GLYPHS[id]}</Glyph>;

// วันที่ของปฏิทินวันเกิด { day, month, year } (components/BirthCalendar.jsx) ↔ "YYYY-MM-DD"
export const toYmd = (d) => `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
export const fromYmd = (s) => {
  const [year, month, day] = String(s || "").split("-").map(Number);
  return year && month && day ? { year, month, day } : null;
};
// 0 = อาทิตย์ … 6 = เสาร์
export const weekdayOf = (d) => new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay();

// เขตเวลาของเครื่องผู้ใช้ (ใช้คำนวณ "วันนี้" ของดวงรายวัน)
export function localTz() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Bangkok";
  } catch {
    return "Asia/Bangkok";
  }
}

// ค่าที่จำไว้ใน localStorage (อ่านหลัง mount — ไม่ชนกับการเรนเดอร์ครั้งแรก)
export function useStored(key, initial) {
  const [value, setValue] = useState(initial);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw != null) setValue(JSON.parse(raw));
    } catch {
      /* storage ถูกปิด / JSON เสีย */
    }
    setReady(true);
  }, [key]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* เต็ม/ถูกปิด — ข้าม */
    }
  }, [key, value, ready]);
  return [value, setValue, ready];
}

// ดาว 1–5 + ข้อความสำหรับโปรแกรมอ่านหน้าจอ
export function Stars({ n, label }) {
  return (
    <span role="img" aria-label={label} className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          aria-hidden="true"
          className={cx("h-4 w-4", i <= n ? "fill-[var(--astro-gold)] text-[var(--astro-gold)]" : "text-ink-soft/40")}
          strokeWidth={1.6}
        />
      ))}
    </span>
  );
}

// หัวข้อการ์ดย่อย
export function CardTitle({ icon: Icon, children, className = "" }) {
  return (
    <h3 className={cx("flex items-center gap-2 font-display text-h3 text-ink", className)}>
      {Icon && <Icon aria-hidden="true" className="h-[18px] w-[18px] flex-none text-[var(--deck-ink)]" strokeWidth={1.9} />}
      {children}
    </h3>
  );
}
