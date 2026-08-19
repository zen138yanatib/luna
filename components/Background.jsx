"use client";

/* ตกแต่งพื้นหลัง: จุดดาวจาง ๆ ทั่วหน้า + ดาวระยิบ/ประกาย/ดาวตก ที่ช่องว่างซ้าย-ขวา
   ตำแหน่ง ขนาด และจังหวะกระพริบของแต่ละดวงเก็บเป็นข้อมูล แล้วส่งเข้า inline style
   (เดิมเขียนเป็นกฎ :nth-child ยาว ๆ ใน CSS) */

const TWINKLES = [
  { top: "5%",  left: "40%", size: 6, delay: 0,   rightDelay: null },
  { top: "13%", left: "72%", size: 3, delay: 0.7, rightDelay: 1.6 },
  { top: "21%", left: "18%", size: 7, delay: 1.5, rightDelay: null },
  { top: "29%", left: "56%", size: 4, delay: 0.4, rightDelay: 2.3 },
  { top: "37%", left: "30%", size: 5, delay: 2.1, rightDelay: null },
  { top: "45%", left: "76%", size: 6, delay: 1.1, rightDelay: 0.3 },
  { top: "54%", left: "22%", size: 3, delay: 2.6, rightDelay: null },
  { top: "62%", left: "58%", size: 7, delay: 0.9, rightDelay: 1.8 },
  { top: "71%", left: "34%", size: 4, delay: 1.9, rightDelay: null },
  { top: "80%", left: "68%", size: 6, delay: 0.2, rightDelay: 2.7 },
  { top: "88%", left: "26%", size: 5, delay: 2.4, rightDelay: null },
  { top: "95%", left: "60%", size: 4, delay: 1.3, rightDelay: 0.6 },
];

const SPARKS = {
  left: [
    { char: "✦", top: "12%", left: "52%", size: "2rem",   delay: 0.6 },
    { char: "✧", top: "38%", left: "20%", size: "1.4rem", delay: 2.6 },
    { char: "✩", top: "60%", left: "64%", size: "2.3rem", delay: 1.4 },
    { char: "✦", top: "84%", left: "30%", size: "1.6rem", delay: 3.4 },
  ],
  right: [
    { char: "✧", top: "20%", left: "30%", size: "2rem",   delay: 1.9 },
    { char: "✦", top: "46%", left: "62%", size: "1.4rem", delay: 3.1 },
    { char: "✩", top: "70%", left: "24%", size: "2.3rem", delay: 0.8 },
    { char: "✧", top: "92%", left: "56%", size: "1.6rem", delay: 2.2 },
  ],
};

const SHOOTS = {
  left: [
    { top: "6%",  delay: 0 },
    { top: "30%", delay: 2 },
    { top: "54%", delay: 4 },
    { top: "76%", delay: 5.4 },
  ],
  right: [
    { top: "14%", delay: 1.2 },
    { top: "40%", delay: 3.3 },
    { top: "64%", delay: 5.1 },
    { top: "88%", delay: 0.7 },
  ],
};

function SideDecor({ side }) {
  const isLeft = side === "left";
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed bottom-0 top-0 z-0 hidden w-[clamp(120px,22vw,360px)] overflow-hidden min-[821px]:block ${
        isLeft ? "left-0" : "right-0"
      }`}
    >
      {TWINKLES.map((s, i) => (
        <span
          key={`tw-${i}`}
          className="absolute animate-twinkle rounded-full bg-[var(--star-bg)] opacity-0 shadow-star"
          style={{
            top: s.top,
            left: s.left,
            width: s.size,
            height: s.size,
            animationDelay: `${!isLeft && s.rightDelay !== null ? s.rightDelay : s.delay}s`,
          }}
        />
      ))}

      {SPARKS[side].map((s, i) => (
        <span
          key={`sp-${i}`}
          className="absolute animate-sparkle text-[var(--spark-color)] opacity-0 [text-shadow:var(--spark-shadow)]"
          style={{
            top: s.top,
            left: s.left,
            fontSize: s.size,
            animationDelay: `${s.delay}s`,
          }}
        >
          {s.char}
        </span>
      ))}

      {SHOOTS[side].map((s, i) => (
        <span
          key={`sh-${i}`}
          className={`absolute h-[3px] w-[180px] rounded-[3px] bg-shoot opacity-0 drop-shadow-shoot ${
            isLeft ? "left-[-80px] animate-shoot-l" : "right-[-80px] animate-shoot-r"
          }`}
          style={{ top: s.top, animationDelay: `${s.delay}s` }}
        />
      ))}
    </div>
  );
}

export default function Background() {
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-dots opacity-[var(--dots-opacity)]"
      />
      <SideDecor side="left" />
      <SideDecor side="right" />
    </>
  );
}
