"use client";

/* วงล้อผังดาวเกิดแบบ SVG — ท้องฟ้ายามค่ำสไตล์อาร์ตเดโค เส้นทอง
   • วงนอก: 12 ราศี (สีจาง ๆ ตามธาตุ) + ขีดองศา
   • เส้นเรือน (ลัคนา/MC เส้นหนา) + เลขเรือน · ไม่รู้เวลาเกิด = ไม่มีเรือน วาง 0° เมษไว้ทางซ้าย
   • สัญลักษณ์ดาวจัดระยะไม่ให้ทับกัน (ขีดเล็กชี้ตำแหน่งจริง) · เส้นมุมสัมพันธ์ด้านในตามชนิดมุม
   ทั้งภาพเป็น role="img" พร้อมคำอธิบาย — รายละเอียดเต็มอยู่ในตารางใต้ภาพ (ข้อความเทียบเท่า) */

import { useId, useMemo } from "react";
import { PLANET_GLYPHS, SIGN_GLYPHS } from "@/lib/astroData";
import { GLYPH_FONT } from "./shared";

const C = 300;
const R_OUT = 292;
const R_ZOD = 246;
const R_PLANET = 186;
const R_IN = 112;
const ELEMENT_FILL = ["rgba(255,120,90,.16)", "rgba(150,200,120,.13)", "rgba(160,190,255,.14)", "rgba(110,170,255,.16)"];
export const ASPECT_COLOR = { conjunction: "#f3cf7a", sextile: "#5eead4", square: "#fb7185", trine: "#7dd3fc", opposition: "#f472b6" };

const DEG = Math.PI / 180;
const n360 = (x) => ((x % 360) + 360) % 360;

// กระจายตำแหน่งแสดงผลไม่ให้สัญลักษณ์ทับกัน (ห่างกันอย่างน้อย minSep องศา)
function spread(items, minSep) {
  const pts = items.map((p) => ({ ...p, a: p.lon })).sort((x, y) => x.a - y.a);
  const n = pts.length;
  if (n < 2) return pts;
  for (let iter = 0; iter < 60; iter++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const gap = n360(b.a - a.a);
      if (gap < minSep) {
        const push = (minSep - gap) / 2 + 0.01;
        a.a = n360(a.a - push);
        b.a = n360(b.a + push);
        moved = true;
      }
    }
    if (!moved) break;
  }
  return pts;
}

export default function ChartWheel({ chart, title, desc }) {
  const uid = useId().replace(/:/g, "");
  const asc = chart.asc ? chart.asc.lon : 0;
  // ลองจิจูด → มุมบนจอ (ลัคนาอยู่ทางซ้าย, ทวนเข็มนาฬิกา)
  const xy = (lon, r) => {
    const th = (180 + lon - asc) * DEG;
    return [C + r * Math.cos(th), C - r * Math.sin(th)];
  };
  const P = (lon, r) => xy(lon, r).map((v) => v.toFixed(2)).join(" ");

  const placed = useMemo(() => spread(chart.bodies.map((b) => ({ id: b.id, lon: b.lon, retro: b.retro, deg: Math.floor(b.deg) })), 9.6), [chart]);
  const byId = Object.fromEntries(chart.bodies.map((b) => [b.id, b]));
  const pointLon = (id) => (id === "asc" ? chart.asc?.lon : id === "mc" ? chart.mc?.lon : byId[id]?.lon);

  // ดาวพื้นหลัง (กำหนดตำแหน่งตายตัว — ภาพเหมือนเดิมทุกครั้ง)
  const stars = useMemo(() => {
    let s = 7;
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    return Array.from({ length: 46 }, () => {
      const a = rnd() * 360;
      const r = 30 + rnd() * (R_IN - 40);
      return { x: C + r * Math.cos(a * DEG), y: C + r * Math.sin(a * DEG), o: 0.25 + rnd() * 0.6, s: 0.5 + rnd() * 1.1 };
    });
  }, []);

  return (
    <svg viewBox="0 0 600 600" role="img" aria-labelledby={`${uid}-t ${uid}-d`} className="astro-wheel block h-auto w-full" data-astro-wheel>
      <title id={`${uid}-t`}>{title}</title>
      <desc id={`${uid}-d`}>{desc}</desc>
      <defs>
        <radialGradient id={`${uid}-sky`} cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor="#1b1f52" />
          <stop offset="65%" stopColor="#0b0e2e" />
          <stop offset="100%" stopColor="#05061a" />
        </radialGradient>
        <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fbe7a6" />
          <stop offset="50%" stopColor="#d4a94e" />
          <stop offset="100%" stopColor="#f6d98b" />
        </linearGradient>
      </defs>

      {/* พื้นท้องฟ้า + ขอบทองสองชั้น */}
      <circle cx={C} cy={C} r={R_OUT + 6} fill={`url(#${uid}-sky)`} />
      <circle cx={C} cy={C} r={R_OUT + 3} fill="none" stroke={`url(#${uid}-gold)`} strokeWidth="1.2" opacity=".7" />
      <circle cx={C} cy={C} r={R_OUT} fill="none" stroke={`url(#${uid}-gold)`} strokeWidth="2" />

      {/* วงราศี */}
      {Array.from({ length: 12 }, (_, i) => {
        const a0 = i * 30;
        const [x1, y1] = xy(a0, R_OUT);
        const [x2, y2] = xy(a0 + 30, R_OUT);
        const [x3, y3] = xy(a0 + 30, R_ZOD);
        const [x4, y4] = xy(a0, R_ZOD);
        // ทิศทวนเข็มบนจอ = sweep 0
        const d = `M${x1} ${y1} A${R_OUT} ${R_OUT} 0 0 0 ${x2} ${y2} L${x3} ${y3} A${R_ZOD} ${R_ZOD} 0 0 1 ${x4} ${y4}Z`;
        const [gx, gy] = xy(a0 + 15, (R_OUT + R_ZOD) / 2);
        return (
          <g key={i}>
            <path d={d} fill={ELEMENT_FILL[i % 4]} stroke="#d4a94e" strokeOpacity=".55" strokeWidth="1" />
            <text x={gx} y={gy} textAnchor="middle" dominantBaseline="central" fontSize="22" fill="#f6dc94" style={{ fontFamily: GLYPH_FONT }}>
              {SIGN_GLYPHS[i]}
            </text>
          </g>
        );
      })}
      <circle cx={C} cy={C} r={R_ZOD} fill="none" stroke={`url(#${uid}-gold)`} strokeWidth="1.5" />

      {/* ขีดองศา */}
      {Array.from({ length: 72 }, (_, i) => {
        const lon = i * 5;
        const len = i % 2 === 0 ? 9 : 5;
        return <path key={i} d={`M${P(lon, R_ZOD)} L${P(lon, R_ZOD - len)}`} stroke="#d4a94e" strokeOpacity=".7" strokeWidth="1" />;
      })}

      {/* วงใน: แสงอาทิตย์แบบอาร์ตเดโค + ดาวพื้นหลัง */}
      <circle cx={C} cy={C} r={R_IN} fill="rgba(5,6,26,.55)" stroke={`url(#${uid}-gold)`} strokeWidth="1.4" />
      {Array.from({ length: 24 }, (_, i) => (
        <path key={i} d={`M${C} ${C} L${(C + R_IN * Math.cos(i * 15 * DEG)).toFixed(2)} ${(C + R_IN * Math.sin(i * 15 * DEG)).toFixed(2)}`} stroke="#d4a94e" strokeOpacity={i % 2 ? 0.05 : 0.1} strokeWidth="1" />
      ))}
      {stars.map((s, i) => (
        <circle key={i} cx={s.x.toFixed(1)} cy={s.y.toFixed(1)} r={s.s.toFixed(2)} fill="#fff6d8" opacity={s.o.toFixed(2)} className={i % 5 === 0 ? "astro-twinkle" : undefined} style={{ animationDelay: `${(i % 7) * 0.6}s` }} />
      ))}
      <circle cx={C} cy={C} r={R_PLANET + 20} fill="none" stroke="#d4a94e" strokeOpacity=".25" strokeWidth="1" strokeDasharray="2 5" />

      {/* เรือน */}
      {chart.cusps &&
        chart.cusps.map((c, i) => {
          const angle = i === 0 || i === 3 || i === 6 || i === 9;
          const next = chart.cusps[(i + 1) % 12];
          const mid = c + n360(next - c) / 2;
          const [hx, hy] = xy(mid, R_IN + 14);
          return (
            <g key={i}>
              <path
                d={`M${P(c, R_IN)} L${P(c, angle ? R_OUT : R_ZOD)}`}
                stroke={angle ? "#f6d98b" : "#d4a94e"}
                strokeOpacity={angle ? 1 : 0.45}
                strokeWidth={angle ? 2.2 : 1}
              />
              <text x={hx} y={hy} textAnchor="middle" dominantBaseline="central" fontSize="11" fill="#cdb67a" opacity=".85" fontFamily="system-ui,sans-serif">
                {i + 1}
              </text>
            </g>
          );
        })}
      {chart.asc && (
        <>
          <AngleLabel xy={xy} lon={chart.asc.lon} text="AC" />
          <AngleLabel xy={xy} lon={chart.mc.lon} text="MC" />
        </>
      )}

      {/* เส้นมุมสัมพันธ์ */}
      {chart.aspects
        .filter((a) => a.type !== "conjunction")
        .map((a, i) => {
          const la = pointLon(a.a);
          const lb = pointLon(a.b);
          if (la == null || lb == null) return null;
          const hard = a.kind === "hard";
          return (
            <path
              key={i}
              d={`M${P(la, R_IN - 2)} L${P(lb, R_IN - 2)}`}
              stroke={ASPECT_COLOR[a.type]}
              strokeWidth={a.exact ? 1.8 : 1.1}
              strokeOpacity={Math.max(0.35, 0.95 - a.orb / 10)}
              strokeDasharray={hard ? undefined : "5 3"}
              className="astro-aspect"
              style={{ animationDelay: `${0.4 + i * 0.04}s` }}
            />
          );
        })}

      {/* ดาว */}
      {placed.map((p, i) => {
        const [tx, ty] = xy(p.lon, R_ZOD - 1);
        const [ux, uy] = xy(p.lon, R_ZOD - 12);
        const [lx, ly] = xy(p.a, R_PLANET + 12);
        const [gx, gy] = xy(p.a, R_PLANET);
        const [dx, dy] = xy(p.a, R_PLANET - 25);
        const [ix, iy] = xy(p.lon, R_IN - 2);
        return (
          <g key={p.id} className="astro-planet" style={{ animationDelay: `${0.15 + i * 0.05}s` }}>
            <path d={`M${tx} ${ty} L${ux} ${uy} L${lx} ${ly}`} fill="none" stroke="#f6d98b" strokeOpacity=".6" strokeWidth="1" />
            <circle cx={ix} cy={iy} r="2.4" fill="#f6d98b" />
            <circle cx={gx} cy={gy} r="15" fill="rgba(8,10,36,.82)" stroke="#d4a94e" strokeOpacity=".55" strokeWidth="1" />
            <text x={gx} y={gy + 0.5} textAnchor="middle" dominantBaseline="central" fontSize="19" fill={p.id === "sun" || p.id === "moon" ? "#fde68a" : "#f3e7c3"} style={{ fontFamily: GLYPH_FONT }}>
              {PLANET_GLYPHS[p.id]}
            </text>
            <text x={dx} y={dy} textAnchor="middle" dominantBaseline="central" fontSize="10.5" fill="#cdb67a" fontFamily="system-ui,sans-serif">
              {p.deg}°{p.retro ? "℞" : ""}
            </text>
          </g>
        );
      })}

      {/* จุดศูนย์กลาง */}
      <circle cx={C} cy={C} r="4" fill={`url(#${uid}-gold)`} />
    </svg>
  );
}

function AngleLabel({ xy, lon, text }) {
  const [x, y] = xy(lon, R_ZOD - 16);
  return (
    <g>
      <rect x={x - 13} y={y - 8} width="26" height="16" rx="4" fill="#0b0e2e" stroke="#f6d98b" strokeWidth="1" />
      <text x={x} y={y + 0.5} textAnchor="middle" dominantBaseline="central" fontSize="9.5" fontWeight="700" fill="#f6d98b" fontFamily="system-ui,sans-serif" letterSpacing=".5">
        {text}
      </text>
    </g>
  );
}
