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

// ภาพคนครึ่งตัวสไตล์อาร์ตเดโค (แบบรูปปั้นทองยุค 1920) — ไม่วาดหน้า ศีรษะเป็นวงรีทองเรียบ
// ทุกอย่างเป็นเรขาคณิต: พัดแสงอาทิตย์ทองหลังศีรษะ มงกุฎขั้นบันได ผมบ๊อบตัดตรง ลายบั้ง ลายเส้นตั้ง เข็มกลัดข้าวหลามตัด
// วาดครึ่งบนของไพ่ ลำตัวจรดเส้นกลาง แล้วกลับหัววาดซ้ำครึ่งล่างแบบไพ่จริง
// K = ราชา มงกุฎซิกกูรัต เคราเหลี่ยมลายขวาง ถือดาบ · Q = ราชินี ผมบ๊อบ มงกุฎพัด ปลอกคอขั้นบันได ถือดอกบัวพัด
// J = อัศวิน หมวกเหล็กปีกขั้นบันได ปกหยัก ถือคทาแสงอาทิตย์
const GOLD_SOLID = "#e4c066";
const IVORY = "#fbf7ff";

// พัดแสงอาทิตย์อาร์ตเดโคหลังศีรษะ: ซี่ทองสลับช่องว่าง + วงโค้งซ้อนขั้น
function DecoFan({ ids, cy = 84, r = 40 }) {
  const g = `url(#${ids.gold})`;
  const n = 18;
  const wedges = [];
  for (let i = 0; i < n; i += 2) {
    const a1 = Math.PI + (i / n) * Math.PI;
    const a2 = Math.PI + ((i + 1) / n) * Math.PI;
    wedges.push(
      `M${CX} ${cy}L${r2(CX + Math.cos(a1) * r)} ${r2(cy + Math.sin(a1) * r)}L${r2(CX + Math.cos(a2) * r)} ${r2(cy + Math.sin(a2) * r)}Z`,
    );
  }
  return (
    <g>
      <path d={`M${CX - r} ${cy}A${r} ${r} 0 0 1 ${CX + r} ${cy}Z`} fill="#000" opacity=".25" />
      <path d={wedges.join("")} fill={g} opacity=".42" />
      {[r, r - 9, r - 17].map((rr, i) => (
        <path key={rr} d={`M${CX - rr} ${cy}A${rr} ${rr} 0 0 1 ${CX + rr} ${cy}`} fill="none" stroke={g} strokeWidth={i === 0 ? 1.6 : 0.7} />
      ))}
      <path d={`M${CX - r - 6} ${cy}A${r + 6} ${r + 6} 0 0 1 ${CX + r + 6} ${cy}`} fill="none" stroke={g} strokeWidth="1.2" strokeDasharray="0 4" strokeLinecap="round" />
    </g>
  );
}

// ศีรษะทองไร้หน้า + คอ
function Head({ ids, cy = 84 }) {
  const g = `url(#${ids.gold})`;
  return (
    <g>
      <rect x="107.5" y={cy + 10} width="11" height={116 - cy - 10} fill={g} />
      <rect x="107.5" y={cy + 10} width="11" height={116 - cy - 10} fill="#000" opacity=".22" />
      <ellipse cx={CX} cy={cy} rx="12" ry="15" fill={g} stroke={`url(#${ids.goldDeep})`} strokeWidth=".7" />
      <path d={`M${CX - 7} ${cy - 10}Q${CX - 11} ${cy} ${CX - 6} ${cy + 10}`} fill="none" stroke="#fff" strokeWidth="1.4" opacity=".35" strokeLinecap="round" />
    </g>
  );
}

// มือสวมถุงมือทอง (สี่เหลี่ยมมุมมน + เส้นขั้น)
function Gauntlet({ x, y, ids }) {
  return (
    <g>
      <rect x={x - 5.5} y={y - 4.5} width="11" height="10" rx="2" fill={`url(#${ids.gold})`} stroke={`url(#${ids.goldDeep})`} strokeWidth=".6" />
      <path d={`M${x - 5.5} ${y - 0.8}H${x + 5.5}M${x - 5.5} ${y + 2.2}H${x + 5.5}`} stroke="#8a5e14" strokeWidth=".5" />
    </g>
  );
}

function Figure({ rank, suit, ids }) {
  const g = `url(#${ids.gold})`;
  const gd = `url(#${ids.goldDeep})`;
  const robe = `url(#${ids.robe})`;
  const hair = `url(#${ids.hair})`;
  const gem = `url(#${ids.gem})`;
  const night = `url(#${ids.night})`;

  // ไหล่เหลี่ยม + เสื้อคลุมเฉดเข้ม ลายเส้นตั้ง + ลายบั้งกลางอก + เข็มกลัดข้าวหลามตัด
  const cloakL = "M42 134L66 122L99 114L93 157H42Z";
  const cloakR = "M184 134L160 122L127 114L133 157H184Z";
  const body = (
    <g>
      <path d="M42 157V134L66 122L99 114H127L160 122L184 134V157Z" fill={robe} stroke={g} strokeWidth="1.2" strokeLinejoin="round" />
      <g stroke={g} strokeWidth="1">
        <path d={cloakL} fill={robe} />
        <path d={cloakR} fill={robe} />
      </g>
      <path d={cloakL + cloakR} fill="#000" opacity=".42" />
      {/* ลายเส้นตั้งบนเสื้อคลุม */}
      <g stroke={GOLD_SOLID} strokeWidth=".6" opacity=".75">
        {[50, 57, 64, 71, 78, 85].map((x) => {
          const top = x < 66 ? 134 - ((x - 42) * 12) / 24 : 122 - ((x - 66) * 8) / 33;
          return <path key={x} d={`M${x} ${r2(top + 3)}V157M${226 - x} ${r2(top + 3)}V157`} />;
        })}
      </g>
      <path d="M98.5 116L93 157M127.5 116L133 157" stroke={g} strokeWidth="2.8" />
      {/* ลายบั้งกลางอก */}
      <g fill="none" stroke={g} strokeWidth="1.1" strokeLinejoin="miter">
        {[0, 1, 2, 3, 4].map((k) => (
          <path key={k} d={`M101 ${119 + k * 8}L113 ${127 + k * 8}L125 ${119 + k * 8}`} opacity={1 - k * 0.12} />
        ))}
      </g>
      <path d="M113 130L124 141L113 152L102 141Z" fill={night} stroke={g} strokeWidth="1.3" />
      <path d="M113 133.5L120.5 141L113 148.5L105.5 141Z" fill="none" stroke={g} strokeWidth=".5" />
      <Suit suit={suit} x={113} y={141.3} size={9.5} ids={ids} />
    </g>
  );

  if (rank === "K") {
    return (
      <g>
        <DecoFan ids={ids} cy={86} r={42} />
        {/* ผมข้างเหลี่ยมลายขวาง */}
        <path d="M98 74H104V104L98 110ZM128 74H122V104L128 110Z" fill={hair} stroke={gd} strokeWidth=".5" />
        {body}
        {/* ปกตั้งเหลี่ยม */}
        <path d="M96 112L104 126L113 116L122 126L130 112L122 118L113 110L104 118Z" fill={g} stroke={gd} strokeWidth=".5" strokeLinejoin="round" />
        <Head ids={ids} cy={84} />
        {/* เคราเหลี่ยมลายขวาง */}
        <path d="M105 93L105.5 110L109.5 118H116.5L120.5 110L121 93Q113 100 105 93Z" fill={hair} stroke={gd} strokeWidth=".6" />
        <path d="M105.2 100Q113 104.5 120.8 100M105.4 105.5Q113 109.5 120.6 105.5M106.6 111.5Q113 115 119.4 111.5" fill="none" stroke={gd} strokeWidth=".7" />
        {/* มงกุฎซิกกูรัตขั้นบันได */}
        <path d="M98.5 74V66H102.5V60H106.5V54H110V47H116V54H119.5V60H123.5V66H127.5V74Z" fill={g} stroke={gd} strokeWidth=".6" />
        <rect x="97.5" y="71" width="31" height="5" fill={robe} stroke={g} strokeWidth=".8" />
        <path d="M113 55.5L117 62L113 68.5L109 62Z" fill={gem} stroke={g} strokeWidth=".5" />
        <path d="M110 47L113 40L116 47Z" fill={g} />
        {/* ดาบเหลี่ยม */}
        <path d="M72 96L75.4 103V157H68.6V103Z" fill="#ece8f7" stroke="#8d86a8" strokeWidth=".5" />
        <rect x="71.6" y="103" width=".8" height="54" fill="#8d86a8" />
        <rect x="61" y="128" width="22" height="4.4" fill={g} stroke={gd} strokeWidth=".5" />
        <path d="M72 125.5L74.5 130.2L72 134.9L69.5 130.2Z" fill={gem} />
        <Gauntlet x={72} y={139.5} ids={ids} />
      </g>
    );
  }

  if (rank === "Q") {
    return (
      <g>
        <DecoFan ids={ids} cy={86} r={42} />
        {/* ผมบ๊อบตัดตรง ปลายแหลมแบบยุค 20 */}
        <path d="M96.5 102L98.5 74Q100 62 113 62Q126 62 127.5 74L129.5 102L121 97L123 82H103L105 97Z" fill={hair} stroke={gd} strokeWidth=".6" strokeLinejoin="round" />
        {body}
        {/* ปลอกคอขั้นบันไดทอง */}
        <path d="M99 113L113 122L127 113V117L113 126L99 117ZM101 119L113 127L125 119V122L113 130L101 122Z" fill={g} stroke={gd} strokeWidth=".4" />
        <Head ids={ids} cy={84} />
        {/* หน้าม้าตรง + เส้นทองบนผม */}
        <path d="M100.5 79Q113 70 125.5 79V77Q124 66 113 65.5Q102 66 100.5 77Z" fill={hair} />
        <path d="M100 80H126" stroke={GOLD_SOLID} strokeWidth="1.2" />
        <path d="M98.6 86L97.4 100M127.4 86L128.6 100" stroke={GOLD_SOLID} strokeWidth=".6" />
        {/* มงกุฎพัด + จันทร์เสี้ยว */}
        <path d="M104 66L105.5 56L109 63L113 50L117 63L120.5 56L122 66Q113 63 104 66Z" fill={g} stroke={gd} strokeWidth=".5" strokeLinejoin="round" />
        <path d="M115.6 42a6 6 0 1 0 0 9.6a8 8 0 0 1 0-9.6z" fill={g} />
        <path d="M113 57.5L115 61L113 64.5L111 61Z" fill={gem} />
        {/* ดอกบัวพัดอาร์ตเดโค */}
        <rect x="149" y="112" width="2" height="45" fill={GOLD_SOLID} />
        <path d="M151 134L160 128L158 136Z" fill={g} />
        <g transform="translate(150 108)">
          <path d="M-13 0A13 13 0 0 1 13 0Z" fill={night} stroke={g} strokeWidth="1" />
          {[-60, -30, 0, 30, 60].map((d) => (
            <path key={d} d="M0 0L-2.6 -10.5L0 -13L2.6 -10.5Z" fill={d === 0 ? gem : g} transform={`rotate(${d})`} />
          ))}
          <circle r="2" fill={g} />
        </g>
        <Gauntlet x={150} y={140} ids={ids} />
      </g>
    );
  }

  // J — อัศวิน
  return (
    <g>
      <DecoFan ids={ids} cy={88} r={40} />
      {/* ผมสั้นเหลี่ยมใต้หมวก */}
      <path d="M99 80H104V98L99 94ZM127 80H122V98L127 94Z" fill={hair} />
      {body}
      {/* ปกหยักอาร์ตเดโค */}
      <path d="M91 120L96 127L101 120L106 127L111 120L113 123L115 120L120 127L125 120L130 127L135 120L132 128Q113 138 94 128Z" fill={IVORY} stroke={g} strokeWidth=".6" strokeLinejoin="round" />
      <Head ids={ids} cy={86} />
      {/* หมวกเหล็ก + ปีกขั้นบันได */}
      <path d="M98.5 84V72Q98.5 60 113 60Q127.5 60 127.5 72V84L123 81V74H103V81Z" fill={robe} stroke={g} strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M113 60V74" stroke={GOLD_SOLID} strokeWidth="1.6" />
      <rect x="98.5" y="72" width="29" height="3.6" fill={g} />
      <path d="M113 64.5L115.4 68.5L113 72.5L110.6 68.5Z" fill={gem} />
      {[0, 1].map((m) => (
        <path
          key={m}
          d="M127.5 66L152 56L146 63L156 62L148 69L158 70L127.5 76Z"
          fill={g}
          stroke={gd}
          strokeWidth=".5"
          strokeLinejoin="round"
          transform={m ? `translate(${W} 0) scale(-1 1)` : undefined}
        />
      ))}
      {/* คทาแสงอาทิตย์ */}
      <rect x="72.8" y="100" width="2.4" height="57" fill={GOLD_SOLID} />
      <g transform="translate(74 92)">
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d={i % 2 ? "M-1 -7L0 -11L1 -7Z" : "M-1.4 -7L0 -14L1.4 -7Z"} fill={g} transform={`rotate(${i * 30})`} />
        ))}
        <circle r="6.5" fill={night} stroke={g} strokeWidth="1.2" />
        <path d="M0 -3.6L3.6 0L0 3.6L-3.6 0Z" fill={gem} />
      </g>
      <Gauntlet x={74} y={136} ids={ids} />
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
        {/* ภาพคน: ผม · ชุดสีประจำดอก · กรอบตัดภาพ */}
        <linearGradient id={ids.hair} x1="0" y1="0" x2=".4" y2="1">
          {card.rank === "K" ? (
            <>
              <stop offset="0" stopColor="#fff6dc" />
              <stop offset="1" stopColor="#c9b48a" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#3b2c66" />
              <stop offset="1" stopColor="#0e0820" />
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
              <line x1="42" y1={CY} x2={W - 42} y2={CY} stroke={GOLD_SOLID} strokeWidth="1.2" />
              <circle cx={CX} cy={CY} r="4.5" fill={`url(#${ids.night})`} stroke={`url(#${ids.gold})`} strokeWidth="1" />
              <path d={star(CX, CY, 3)} fill={`url(#${ids.gold})`} />
            </g>
          )}
        </>
      )}
    </svg>
  );
}
