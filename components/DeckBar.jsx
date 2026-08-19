"use client";

import { useApp } from "@/context/AppContext";
import { BIRTH_TEXT } from "@/lib/birthday";

export default function DeckBar() {
  const { lang, t, deck, setDeck } = useApp();

  const decks = [
    { id: "tarot", label: t.deckTarot },
    { id: "poker", label: t.deckPoker },
    { id: "birthday", label: BIRTH_TEXT[lang].deckBtn },
  ];

  return (
    <div className="relative z-[1] flex justify-center px-5 pt-[26px]">
      <div role="group" aria-label="Choose a deck" className="inline-flex gap-1.5 rounded-full bg-card-bg p-1.5 shadow-deck">
        {decks.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => setDeck(d.id)}
            className={`whitespace-nowrap rounded-full px-5 py-[9px] text-base transition-all duration-[250ms] ${
              deck === d.id ? "bg-accent-deep text-white shadow-accent" : "text-ink-soft"
            }`}
          >
            {d.label}
          </button>
        ))}
      </div>
    </div>
  );
}
