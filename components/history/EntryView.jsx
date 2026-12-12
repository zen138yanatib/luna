"use client";

/* แสดงผลดูดวงจากแถวในประวัติ — คำนวณคำทำนายใหม่จากข้อมูลตั้งต้นที่เก็บไว้ (รหัสไพ่ / วันเกิด / เบอร์)
   entryMeta() = ชื่อ/คำอธิบายสั้นในรายการ · <EntryBody> = ผลเต็ม (ใช้ PokerFace / รูปทาโรต์ตัวเดียวกับหน้าดูไพ่) */

import { useState } from "react";
import { ArrowDown, ArrowUp, TriangleAlert } from "lucide-react";
import PokerFace from "../cards/PokerFace";
import { CARD_RATIO } from "../ReadingCard";
import { birthResult, entryCards, formatDay, GRADE_COLOR, RATING_COLOR } from "../share/shareSpec";
import { CARDS_TEXT } from "@/lib/cardsText";
import { HISTORY_TEXT } from "@/lib/historyText";
import { tr } from "@/lib/i18n";
import { NUMBER_MEANING } from "@/lib/birthday";
import { analyzePhone, formatPhone, PHONE_TEXT, SCORE } from "@/lib/phone";
import { tarotArt } from "@/lib/tarotDeck";
import { TODAY_TEXT } from "@/lib/todayText";

// หมวดของแถว → สี/ไอคอนของหมวดในแอป (DeckIcon)
export const DECK_OF = { tarot: "tarot", poker: "poker", birthday: "birthday", phone: "phone", daily: "today" };

export function entryMeta(entry, lang) {
  const h = HISTORY_TEXT[lang];
  const type = h.types[entry.type] || entry.type;
  try {
    if (entry.type === "tarot" || entry.type === "poker" || entry.type === "daily") {
      const cards = entryCards(entry, lang);
      const title = cards.map((c) => tr(c.card.name, lang)).join(" · ");
      const sub = entry.type === "daily" ? `${type} · ${formatDay(entry.data.day, lang)}` : `${type} · ${h.cardsCount(cards.length)}`;
      return { title: title || type, sub };
    }
    if (entry.type === "birthday") {
      const b = birthResult(entry.data, lang);
      return { title: `${h.codeShort(b.c.code)} · ${b.pick.main.emoji} ${tr(b.pick.main.name, lang)}`, sub: `${type} · ${b.parts.map((p) => p.label).join(" · ")}` };
    }
    if (entry.type === "phone") {
      const r = analyzePhone(entry.data.n);
      return { title: formatPhone(r.digits), sub: `${type} · ${h.scoreShort(r.score)} · ${PHONE_TEXT[lang].grades[r.grade]}` };
    }
  } catch {
    /* ข้อมูลเสีย/รุ่นเก่า — แสดงแค่ชนิด */
  }
  return { title: type, sub: "" };
}

// หน้าไพ่ใบเล็ก (ไม่มีอนิเมชันพลิก — เปิดอยู่แล้ว)
function CardFace({ card, reversed, name, className = "" }) {
  const [failed, setFailed] = useState(false);
  const poker = card.type === "poker";
  return (
    <div
      className={`card-face-shadow relative overflow-hidden rounded-[14px] bg-[#fbf8f2] ${className}`}
      style={{ aspectRatio: `1 / ${CARD_RATIO[poker ? "poker" : "tarot"]}` }}
    >
      {poker ? (
        <PokerFace card={card} title={name} />
      ) : failed ? (
        <div className="flex h-full w-full items-center justify-center text-[2.4rem]" role="img" aria-label={name}>
          {card.emoji}
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={tarotArt(card)} alt={name} draggable="false" onError={() => setFailed(true)} className={`block h-full w-full object-cover ${reversed ? "rotate-180" : ""}`} />
      )}
    </div>
  );
}

function OrientBadge({ reversed, label }) {
  const Icon = reversed ? ArrowDown : ArrowUp;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-caption font-semibold ${reversed ? "badge-rev" : "badge-up"}`}>
      <Icon aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.2} />
      {label}
    </span>
  );
}

function CardsBody({ entry, lang }) {
  const c = CARDS_TEXT[lang];
  const dt = TODAY_TEXT[lang];
  const cards = entryCards(entry, lang);
  const daily = entry.type === "daily";
  return (
    <div>
      <ul className={`mx-auto grid gap-3 ${cards.length >= 3 ? "max-w-[420px] grid-cols-3" : "max-w-[170px] grid-cols-1"}`}>
        {cards.map(({ card, reversed, label }, i) => (
          <li key={i} className="flex flex-col items-center gap-1.5 text-center">
            <CardFace card={card} reversed={reversed} name={tr(card.name, lang)} className="w-full" />
            {label && cards.length > 1 && <span className="text-caption font-medium text-ink-soft">{label}</span>}
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-col gap-4">
        {cards.map(({ card, reversed, label }, i) => {
          const poker = card.type === "poker";
          const meaning = tr(poker ? card.up : reversed ? card.rev : card.up, lang);
          return (
            <section key={i} className="rounded-[18px] bg-raised/60 p-4 shadow-e1">
              {label && <p className="text-overline uppercase text-ink-soft">{label}</p>}
              <h4 className="mt-0.5 flex flex-wrap items-center gap-2 font-display text-h3 text-ink">
                {tr(card.name, lang)}
                {!poker && <OrientBadge reversed={reversed} label={reversed ? (daily ? dt.reversed : c.reversed) : daily ? dt.upright : c.upright} />}
              </h4>
              <p className="mt-1 text-caption text-ink-soft">{String(tr(card.kw, lang) || "").replace(/\s*•\s*/g, " · ")}</p>
              <p className="mt-2 text-body text-ink">{meaning}</p>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function BirthdayBody({ entry, lang }) {
  const { t, c, pick, shifted, parts, bornLine } = birthResult(entry.data, lang);
  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-[18px] bg-raised/60 p-4 text-center shadow-e1">
        <p className="text-overline uppercase text-ink-soft">{t.codeLabel}</p>
        <div className="mt-2 flex justify-center gap-2" role="img" aria-label={c.code}>
          {c.code.split("").map((d, i) => (
            <span key={i} className="flex h-[70px] w-[58px] items-center justify-center rounded-[16px] bg-raised font-display text-[2.6rem] font-semibold tabular-nums text-ink shadow-e1">
              {d}
            </span>
          ))}
        </div>
        <ul className="mx-auto mt-3 grid max-w-[380px] grid-cols-3 gap-2">
          {parts.map((p, i) => (
            <li key={i} className="text-caption text-ink-soft">
              <span className="block font-display text-h3 tabular-nums text-ink">{p.n}</span>
              {p.label}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm2 text-ink-soft">{bornLine}</p>
      </section>
      <section className="flex items-start gap-4 rounded-[18px] bg-raised/60 p-4 shadow-e1">
        <span aria-hidden="true" className="flex h-[60px] w-[60px] flex-none items-center justify-center rounded-[16px] bg-[linear-gradient(160deg,#fff4d6,#ffe1b3)] text-[2.2rem] leading-none dark:bg-[linear-gradient(160deg,#4a3410,#2c1f0a)]">
          {pick.main.emoji}
        </span>
        <div className="min-w-0">
          <p className="text-overline uppercase text-ink-soft">{t.animalTitle}</p>
          <h4 className="font-display text-h3 text-ink">{tr(pick.main.name, lang)}</h4>
          <p className="mt-1 text-body text-ink">{tr(pick.main.desc, lang)}</p>
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-gold/20 px-2.5 py-0.5 text-sm2 text-ink">
            {t.pairsLabel} <span aria-hidden="true">{pick.pair.emoji}</span> {tr(pick.pair.name, lang)}
          </p>
        </div>
      </section>
      <section className="rounded-[18px] bg-raised/60 p-4 shadow-e1">
        <p className="text-overline uppercase text-ink-soft">{t.shiftLabel}</p>
        <ol className="mt-2 flex flex-wrap gap-2">
          {shifted.codes.map((code) => (
            <li key={code} className="rounded-[12px] bg-raised px-3 py-1.5 font-display text-[1.4rem] font-semibold tabular-nums tracking-[.1em] text-ink shadow-e1">
              {code}
            </li>
          ))}
        </ol>
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {[...new Set(shifted.codes[0].split(""))].flatMap((d) =>
            tr(NUMBER_MEANING[d], lang)
              .slice(0, 3)
              .map((m) => (
                <li key={d + m} className="rounded-full bg-hover px-2.5 py-0.5 text-caption text-ink shadow-e1">
                  {d} · {m}
                </li>
              ))
          )}
        </ul>
      </section>
    </div>
  );
}

function PhoneBody({ entry, lang }) {
  const t = PHONE_TEXT[lang];
  const r = analyzePhone(entry.data.n);
  const gc = GRADE_COLOR[r.grade];
  const total = r.pairs.length || 1;
  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-[18px] bg-raised/60 p-4 text-center shadow-e1">
        <p className="font-display text-h2 tabular-nums tracking-[.04em] text-ink">{formatPhone(r.digits)}</p>
        <p className="mt-2 font-display text-[3rem] font-semibold leading-none tabular-nums text-ink">
          {r.score}
          <span className="ml-1 text-caption font-normal text-ink-soft">/ 100</span>
        </p>
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-display text-h3 text-ink" style={{ background: `color-mix(in srgb, ${gc} 20%, transparent)` }}>
          {t.grades[r.grade]}
        </p>
        <p className="mx-auto mt-2 max-w-[44ch] text-sm2 text-ink">{t.gradeNotes[r.grade]}</p>
        {r.debt && (
          <p className="mx-auto mt-2 inline-flex items-center gap-1.5 text-caption text-ink">
            <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5" style={{ color: RATING_COLOR.bad }} strokeWidth={2} />
            {t.debtWarn}
          </p>
        )}
        <div className="mx-auto mt-3 flex h-2.5 max-w-[360px] gap-[3px] overflow-hidden rounded-full bg-line" aria-hidden="true">
          {["good", "fair", "neutral", "bad"]
            .filter((k) => r.count[k])
            .map((k) => (
              <span key={k} className="h-full rounded-full" style={{ width: `${(r.count[k] / total) * 100}%`, background: RATING_COLOR[k] }} />
            ))}
        </div>
      </section>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {r.pairs.map((p, i) => (
          <li key={i} className="flex flex-col items-center gap-1 rounded-[14px] bg-raised/70 px-2 py-2.5 text-center shadow-e1" style={{ boxShadow: `inset 0 3px 0 ${RATING_COLOR[p.rating]}` }}>
            <span className="font-display text-[1.5rem] font-semibold leading-none tabular-nums tracking-[.08em] text-ink">{p.pair}</span>
            <span className="text-caption text-ink-soft">
              {t.ratings[p.rating]} · <span className="tabular-nums">{SCORE[p.rating]}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EntryBody({ entry, lang }) {
  try {
    if (entry.type === "birthday") return <BirthdayBody entry={entry} lang={lang} />;
    if (entry.type === "phone") return <PhoneBody entry={entry} lang={lang} />;
    return <CardsBody entry={entry} lang={lang} />;
  } catch {
    return null;
  }
}
