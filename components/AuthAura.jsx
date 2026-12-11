"use client";

/* ออร่าเบื้องหลังหน้าล็อกอิน v2: ดวงเรืองแสงเบลอ 3 ดวง + ดาวกระพริบ 16 ดวง
   (ดวงจันทร์ย้ายไปอยู่ในแผงแบรนด์ของ AuthGate — ไม่ลอยทับฟอร์มอีกต่อไป) */

const ORBS = [
  { className: "left-[-70px] top-[-90px] h-[340px] w-[340px] bg-[radial-gradient(circle,#ec4f80,transparent_70%)]", delay: "0s" },
  { className: "bottom-[-80px] right-[-60px] h-[300px] w-[300px] bg-[radial-gradient(circle,#8b5cf6,transparent_70%)]", delay: "-7s" },
  { className: "left-[58%] top-[42%] h-[240px] w-[240px] bg-[radial-gradient(circle,#38bdf8,transparent_70%)]", delay: "-13s" },
];

const ASTARS = [
  { top: "9%",  left: "20%", size: 3, delay: 0 },
  { top: "16%", left: "60%", size: 4, delay: 0.7 },
  { top: "26%", left: "8%",  size: 3, delay: 1.5 },
  { top: "30%", left: "88%", size: 2, delay: 0.4 },
  { top: "40%", left: "30%", size: 4, delay: 2.2 },
  { top: "46%", left: "72%", size: 3, delay: 1.1 },
  { top: "54%", left: "14%", size: 2, delay: 2.7 },
  { top: "58%", left: "90%", size: 4, delay: 0.9 },
  { top: "66%", left: "40%", size: 3, delay: 1.9 },
  { top: "72%", left: "66%", size: 2, delay: 3.1 },
  { top: "80%", left: "22%", size: 4, delay: 0.2 },
  { top: "84%", left: "78%", size: 3, delay: 2.4 },
  { top: "90%", left: "46%", size: 2, delay: 1.3 },
  { top: "12%", left: "44%", size: 3, delay: 3.4 },
  { top: "36%", left: "54%", size: 2, delay: 0.6 },
  { top: "62%", left: "6%",  size: 4, delay: 2 },
];

export default function AuthAura() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {ASTARS.map((s, i) => (
        <span
          key={`as-${i}`}
          className="absolute animate-astar rounded-full bg-[var(--star-bg)] opacity-0 shadow-star"
          style={{
            top: s.top,
            left: s.left,
            width: s.size,
            height: s.size,
            animationDelay: `${s.delay}s`,
          }}
        />
      ))}

      {ORBS.map((o, i) => (
        <span
          key={`orb-${i}`}
          className={`absolute animate-drift rounded-full opacity-40 blur-[50px] dark:opacity-35 ${o.className}`}
          style={{ animationDelay: o.delay }}
        />
      ))}

    </div>
  );
}
