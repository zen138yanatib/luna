"use client";

/* ไพ่หนึ่งใบในผลการทำนาย — ไพ่จริงใบใหญ่พลิกจากหลังไพ่เป็นหน้าไพ่ (3 มิติ)
   แล้วรายละเอียด (ตำแหน่ง ชื่อ ตั้ง/กลับหัว คำสำคัญ ความหมาย) ค่อย ๆ โผล่ใต้/ข้างไพ่
   เปิดเองหลัง revealDelay หรือแตะหลังไพ่เพื่อเปิดก่อนก็ได้
   ลูกเล่น: แสงเรืองสีประจำหมวดตอนพลิก + สั่นเบา ๆ · เปิดแล้วไพ่เอียงตามเมาส์ พร้อมแสงโฮโลจาง ๆ */

import { useEffect, useRef, useState } from "react";
import CardBack from "./cards/CardBack";
import { canHoverFx, reducedMotion } from "./fx/motion";
import { colorOf } from "./shell/navItems";
import { useApp } from "@/context/AppContext";
import { CARDS_TEXT } from "@/lib/cardsText";
import { tarotArt } from "@/lib/tarotDeck";
import { tr } from "@/lib/i18n";

// สัดส่วนรูปไพ่ (สูง / กว้าง) ตามไฟล์รูปจริง
export const CARD_RATIO = { tarot: 470 / 272, poker: 314 / 226 };

// มุมเอียงสูงสุด (องศา) — เบากว่าเดิมให้ดูหรู ไม่หวือหวา
const TILT_X = 8;
const TILT_Y = 10;

export const buzz = (ms = 12) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* บางเบราว์เซอร์ไม่อนุญาต — ไม่เป็นไร */
  }
};

function PokerPip({ card }) {
  const tone = card.color === "red" ? "text-[#c8203f]" : card.color === "joker" ? "text-[#8a5a00]" : "text-[#1b1530]";
  return (
    <div className={`flex h-full w-full items-center justify-center gap-1 bg-[#fbf8f2] font-display leading-none ${tone}`}>
      <span className="text-[2.6rem] font-semibold">{card.rank}</span>
      <span className="text-[2.2rem]">{card.symbol}</span>
    </div>
  );
}

export default function ReadingCard({ item, label, deck, layout = "triple", revealDelay = 0 }) {
  const { lang } = useApp();
  const c = CARDS_TEXT[lang];
  const { card, reversed } = item;
  const isPoker = card.type === "poker";
  const tone = isPoker ? "poker" : "tarot";
  const ratio = CARD_RATIO[tone];
  const [flipped, setFlipped] = useState(false);
  const [burst, setBurst] = useState(0);
  const [artFailed, setArtFailed] = useState(false);
  const tiltRef = useRef(null);
  const raf = useRef(0);

  useEffect(() => {
    const id = setTimeout(() => setFlipped(true), reducedMotion() ? 0 : revealDelay);
    return () => clearTimeout(id);
  }, [revealDelay]);

  // แสงเรือง + สั่นตอนไพ่หมุนไปได้ครึ่งทาง (ตรงที่หน้าไพ่เริ่มโผล่)
  useEffect(() => {
    if (!flipped) return;
    const rm = reducedMotion();
    let off;
    const id = setTimeout(() => {
      buzz(12);
      if (rm) return;
      setBurst(1);
      off = setTimeout(() => setBurst(0), 1300); // เอาแสงออกเมื่อจบ (ไม่ให้ค้างทำหน้ากว้างเกิน)
    }, rm ? 0 : 280);
    return () => {
      clearTimeout(id);
      clearTimeout(off);
    };
  }, [flipped]);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  function onMove(e) {
    if (!flipped || !canHoverFx()) return;
    const { clientX, clientY } = e;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const el = tiltRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const px = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
      const py = Math.min(1, Math.max(0, (clientY - r.top) / r.height));
      el.style.transition = "transform .12s ease-out";
      el.style.setProperty("--rx", `${(0.5 - py) * TILT_X * 2}deg`);
      el.style.setProperty("--ry", `${(px - 0.5) * TILT_Y * 2}deg`);
      el.style.setProperty("--mx", `${px * 100}%`);
      el.style.setProperty("--my", `${py * 100}%`);
      el.style.setProperty("--holo-o", "1");
    });
  }

  function onLeave() {
    cancelAnimationFrame(raf.current);
    const el = tiltRef.current;
    if (!el) return;
    el.style.transition = "transform .7s cubic-bezier(.2,1.3,.4,1)";
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--holo-o", "0");
  }

  const single = layout === "single";
  const name = tr(card.name, lang);
  const meaning = isPoker ? tr(card.up, lang) : tr(reversed ? card.rev : card.up, lang);
  const keywords = String(tr(card.kw, lang) || "")
    .split("•")
    .map((k) => k.trim())
    .filter(Boolean);
  const color = colorOf(deck);

  return (
    <article
      aria-label={label}
      data-reading-card={flipped ? "revealed" : "hidden"}
      className={single ? "grid items-center gap-6 md:grid-cols-[auto_minmax(0,1fr)] md:gap-10" : "flex h-full flex-col gap-5"}
      style={{ "--deck-glow": color.glow }}
    >
      {/* ไพ่ใบใหญ่ */}
      <div className={`relative mx-auto flex-none ${single ? "w-[184px] sm:w-[220px] md:w-[248px]" : "w-[164px] lg:w-[188px]"}`}>
        {flipped && <span aria-hidden="true" className="card-halo" />}
        {burst > 0 && (
          <span aria-hidden="true">
            <span className="reveal-glow" />
            <span className="reveal-ring" />
          </span>
        )}
        <div className="flip-scene relative" onPointerMove={onMove} onPointerLeave={onLeave}>
          <div
            ref={tiltRef}
            className="relative [transform-style:preserve-3d]"
            style={{ transform: "rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg))" }}
          >
            <div className={`flip-inner big-card relative w-full ${flipped ? "is-flipped" : ""}`} style={{ aspectRatio: `1 / ${ratio}` }}>
              {/* หลังไพ่ — แตะเพื่อเปิดก่อนเวลา */}
              <div className="flip-face absolute inset-0">
                <CardBack tone={tone} className="card-face-shadow h-full w-full rounded-[16px]" />
                {!flipped && (
                  <button
                    type="button"
                    onClick={() => setFlipped(true)}
                    aria-label={c.revealAria(label)}
                    className="absolute inset-0 rounded-[16px] outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                  />
                )}
              </div>

              {/* หน้าไพ่ (รูปจริง) — ถ้ารูปโหลดไม่ได้ ใช้สัญลักษณ์แทน */}
              <div className="flip-face card-face-shadow absolute inset-0 overflow-hidden rounded-[16px] bg-[#fbf8f2] [transform:rotateY(180deg)]">
                {!artFailed ? (
                  <img
                    src={isPoker ? card.img : tarotArt(card)}
                    alt={name}
                    draggable="false"
                    onError={() => setArtFailed(true)}
                    className={`block h-full w-full object-cover ${reversed ? "rotate-180" : ""}`}
                  />
                ) : isPoker ? (
                  <PokerPip card={card} />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[3rem]">{card.emoji}</div>
                )}
                <span aria-hidden="true" className="holo holo-soft absolute inset-0" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* รายละเอียด — โผล่หลังพลิก */}
      <div aria-hidden={flipped ? undefined : "true"} className={`min-w-0 ${flipped ? "details-in" : "invisible"} ${single ? "" : "flex-1"}`}>
        <p className="flex items-center gap-2 text-overline uppercase text-ink-soft">
          <span aria-hidden="true" className="h-1.5 w-1.5 flex-none rounded-full" style={{ background: color.dot }} />
          {label}
        </p>
        <h3 className={`mt-1 font-display text-ink ${single ? "text-title" : "text-h2"}`}>{name}</h3>
        {!isPoker && (
          <span className={`mt-2 inline-flex items-center rounded-full px-2.5 py-0.5 text-caption font-semibold ${reversed ? "badge-rev" : "badge-up"}`}>
            {reversed ? c.reversed : c.upright}
          </span>
        )}
        {keywords.length > 0 && (
          <ul aria-label={c.keywords} className="mt-3 flex flex-wrap gap-1.5">
            {keywords.map((k) => (
              <li key={k} className="rounded-full border border-line bg-raised/70 px-2.5 py-1 text-caption text-ink-soft">
                {k}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 max-w-[62ch] text-body text-ink">{meaning}</p>
      </div>
    </article>
  );
}
