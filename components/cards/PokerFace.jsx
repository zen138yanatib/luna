"use client";

/* หน้าไพ่ป๊อกแบบหรูอลังการ — ทุกใบเป็นธีมเดียวกับโจ๊กเกอร์ (SVG ทั้งใบ คมทุกขนาด ไม่ต้องโหลดรูป)
   - พื้นฟ้ากลางคืน: ดอกแดง = ทับทิมเข้ม · ดอกดำ = ม่วงเที่ยงคืน (สีพื้นบอกสีดอกอีกชั้น)
   - ลายกุหลาบกิโยเชเส้นทอง + ดาวทองโปรย + แสงทองเรืองกลางใบ
   - กรอบทองฟอยล์ 3 ชั้น + ลายเครือเถาที่มุม · แต้มที่มุมเป็นตัวทอง
   - ดอกไพ่: แดง = ทับทิมกุหลาบสว่าง · ดำ = มุกแสงจันทร์ ขอบทองทั้งคู่
   - A: เหรียญทอง แสงแผ่ วงแหวนซ้อน ดาวล้อม จันทร์เสี้ยว
   - 7–10: จุดดอกจัดวางแบบไพ่จริง
   - J/Q/K: ซุ้มโค้งกรอบทอง อักษรทองใหญ่ ตราทอง (ดาว/จันทร์/มงกุฎ) สะท้อนบน-ล่าง
   - โจ๊กเกอร์: จันทร์ทองดวงใหญ่ แสงแผ่ กลุ่มดาว */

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

// ภาพคนครึ่งตัว (ครึ่งบนของไพ่ — ลำตัวจรดเส้นกลางไพ่ แล้วกลับหัววาดซ้ำครึ่งล่างแบบไพ่จริง)
// K = ราชา มงกุฎ เครา คทาลูกแก้ว ปกขนเออร์มีน · Q = ราชินี ผมยาว มงกุฎจันทร์เสี้ยว สร้อยมุก ถือกุหลาบ
// J = มหาดเล็ก หมวกขนนก ปกจีบ ถือคทาดาว · ชุดเป็นสีประจำดอก ประดับดิ้นทอง กลางอกเป็นดอกไพ่
function Figure({ rank, suit, ids }) {
  const g = `url(#${ids.gold})`;
  const gd = `url(#${ids.goldDeep})`;
  const robe = `url(#${ids.robe})`;
  const skin = `url(#${ids.skin})`;
  const hair = `url(#${ids.hair})`;
  const face = (
    <g>
      <rect x="106" y="98" width="14" height="16" fill={skin} />
      <ellipse cx="113" cy="89" rx="13.5" ry="16" fill={skin} stroke={gd} strokeWidth=".6" />
      <g fill="none" stroke="#5b3424" strokeWidth="1.1" strokeLinecap="round">
        <path d="M104.5 87.5q3.2 2.6 6.4 0M115.1 87.5q3.2 2.6 6.4 0" />
        <path d="M104 83q3.4-2 6.6-.6M115.4 82.4q3.2-1.4 6.6.6" strokeWidth=".8" opacity=".7" />
        <path d="M113.4 89.5q-1.6 4.6.6 5.6" strokeWidth=".7" opacity=".6" />
      </g>
      <path d="M109.4 99q3.6 2.4 7.2 0q-3.6.8-7.2 0z" fill="#d2456a" stroke="#b8324f" strokeWidth=".6" />
      <circle cx="104.5" cy="94" r="2.6" fill="#ff8fa8" opacity=".35" />
      <circle cx="121.5" cy="94" r="2.6" fill="#ff8fa8" opacity=".35" />
    </g>
  );
  // ไหล่ + ชุด (ใช้ร่วมทุกใบ): เสื้อสีประจำดอกตรงกลาง + เสื้อคลุมสีฟ้ากลางคืนขลิบทองสองข้าง
  const body = (
    <g>
      <path d="M42 157V131C52 121 76 116 99 114H127C150 116 174 121 184 131V157Z" fill={robe} stroke={g} strokeWidth="1.2" />
      {/* เสื้อคลุม: สีประจำดอกเฉดเข้ม (ไม่กลืนกับพื้น) */}
      <g stroke={g} strokeWidth="1">
        <path d="M42 131C52 121 76 116 99 114L93 157H42Z" fill={robe} />
        <path d="M184 131C174 121 150 116 127 114L133 157H184Z" fill={robe} />
      </g>
      <path d="M42 131C52 121 76 116 99 114L93 157H42ZM184 131C174 121 150 116 127 114L133 157H184Z" fill="#000" opacity=".38" />
      <path d="M98.5 116L93 157M127.5 116L133 157" stroke={g} strokeWidth="2.6" />
      <path d="M98.5 116L93 157M127.5 116L133 157" stroke={gd} strokeWidth=".5" strokeDasharray="1 2" />
      <g fill={g}>
        {[[58, 146, 2.6], [72, 136, 2], [84, 150, 1.6], [168, 146, 2.6], [154, 136, 2], [142, 150, 1.6], [50, 155, 1.4], [176, 155, 1.4]].map(([x, y, r], i) => (
          <path key={i} d={star(x, y, r)} />
        ))}
      </g>
      <path d="M113 117V157" stroke={g} strokeWidth="1" />
      <path d="M104 126h18M102 136h22M101 146h24" stroke={g} strokeWidth=".6" strokeDasharray="0 2.6" strokeLinecap="round" />
      <Suit suit={suit} x={113} y={141} size={16} ids={ids} />
    </g>
  );
  // มือ (ผิว ขอบทอง) + ข้อมือทอง
  const hand = (x, y) => (
    <g>
      <ellipse cx={x} cy={y} rx="4.6" ry="4" fill={skin} stroke={gd} strokeWidth=".5" />
      <path d={`M${x - 5} ${y + 4.5}h10`} stroke={g} strokeWidth="2" strokeLinecap="round" />
    </g>
  );

  if (rank === "K") {
    return (
      <g>
        {/* ผมด้านหลัง */}
        <path d="M98 84C97 70 129 70 128 84L131 104H95Z" fill={hair} />
        {body}
        {/* ปกขนเออร์มีน */}
        <path d="M80 124Q113 140 146 124L150 133Q113 151 76 133Z" fill="#fbf7ff" stroke={g} strokeWidth=".8" />
        <g fill="#1a1030">
          {[86, 97, 108, 119, 130, 141].map((x, i) => (
            <path key={i} d={`M${x} ${134 + (i === 0 || i === 5 ? -2 : 1)}l1.2 3.2l1.2-3.2z`} />
          ))}
        </g>
        {/* คทาลูกแก้ว + มือ */}
        <path d="M70 157L84 104" stroke={g} strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="85" cy="100" r="5.5" fill={g} stroke={gd} strokeWidth=".6" />
        <path d={star(85, 100, 3)} fill={`url(#${ids.gem})`} />
        {hand(77, 131)}
        {face}
        {/* เครา + หนวด */}
        <path d="M100 92C99 108 106 120 113 122C120 120 127 108 126 92C122 100 118 103 113 103C108 103 104 100 100 92Z" fill={hair} stroke={gd} strokeWidth=".5" />
        <path d="M104.5 98.5Q109 95 113 97.5Q117 95 121.5 98.5Q117 100.5 113 99.2Q109 100.5 104.5 98.5Z" fill={hair} />
        <path d="M109.4 101q3.6 2 7.2 0" fill="none" stroke="#b8324f" strokeWidth="1" strokeLinecap="round" />
        {/* มงกุฎ */}
        <g stroke={gd} strokeWidth=".6" strokeLinejoin="round">
          <path d="M97 76L94 56L104 65L113 50L122 65L132 56L129 76Z" fill={g} />
          <rect x="95.5" y="73" width="35" height="6" rx="2" fill={g} />
          <circle cx="94" cy="54" r="2.4" fill={g} />
          <circle cx="113" cy="48" r="2.6" fill={g} />
          <circle cx="132" cy="54" r="2.4" fill={g} />
        </g>
        <circle cx="113" cy="66" r="3" fill={`url(#${ids.gem})`} stroke={g} strokeWidth=".6" />
        <circle cx="103" cy="76" r="1.8" fill={`url(#${ids.gem})`} />
        <circle cx="113" cy="76" r="1.8" fill={`url(#${ids.gem})`} />
        <circle cx="123" cy="76" r="1.8" fill={`url(#${ids.gem})`} />
      </g>
    );
  }

  if (rank === "Q") {
    return (
      <g>
        {/* ผมยาวสยาย */}
        <path d="M94 88C91 64 135 64 132 88C135 108 142 130 150 150L136 152C130 136 126 118 124 104H102C100 118 96 136 90 152L76 150C84 130 91 108 94 88Z" fill={hair} stroke={gd} strokeWidth=".5" />
        {body}
        {/* คอเสื้อ V + สร้อยมุก */}
        <path d="M100 116L113 136L126 116" fill="none" stroke={g} strokeWidth="1.2" />
        <path d="M101 114Q113 128 125 114" fill="none" stroke="#fbf7ff" strokeWidth="2.4" strokeDasharray="0 3.6" strokeLinecap="round" />
        <circle cx="113" cy="124" r="2.6" fill={`url(#${ids.gem})`} stroke={g} strokeWidth=".6" />
        {face}
        {/* ผมหน้าม้าโค้ง */}
        <path d="M99 86C100 72 126 70 127 86C121 78 112 76 106 80C104 82 101 84 99 86Z" fill={hair} />
        {/* มงกุฎจันทร์เสี้ยว */}
        <g stroke={gd} strokeWidth=".5" strokeLinejoin="round">
          <path d="M100 74L102 63L107 69L113 59L119 69L124 63L126 74Q113 70 100 74Z" fill={g} />
        </g>
        <path d="M116 44a9 9 0 1 0 0 15a12 12 0 0 1 0-15z" fill={g} />
        <circle cx="113" cy="66" r="2" fill={`url(#${ids.gem})`} />
        {/* กุหลาบในมือ */}
        <path d="M150 157L141 124" stroke="#3f8a4c" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M145 140q8-4 10 2q-6 3-10-2z" fill="#4f9d5b" />
        {hand(146, 141)}
        <g transform="translate(140 119)">
          <circle r="7" fill={`url(#${ids.gem})`} stroke={g} strokeWidth=".7" />
          <path d="M-3.5 -1a3.6 3.6 0 1 1 5 3.4M-1 -3.4a2 2 0 1 1 1.6 3" fill="none" stroke={g} strokeWidth=".7" />
        </g>
      </g>
    );
  }

  // J
  return (
    <g>
      {/* ผมบ๊อบ */}
      <path d="M97 84C96 70 130 70 129 84L131 102C128 104 125 102 124 98H102C101 102 98 104 95 102Z" fill={hair} />
      {body}
      {/* ปกจีบ */}
      <path
        d="M90 120l6 6l5-6l6 6l6-6l6 6l6-6l5 6l6-6L134 128Q113 140 92 128Z"
        fill="#fbf7ff"
        stroke={g}
        strokeWidth=".7"
        strokeLinejoin="round"
      />
      {/* คทาดาว + มือ */}
      <path d="M74 157L78 100" stroke={g} strokeWidth="2.2" strokeLinecap="round" />
      <path d={star(78, 94, 9)} fill={g} stroke={gd} strokeWidth=".5" />
      <circle cx="78" cy="94" r="2" fill={`url(#${ids.gem})`} />
      {hand(76, 131)}
      {face}
      {/* หมวกเบเรต์ + ขนนก */}
      <path d="M128 72C138 56 152 50 164 46C156 56 146 66 133 76Z" fill={g} stroke={gd} strokeWidth=".5" />
      <path d="M133 74L156 52" stroke={gd} strokeWidth=".5" />
      <path d="M93 80C91 64 135 60 136 77C126 72 104 72 93 80Z" fill={robe} stroke={g} strokeWidth="1" />
      <path d="M95 79Q113 70 134 76" fill="none" stroke={g} strokeWidth="1.6" />
      <circle cx="128" cy="74" r="2.2" fill={`url(#${ids.gem})`} stroke={g} strokeWidth=".5" />
    </g>
  );
}

function Corner({ rank, suit, ids, flip }) {
  return (
    <g transform={flip ? `rotate(180 ${CX} ${CY})` : undefined}>
      <text
        x="31"
        y="52"
        textAnchor="middle"
        fill={`url(#${ids.gold})`}
        stroke={`url(#${ids.goldDeep})`}
        strokeWidth=".5"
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
    gold: `${uid}g`,
    goldDeep: `${uid}gd`,
    gem: `${uid}m`,
    shine: `${uid}s`,
    glow: `${uid}w`,
    fade: `${uid}f`,
    fadeG: `${uid}fg`,
    shadow: `${uid}d`,
    night: `${uid}n`,
    skin: `${uid}k`,
    hair: `${uid}h`,
    robe: `${uid}r`,
    clip: `${uid}c`,
  };
  const court = ["J", "Q", "K"].includes(card.rank);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} className="block h-full w-full" preserveAspectRatio="xMidYMid slice">
      <defs>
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
        {/* ดอกไพ่บนฟ้ากลางคืน: แดง = ทับทิมกุหลาบสว่าง · ดำ = มุกแสงจันทร์ (เงินอมม่วง) */}
        <linearGradient id={ids.gem} x1="0" y1="0" x2=".3" y2="1">
          {red ? (
            <>
              <stop offset="0" stopColor="#ff8aa8" />
              <stop offset=".5" stopColor="#ff2f62" />
              <stop offset="1" stopColor="#b80f45" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#ffffff" />
              <stop offset=".5" stopColor="#e2dbff" />
              <stop offset="1" stopColor="#9d90dc" />
            </>
          )}
        </linearGradient>
        <linearGradient id={ids.shine} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" />
          <stop offset=".38" stopColor="#fff" stopOpacity=".08" />
          <stop offset=".39" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={ids.glow} cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#ffd36b" stopOpacity={joker ? 0.55 : 0.42} />
          <stop offset="1" stopColor="#ffd36b" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={ids.fadeG} cx=".5" cy=".5" r=".5">
          <stop offset=".35" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </radialGradient>
        <mask id={ids.fade} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}>
          <rect width={W} height={H} fill={`url(#${ids.fadeG})`} />
        </mask>
        <filter id={ids.shadow} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="1.6" stdDeviation="1.6" floodColor="#000" floodOpacity=".55" />
        </filter>
        {/* ภาพคน: ผิว · ผม · ชุดสีประจำดอก · กรอบตัดภาพ */}
        <linearGradient id={ids.skin} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffeedd" />
          <stop offset="1" stopColor="#eec39d" />
        </linearGradient>
        <linearGradient id={ids.hair} x1="0" y1="0" x2=".4" y2="1">
          {card.rank === "K" ? (
            <>
              <stop offset="0" stopColor="#fff6dc" />
              <stop offset="1" stopColor="#c9b48a" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#c98a3c" />
              <stop offset="1" stopColor="#6b3712" />
            </>
          )}
        </linearGradient>
        <linearGradient id={ids.robe} x1="0" y1="0" x2=".3" y2="1">
          {red ? (
            <>
              <stop offset="0" stopColor="#e0245a" />
              <stop offset="1" stopColor="#7a0c33" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#6a4fd0" />
              <stop offset="1" stopColor="#24145e" />
            </>
          )}
        </linearGradient>
        <clipPath id={ids.clip}>
          <rect x="42" y="40" width={W - 84} height={H - 80} rx="10" />
        </clipPath>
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
      <rect width={W} height={H} fill={`url(#${ids.night})`} />
      <circle cx={CX} cy={CY} r="118" fill={`url(#${ids.glow})`} />
      <Rosette r={104} ry={40} n={18} opacity={joker ? 0.32 : 0.26} width={0.5} ids={ids} />
      <g fill={`url(#${ids.gold})`} opacity=".9">
        {DUST.map(([x, y, r], i) => (
          <path key={i} d={star(x, y, r * 1.5)} />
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
              <circle cx={CX} cy={CY} r="61" fill={`url(#${ids.night})`} stroke={`url(#${ids.gold})`} strokeWidth=".6" />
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
              {/* กรอบภาพคน + ภาพคนสะท้อนบน-ล่าง */}
              <rect x="42" y="40" width={W - 84} height={H - 80} rx="10" fill={`url(#${ids.glow})`} stroke={`url(#${ids.gold})`} strokeWidth="1.6" />
              <g clipPath={`url(#${ids.clip})`}>
                <Rays r1={20} r2={130} n={56} opacity={0.35} ids={ids} mask />
                <g filter={`url(#${ids.shadow})`}>
                  <Figure rank={card.rank} suit={suit} ids={ids} />
                </g>
                <g transform={`rotate(180 ${CX} ${CY})`} filter={`url(#${ids.shadow})`}>
                  <Figure rank={card.rank} suit={suit} ids={ids} />
                </g>
              </g>
              <rect x="46.5" y="44.5" width={W - 93} height={H - 89} rx="7" fill="none" stroke={`url(#${ids.gold})`} strokeWidth=".6" />
              <line x1="42" y1={CY} x2={W - 42} y2={CY} stroke={`url(#${ids.gold})`} strokeWidth="1.2" />
              <circle cx={CX} cy={CY} r="4.5" fill={`url(#${ids.night})`} stroke={`url(#${ids.gold})`} strokeWidth="1" />
              <path d={star(CX, CY, 3)} fill={`url(#${ids.gold})`} />
            </g>
          )}
        </>
      )}
    </svg>
  );
}
