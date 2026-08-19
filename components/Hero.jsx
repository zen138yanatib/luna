"use client";

import { useApp } from "@/context/AppContext";
import { BIRTH_TEXT } from "@/lib/birthday";

export default function Hero() {
  const { lang, t, deck } = useApp();

  const title = deck === "birthday" ? BIRTH_TEXT[lang].title : deck === "poker" ? t.titlePoker : t.title;
  const subtitle =
    deck === "birthday"
      ? BIRTH_TEXT[lang].subtitle
      : deck === "poker"
        ? t.subtitlePoker
        : t.subtitle;

  return (
    <header className="relative z-[1] px-5 pb-[18px] pt-7">
      <p className="mb-2 font-display text-[.95rem] tracking-[2px] text-accent-deep">{t.kicker}</p>
      <h1
        className={`font-display text-[clamp(2.2rem,6vw,3.4rem)] text-ink ${
          lang === "th" ? "font-semibold tracking-normal" : "tracking-[1px]"
        }`}
      >
        {title}
      </h1>
      <p className="mt-3 text-[1.02rem] text-ink-soft">{subtitle}</p>
    </header>
  );
}
