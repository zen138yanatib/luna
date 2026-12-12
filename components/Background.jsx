"use client";

/* ท้องฟ้าพื้นหลังแบบสมัยใหม่ ซ้อนกันเป็นชั้น (ล่าง → บน)
   1. ออโรรา   — ก้อนสีเบลอขนาดใหญ่ ลอยเคลื่อนช้า ๆ (สีมาจาก --blob-1..5 ของแต่ละธีม)
   3. ดาวระยิบ  — ดาวดวงใหญ่กระพริบกระจายทั่วจอ
   4. ดาวตก     — เส้นแสงไล่สี พุ่งเฉียงข้ามจอ
   5. หมอก + เกรน — หมอกเรืองที่ขอบล่าง และเม็ดฟิล์มบาง ๆ ให้ภาพดูมีมิติ
   ตำแหน่ง/จังหวะของแต่ละชิ้นเก็บเป็นข้อมูล แล้วส่งเข้า inline style */

import { useEffect, useRef } from "react";

const BLOBS = [
  { color: "var(--blob-1)", top: "-18%", left: "-12%", size: "58vmax", delay: "0s",   dur: "28s" },
  { color: "var(--blob-2)", top: "8%",   left: "38%",  size: "46vmax", delay: "-9s",  dur: "24s" },
  { color: "var(--blob-3)", top: "-24%", left: "62%",  size: "60vmax", delay: "-4s",  dur: "32s" },
  { color: "var(--blob-4)", top: "48%",  left: "-16%", size: "52vmax", delay: "-14s", dur: "30s" },
  { color: "var(--blob-5)", top: "58%",  left: "64%",  size: "44vmax", delay: "-20s", dur: "26s" },
];

const TWINKLES = [
  { top: "6%",  left: "8%",  size: 4, delay: 0 },
  { top: "12%", left: "86%", size: 3, delay: 1.6 },
  { top: "19%", left: "27%", size: 2, delay: 0.7 },
  { top: "24%", left: "64%", size: 4, delay: 2.3 },
  { top: "31%", left: "94%", size: 2, delay: 1.1 },
  { top: "38%", left: "4%",  size: 3, delay: 2.9 },
  { top: "44%", left: "78%", size: 5, delay: 0.4 },
  { top: "52%", left: "16%", size: 3, delay: 1.9 },
  { top: "58%", left: "90%", size: 2, delay: 3.2 },
  { top: "66%", left: "34%", size: 2, delay: 0.9 },
  { top: "72%", left: "6%",  size: 4, delay: 2.6 },
  { top: "78%", left: "72%", size: 3, delay: 1.3 },
  { top: "9%",  left: "47%", size: 2, delay: 3.6 },
  { top: "35%", left: "52%", size: 2, delay: 2.0 },
  { top: "4%",  left: "62%", size: 3, delay: 1.0 },
  { top: "15%", left: "38%", size: 2, delay: 2.8 },
  { top: "17%", left: "96%", size: 4, delay: 0.3 },
  { top: "27%", left: "12%", size: 3, delay: 3.9 },
  { top: "41%", left: "40%", size: 2, delay: 1.5 },
  { top: "48%", left: "60%", size: 3, delay: 3.0 },
  { top: "56%", left: "46%", size: 2, delay: 0.6 },
  { top: "62%", left: "82%", size: 4, delay: 2.2 },
  { top: "69%", left: "24%", size: 3, delay: 3.5 },
  { top: "75%", left: "52%", size: 2, delay: 1.7 },
  { top: "82%", left: "88%", size: 3, delay: 0.1 },
  { top: "86%", left: "14%", size: 2, delay: 2.4 },
  { top: "91%", left: "64%", size: 3, delay: 3.3 },
  { top: "22%", left: "74%", size: 2, delay: 1.2 },
];

const SPARKS = [
  { char: "✦", top: "15%", left: "14%", size: "1.6rem", delay: 0.6 },
  { char: "✧", top: "28%", left: "82%", size: "1.3rem", delay: 2.6 },
  { char: "✦", top: "62%", left: "92%", size: "1.9rem", delay: 1.4 },
  { char: "✧", top: "70%", left: "10%", size: "1.2rem", delay: 3.4 },
  { char: "✦", top: "8%",  left: "68%", size: "1.1rem", delay: 4.2 },
  { char: "✧", top: "44%", left: "4%",  size: "1.5rem", delay: 1.0 },
  { char: "✦", top: "50%", left: "86%", size: "1rem",   delay: 3.0 },
  { char: "✧", top: "84%", left: "78%", size: "1.4rem", delay: 0.2 },
  { char: "✦", top: "36%", left: "28%", size: ".9rem",  delay: 2.0 },
];

// angle = องศาของแนวพุ่ง (ติดลบ = พุ่งจากขวาบนลงซ้ายล่าง), dur = รอบเวลา (โผล่ 1 ครั้ง/รอบ)
const METEORS = [
  { top: "-4%",  left: "72%",  len: 260, angle: "-32deg", dur: "9s",   delay: "0.5s" },
  { top: "10%",  left: "104%", len: 200, angle: "-28deg", dur: "11s",  delay: "3.2s" },
  { top: "-8%",  left: "44%",  len: 180, angle: "-36deg", dur: "13s",  delay: "6.4s" },
  { top: "22%",  left: "96%",  len: 240, angle: "-30deg", dur: "10s",  delay: "8.1s" },
  { top: "-6%",  left: "92%",  len: 300, angle: "-34deg", dur: "14s",  delay: "1.8s" },
  { top: "34%",  left: "108%", len: 160, angle: "-26deg", dur: "12s",  delay: "5.0s" },
  { top: "-10%", left: "58%",  len: 220, angle: "-38deg", dur: "15s",  delay: "10.6s" },
];

// เม็ดฟิล์ม (SVG noise) — ฝังเป็น data URI ไม่ต้องโหลดไฟล์
const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .9 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

const FADE_DOWN = "linear-gradient(to bottom, #000 0%, #000 40%, transparent 88%)";

// calm = หน้าที่ใช้งาน (ไม่ใช่หน้าแรก/ล็อกอิน): เหลือแค่ออโรรา + ดาวระยิบ — ตัดประกายและดาวตกที่แย่งสายตา
export function Sky({ meteors = true, calm = false }) {
  // แท็บถูกซ่อน → หยุดอนิเมชันฉากหลังทั้งหมด (ประหยัดแบตเตอรี่/CPU)
  const ref = useRef(null);
  useEffect(() => {
    const sync = () => ref.current?.toggleAttribute("data-paused", document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  return (
    <div ref={ref} aria-hidden="true" className="sky-layer pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {/* 1. ออโรรา */}
      {BLOBS.map((b, i) => (
        <span
          key={`blob-${i}`}
          className="absolute animate-aurora rounded-full will-change-transform"
          style={{
            top: b.top,
            left: b.left,
            width: b.size,
            height: b.size,
            opacity: "var(--blob-opacity)",
            background: `radial-gradient(circle at center, ${b.color} 0%, transparent 62%)`,
            animationDelay: b.delay,
            animationDuration: b.dur,
          }}
        />
      ))}

      {/* 3. ดาวระยิบ + ประกาย */}
      {TWINKLES.map((s, i) => (
        <span
          key={`tw-${i}`}
          className="absolute animate-twinkle rounded-full bg-[var(--star-bg)] opacity-0 shadow-star"
          style={{ top: s.top, left: s.left, width: s.size, height: s.size, animationDelay: `${s.delay}s` }}
        />
      ))}
      {!calm && SPARKS.map((s, i) => (
        <span
          key={`sp-${i}`}
          className="absolute hidden animate-sparkle text-[var(--spark-color)] opacity-0 [text-shadow:var(--spark-shadow)] sm:block"
          style={{ top: s.top, left: s.left, fontSize: s.size, animationDelay: `${s.delay}s` }}
        >
          {s.char}
        </span>
      ))}

      {/* 4. ดาวตก */}
      {meteors && !calm &&
        METEORS.map((m, i) => (
          <span
            key={`me-${i}`}
            className="motion-safe-only absolute block animate-meteor opacity-0"
            style={{
              top: m.top,
              left: m.left,
              width: m.len,
              height: 2,
              "--angle": m.angle,
              "--dur": m.dur,
              "--dist": "-130vmax",
              transformOrigin: "0 50%",
              animationDelay: m.delay,
            }}
          >
            <span className="absolute inset-0 rounded-full" style={{ background: "var(--meteor-tail)" }} />
            <span
              className="absolute left-[-2px] top-1/2 h-[5px] w-[5px] -translate-y-1/2 rounded-full"
              style={{
                background: "var(--meteor-head)",
                boxShadow: "0 0 10px 3px var(--meteor-glow), 0 0 26px 8px var(--meteor-glow)",
              }}
            />
          </span>
        ))}

      {/* 5. หมอกขอบล่าง + เกรน */}
      <div
        className="absolute inset-x-[-10%] bottom-[-12vh] h-[52vh]"
        style={{
          background:
            "radial-gradient(60% 70% at 30% 100%, var(--mist) 0%, transparent 70%), radial-gradient(55% 65% at 75% 100%, var(--mist) 0%, transparent 70%), linear-gradient(to top, var(--mist), transparent 70%)",
          filter: "blur(18px)",
        }}
      />
      <div
        className="absolute inset-0 mix-blend-overlay"
        style={{ backgroundImage: GRAIN, opacity: "var(--grain-opacity)" }}
      />
    </div>
  );
}

export default function Background({ calm = false }) {
  return <Sky calm={calm} />;
}
