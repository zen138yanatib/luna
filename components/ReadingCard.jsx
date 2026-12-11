"use client";

/* ไพ่หนึ่งใบบนกระดาน — หลังไพ่พลิกไปหน้าไพ่ด้วย transform 3 มิติ
   เปิดเองอัตโนมัติหลัง revealDelay และแตะเพื่อเปิดได้ด้วย
   ลูกเล่น: ประกายดาวระเบิดตอนพลิก + เปิดแล้วไพ่เอียงตามเมาส์ พร้อมแสงโฮโลแกรม */

import { useEffect, useRef, useState } from "react";
import SparkBurst from "./fx/SparkBurst";
import { canHoverFx } from "./fx/motion";
import { useApp } from "@/context/AppContext";
import { tarotArt } from "@/lib/tarotDeck";
import { tr } from "@/lib/i18n";

function PokerPip({ card }) {
  const tone =
    card.color === "red"
      ? "text-poker-red"
      : card.color === "joker"
        ? "text-gold"
        : "text-pip-black";
  return (
    <div className={`mb-1 mt-1.5 flex items-baseline justify-center gap-1 font-display leading-none ${tone}`}>
      <span className={card.color === "joker" ? "text-[2rem]" : "text-[2.6rem] font-semibold"}>
        {card.rank}
      </span>
      <span className={card.color === "joker" ? "text-[2.6rem]" : "text-[2rem]"}>
        {card.symbol}
      </span>
    </div>
  );
}

function CardFront({ item, label }) {
  const { lang, t } = useApp();
  const { card, reversed } = item;
  const [artFailed, setArtFailed] = useState(false);

  const isPoker = card.type === "poker";
  const meaning = isPoker ? tr(card.up, lang) : tr(reversed ? card.rev : card.up, lang);

  return (
    <>
      <span className="mb-2 rounded-full bg-pos-label px-3.5 py-[3px] font-display text-[.82rem] text-accent-deep">
        {label}
      </span>

      {/* รูปไพ่จริง — ถ้าโหลดไม่ได้ ย้อนกลับไปโชว์สัญลักษณ์/อีโมจิแทน */}
      {!artFailed ? (
        <img
          src={isPoker ? card.img : tarotArt(card)}
          alt={tr(card.name, lang)}
          loading="lazy"
          onError={() => setArtFailed(true)}
          className={`relative z-[1] mb-2.5 mt-0.5 block h-auto w-[150px] rounded-[10px] shadow-art ${
            reversed ? "rotate-180" : ""
          }`}
        />
      ) : isPoker ? (
        <PokerPip card={card} />
      ) : (
        <div className="my-1 text-[2.8rem]">{card.emoji}</div>
      )}

      <div className="mb-2 font-display text-[1.5rem] tracking-[.5px] text-ink">
        {tr(card.name, lang)}
      </div>

      {!isPoker && (
        <span
          className={`mb-2.5 rounded-full px-3 py-0.5 text-[.8rem] font-semibold ${
            reversed ? "bg-rev-bg text-rev" : "bg-ok-bg text-ok"
          }`}
        >
          {reversed ? t.reversed : t.upright}
        </span>
      )}

      <p className="text-[1.05rem] leading-[1.55] text-ink">{meaning}</p>
      <p className="mt-2.5 text-[.78rem] italic text-ink-soft">{tr(card.kw, lang)}</p>
    </>
  );
}

// มุมเอียงสูงสุด (องศา)
const TILT_X = 14;
const TILT_Y = 18;

export default function ReadingCard({ item, label, revealDelay = 0 }) {
  const { t } = useApp();
  const [flipped, setFlipped] = useState(false);
  const [burst, setBurst] = useState(0);
  const tiltRef = useRef(null);
  const raf = useRef(0);
  const isPoker = item.card.type === "poker";

  useEffect(() => {
    const id = setTimeout(() => setFlipped(true), revealDelay);
    return () => clearTimeout(id);
  }, [revealDelay]);

  // ระเบิดประกายตอนไพ่หมุนไปได้ครึ่งทาง (ตรงที่หน้าไพ่เริ่มโผล่)
  useEffect(() => {
    if (!flipped) return;
    const id = setTimeout(() => setBurst((n) => n + 1), 300);
    return () => clearTimeout(id);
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
      el.style.setProperty("--ts", "1.04");
      el.style.setProperty("--mx", `${px * 100}%`);
      el.style.setProperty("--my", `${py * 100}%`);
      el.style.setProperty("--holo-o", "1");
      el.style.setProperty("--shx", `${(0.5 - px) * 30}px`);
      el.style.setProperty("--shy", `${18 + (0.5 - py) * 20}px`);
    });
  }

  function onLeave() {
    cancelAnimationFrame(raf.current);
    const el = tiltRef.current;
    if (!el) return;
    el.style.transition = "transform .8s cubic-bezier(.2,1.4,.4,1)";
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--ts", "1");
    el.style.setProperty("--holo-o", "0");
    el.style.setProperty("--shx", "0px");
    el.style.setProperty("--shy", "18px");
  }

  const face =
    "flip-face absolute inset-0 flex flex-col items-center justify-center rounded-card px-[18px] py-[15px]";

  return (
    <div
      onClick={() => setFlipped(true)}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      className="flip-scene relative w-[230px] animate-deal-in max-[520px]:w-[88%] max-[520px]:max-w-[300px]"
    >
      {/* ชั้นเอียงตามเมาส์ — แยกจากชั้นพลิก เพื่อไม่ให้ transform สองอย่างชนกัน */}
      <div
        ref={tiltRef}
        className="relative [transform-style:preserve-3d]"
        style={{
          transform: "rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg)) scale(var(--ts,1))",
        }}
      >
        <div
          className={`flip-inner relative h-[524px] w-full transition-transform duration-700 ease-flip ${
            flipped ? "[transform:rotateY(180deg)]" : ""
          }`}
        >
          {/* หลังไพ่ */}
          <div aria-hidden={flipped ? "true" : undefined} className={`${face} cursor-pointer select-none overflow-hidden border border-white/40 bg-deck-back shadow-card`}>
            <span
              aria-hidden="true"
              className="absolute inset-3 rounded-[18px] border border-dashed border-accent-deep/40"
            />
            <span
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full bg-card-glow"
            />
            <div className="relative animate-pulse-soft bg-accent-grad bg-clip-text text-[3.2rem] text-transparent [-webkit-background-clip:text]">
              {isPoker ? "🂠" : "✦"}
            </div>
            <small className="relative mt-3.5 font-display font-medium text-ink-soft">{t.tapReveal}</small>
          </div>

          {/* หน้าไพ่ (คำทำนาย) — เงาขยับสวนทางกับมุมเอียง ให้ดูลอยจริง */}
          <div
            aria-hidden={flipped ? undefined : "true"}
            className={`${face} overflow-hidden border border-front-border bg-front-bg [transform:rotateY(180deg)]`}
            style={{
              boxShadow:
                "var(--shx,0px) var(--shy,18px) 44px var(--shadow), inset 0 0 0 1px var(--glass-edge)",
              transition: "box-shadow .3s ease",
            }}
          >
            <span
              aria-hidden="true"
              className="absolute -right-10 -top-10 h-[90px] w-[90px] rounded-full bg-card-glow"
            />
            {isPoker && (
              <span
                aria-hidden="true"
                className="absolute -bottom-10 -left-10 h-[90px] w-[90px] rounded-full bg-poker-glow"
              />
            )}
            <CardFront item={item} label={label} />
            <span aria-hidden="true" className="holo absolute inset-0 z-[2] rounded-card" />
            <span aria-hidden="true" className="holo-glint absolute inset-0 z-[2] rounded-card" />
          </div>
        </div>
      </div>

      <SparkBurst trigger={burst} />
    </div>
  );
}
