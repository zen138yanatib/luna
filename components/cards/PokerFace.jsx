"use client";

/* หน้าไพ่ป๊อกแบบหรูอลังการ (SVG ทั้งใบ — คมทุกขนาด ไม่ต้องโหลดรูป)
   - กระดาษงาช้างอมม่วง + ลายกิโยเช (ดอกกุหลาบเส้นทอง) + ดาวกระจายจาง ๆ
   - กรอบทองฟอยล์ 3 ชั้น (เส้นหนา · เส้นบาง · จุดไข่ปลา) + ลายเครือเถาที่มุม
   - ดอกไพ่ไล่สีเหมือนอัญมณี (ทับทิม / ไพลินม่วงเข้ม) ขอบทอง เงานุ่ม
   - A: เหรียญกลางไพ่ — แสงอาทิตย์แผ่ วงแหวนซ้อน ดาวล้อม จันทร์เสี้ยว
   - 7–10: จุดดอกจัดวางแบบไพ่จริง บนลายกุหลาบทองจาง ๆ
   - J/Q/K: ซุ้มโค้งกรอบทอง อักษรใหญ่ไล่สีขอบทอง ตราสัญลักษณ์ทอง (ดาว/จันทร์/มงกุฎ) สะท้อนบน-ล่างแบบไพ่จริง
   - โจ๊กเกอร์: ฟ้ากลางคืน (ดำ = ม่วงเที่ยงคืน · แดง = ทับทิมเข้ม) จันทร์ทองดวงใหญ่ แสงแผ่ กลุ่มดาว */

import { useId } from "react";

const W = 226;
const H = 314;
const CX = W / 2;
const CY = H / 2;
// ปัดทศนิยม 2 ตำแหน่ง — กันค่าทศนิยมตัวท้ายที่เซิร์ฟเวอร์กับเบราว์เซอร์แปลงเป็นข้อความต่างกัน (hydration ไม่ตรง)
const r2 = (n) => Math.round(n * 100) / 100;

// รูปดอกในกล่อง 100×100 (จุดกึ่งกลาง 50,50)
function SuitShape({ suit }) {
  switch (suit) {
    case "hearts":
      return <path d="M50 90C22 70 5 53 5 33C5 18 16 8 29 8C39 8 46 14 50 23C54 14 61 8 71 8C84 8 95 18 95 33C95 53 78 70 50 90Z" />;
    case "diamonds":
      return <path d="M50 3Q63 30 89 50Q63 70 50 97Q37 70 11 50Q37 30 50 3Z" />;
    case "spades":
      return <path d="M50 4C61 22 94 37 94 60C94 74 83 82 71 82C63 82 57 78 53.5 72C54.5 82 58.5 90 67 96H33C41.5 90 45.5 82 46.5 72C43 78 37 82 29 82C17 82 6 74 6 60C6 37 39 22 50 4Z" />;
    default:
      return <path d="M50 8a19 19 0 0 1 17.6 26.2A19 19 0 1 1 54 66.5C54.6 78 58.5 87 68 96H32C41.5 87 45.4 78 46 66.5A19 19 0 1 1 32.4 34.2A19 19 0 0 1 50 8Z" />;
  }
}

// ดอกไพ่หนึ่งดวง: ไล่สีอัญมณี + ขอบทอง + ไฮไลต์มันวาว
function Suit({ suit, x, y, size, flip = false, ids }) {
  const s = size / 100;
  return (
    <g transform={`translate(${x} ${y}) ${flip ? "rotate(180)" : ""} scale(${s}) translate(-50 -50)`}>
      <g fill={`url(#${ids.gem})`} stroke={`url(#${ids.gold})`} strokeWidth={Math.max(2.2, 3.2 / s / 10)} strokeLinejoin="round">
        <SuitShape suit={suit} />
      </g>
      <g fill={`url(#${ids.shine})`}>
        <SuitShape suit={suit} />
      </g>
    </g>
  );
}

// ดาวสี่แฉก
const star = (x, y, r) => {
  const k = r * 0.28;
  return `M${r2(x)} ${r2(y - r)}L${r2(x + k)} ${r2(y - k)}L${r2(x + r)} ${r2(y)}L${r2(x + k)} ${r2(y + k)}L${r2(x)} ${r2(y + r)}L${r2(x - k)} ${r2(y + k)}L${r2(x - r)} ${r2(y)}L${r2(x - k)} ${r2(y - k)}Z`;
};

// ตำแหน่งดาวจาง ๆ บนกระดาษ (คงที่ทุกใบ)
const DUST = [
  [40, 92, 2.2], [186, 84, 1.6], [58, 236, 1.8], [172, 226, 2.4], [34, 160, 1.4], [194, 150, 1.8],
  [92, 46, 1.4], [140, 272, 1.6], [120, 40, 1.2], [106, 276, 1.2], [70, 128, 1.1], [160, 190, 1.1],
];

// ลายกุหลาบกิโยเช: วงรีหมุนรอบจุดกลาง
function Rosette({ r, ry, n = 12, opacity = 0.35, width = 0.6, ids }) {
  return (
    <g fill="none" stroke={`url(#${ids.gold})`} strokeWidth={width} opacity={opacity}>
      {Array.from({ length: n }, (_, i) => (
        <ellipse key={i} cx={CX} cy={CY} rx={r} ry={ry} transform={`rotate(${(180 / n) * i} ${CX} ${CY})`} />
      ))}
    </g>
  );
}

// แสงอาทิตย์แผ่จากกลางไพ่
function Rays({ r1, r2: rOut, n = 48, opacity = 0.4, ids, mask }) {
  return (
    <g stroke={`url(#${ids.gold})`} strokeWidth="0.8" opacity={opacity} mask={mask ? `url(#${ids.fade})` : undefined}>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        const long = i % 2 === 0;
        const rr = long ? rOut : rOut * 0.82;
        return <line key={i} x1={r2(CX + Math.cos(a) * r1)} y1={r2(CY + Math.sin(a) * r1)} x2={r2(CX + Math.cos(a) * rr)} y2={r2(CY + Math.sin(a) * rr)} />;
      })}
    </g>
  );
}

// ลายเครือเถาที่มุมกรอบ (วาดที่มุมซ้ายบน แล้วหมุนไปอีกสามมุม)
function Flourish({ ids }) {
  const g = `url(#${ids.gold})`;
  const one = (
    <g fill="none" stroke={g} strokeWidth="1.1" strokeLinecap="round">
      <path d="M13 44V27Q13 13 27 13H44" />
      <path d="M19 38q0-15 15-19" strokeWidth=".8" />
      <path d="M24 30q4-6 10-6q-3 4-1 8q-5-4-9-2z" fill={g} stroke="none" />
      <circle cx="13" cy="48" r="1.6" fill={g} stroke="none" />
      <circle cx="48" cy="13" r="1.6" fill={g} stroke="none" />
    </g>
  );
  return (
    <>
      {one}
      <g transform={`translate(${W} 0) scale(-1 1)`}>{one}</g>
      <g transform={`translate(0 ${H}) scale(1 -1)`}>{one}</g>
      <g transform={`translate(${W} ${H}) scale(-1 -1)`}>{one}</g>
    </>
  );
}

const L = 80;
const R = 146;
const C = 113;
const PIPS = {
  7: [[L, 92], [R, 92], [C, 126], [L, 157], [R, 157], [L, 222], [R, 222]],
  8: [[L, 92], [R, 92], [C, 126], [L, 157], [R, 157], [C, 188], [L, 222], [R, 222]],
  9: [[L, 92], [R, 92], [L, 136], [R, 136], [C, 157], [L, 178], [R, 178], [L, 222], [R, 222]],
  10: [[L, 92], [R, 92], [C, 114], [L, 136], [R, 136], [L, 178], [R, 178], [C, 200], [L, 222], [R, 222]],
};

// ตราประจำไพ่หน้าคน (ทองเต็ม) — วาดรอบจุด (0,0) ขนาดประมาณ 44×30
function CourtEmblem({ rank, ids }) {
  const g = `url(#${ids.gold})`;
  if (rank === "K") {
    return (
      <g fill={g} stroke={`url(#${ids.goldDeep})`} strokeWidth=".6" strokeLinejoin="round">
        <path d="M-20 8L-23 -12L-11 -2L0 -17L11 -2L23 -12L20 8Z" />
        <rect x="-21" y="9.5" width="42" height="5" rx="2" />
        <circle cx="-23" cy="-13.5" r="2.6" />
        <circle cx="0" cy="-19" r="2.8" />
        <circle cx="23" cy="-13.5" r="2.6" />
        <circle cx="0" cy="1" r="3.2" fill={`url(#${ids.gem})`} />
        <circle cx="-11" cy="3" r="2" fill={`url(#${ids.gem})`} />
        <circle cx="11" cy="3" r="2" fill={`url(#${ids.gem})`} />
      </g>
    );
  }
  if (rank === "Q") {
    return (
      <g>
        <path d="M5 -18a18 18 0 1 0 0 36a26 26 0 0 1 0-36z" fill={g} stroke={`url(#${ids.goldDeep})`} strokeWidth=".6" />
        <path d={star(13, -9, 6)} fill={g} />
        <path d={star(18, 6, 3.5)} fill={g} />
        <circle cx="-3" cy="0" r="3" fill={`url(#${ids.gem})`} stroke={g} strokeWidth=".8" />
      </g>
    );
  }
  return (
    <g>
      <path d={star(0, 0, 19)} fill={g} stroke={`url(#${ids.goldDeep})`} strokeWidth=".6" />
      <path d={star(0, 0, 9)} fill={`url(#${ids.gem})`} transform="rotate(45)" />
      <path d={star(-19, -12, 4)} fill={g} />
      <path d={star(19, 12, 4)} fill={g} />
    </g>
  );
}

function Corner({ rank, suit, ids, flip, light = false }) {
  return (
    <g transform={flip ? `rotate(180 ${CX} ${CY})` : undefined}>
      <text
        x="31"
        y="52"
        textAnchor="middle"
        fill={light ? `url(#${ids.gold})` : `url(#${ids.gem})`}
        stroke={`url(#${ids.gold})`}
        strokeWidth=".7"
        paintOrder="stroke"
        style={{ font: `700 ${rank === "10" ? 23 : 27}px var(--font-display), system-ui, sans-serif`, letterSpacing: rank === "10" ? "-1.5px" : 0 }}
      >
        {rank}
      </text>
      {suit && <Suit suit={suit} x={31} y={68} size={16} ids={ids} />}
    </g>
  );
}

export default function PokerFace({ card, title }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const joker = card.color === "joker";
  const red = joker ? card.rank === "☆" : card.color === "red";
  const suit = card.suit;
  const ids = {
    paper: `${uid}p`,
    gold: `${uid}g`,
    goldDeep: `${uid}gd`,
    gem: `${uid}m`,
    shine: `${uid}s`,
    glow: `${uid}w`,
    fade: `${uid}f`,
    fadeG: `${uid}fg`,
    shadow: `${uid}d`,
    night: `${uid}n`,
  };
  const court = ["J", "Q", "K"].includes(card.rank);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} className="block h-full w-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={ids.paper} x1="0" y1="0" x2=".4" y2="1">
          <stop offset="0" stopColor="#fffbf2" />
          <stop offset=".55" stopColor="#f8f1ff" />
          <stop offset="1" stopColor="#fff2f7" />
        </linearGradient>
        {/* ทองฟอยล์: ไล่หลายจุดให้ดูเงาวาวเหมือนปั๊มทอง */}
        <linearGradient id={ids.gold} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9a6a12" />
          <stop offset=".22" stopColor="#f3d27a" />
          <stop offset=".4" stopColor="#fff3c4" />
          <stop offset=".58" stopColor="#d6a63e" />
          <stop offset=".8" stopColor="#f7df96" />
          <stop offset="1" stopColor="#a77418" />
        </linearGradient>
        <linearGradient id={ids.goldDeep} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b8862a" />
          <stop offset="1" stopColor="#6e4808" />
        </linearGradient>
        {/* อัญมณี: แดง = ทับทิมกุหลาบ · ดำ = ไพลินม่วงเที่ยงคืน */}
        <linearGradient id={ids.gem} x1="0" y1="0" x2=".3" y2="1">
          {red ? (
            <>
              <stop offset="0" stopColor="#ff5a86" />
              <stop offset=".5" stopColor="#d0174a" />
              <stop offset="1" stopColor="#7e0c34" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#5a43b8" />
              <stop offset=".5" stopColor="#25175a" />
              <stop offset="1" stopColor="#0d0724" />
            </>
          )}
        </linearGradient>
        <linearGradient id={ids.shine} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" />
          <stop offset=".38" stopColor="#fff" stopOpacity=".08" />
          <stop offset=".39" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={ids.glow} cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor={joker ? "#ffd36b" : red ? "#ff7aa0" : "#8f7aff"} stopOpacity={joker ? 0.55 : 0.2} />
          <stop offset="1" stopColor={joker ? "#ffd36b" : red ? "#ff7aa0" : "#8f7aff"} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={ids.fadeG} cx=".5" cy=".5" r=".5">
          <stop offset=".35" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </radialGradient>
        <mask id={ids.fade} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}>
          <rect width={W} height={H} fill={`url(#${ids.fadeG})`} />
        </mask>
        <filter id={ids.shadow} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="1.6" stdDeviation="1.6" floodColor={red ? "#7e0c34" : "#0d0724"} floodOpacity=".35" />
        </filter>
        <linearGradient id={ids.night} x1="0" y1="0" x2=".5" y2="1">
          {red ? (
            <>
              <stop offset="0" stopColor="#7d1640" />
              <stop offset=".55" stopColor="#4a0b28" />
              <stop offset="1" stopColor="#1f0412" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#35207a" />
              <stop offset=".55" stopColor="#1a0f45" />
              <stop offset="1" stopColor="#09051f" />
            </>
          )}
        </linearGradient>
      </defs>

      {/* พื้น */}
      <rect width={W} height={H} fill={joker ? `url(#${ids.night})` : `url(#${ids.paper})`} />
      <circle cx={CX} cy={CY} r="118" fill={`url(#${ids.glow})`} />
      <Rosette r={joker ? 104 : 96} ry={joker ? 40 : 34} n={18} opacity={joker ? 0.32 : 0.14} width={0.5} ids={ids} />
      <g fill={`url(#${ids.gold})`} opacity={joker ? 0.9 : 0.55}>
        {DUST.map(([x, y, r], i) => (
          <path key={i} d={star(x, y, r * (joker ? 1.5 : 1))} />
        ))}
      </g>

      {/* กรอบทอง 3 ชั้น + เครือเถาที่มุม */}
      <rect x="7" y="7" width={W - 14} height={H - 14} rx="11" fill="none" stroke={`url(#${ids.gold})`} strokeWidth="1.8" />
      <rect x="12.5" y="12.5" width={W - 25} height={H - 25} rx="8" fill="none" stroke={`url(#${ids.gold})`} strokeWidth=".6" />
      <rect x="17" y="17" width={W - 34} height={H - 34} rx="6" fill="none" stroke={`url(#${ids.gold})`} strokeWidth="1.3" strokeDasharray="0 4.2" strokeLinecap="round" opacity=".8" />
      <Flourish ids={ids} />

      {joker ? (
        <g>
          {/* แสงแผ่ + วงแหวน + จันทร์ทอง + กลุ่มดาว */}
          <Rays r1={52} r2={100} n={64} opacity={0.55} ids={ids} mask />
          <circle cx={CX} cy={CY} r="50" fill="none" stroke={`url(#${ids.gold})`} strokeWidth="1.4" />
          <circle cx={CX} cy={CY} r="56" fill="none" stroke={`url(#${ids.gold})`} strokeWidth=".6" strokeDasharray="0 3.4" strokeLinecap="round" />
          <circle cx={CX} cy={CY} r="44" fill="none" stroke={`url(#${ids.gold})`} strokeWidth=".5" opacity=".6" />
          <g filter={`url(#${ids.shadow})`}>
            <path d={`M${CX + 12} ${CY - 34}a36 36 0 1 0 0 68a28.5 28.5 0 0 1 0-68z`} fill={`url(#${ids.gold})`} />
          </g>
          <path d={star(CX + 22, CY - 14, 9)} fill={`url(#${ids.gold})`} />
          <path d={star(CX + 30, CY + 12, 4.5)} fill={`url(#${ids.gold})`} />
          <path d={star(CX + 16, CY + 24, 3)} fill={`url(#${ids.gold})`} />
          <g stroke={`url(#${ids.gold})`} strokeWidth=".6" opacity=".7" fill="none">
            <path d="M52 92L70 78L88 86L98 70" />
            <path d="M128 246L146 232L162 240L176 226" />
          </g>
          <g fill={`url(#${ids.gold})`}>
            {[[52, 92], [70, 78], [88, 86], [98, 70], [128, 246], [146, 232], [162, 240], [176, 226]].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r="1.8" />
            ))}
          </g>
          {[0, 1].map((f) => (
            <text
              key={f}
              transform={f ? `rotate(180 ${CX} ${CY})` : undefined}
              x="31"
              y="44"
              textAnchor="middle"
              fill={`url(#${ids.gold})`}
              style={{ font: "700 13px var(--font-display), system-ui, sans-serif" }}
            >
              {"JOKER".split("").map((ch, i) => (
                <tspan key={i} x="31" dy={i ? 15 : 0}>
                  {ch}
                </tspan>
              ))}
            </text>
          ))}
          <path d={star(31, 128, 5)} fill={`url(#${ids.gold})`} />
          <path d={star(W - 31, H - 128, 5)} fill={`url(#${ids.gold})`} />
        </g>
      ) : (
        <>
          <Corner rank={card.rank} suit={suit} ids={ids} />
          <Corner rank={card.rank} suit={suit} ids={ids} flip />

          {card.rank === "A" && (
            <g>
              {/* เหรียญกลางไพ่ */}
              <Rays r1={46} r2={92} n={72} opacity={0.6} ids={ids} mask />
              <Rosette r={60} ry={24} n={12} opacity={0.55} width={0.6} ids={ids} />
              <circle cx={CX} cy={CY} r="66" fill="none" stroke={`url(#${ids.gold})`} strokeWidth="1.6" />
              <circle cx={CX} cy={CY} r="72" fill="none" stroke={`url(#${ids.gold})`} strokeWidth="1.2" strokeDasharray="0 4" strokeLinecap="round" />
              <circle cx={CX} cy={CY} r="61" fill={`url(#${ids.paper})`} stroke={`url(#${ids.gold})`} strokeWidth=".6" />
              {Array.from({ length: 8 }, (_, i) => {
                const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
                return <path key={i} d={star(CX + Math.cos(a) * 82, CY + Math.sin(a) * 82, i % 2 ? 3 : 5)} fill={`url(#${ids.gold})`} />;
              })}
              <path d={`M${CX + 5} ${CY - 100}a8 8 0 1 0 0 16a6.4 6.4 0 0 1 0-16z`} fill={`url(#${ids.gold})`} transform={`translate(-5 ${-2})`} />
              <g filter={`url(#${ids.shadow})`}>
                <Suit suit={suit} x={CX} y={CY + 2} size={80} ids={ids} />
              </g>
            </g>
          )}

          {PIPS[card.rank] && (
            <g>
              <Rosette r={54} ry={20} n={12} opacity={0.22} width={0.6} ids={ids} />
              <g filter={`url(#${ids.shadow})`}>
                {PIPS[card.rank].map(([x, y], i) => (
                  <Suit key={i} suit={suit} x={x} y={y} size={28} flip={y > CY + 1} ids={ids} />
                ))}
              </g>
            </g>
          )}

          {court && (
            <g>
              {/* ซุ้มโค้งกรอบทอง */}
              <path
                d={`M48 ${H - 62}V112Q48 64 ${CX} 64Q${W - 48} 64 ${W - 48} 112V${H - 62}Z`}
                fill={`url(#${ids.glow})`}
                stroke={`url(#${ids.gold})`}
                strokeWidth="1.6"
              />
              <path
                d={`M54 ${H - 68}V114Q54 71 ${CX} 71Q${W - 54} 71 ${W - 54} 114V${H - 68}Z`}
                fill="none"
                stroke={`url(#${ids.gold})`}
                strokeWidth=".6"
              />
              <Rays r1={30} r2={70} n={48} opacity={0.45} ids={ids} mask />
              {/* ตราบน + ตราล่าง (กลับหัว) */}
              <g transform={`translate(${CX} 100)`} filter={`url(#${ids.shadow})`}>
                <CourtEmblem rank={card.rank} ids={ids} />
              </g>
              <g transform={`translate(${CX} ${H - 100}) rotate(180)`} filter={`url(#${ids.shadow})`}>
                <CourtEmblem rank={card.rank} ids={ids} />
              </g>
              {/* อักษรใหญ่ไล่สีขอบทอง */}
              <text
                x={CX}
                y={CY + 28}
                textAnchor="middle"
                fill={`url(#${ids.gem})`}
                stroke={`url(#${ids.gold})`}
                strokeWidth="1.6"
                paintOrder="stroke"
                filter={`url(#${ids.shadow})`}
                style={{ font: "600 80px var(--font-display), system-ui, sans-serif" }}
              >
                {card.rank}
              </text>
              <Suit suit={suit} x={70} y={CY} size={17} ids={ids} />
              <Suit suit={suit} x={W - 70} y={CY} size={17} ids={ids} />
              <line x1="64" y1={CY - 40} x2={W - 64} y2={CY - 40} stroke={`url(#${ids.gold})`} strokeWidth=".6" />
              <line x1="64" y1={CY + 40} x2={W - 64} y2={CY + 40} stroke={`url(#${ids.gold})`} strokeWidth=".6" />
            </g>
          )}
        </>
      )}
    </svg>
  );
}
