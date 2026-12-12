"use client";

/* ดวงตามราศี: เลือกราศี (หรือหาจากวันเกิด) → ดวงรายวัน/สัปดาห์/เดือน จากตำแหน่งดาวจริงของช่วงนั้น
   คำบรรยายประกอบจากตารางความหมาย (lib/astroData.js + lib/astroText.js) — ไม่มีการสุ่มข้อความ */

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clover, Moon, Orbit, Sparkles, Undo2 } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ASTRO_TEXT } from "@/lib/astroText";
import { HOUSES, LUCKY_COLOR, MOON_HOUSE, PLANET_INFO, RETRO_INFO, SIGNS } from "@/lib/astroData";
import { STORE } from "@/lib/config";
import { localeOf, tr } from "@/lib/i18n";
import { AREA_IDS, daily, monthly, sunSignAt, weekly } from "@/lib/astro/horoscope";
import { zonedToUtc } from "@/lib/astro/ephemeris";
import BirthCalendar from "../BirthCalendar";
import AiSection from "../AiSection";
import { Button, Card, IconButton, Segmented } from "../ui/kit";
import { CardTitle, PlanetGlyph, SignGlyph, Stars, cx, localTz, planetName, signName, useStored } from "./shared";

const PERSONAL = new Set(["mercury", "venus", "mars", "jupiter", "saturn"]);

function todayParts(tz) {
  const p = {};
  for (const x of new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(new Date())) p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day };
}
function shift(day, period, n) {
  if (period === "month") {
    const x = new Date(Date.UTC(day.y, day.m - 1 + n, 1));
    return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: 1 };
  }
  const x = new Date(Date.UTC(day.y, day.m - 1, day.d + (period === "week" ? 7 * n : n)));
  return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() };
}

// ปุ่มเลือกราศี 12 ช่อง (กลุ่มปุ่ม aria-pressed)
function SignPicker({ value, onChange, lang, label }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
      {SIGNS.map((s, i) => {
        const on = i === value;
        return (
          <button
            key={i}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(i)}
            data-sign={i}
            className={cx(
              "flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-[16px] px-1 py-2 text-caption font-medium outline-none transition-[background-color,color,box-shadow,transform] duration-200 active:scale-[.97]",
              on ? "astro-sign-on shadow-e2" : "bg-raised/70 text-ink-soft shadow-e1 hover:bg-hover hover:text-ink"
            )}
          >
            <SignGlyph sign={i} className="text-[1.35rem]" />
            <span className="max-w-full truncate">{tr(s.name, lang)}</span>
          </button>
        );
      })}
    </div>
  );
}

export default function Horoscope() {
  const { lang } = useApp();
  const t = ASTRO_TEXT[lang];
  const tz = useMemo(localTz, []);
  const [sign, setSign] = useStored(STORE.astroSign, null);
  const [period, setPeriod] = useState("day");
  const [offset, setOffset] = useState(0); // 0 = ช่วงปัจจุบัน · -1 = ก่อนหน้า · +1 = ถัดไป
  const [showBirth, setShowBirth] = useState(false);
  const [birth, setBirth] = useState(null);
  const [reading, setReading] = useState(null);
  const now = useMemo(() => todayParts(tz), [tz]);
  const day = useMemo(() => shift(now, period, offset), [now, period, offset]);

  // คำนวณหลังเรนเดอร์ (รายเดือนใช้เวลา ~0.1 วินาที — ไม่ให้ค้างตอนกดปุ่ม)
  useEffect(() => {
    if (sign == null) return;
    let off = false;
    const id = setTimeout(() => {
      const fn = period === "week" ? weekly : period === "month" ? monthly : daily;
      const r = fn(sign, day, tz);
      if (!off) setReading(r);
    }, 0);
    return () => {
      off = true;
      clearTimeout(id);
    };
  }, [sign, period, day, tz]);

  function pickBirth(d) {
    setBirth(d);
    const s = sunSignAt(zonedToUtc({ y: d.year, m: d.month, d: d.day, hh: 12, mm: 0 }, "Asia/Bangkok"));
    setSign(s);
  }

  const fmt = useMemo(() => {
    const loc = localeOf(lang);
    return {
      day: (d) => new Date(Date.UTC(d.y, d.m - 1, d.d)).toLocaleDateString(loc, { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }),
      short: (d) => new Date(Date.UTC(d.y, d.m - 1, d.d)).toLocaleDateString(loc, { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }),
      month: (d) => new Date(Date.UTC(d.y, d.m - 1, 1)).toLocaleDateString(loc, { timeZone: "UTC", month: "long", year: "numeric" }),
      at: (date) => date.toLocaleString(loc, { timeZone: tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
      time: (date) => date.toLocaleTimeString(loc, { timeZone: tz, hour: "2-digit", minute: "2-digit" }),
    };
  }, [lang, tz]);

  const r = reading && reading.userSign === sign && reading.period === period ? reading : null;

  const rangeLabel = !r
    ? ""
    : period === "day"
      ? fmt.day(r.day)
      : period === "month"
        ? fmt.month(r.first)
        : `${fmt.short(r.days[0].day)} – ${fmt.short(r.days[6].day)}`;

  const prompt = useMemo(() => (r ? buildPrompt(r, lang) : ""), [r, lang]);

  return (
    <div className="flex flex-col gap-5">
      <Card pad="p-4 sm:p-6" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle icon={Orbit}>{t.yourSign}</CardTitle>
          <Button variant="ghost" size="sm" icon={CalendarDays} onClick={() => setShowBirth((v) => !v)} aria-expanded={showBirth}>
            {t.fromBirthday}
          </Button>
        </div>
        {showBirth && (
          <div className="flex flex-col gap-1.5">
            <span id="astro-hbirth-label" className="pl-1 text-sm2 font-medium text-ink-soft">
              {t.birthdayLabel}
            </span>
            <BirthCalendar selected={birth} onSelect={pickBirth} labelledBy="astro-hbirth-label" />
          </div>
        )}
        <SignPicker value={sign} onChange={setSign} lang={lang} label={t.signPickerAria} />
      </Card>

      {sign != null && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Segmented
              label={t.periodAria}
              value={period}
              onChange={(p) => {
                setPeriod(p);
                setOffset(0);
              }}
              options={[
                { id: "day", label: t.period.day },
                { id: "week", label: t.period.week },
                { id: "month", label: t.period.month },
              ]}
            />
            <div className="flex items-center gap-1">
              {offset !== 0 && <IconButton icon={Undo2} label={t.backToNow} onClick={() => setOffset(0)} />}
              <IconButton icon={ChevronLeft} label={t.prev} variant="secondary" onClick={() => setOffset((n) => n - 1)} />
              <IconButton icon={ChevronRight} label={t.next} variant="secondary" onClick={() => setOffset((n) => n + 1)} />
            </div>
          </div>

          <p className="-mt-2 pl-1 text-sm2 font-medium text-ink-soft" aria-live="polite" data-astro-range>
            {rangeLabel}
          </p>

          {!r ? (
            <div aria-hidden="true" className="grid gap-4 md:grid-cols-2">
              <div className="skel h-[220px] rounded-[24px]" />
              <div className="skel h-[220px] rounded-[24px]" />
            </div>
          ) : (
            <Result r={r} lang={lang} t={t} fmt={fmt} prompt={prompt} />
          )}
        </>
      )}
    </div>
  );
}

function Result({ r, lang, t, fmt, prompt }) {
  const s = r.userSign;
  const info = SIGNS[s];
  const lucky = LUCKY_COLOR[r.lucky.planet];
  const retro = r.retro.filter((id) => PERSONAL.has(id) || r.period !== "day");
  const events = r.events.slice(0, r.period === "month" ? 14 : 8);

  return (
    <div className="grid gap-4 md:grid-cols-2" data-astro-horoscope>
      {/* ราศี + อารมณ์ของวัน / ธีมหลัก */}
      <Card className="astro-panel relative overflow-hidden md:col-span-2">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="astro-medallion flex-none" aria-hidden="true">
            <SignGlyph sign={s} className="text-[2.6rem]" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-h2 text-ink">{tr(info.name, lang)}</h2>
            <p className="text-caption text-ink-soft">{tr(info.dates, lang)}</p>
            <p className="mt-1 text-sm2 font-medium text-[var(--deck-ink)]">{tr(info.keywords, lang)}</p>
          </div>
        </div>
        <div className="mt-5 border-t border-line pt-4">
          {r.period === "day" ? (
            <>
              <CardTitle icon={Moon}>{t.moonTitle}</CardTitle>
              <p className="mt-1 text-caption text-ink-soft">
                {t.moonIn(signName(r.moon.sign, lang))}
                {r.events
                  .filter((e) => e.planet === "moon" && e.type === "ingress")
                  .map((e) => (
                    <span key={+e.at}> · {t.moonChange(signName(e.sign, lang), fmt.time(e.at))}</span>
                  ))}
              </p>
              <p className="mt-2 max-w-[70ch] text-body leading-relaxed text-ink">{tr(MOON_HOUSE[r.moon.house - 1], lang)}</p>
            </>
          ) : (
            <>
              <CardTitle icon={Sparkles}>{t.themeTitle}</CardTitle>
              <p className="mt-2 max-w-[70ch] text-body leading-relaxed text-ink">{t.sunTheme(signName(r.sun.sign, lang), tr(HOUSES[r.sun.house - 1], lang))}</p>
            </>
          )}
        </div>
      </Card>

      {/* ดาวบอกอะไร */}
      <Card className="md:row-span-2">
        <CardTitle icon={Orbit}>{t.highlightsTitle}</CardTitle>
        <ul className="mt-3 flex flex-col gap-3.5">
          {r.highlights.map((p) => (
            <li key={p.id} className="flex gap-3">
              <span className="astro-chip flex h-10 w-10 flex-none items-center justify-center rounded-full text-[1.2rem]">
                <PlanetGlyph id={p.id} />
              </span>
              <div className="min-w-0">
                <p className="text-sm2 font-semibold text-ink">
                  {t.inSign(planetName(p.id, lang), signName(p.sign, lang))}
                  {p.retro && <span className="ml-1.5 text-caption font-medium text-ink-soft">({t.retroMark})</span>}
                </p>
                <p className="mt-0.5 text-sm2 leading-relaxed text-ink-soft">{t.rel[p.relation](planetName(p.id, lang), tr(PLANET_INFO[p.id].topic, lang))}</p>
              </div>
            </li>
          ))}
        </ul>
        <h4 className="mt-5 text-sm2 font-semibold text-ink">{t.retroTitle}</h4>
        {retro.length ? (
          <ul className="mt-1.5 flex flex-col gap-2">
            {retro.map((id) => (
              <li key={id} className="text-sm2 leading-relaxed text-ink-soft">
                <PlanetGlyph id={id} className="mr-1.5 text-[var(--deck-ink)]" />
                {tr(RETRO_INFO[id], lang)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-sm2 text-ink-soft">{t.retroNone}</p>
        )}
      </Card>

      {/* ดาวประจำด้าน + สิ่งนำโชค */}
      <Card>
        <CardTitle icon={Sparkles}>{t.scoresTitle}</CardTitle>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
          {AREA_IDS.map((a) => (
            <div key={a} className="flex flex-col gap-1" data-area={a}>
              <dt className="text-caption font-medium text-ink-soft">{t.areas[a]}</dt>
              <dd>
                <Stars n={r.scores[a]} label={`${t.areas[a]}: ${t.starsText(r.scores[a])}`} />
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-5 border-t border-line pt-4">
          <CardTitle icon={Clover}>{t.luckyTitle}</CardTitle>
          <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-3 text-sm2">
            <div>
              <dt className="text-caption text-ink-soft">{t.luckyNumber}</dt>
              <dd className="font-display text-h2 tabular-nums text-ink">{r.lucky.number}</dd>
            </div>
            <div>
              <dt className="text-caption text-ink-soft">{t.luckyColor}</dt>
              <dd className="mt-1 flex items-center gap-2 font-medium text-ink">
                <span aria-hidden="true" className="h-5 w-5 rounded-full shadow-e1 ring-1 ring-line" style={{ background: lucky.hex }} />
                {tr(lucky.name, lang)}
              </dd>
            </div>
            {r.best && (
              <div>
                <dt className="text-caption text-ink-soft">{t.bestDay}</dt>
                <dd className="mt-1 font-medium text-ink">{fmt.short(r.best)}</dd>
              </div>
            )}
            {r.worst && (
              <div>
                <dt className="text-caption text-ink-soft">{t.worstDay}</dt>
                <dd className="mt-1 font-medium text-ink">{fmt.short(r.worst)}</dd>
              </div>
            )}
          </dl>
        </div>
      </Card>

      {/* เหตุการณ์บนฟ้า */}
      <Card>
        <CardTitle icon={CalendarDays}>{t.eventsTitle}</CardTitle>
        {events.length ? (
          <ol className="mt-3 flex flex-col gap-2.5">
            {events.map((e, i) => {
              const label = e.planet ? t.ev[e.type](planetName(e.planet, lang), signName(e.sign, lang)) : t.ev[e.type](signName(e.sign, lang));
              const house = ((e.sign - r.userSign + 12) % 12) + 1;
              const tip = e.type === "newMoon" ? t.newMoonTip(tr(HOUSES[house - 1], lang)) : e.type === "fullMoon" ? t.fullMoonTip(tr(HOUSES[house - 1], lang)) : null;
              return (
                <li key={i} className="flex gap-3 text-sm2">
                  <time dateTime={e.at.toISOString()} className="w-[7.5rem] flex-none tabular-nums text-ink-soft">
                    {fmt.at(e.at)}
                  </time>
                  <span className="min-w-0 text-ink">
                    {label}
                    {tip && <span className="block text-caption text-ink-soft">{tip}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="mt-2 text-sm2 text-ink-soft">{t.eventsNone}</p>
        )}
      </Card>

      <div className="md:col-span-2">
        <AiSection
          deck="astro"
          prompt={prompt}
          labels={{ button: t.aiButton, again: t.aiAgain, thinking: t.aiThinking, title: t.aiTitle, cost: t.aiCost }}
        />
      </div>
    </div>
  );
}

// คำขอให้ AI: ส่ง "ข้อเท็จจริงบนฟ้า" ที่คำนวณแล้ว (ภาษาอังกฤษ) ให้ AI เล่าต่อเป็นภาษาผู้ใช้
function buildPrompt(r, lang) {
  const sign = SIGNS[r.userSign].name.en;
  const when = r.period === "day" ? "today" : r.period === "week" ? "this week" : "this month";
  const lines = r.planets.map((p) => `${PLANET_INFO[p.id].name.en} in ${SIGNS[p.sign].name.en}${p.retro ? " (retrograde)" : ""} — ${p.relation} to ${sign}, solar house ${p.house}`);
  const ev = r.events.slice(0, 10).map((e) => `${e.type}${e.planet ? " " + PLANET_INFO[e.planet].name.en : ""} in ${SIGNS[e.sign].name.en} on ${e.at.toISOString().slice(0, 10)}`);
  const langName = { th: "Thai", en: "English", zh: "Simplified Chinese", ja: "Japanese" }[lang] || "English";
  return (
    `Write a ${r.period}ly horoscope for ${sign} (sun sign, Western tropical zodiac) for ${when}.\n` +
    `Real planetary positions:\n${lines.join("\n")}\n` +
    (ev.length ? `Sky events in this period:\n${ev.join("\n")}\n` : "") +
    `Star ratings (1–5): love ${r.scores.love}, work ${r.scores.work}, money ${r.scores.money}, health ${r.scores.health}.\n\n` +
    `Give a warm, specific reading in ${langName}: weave these transits into one story about love, work, money and wellbeing, ` +
    `then end with one practical tip. Keep it to about 3 short paragraphs.`
  );
}
