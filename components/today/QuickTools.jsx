"use client";

/* ทางลัดไปทุกศาสตร์ (ไอคอน + ชื่อเมนู + คำอธิบายบรรทัดเดียว) */

import { ChevronRight } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { SHELL_TEXT } from "@/lib/shellText";
import { TODAY_TEXT } from "@/lib/todayText";
import { DeckIcon, SectionTitle } from "../ui/kit";

// [รายการเมนู, deck ที่เปิด]
const TOOLS = [
  ["cards", "tarot"],
  ["chat", "chat"],
  ["astro", "astro"],
  ["birthday", "birthday"],
  ["phone", "phone"],
  ["prayer", "prayer"],
  ["market", "market"],
];

export default function QuickTools() {
  const { lang, setDeck } = useApp();
  const tx = TODAY_TEXT[lang];
  const nav = SHELL_TEXT[lang].nav;

  return (
    <section aria-labelledby="today-tools-title" data-today-tools>
      <SectionTitle title={<span id="today-tools-title">{tx.toolsTitle}</span>} className="mt-2" />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {TOOLS.map(([id, deck]) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => setDeck(deck)}
              data-tool={id}
              className="group flex h-full w-full items-start gap-3 rounded-[20px] bg-card-bg p-3.5 text-left shadow-e1 backdrop-blur-xl transition-[transform,box-shadow,background-color] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-e2 active:scale-[.98] sm:p-4"
            >
              <DeckIcon deck={deck} size={40} iconSize={20} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 text-h3 text-ink">
                  <span className="truncate">{nav[id]}</span>
                  <ChevronRight aria-hidden="true" className="h-4 w-4 flex-none text-ink-soft opacity-0 transition-opacity duration-200 group-hover:opacity-100 max-sm:hidden" strokeWidth={2} />
                </span>
                <span className="mt-0.5 block text-caption text-ink-soft">{tx.toolDesc[id]}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
