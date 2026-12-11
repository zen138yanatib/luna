"use client";

/* พลังของวันนี้: สี/เลขประจำวัน (ตำรา lib/dayMatch.js) + คนเกิดวันไหนเข้ากันดีกับวันนี้ (ตาราง MATCH) */

import { ArrowRight, Star } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { TODAY_TEXT } from "@/lib/todayText";
import { DAYS, MATCH_TEXT } from "@/lib/dayMatch";
import { tr } from "@/lib/i18n";
import { Button, Card, SectionTitle } from "../ui/kit";
import { harmonyDays } from "./todayLogic";

export default function DayEnergyCard({ day }) {
  const { lang, setDeck } = useApp();
  const tx = TODAY_TEXT[lang];
  const info = DAYS[day];
  const harmony = harmonyDays(day);

  return (
    <Card as="section" aria-labelledby="today-energy-title" className="relative overflow-hidden" data-today-energy>
      {/* แสงสีประจำวันมุมขวาบน */}
      <span aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full opacity-25" style={{ background: `radial-gradient(closest-side, ${info.color}, transparent)` }} />

      <SectionTitle overline={tx.energyOverline} title={<span id="today-energy-title">{tx.dayTitle(tr(info, lang))}</span>} className="relative" />

      <div className="relative flex items-center gap-4">
        <span aria-hidden="true" className="relative h-14 w-14 flex-none rounded-full shadow-e1" style={{ background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,.55), transparent 42%), ${info.color}`, boxShadow: `0 10px 26px -8px ${info.color}` }} />
        <dl className="grid flex-1 grid-cols-2 gap-3">
          <div>
            <dt className="text-caption text-ink-soft">{tx.colorLabel}</dt>
            <dd className="text-h3 text-ink" data-today-color>
              {tx.colorNames[day]}
            </dd>
          </div>
          <div>
            <dt className="text-caption text-ink-soft">{tx.dayNumberLabel}</dt>
            <dd className="font-display text-title tabular-nums leading-none text-ink">{day}</dd>
          </div>
        </dl>
      </div>

      <div className="relative mt-5 border-t border-line pt-4">
        <p className="text-sm2 text-ink-soft">{tx.harmonyLabel}</p>
        {harmony.length ? (
          <ul className="mt-2.5 flex flex-wrap gap-2" data-today-harmony>
            {harmony.map(({ day: d, best }) => (
              <li key={d} className="inline-flex min-h-[34px] items-center gap-2 rounded-full bg-raised/80 px-3 py-1.5 text-sm2 font-medium text-ink shadow-e1">
                <span aria-hidden="true" className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: DAYS[d].color }} />
                {tr(DAYS[d], lang)}
                {best && (
                  <>
                    <Star aria-hidden="true" className="h-3.5 w-3.5 fill-[#f5b13d] text-[#c27c0e]" strokeWidth={2} />
                    <span className="sr-only">({MATCH_TEXT[lang].levels.best})</span>
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm2 text-ink">{tx.harmonyNone}</p>
        )}
      </div>

      <Button variant="ghost" size="sm" iconRight={ArrowRight} onClick={() => setDeck("birthday")} className="relative -ml-3 mt-3">
        {tx.energyMore}
      </Button>
    </Card>
  );
}
