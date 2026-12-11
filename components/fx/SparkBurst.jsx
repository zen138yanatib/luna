"use client";

/* ประกายดาวระเบิดออกจากกลางไพ่ — เปลี่ยนค่า trigger เมื่อไรก็ระเบิดรอบใหม่
   ประกอบด้วย: แสงวาบตรงกลาง + วงแหวนแสง 2 ชั้น + ดาว ✦ และจุดเรืองแสงกระจายรอบทิศ */

import { useEffect, useState } from "react";
import { reducedMotion } from "./motion";

const COLORS = ["#ff8cc8", "#c084fc", "#ffe28a", "#ffffff", "#f472b6", "#a78bfa", "#7cc0ff"];
const STARS = ["✦", "✧", "✦", "⋆"];

function makeParticles() {
  const n = 32;
  return Array.from({ length: n }, (_, i) => {
    const angle = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
    const dist = 100 + Math.random() * 150;
    const star = i % 3 === 0;
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    return {
      id: i,
      star,
      char: STARS[i % STARS.length],
      color,
      dx: `${Math.cos(angle) * dist}px`,
      dy: `${Math.sin(angle) * dist - 20}px`, // ลอยขึ้นนิด ๆ ให้ดูเบา
      rot: `${(Math.random() - 0.5) * 540}deg`,
      s: (star ? 0.7 : 0.4) + Math.random() * 0.8,
      size: star ? 14 + Math.random() * 14 : 4 + Math.random() * 5,
      delay: `${Math.random() * 0.12}s`,
      dur: `${0.75 + Math.random() * 0.55}s`,
    };
  });
}

export default function SparkBurst({ trigger }) {
  const [parts, setParts] = useState(null);

  useEffect(() => {
    if (!trigger || reducedMotion()) return;
    setParts(makeParticles());
    const id = setTimeout(() => setParts(null), 1500);
    return () => clearTimeout(id);
  }, [trigger]);

  if (!parts) return null;

  return (
    <div aria-hidden="true" key={trigger} className="pointer-events-none absolute left-1/2 top-1/2 z-[3] h-0 w-0">
      <span className="burst-flash" />
      <span className="burst-ring" style={{ width: 300, height: 300 }} />
      <span
        className="burst-ring"
        style={{ width: 420, height: 420, animationDelay: ".12s", borderColor: "rgba(192,132,252,.55)" }}
      />
      {parts.map((p) =>
        p.star ? (
          <span
            key={p.id}
            className="burst-p"
            style={{
              "--dx": p.dx, "--dy": p.dy, "--rot": p.rot, "--s": p.s, "--delay": p.delay, "--dur": p.dur,
              fontSize: p.size,
              color: p.color,
              textShadow: `0 0 10px ${p.color}, 0 0 22px ${p.color}`,
            }}
          >
            {p.char}
          </span>
        ) : (
          <span
            key={p.id}
            className="burst-p rounded-full"
            style={{
              "--dx": p.dx, "--dy": p.dy, "--rot": p.rot, "--s": p.s, "--delay": p.delay, "--dur": p.dur,
              width: p.size,
              height: p.size,
              background: p.color,
              boxShadow: `0 0 8px 2px ${p.color}`,
            }}
          />
        )
      )}
    </div>
  );
}
