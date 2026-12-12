/* หน้าไพ่ป๊อกแบบมินิมอล (วาดเป็น SVG ทั้งใบ — คมทุกขนาด ไม่ต้องโหลดรูป)
   - กระดาษงาช้างอมม่วงจาง เส้นขอบในบาง ๆ
   - มุมบนซ้าย/ล่างขวา: แต้ม + ดอก
   - กลางไพ่: A = ดอกใหญ่ในวงแหวน · 7–10 = จุดดอกจัดวางแบบไพ่จริง · J/Q/K = อักษรใหญ่ + สัญลักษณ์เส้นบาง (ดาว/จันทร์/มงกุฎ)
   - โจ๊กเกอร์: จันทร์เสี้ยว + ดาว สีทอง
   สีดอก: แดง = กุหลาบเข้มของแอป · ดำ = หมึกม่วงเข้มของแอป */

const W = 226;
const H = 314;
const RED = "#cc2350";
const INK = "#22183d";
const GOLD = "#b07a12";

// รูปดอกในกล่อง 100×100 (จุดกึ่งกลาง 50,50)
function SuitShape({ suit }) {
  switch (suit) {
    case "hearts":
      return <path d="M50 90C22 70 5 53 5 33C5 18 16 8 29 8C39 8 46 14 50 23C54 14 61 8 71 8C84 8 95 18 95 33C95 53 78 70 50 90Z" />;
    case "diamonds":
      return <path d="M50 3Q63 30 89 50Q63 70 50 97Q37 70 11 50Q37 30 50 3Z" />;
    case "spades":
      return (
        <path d="M50 4C61 22 94 37 94 60C94 74 83 82 71 82C63 82 57 78 53.5 72C54.5 82 58.5 90 67 96H33C41.5 90 45.5 82 46.5 72C43 78 37 82 29 82C17 82 6 74 6 60C6 37 39 22 50 4Z" />
      );
    default: // clubs
      return (
        <g>
          <circle cx="50" cy="28" r="19" />
          <circle cx="28" cy="57" r="19" />
          <circle cx="72" cy="57" r="19" />
          <path d="M46 52C46 72 42 85 32 96H68C58 85 54 72 54 52Z" />
          <circle cx="50" cy="50" r="10" />
        </g>
      );
  }
}

function Suit({ suit, x, y, size, flip = false, color }) {
  const s = size / 100;
  return (
    <g transform={`translate(${x} ${y}) ${flip ? "rotate(180)" : ""} scale(${s}) translate(-50 -50)`} fill={color}>
      <SuitShape suit={suit} />
    </g>
  );
}

// ตำแหน่งจุดดอก (x, y) ของไพ่ 7–10 ในพื้นที่กลางไพ่ — ครึ่งล่างพลิกกลับหัวแบบไพ่จริง
const L = 78;
const R = 148;
const C = 113;
const PIPS = {
  7: [[L, 88], [R, 88], [C, 124], [L, 157], [R, 157], [L, 226], [R, 226]],
  8: [[L, 88], [R, 88], [C, 124], [L, 157], [R, 157], [C, 190], [L, 226], [R, 226]],
  9: [[L, 88], [R, 88], [L, 134], [R, 134], [C, 157], [L, 180], [R, 180], [L, 226], [R, 226]],
  10: [[L, 88], [R, 88], [C, 112], [L, 134], [R, 134], [L, 180], [R, 180], [C, 202], [L, 226], [R, 226]],
};

// สัญลักษณ์เส้นบางของไพ่หน้าคน
function CourtMark({ rank, color }) {
  const common = { fill: "none", stroke: color, strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" };
  if (rank === "K") {
    // มงกุฎ
    return <path {...common} d="M93 104l6-16 8 11 6-14 6 14 8-11 6 16zM94 108h38" />;
  }
  if (rank === "Q") {
    // จันทร์เสี้ยว
    return <path {...common} d="M118 82a15 15 0 1 0 0 26a12 12 0 0 1 0-26z" />;
  }
  // J — ดาวสี่แฉก
  return <path {...common} d="M113 80l4 11 11 4-11 4-4 11-4-11-11-4 11-4z" />;
}

function Corner({ rank, suit, color, flip }) {
  return (
    <g transform={flip ? `rotate(180 ${W / 2} ${H / 2})` : undefined}>
      <text
        x="24"
        y="44"
        textAnchor="middle"
        fill={color}
        style={{ font: `600 ${rank === "10" ? 25 : 29}px var(--font-display), system-ui, sans-serif`, letterSpacing: rank === "10" ? "-1.5px" : 0 }}
      >
        {rank}
      </text>
      <Suit suit={suit} x={24} y={62} size={17} color={color} />
    </g>
  );
}

export default function PokerFace({ card, title }) {
  const joker = card.color === "joker";
  const suit = card.suit;
  const color = joker ? (card.rank === "☆" ? RED : INK) : card.color === "red" ? RED : INK;
  const id = `pf-${joker ? card.rank === "☆" ? "jr" : "jb" : `${card.rank}${suit}`}`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} className="block h-full w-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`${id}-paper`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#fffdf9" />
          <stop offset="1" stopColor="#f4efff" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor={joker ? "#ffd36b" : color} stopOpacity={joker ? 0.35 : 0.08} />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width={W} height={H} fill={`url(#${id}-paper)`} />
      <rect x="11" y="11" width={W - 22} height={H - 22} rx="9" fill="none" stroke={joker ? GOLD : color} strokeOpacity={joker ? 0.45 : 0.16} strokeWidth="1" />
      <circle cx={W / 2} cy={H / 2} r="92" fill={`url(#${id}-glow)`} />

      {joker ? (
        <>
          {/* โจ๊กเกอร์: จันทร์เสี้ยว + ดาว + วงแหวนทอง */}
          <circle cx={W / 2} cy={H / 2} r="56" fill="none" stroke={GOLD} strokeOpacity=".55" strokeWidth="1" />
          <circle cx={W / 2} cy={H / 2} r="64" fill="none" stroke={GOLD} strokeOpacity=".22" strokeWidth="1" strokeDasharray="2 5" />
          <path d="M122 124a34 34 0 1 0 0 66a27 27 0 0 1 0-66z" fill={color} />
          <path d="M134 136l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill={GOLD} />
          {[0, 1].map((f) => (
            <text
              key={f}
              transform={f ? `rotate(180 ${W / 2} ${H / 2})` : undefined}
              x="24"
              y="34"
              textAnchor="middle"
              fill={color}
              style={{ font: "600 13px var(--font-display), system-ui, sans-serif", letterSpacing: "1px" }}
            >
              {"JOKER".split("").map((ch, i) => (
                <tspan key={i} x="24" dy={i ? 15 : 0}>
                  {ch}
                </tspan>
              ))}
            </text>
          ))}
        </>
      ) : (
        <>
          <Corner rank={card.rank} suit={suit} color={color} />
          <Corner rank={card.rank} suit={suit} color={color} flip />

          {card.rank === "A" && (
            <>
              <circle cx={W / 2} cy={H / 2} r="58" fill="none" stroke={color} strokeOpacity=".22" strokeWidth="1" />
              <circle cx={W / 2} cy={H / 2} r="66" fill="none" stroke={color} strokeOpacity=".12" strokeWidth="1" strokeDasharray="2 5" />
              <Suit suit={suit} x={W / 2} y={H / 2} size={74} color={color} />
            </>
          )}

          {PIPS[card.rank] &&
            PIPS[card.rank].map(([x, y], i) => <Suit key={i} suit={suit} x={x} y={y} size={30} color={color} flip={y > H / 2 + 1} />)}

          {["J", "Q", "K"].includes(card.rank) && (
            <>
              <rect x="52" y="66" width={W - 104} height={H - 132} rx="12" fill="none" stroke={color} strokeOpacity=".2" strokeWidth="1" />
              <CourtMark rank={card.rank} color={color} />
              <text
                x={W / 2}
                y="196"
                textAnchor="middle"
                fill={color}
                style={{ font: "300 84px var(--font-display), system-ui, sans-serif" }}
              >
                {card.rank}
              </text>
              <Suit suit={suit} x={W / 2} y={226} size={22} color={color} />
            </>
          )}
        </>
      )}
    </svg>
  );
}
