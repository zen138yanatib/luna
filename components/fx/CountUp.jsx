"use client";

/* ตัวเลขที่ "วิ่ง" ไปหาค่าใหม่ทุกครั้งที่ value เปลี่ยน (เร่งตอนต้น ชะลอตอนท้าย)
   ยอดเพิ่มขึ้น → ตัวเลขเด้งและไล่สีทอง-ชมพู-ม่วงแวบหนึ่ง
   ครั้งแรกที่แสดงจะไม่วิ่ง (โชว์ค่าจริงเลย) */

import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "./motion";

const ease = (t) => 1 - Math.pow(1 - t, 4);

export default function CountUp({ value, duration = 1100, className = "", format = (n) => n.toLocaleString("en-US") }) {
  const [shown, setShown] = useState(value);
  const [pop, setPop] = useState(0);
  const from = useRef(value);
  const raf = useRef(0);

  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    from.current = value;
    if (reducedMotion()) {
      setShown(value);
      return;
    }
    if (value > start) setPop((n) => n + 1);
    const t0 = performance.now();
    cancelAnimationFrame(raf.current);
    const step = (now) => {
      const t = Math.min(1, (now - t0) / duration);
      setShown(Math.round(start + (value - start) * ease(t)));
      if (t < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [value, duration]);

  return (
    <span key={pop} className={`tabular-nums ${pop ? "coin-pop" : ""} ${className}`}>
      {format(shown)}
    </span>
  );
}
