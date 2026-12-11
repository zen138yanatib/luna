"use client";

/* บทสวดประจำวัน — เลือกตามวันที่ (ทุกคนได้บทเดียวกันในวันเดียวกัน) แสดงชื่อ + ท่อนแรกสั้น ๆ */

import { ArrowRight, BookOpenText } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { TODAY_TEXT } from "@/lib/todayText";
import { tr } from "@/lib/i18n";
import { colorOf } from "../shell/navItems";
import { Button, Card, SectionTitle } from "../ui/kit";
import { dailyPrayer } from "./todayLogic";

export default function PrayerOfDay({ dayKey }) {
  const { lang, setDeck } = useApp();
  const tx = TODAY_TEXT[lang];
  const p = dailyPrayer(dayKey);
  const verse = p.verses?.[0]?.text || "";
  const c = colorOf("prayer");

  return (
    <Card as="section" aria-labelledby="today-prayer-title" className="relative overflow-hidden" data-today-prayer>
      <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[radial-gradient(closest-side,rgba(245,177,61,.22),transparent)]" />
      <SectionTitle overline={tx.prayerOverline} title={<span id="today-prayer-title">{tr(p.name, lang)}</span>} className="relative" />

      <p className="relative inline-flex items-center gap-1.5 rounded-full bg-raised/80 px-3 py-1 text-caption font-medium text-ink-soft shadow-e1">
        <BookOpenText aria-hidden="true" className="h-3.5 w-3.5 flex-none" style={{ color: c.tint }} strokeWidth={2} />
        {tr(p.cat.name, lang)}
      </p>

      {verse && (
        <blockquote className="relative mt-3.5 border-l-2 pl-3.5" style={{ borderColor: c.dot }}>
          <p lang="th" data-verse className="line-clamp-3 text-body text-ink">
            {verse}
          </p>
        </blockquote>
      )}

      <Button variant="secondary" size="sm" iconRight={ArrowRight} onClick={() => setDeck("prayer")} className="relative mt-4" data-today-prayer-open>
        {tx.prayerOpen}
      </Button>
    </Card>
  );
}
