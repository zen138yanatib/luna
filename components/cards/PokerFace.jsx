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

// ภาพคนครึ่งตัวสไตล์อาร์ตนูโว (แนวภาพพิมพ์แกะลายเส้น) — วาดครึ่งบนของไพ่ ลำตัวจรดเส้นกลาง แล้วกลับหัววาดซ้ำครึ่งล่างแบบไพ่จริง
// ใบหน้าสัดส่วนจริง ลายเส้นสีซีเปียบาง ๆ ตาเรียวมองต่ำ วงรัศมีทองหลังศีรษะ ผมพลิ้วเป็นเส้นสาย ชุดปักดิ้นทอง
// K = ราชาเคราเงินยาว มงกุฎทรงสูง ถือดาบ · Q = ราชินีผมยาวพลิ้ว มงกุฎจันทร์ ถือดอกลิลลี่ · J = อัศวินหนุ่ม หมวกปีก ถือคทาดาว
const SEPIA = "#3a2218";
// ทองสีเดียว — ใช้กับเส้นตรงแนวตั้ง/แนวนอน (ไล่สีแบบ objectBoundingBox บนเส้นที่กว้างหรือสูงเป็นศูนย์จะไม่ถูกวาด)
const GOLD_SOLID = "#e4c066";

function Halo({ ids, cy = 84, r = 30 }) {
  const g = `url(#${ids.gold})`;
  return (
    <g>
      <circle cx={CX} cy={cy} r={r} fill="#000" opacity=".22" />
      <circle cx={CX} cy={cy} r={r} fill="none" stroke={g} strokeWidth="1.4" />
      <circle cx={CX} cy={cy} r={r - 4} fill="none" stroke={g} strokeWidth=".5" />
      <circle cx={CX} cy={cy} r={r + 4} fill="none" stroke={g} strokeWidth="1" strokeDasharray="0 3.2" strokeLinecap="round" />
      <g stroke={g} strokeWidth=".5" opacity=".7">
        {Array.from({ length: 36 }, (_, i) => {
          const a = (i / 36) * Math.PI * 2;
          return <line key={i} x1={r2(CX + Math.cos(a) * (r - 4))} y1={r2(cy + Math.sin(a) * (r - 4))} x2={r2(CX + Math.cos(a) * r)} y2={r2(cy + Math.sin(a) * r)} />;
        })}
      </g>
    </g>
  );
}

// ใบหน้า: กรอบหน้าเรียว แสงเงาด้านข้าง ตาอัลมอนด์มองต่ำ จมูกเส้นเดียวจากคิ้ว ริมฝีปากรูปกระจับ
function Face({ ids, aged = false }) {
  const skin = `url(#${ids.skin})`;
  return (
    <g>
      <path d="M106 98L104.5 118H121.5L120 98Z" fill={skin} />
      <path d="M106 98L104.5 118H121.5L120 98Z" fill={SEPIA} opacity=".14" />
      <path d="M101.5 80C101.5 70 106.5 65.5 113 65.5C119.5 65.5 124.5 70 124.5 80C124.5 91 120 100.5 113 103C106 100.5 101.5 91 101.5 80Z" fill={skin} />
      {/* เงาแก้มขวา + ใต้คาง */}
      <path d="M120.5 72C124 77 124.5 86 121 93C119 97.5 116.5 101 113 103C117 98 120.5 90 120.5 72Z" fill={SEPIA} opacity=".16" />
      <path d="M101.5 80C101.5 70 106.5 65.5 113 65.5C119.5 65.5 124.5 70 124.5 80C124.5 91 120 100.5 113 103C106 100.5 101.5 91 101.5 80Z" fill="none" stroke={SEPIA} strokeWidth=".55" opacity=".55" />
      <g fill="none" stroke={SEPIA} strokeLinecap="round">
        {/* คิ้ว */}
        <path d="M104.6 79.2Q107.6 77.4 110.8 78.6M115.2 78.6Q118.4 77.4 121.4 79.2" strokeWidth=".8" />
        {/* เปลือกตาบน (หนา) + ล่าง (บาง) — มองต่ำ */}
        <path d="M105 83.4Q107.8 81.6 110.6 83.4M115.4 83.4Q118.2 81.6 121 83.4" strokeWidth="1.05" />
        <path d="M105.6 83.9Q107.8 85 110 84M116 84Q118.2 85 120.4 83.9" strokeWidth=".4" opacity=".7" />
        {/* จมูก */}
        <path d="M111.6 80.5Q111.2 87 111 90.4Q112.4 92 114.6 91.2" strokeWidth=".6" opacity=".75" />
        {aged && <path d="M105.5 76.2Q113 74.6 120.5 76.2M106.5 88.4q1.4 1.6 3 1.8M119.5 88.4q-1.4 1.6-3 1.8" strokeWidth=".35" opacity=".5" />}
      </g>
      <g fill={SEPIA}>
        <ellipse cx="107.8" cy="83.9" rx="1.1" ry=".7" />
        <ellipse cx="118.2" cy="83.9" rx="1.1" ry=".7" />
      </g>
      {/* ริมฝีปาก */}
      <path d="M109.6 96.2Q111.4 95 113 95.8Q114.6 95 116.4 96.2Q113 97.2 109.6 96.2Z" fill="#9c3a4c" />
      <path d="M110.2 96.4Q113 98.8 115.8 96.4Q113 97.4 110.2 96.4Z" fill="#b8566a" />
    </g>
  );
}

// มือกำ (ผิว ลายนิ้วเส้นบาง) + ข้อมือทอง
function Fist({ x, y, ids }) {
  const skin = `url(#${ids.skin})`;
  return (
    <g>
      <rect x={x - 5} y={y - 4.5} width="10" height="9" rx="4" fill={skin} stroke={SEPIA} strokeWidth=".45" />
      <path d={`M${x - 4.6} ${y - 1.4}h7.6M${x - 4.6} ${y + 1.2}h7.6`} stroke={SEPIA} strokeWidth=".4" opacity=".6" />
      <path d={`M${x - 5.8} ${y + 5.6}h11.6`} stroke={GOLD_SOLID} strokeWidth="2.4" strokeLinecap="round" />
    </g>
  );
}

function Figure({ rank, suit, ids }) {
  const g = `url(#${ids.gold})`;
  const gd = `url(#${ids.goldDeep})`;
  const robe = `url(#${ids.robe})`;
  const hair = `url(#${ids.hair})`;
  const gem = `url(#${ids.gem})`;

  // ไหล่ + ชุด: เสื้อสีประจำดอก ลายปักตาข่ายข้าวหลามตัด + เสื้อคลุมเฉดเข้มขลิบทอง + สาบเสื้อทอง
  const body = (
    <g>
      <path d="M42 157V131C52 121 76 116 99 114H127C150 116 174 121 184 131V157Z" fill={robe} stroke={g} strokeWidth="1.2" />
      <g stroke={g} strokeWidth=".35" opacity=".45">
        {[-30, -15, 0, 15, 30].map((d) => (
          <path key={d} d={`M${100 + d} 116L${126 + d} 157M${126 + d} 116L${100 + d} 157`} />
        ))}
      </g>
      <g stroke={g} strokeWidth="1">
        <path d="M42 131C52 121 76 116 99 114L93 157H42Z" fill={robe} />
        <path d="M184 131C174 121 150 116 127 114L133 157H184Z" fill={robe} />
      </g>
      <path d="M42 131C52 121 76 116 99 114L93 157H42ZM184 131C174 121 150 116 127 114L133 157H184Z" fill="#000" opacity=".42" />
      {/* ลายเถาอาร์ตนูโวบนเสื้อคลุม */}
      <g fill="none" stroke={g} strokeWidth=".6" opacity=".8" strokeLinecap="round">
        <path d="M50 152C56 140 66 136 74 138C80 140 80 147 75 148C71 149 69 145 72 143" />
        <path d="M176 152C170 140 160 136 152 138C146 140 146 147 151 148C155 149 157 145 154 143" />
        <path d="M60 128C68 124 78 124 86 128" />
        <path d="M166 128C158 124 148 124 140 128" />
      </g>
      <path d="M98.5 116L93 157M127.5 116L133 157" stroke={g} strokeWidth="2.6" />
      <path d="M98.5 116L93 157M127.5 116L133 157" stroke={gd} strokeWidth=".5" strokeDasharray="1 2" />
      {/* สาบเสื้อทองกลาง + ดอกไพ่บนเข็มกลัด */}
      <path d="M108 118H118L116 157H110Z" fill={g} opacity=".9" />
      <path d="M113 118V157" stroke="#8a5e14" strokeWidth=".5" />
      <circle cx="113" cy="140" r="9.5" fill={`url(#${ids.night})`} stroke={g} strokeWidth="1.2" />
      <Suit suit={suit} x={113} y={140.5} size={12} ids={ids} />
    </g>
  );

  if (rank === "K") {
    return (
      <g>
        <Halo ids={ids} cy={80} r={32} />
        {/* ผมยาวประบ่า */}
        <path d="M100 76C98 92 96 106 92 118L134 118C130 106 128 92 126 76Z" fill={hair} />
        {body}
        {/* ปกตั้งปักทอง */}
        <path d="M96 112L104 126L113 118L122 126L130 112" fill={robe} stroke={g} strokeWidth="1.2" strokeLinejoin="round" />
        <Face ids={ids} aged />
        {/* เคราเงินยาวเป็นลอน */}
        <path d="M102 88C101 102 105 116 113 128C121 116 125 102 124 88C121 96 117 99.5 113 99.5C109 99.5 105 96 102 88Z" fill={hair} />
        <g fill="none" stroke={gd} strokeWidth=".45" opacity=".9">
          <path d="M106 96Q108 108 111 120M113 100V126M120 96Q118 108 115 120M104 93Q105 103 108 112M122 93Q121 103 118 112" />
        </g>
        <path d="M106.5 95.4Q110 92.6 113 94.6Q116 92.6 119.5 95.4Q116 97 113 95.9Q110 97 106.5 95.4Z" fill={hair} stroke={gd} strokeWidth=".4" />
        {/* ผมด้านข้างเป็นเส้นสาย */}
        <g fill="none" stroke={gd} strokeWidth=".45" opacity=".8">
          <path d="M101 80C99.5 92 98 102 95 114M126 80C127.5 92 129 102 132 114M103.5 79C102.5 90 101.5 98 99.5 108M123 79C124 90 125 98 127 108" />
        </g>
        {/* มงกุฎทรงสูง (ขั้นบันไดแบบอาร์ตเดโค) */}
        <g stroke={gd} strokeWidth=".6" strokeLinejoin="round">
          <path d="M99 72L97 56L104 61L108 50L113 41L118 50L122 61L129 56L127 72Z" fill={g} />
          <rect x="97.5" y="69" width="31" height="6" rx="1.4" fill={g} />
          <path d="M113 41V34M110 37.5H116" stroke={g} strokeWidth="1.6" />
        </g>
        <path d="M113 52L116 60L113 66L110 60Z" fill={gem} stroke={g} strokeWidth=".5" />
        <g fill={gem}>
          <circle cx="104" cy="72" r="1.6" />
          <circle cx="113" cy="72" r="1.8" />
          <circle cx="122" cy="72" r="1.6" />
        </g>
        {/* ดาบตั้งตรง ด้ามกางเขนทอง */}
        <path d="M72 157V100" stroke="#e8e4f4" strokeWidth="3.2" />
        <path d="M72 157V100" stroke="#8d86a8" strokeWidth=".6" />
        <path d="M72 100L70.4 94H73.6Z" fill="#e8e4f4" />
        <path d="M63 132H81" stroke={GOLD_SOLID} strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="72" cy="132" r="2" fill={gem} />
        <Fist x={72} y={139} ids={ids} />
      </g>
    );
  }

  if (rank === "Q") {
    return (
      <g>
        <Halo ids={ids} cy={80} r={33} />
        {/* ผมยาวพลิ้วเป็นลอน (ทรงอาร์ตนูโว ปลายม้วน) */}
        <path d="M100 78C92 90 96 102 88 114C84 122 80 128 74 132C82 132 90 128 96 120L130 120C136 128 144 132 152 132C146 128 142 122 138 114C130 102 134 90 126 78Z" fill={hair} />
        {body}
        {/* คอเสื้อโค้ง + สร้อยมุกสองสาย */}
        <path d="M100 116Q113 132 126 116" fill="none" stroke={g} strokeWidth="1.4" />
        <path d="M102 115Q113 127 124 115" fill="none" stroke="#fbf7ff" strokeWidth="2.2" strokeDasharray="0 3.4" strokeLinecap="round" />
        <path d="M104 117Q113 133 122 117" fill="none" stroke="#fbf7ff" strokeWidth="1.8" strokeDasharray="0 3" strokeLinecap="round" />
        <path d="M113 128l2.4 3.6-2.4 3.6-2.4-3.6z" fill={gem} stroke={g} strokeWidth=".5" />
        <Face ids={ids} />
        {/* ผมหน้าแสกกลาง + เส้นสาย */}
        <path d="M100.5 82C100 70 106 64 113 64C120 64 126 70 125.5 82C123 74 118 69.5 113 69C108 69.5 103 74 100.5 82Z" fill={hair} />
        <g fill="none" stroke={gd} strokeWidth=".45" opacity=".85" strokeLinecap="round">
          <path d="M113 65C108 68 104 74 102 82C99 94 97 104 92 114C88 121 83 126 78 130" />
          <path d="M113 65C118 68 122 74 124 82C127 94 129 104 134 114C138 121 143 126 148 130" />
          <path d="M98 90C95 100 93 108 89 116M128 90C131 100 133 108 137 116" />
          <path d="M78 130q-4 2-2.6 5q2.6 1.6 3.6-1.4M148 130q4 2 2.6 5q-2.6 1.6-3.6-1.4" />
        </g>
        {/* มงกุฎเรียว + จันทร์เสี้ยวกลาง */}
        <g stroke={gd} strokeWidth=".5" strokeLinejoin="round">
          <path d="M101 70L102.5 61L107 66L110 57L113 63L116 57L119 66L123.5 61L125 70Q113 66.5 101 70Z" fill={g} />
        </g>
        <path d="M116.4 44.5a8.6 8.6 0 1 0 0 14a11.5 11.5 0 0 1 0-14z" fill={g} />
        <circle cx="113" cy="66.4" r="1.7" fill={gem} />
        {/* ดอกลิลลี่ในมือ (เส้นทอง กลีบมุก) */}
        <path d="M150 157C150 140 148 124 144 108" stroke="#4f8a5a" strokeWidth="1.4" fill="none" />
        <path d="M149 136q8-6 12-2q-6 5-12 2z" fill="#5e9c68" />
        <g transform="translate(143 102)" stroke={g} strokeWidth=".6">
          <path d="M0 6C-2 0-1-8 0-12C1-8 2 0 0 6Z" fill="#fbf7ff" />
          <path d="M0 6C-5 2-9-3-10-8C-5-6-2-2 0 6Z" fill="#efe9ff" />
          <path d="M0 6C5 2 9-3 10-8C5-6 2-2 0 6Z" fill="#efe9ff" />
          <circle cx="0" cy="-2" r="1.2" fill={g} stroke="none" />
        </g>
        <Fist x={149} y={142} ids={ids} />
      </g>
    );
  }

  // J — อัศวินหนุ่ม
  return (
    <g>
      <Halo ids={ids} cy={82} r={30} />
      {/* ผมลอนสั้นถึงคาง */}
      <path d="M99 76C97 88 98 98 101 104C104 102 104 96 103 92L123 92C122 96 122 102 125 104C128 98 129 88 127 76Z" fill={hair} />
      {body}
      {/* ปกจีบระบายลูกไม้ */}
      <path d="M92 121q3.4-5 7 0q3.4-5 7 0q3.4-5 7 0q3.4-5 7 0q3.4-5 7 0q3.4-5 7 0Q113 134 92 121Z" fill="#fbf7ff" stroke={g} strokeWidth=".6" strokeLinejoin="round" />
      <path d="M96 124Q113 131 130 124" fill="none" stroke={g} strokeWidth=".4" strokeDasharray="0 2" strokeLinecap="round" />
      <Face ids={ids} />
      <g fill="none" stroke={gd} strokeWidth=".5" opacity=".9" strokeLinecap="round">
        <path d="M101 84q-2 6 0 12q2 4 1 7M125 84q2 6 0 12q-2 4-1 7M103.5 90q-1.4 4 .4 8M122.5 90q1.4 4-.4 8" />
      </g>
      {/* หมวกทรงกลมปีกขนนก (ปีกเฮอร์มีส) */}
      <path d="M99 76C98 64 106 59 113 59C120 59 128 64 127 76C121 72 105 72 99 76Z" fill={robe} stroke={g} strokeWidth="1" />
      <path d="M99.5 75.5Q113 69.5 126.5 75.5" fill="none" stroke={g} strokeWidth="1.8" />
      <circle cx="113" cy="70.6" r="1.8" fill={gem} stroke={g} strokeWidth=".5" />
      {[-1, 1].map((sd) => (
        <g key={sd} transform={sd < 0 ? `translate(226 0) scale(-1 1)` : undefined} fill={g} stroke={gd} strokeWidth=".4">
          <path d="M126 70C132 62 140 58 148 57C144 60 141 63 138 66C143 64 147 64 150 65C145 67 140 69 135 72C138 72 141 73 143 74C138 75 132 75 127 74Z" />
        </g>
      ))}
      {/* คทาดาว */}
      <path d="M74 157V98" stroke={GOLD_SOLID} strokeWidth="2.4" strokeLinecap="round" />
      <path d={star(74, 92, 10)} fill={g} stroke={gd} strokeWidth=".5" />
      <path d={star(74, 92, 5)} fill={gem} transform="rotate(45 74 92)" />
      <circle cx="74" cy="108" r="2.2" fill={g} />
      <Fist x={74} y={136} ids={ids} />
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
        <linearGradient id={ids.skin} x1="0" y1="0" x2="1" y2=".6">
          <stop offset="0" stopColor="#fbeadb" />
          <stop offset="1" stopColor="#e2b48f" />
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
