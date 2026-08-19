"use client";

/* ไพ่หนึ่งใบบนกระดาน — หลังไพ่พลิกไปหน้าไพ่ด้วย transform 3 มิติ
   เปิดเองอัตโนมัติหลัง revealDelay และแตะเพื่อเปิดได้ด้วย */

import { useEffect, useState } from "react";
import { useApp } from "@/context/AppContext";
import { tarotArt } from "@/lib/tarotDeck";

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
  const meaning = isPoker ? card.up[lang] : (reversed ? card.rev : card.up)[lang];

  return (
    <>
      <span className="mb-2 rounded-full bg-pos-label px-3.5 py-[3px] font-display text-[.82rem] text-accent-deep">
        {label}
      </span>

      {/* รูปไพ่จริง — ถ้าโหลดไม่ได้ ย้อนกลับไปโชว์สัญลักษณ์/อีโมจิแทน */}
      {!artFailed ? (
        <img
          src={isPoker ? card.img : tarotArt(card)}
          alt={card.name.en}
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
        {card.name[lang]}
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
      <p className="mt-2.5 text-[.78rem] italic text-ink-soft">{card.kw[lang]}</p>
    </>
  );
}

export default function ReadingCard({ item, label, revealDelay = 0 }) {
  const { t } = useApp();
  const [flipped, setFlipped] = useState(false);
  const isPoker = item.card.type === "poker";

  useEffect(() => {
    const id = setTimeout(() => setFlipped(true), revealDelay);
    return () => clearTimeout(id);
  }, [revealDelay]);

  const face =
    "flip-face absolute inset-0 flex flex-col items-center justify-center rounded-card px-[18px] py-[15px] shadow-card";

  return (
    <div
      onClick={() => setFlipped(true)}
      className="flip-scene w-[230px] animate-deal-in max-[520px]:w-[88%] max-[520px]:max-w-[300px]"
    >
      <div
        className={`flip-inner relative h-[524px] w-full transition-transform duration-700 ease-flip ${
          flipped ? "[transform:rotateY(180deg)]" : ""
        }`}
      >
        {/* หลังไพ่ */}
        <div className={`${face} cursor-pointer border-2 border-dashed border-gold bg-deck-back`}>
          <div className="animate-pulse-soft text-[3rem] text-gold">{isPoker ? "🂠" : "✦"}</div>
          <small className="mt-3.5 font-display text-ink-soft">{t.tapReveal}</small>
        </div>

        {/* หน้าไพ่ (คำทำนาย) */}
        <div
          className={`${face} overflow-hidden border border-front-border bg-front-bg [transform:rotateY(180deg)]`}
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
        </div>
      </div>
    </div>
  );
}
