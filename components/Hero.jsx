"use client";

import { useApp } from "@/context/AppContext";
import { BIRTH_TEXT } from "@/lib/birthday";
import { PRAYER_TEXT } from "@/lib/prayers";
import { MARKET_TEXT } from "@/lib/marketText";
import { PHONE_TEXT } from "@/lib/phone";
import { CHAT_TEXT } from "@/lib/chat";
import { DECK_COLORS } from "./DeckBar";
import { isLatin } from "@/lib/i18n";

export default function Hero() {
  const { lang, t, deck } = useApp();

  const title =
    deck === "chat"
      ? CHAT_TEXT[lang].title
      : deck === "market"
      ? MARKET_TEXT[lang].title
      : deck === "phone"
      ? PHONE_TEXT[lang].title
      : deck === "birthday"
      ? BIRTH_TEXT[lang].title
      : deck === "prayer"
        ? PRAYER_TEXT[lang].title
        : deck === "poker"
          ? t.titlePoker
          : t.title;
  const subtitle =
    deck === "chat"
      ? CHAT_TEXT[lang].subtitle
      : deck === "market"
      ? MARKET_TEXT[lang].subtitle
      : deck === "phone"
      ? PHONE_TEXT[lang].subtitle
      : deck === "birthday"
      ? BIRTH_TEXT[lang].subtitle
      : deck === "prayer"
        ? PRAYER_TEXT[lang].subtitle
        : deck === "poker"
          ? t.subtitlePoker
          : t.subtitle;

  const c = DECK_COLORS[deck] || DECK_COLORS.chat;
  // ตัดสัญลักษณ์ตกแต่งเก่า (˚ ✦ ˚) ออก แล้วแสดงเป็นป้ายกระจกพร้อมจุดเรืองแสง
  const kicker = t.kicker.replace(/[˚✦·]/g, "").replace(/\s+/g, " ").trim();

  return (
    <header className="relative z-[1] px-5 pb-6 pt-8 sm:pt-12">
      <p data-reveal="0" className={`mb-5 inline-flex items-center gap-2 rounded-full bg-card-bg px-4 py-1.5 font-medium text-ink-soft shadow-chip ${
          !isLatin(lang) ? "text-[.86rem]" : "text-[.78rem] uppercase tracking-[.14em]"
        }`}>
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 animate-pulse-soft rounded-full"
          style={{ background: c.dot, boxShadow: `0 0 10px 2px ${c.glow}` }}
        />
        {kicker}
      </p>
      <h1
        key={deck}
        data-reveal="90"
        className={`mx-auto max-w-[16ch] font-display font-semibold text-ink ${
          !isLatin(lang)
            ? "text-[clamp(2.3rem,6.4vw,4.4rem)] leading-[1.25] tracking-normal"
            : "text-[clamp(2.6rem,7.6vw,5.4rem)] leading-[1.02] tracking-[-0.04em]"
        }`}
      >
        <span
          className="animate-shimmer bg-clip-text text-transparent [-webkit-background-clip:text]"
          style={{
            backgroundImage: `linear-gradient(100deg, var(--ink) 0%, var(--ink) 28%, ${c.dot} 46%, #a78bfa 58%, var(--ink) 78%, var(--ink) 100%)`,
            backgroundSize: "200% 100%",
          }}
        >
          {title}
        </span>
      </h1>
      <p data-reveal="180" className="mx-auto mt-4 max-w-[52ch] text-[1.02rem] leading-relaxed text-ink-soft">{subtitle}</p>
    </header>
  );
}
