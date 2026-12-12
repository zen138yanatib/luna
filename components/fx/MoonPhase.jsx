"use client";

/* ดวงจันทร์ตามข้างขึ้นข้างแรมของ "วันนี้" — วาดเป็น SVG
   - ด้านมืดยังเห็นจาง ๆ (แสงสะท้อนจากโลก) ไม่หายไปทั้งดวง
   - ด้านสว่างไล่สีนวล มีหลุมอุกกาบาตจาง ๆ และเรืองแสงรอบดวง
   คำนวณใหม่ทุก 10 นาที (เผื่อเปิดหน้าค้างข้ามคืน) */

import { useEffect, useId, useState } from "react";
import { litPath, moonLabel, moonPhase } from "@/lib/moon";

const CRATERS = [
  { x: 38, y: 34, r: 7 },
  { x: 62, y: 58, r: 9 },
  { x: 44, y: 66, r: 5 },
  { x: 66, y: 32, r: 4 },
  { x: 30, y: 54, r: 4 },
];

export function useMoon(lang) {
  const [m, setM] = useState(null);
  useEffect(() => {
    const update = () => setM(moonPhase());
    update();
    const id = setInterval(update, 10 * 60 * 1000);
    return () => clearInterval(id);
  }, []);
  return m ? { ...m, label: moonLabel(m, lang) } : null;
}

export default function MoonPhase({ moon, size = 28, glow = true, className = "" }) {
  const uid = useId().replace(/:/g, "");
  // ก่อนคำนวณเสร็จ (render ฝั่ง server) แสดงเป็นจันทร์เสี้ยวไว้ก่อน
  const phase = moon ? moon.phase : 0.2;
  const C = 50;
  const R = 40;
  const lit = litPath(phase, C, C, R);

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label={moon?.label || "Moon"}
    >
      <defs>
        <radialGradient id={`lit-${uid}`} cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#fffaf0" />
          <stop offset="55%" stopColor="#fde7f3" />
          <stop offset="100%" stopColor="#e9d5ff" />
        </radialGradient>
        <radialGradient id={`dark-${uid}`} cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="#3b2a6b" />
          <stop offset="100%" stopColor="#1b1240" />
        </radialGradient>
        <radialGradient id={`halo-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="55%" stopColor="rgba(255,190,235,.55)" />
          <stop offset="100%" stopColor="rgba(192,132,252,0)" />
        </radialGradient>
        <clipPath id={`clip-${uid}`}>
          <path d={lit} />
        </clipPath>
      </defs>

      {glow && <circle cx={C} cy={C} r={50} fill={`url(#halo-${uid})`} opacity={0.35 + (moon?.illum ?? 0.3) * 0.65} />}

      {/* ด้านมืด (ยังเห็นจาง ๆ) */}
      <circle cx={C} cy={C} r={R} fill={`url(#dark-${uid})`} />
      <circle cx={C} cy={C} r={R} fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="1.2" />

      {/* ด้านสว่าง + หลุมอุกกาบาต */}
      <path d={lit} fill={`url(#lit-${uid})`} />
      <g clipPath={`url(#clip-${uid})`} fill="rgba(180,140,220,.28)">
        {CRATERS.map((c, i) => (
          <circle key={i} cx={c.x} cy={c.y} r={c.r} />
        ))}
      </g>
    </svg>
  );
}
