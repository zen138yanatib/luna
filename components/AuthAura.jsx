"use client";

/* ออร่าเบื้องหลังการ์ดล็อกอิน: ดวงเรืองแสงเบลอ 3 ดวง + สัญลักษณ์ลอย + ดาวกระพริบ 16 ดวง */

const ORBS = [
  { className: "left-[-70px] top-[-90px] h-[340px] w-[340px] bg-[radial-gradient(circle,#f0d9b0,transparent_70%)]", delay: "0s" },
  { className: "bottom-[-80px] right-[-60px] h-[300px] w-[300px] bg-[radial-gradient(circle,#f2cdbd,transparent_70%)]", delay: "-7s" },
  { className: "left-[58%] top-[42%] h-[240px] w-[240px] bg-[radial-gradient(circle,#e8d5a8,transparent_70%)]", delay: "-13s" },
];

const SYMBOLS = [
  { char: "✦", left: "12%", top: "22%", size: "1.4rem", delay: 0 },
  { char: "✧", left: "18%", top: "74%", size: "1.2rem", delay: 2.6 },
  { char: "★", left: "78%", top: "70%", size: "1rem",   delay: 3.8 },
  { char: "✦", left: "50%", top: "10%", size: "1.1rem", delay: 5 },
  { char: "✧", left: "32%", top: "42%", size: "1rem",   delay: 1 },
  { char: "⋆", left: "66%", top: "48%", size: "1.3rem", delay: 3 },
  { char: "✦", left: "8%",  top: "50%", size: ".9rem",  delay: 4.4 },
  { char: "☆", left: "90%", top: "42%", size: "1.1rem", delay: 2 },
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
          className="absolute animate-astar rounded-full bg-[#f6e8c8] opacity-0 shadow-[0_0_8px_1px_rgba(244,226,180,.9)]"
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
          className={`absolute animate-drift rounded-full opacity-55 blur-[45px] dark:opacity-25 ${o.className}`}
          style={{ animationDelay: o.delay }}
        />
      ))}

      {/* พระจันทร์ — ดวงใหญ่เด่น เรืองแสงชัด ไม่กระพริบหาย */}
      <span className="absolute left-[78%] top-[12%] animate-moon text-[4.4rem] text-[#f7e6b8] opacity-95 max-[560px]:left-[70%] max-[560px]:top-[6%] max-[560px]:text-[3rem]">
        ☾
      </span>

      {SYMBOLS.map((s, i) => (
        <span
          key={`sym-${i}`}
          className="absolute animate-float text-gold opacity-0 [text-shadow:0_0_12px_rgba(216,182,106,.6)]"
          style={{
            left: s.left,
            top: s.top,
            fontSize: s.size,
            animationDelay: `${s.delay}s`,
          }}
        >
          {s.char}
        </span>
      ))}
    </div>
  );
}
