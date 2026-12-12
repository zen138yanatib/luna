"use client";

/* หัวหน้าแบบกระชับของแต่ละหมวด (แทน Hero ตัวใหญ่เดิม) — หน้า "วันนี้" มีหัวของตัวเอง */

import { useApp } from "@/context/AppContext";
import { BIRTH_TEXT } from "@/lib/birthday";
import { PRAYER_TEXT } from "@/lib/prayers";
import { MARKET_TEXT } from "@/lib/marketText";
import { PHONE_TEXT } from "@/lib/phone";
import { CHAT_TEXT } from "@/lib/chat";
import { SHELL_TEXT } from "@/lib/shellText";
import { ASTRO_TEXT } from "@/lib/astroText";
import { PageHeader, Segmented } from "../ui/kit";

export default function DeckHeader() {
  const { lang, t, deck, setDeck } = useApp();
  const tx = SHELL_TEXT[lang];
  if (deck === "today") return null;

  const map = {
    chat: [CHAT_TEXT[lang].title, CHAT_TEXT[lang].subtitle],
    astro: [ASTRO_TEXT[lang].title, ASTRO_TEXT[lang].subtitle],
    market: [MARKET_TEXT[lang].title, MARKET_TEXT[lang].subtitle],
    phone: [PHONE_TEXT[lang].title, PHONE_TEXT[lang].subtitle],
    birthday: [BIRTH_TEXT[lang].title, BIRTH_TEXT[lang].subtitle],
    prayer: [PRAYER_TEXT[lang].title, PRAYER_TEXT[lang].subtitle],
    poker: [t.titlePoker, t.subtitlePoker],
    tarot: [tx.tarotTitle, tx.tarotSub],
  };
  const [title, subtitle] = map[deck] || map.chat;
  const isCards = deck === "tarot" || deck === "poker";

  return (
    <PageHeader
      deck={deck}
      title={title}
      subtitle={subtitle}
      actions={
        isCards ? (
          <Segmented
            label={tx.cardKindAria}
            value={deck}
            onChange={setDeck}
            options={[
              { id: "tarot", label: tx.tarot },
              { id: "poker", label: tx.poker },
            ]}
          />
        ) : null
      }
    />
  );
}
