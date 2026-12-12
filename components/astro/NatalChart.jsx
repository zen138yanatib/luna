"use client";

/* ผังดาวเกิด: วันเกิด + เวลา (ไม่ทราบได้) + สถานที่เกิด (รายการในตัว) → วงล้อ SVG + ตารางตำแหน่งดาว + ความหมาย + มุมสัมพันธ์
   สลับจักรราศีสากล (สายนะ) ↔ ไทย (นิรายนะ ลาหิรี) และระบบเรือน Placidus ↔ Whole Sign ได้ทันที (ไม่หักโทเคนซ้ำ) */

import { useId, useMemo, useRef, useState } from "react";
import { Clock, Compass, MapPin, Orbit, Sparkles, Triangle } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useWallet } from "@/context/WalletContext";
import { ASTRO_TEXT } from "@/lib/astroText";
import { ASPECT_GLYPHS, ASPECT_INFO, HOUSES, PLANET_INFO, SIGNS } from "@/lib/astroData";
import { STORE } from "@/lib/config";
import { trackReading } from "@/lib/analytics";
import { tr } from "@/lib/i18n";
import { computeChart, fmtDeg } from "@/lib/astro/chart";
import { zonedToUtc } from "@/lib/astro/ephemeris";
import { DEFAULT_PLACE, PLACES, placeById, placeName } from "@/lib/astro/places";
import BirthCalendar from "../BirthCalendar";
import AiSection from "../AiSection";
import ThemedSelect from "../ThemedSelect";
import TokenShort from "../ui/TokenShort";
import { Checkbox, FieldError, INPUT_CLS } from "../ui/Field";
import { Button, Card, Segmented } from "../ui/kit";
import ChartWheel, { ASPECT_COLOR } from "./ChartWheel";
import { CardTitle, Glyph, PlanetGlyph, SignGlyph, cx, fromYmd, planetName, signName, toYmd, useStored } from "./shared";

const BLANK = { date: "", time: "12:00", unknown: false, place: DEFAULT_PLACE, zodiac: "tropical", house: "placidus" };

export default function NatalChart() {
  const { lang } = useApp();
  const { charge } = useWallet();
  const t = ASTRO_TEXT[lang];
  const uid = useId().replace(/:/g, "");
  const [form, setForm] = useStored(STORE.astroBirth, BLANK);
  const f = { ...BLANK, ...form };
  const set = (patch) => setForm((v) => ({ ...BLANK, ...v, ...patch }));
  const [input, setInput] = useState(null); // ข้อมูลเกิดที่ "จ่ายแล้ว" (เปลี่ยนจักรราศี/ระบบเรือนได้โดยไม่หักซ้ำ)
  const [needDate, setNeedDate] = useState(false);
  const [noTokens, setNoTokens] = useState(false);
  const [busy, setBusy] = useState(false);
  const resultRef = useRef(null);

  const placeOptions = useMemo(() => PLACES.map((p) => ({ value: p.id, label: placeName(p, lang) })), [lang]);

  async function submit(e) {
    e.preventDefault();
    if (!fromYmd(f.date)) return setNeedDate(true);
    setNeedDate(false);
    if (busy) return;
    setBusy(true);
    const paid = await charge("astro");
    setBusy(false);
    if (!paid) return setNoTokens(true);
    setNoTokens(false);
    setInput({ date: f.date, time: f.time, unknown: f.unknown, place: f.place });
    trackReading();
    setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }

  const chart = useMemo(() => {
    if (!input) return null;
    const [y, m, d] = input.date.split("-").map(Number);
    const [hh, mm] = !input.unknown && /^\d{1,2}:\d{2}$/.test(input.time) ? input.time.split(":").map(Number) : [12, 0];
    const place = placeById(input.place);
    const date = zonedToUtc({ y, m, d, hh, mm }, place.tz);
    return { ...computeChart({ date, lat: place.lat, lon: place.lon, timeKnown: !input.unknown, zodiac: f.zodiac, houseSystem: f.house }), date, place };
  }, [input, f.zodiac, f.house]);

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={submit} noValidate>
        <Card pad="p-4 sm:p-6" className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <span id={`${uid}-date`} className="pl-1 text-sm2 font-medium text-ink-soft">
              {t.birthDate}
            </span>
            <BirthCalendar selected={fromYmd(f.date)} onSelect={(d) => (set({ date: toYmd(d) }), setNeedDate(false))} labelledBy={`${uid}-date`} invalid={needDate} />
            <FieldError id={`${uid}-date-err`}>{needDate ? t.needDate : null}</FieldError>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${uid}-time`} className="pl-1 text-sm2 font-medium text-ink-soft">
              {t.birthTime}
            </label>
            <div className="relative">
              <Clock aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-soft" strokeWidth={1.9} />
              <input
                id={`${uid}-time`}
                type="time"
                value={f.time}
                disabled={f.unknown}
                onChange={(e) => set({ time: e.target.value })}
                className={cx(INPUT_CLS, "pl-10 tabular-nums disabled:opacity-50")}
              />
            </div>
            <label className="mt-1 flex min-h-[40px] cursor-pointer items-center gap-2.5 pl-1 text-sm2 text-ink">
              <Checkbox checked={f.unknown} onChange={(e) => set({ unknown: e.target.checked })} />
              {t.unknownTime}
            </label>
          </div>
          <div className="flex flex-col gap-1.5">
            <span id={`${uid}-place`} className="flex items-center gap-1.5 pl-1 text-sm2 font-medium text-ink-soft">
              <MapPin aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
              {t.birthPlace}
            </span>
            <ThemedSelect value={f.place} options={placeOptions} onChange={(v) => set({ place: v })} ariaLabel={t.birthPlace} maxHeight={280} />
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="pl-1 text-sm2 font-medium text-ink-soft">{t.zodiacAria}</span>
              <Segmented
                size="sm"
                label={t.zodiacAria}
                value={f.zodiac}
                onChange={(z) => set({ zodiac: z })}
                options={[
                  { id: "tropical", label: t.zodiac.tropical },
                  { id: "sidereal", label: t.zodiac.sidereal },
                ]}
                className="max-w-full flex-wrap"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="pl-1 text-sm2 font-medium text-ink-soft">{t.houseAria}</span>
              <Segmented
                size="sm"
                label={t.houseAria}
                value={f.house}
                onChange={(h) => set({ house: h })}
                options={[
                  { id: "placidus", label: t.houseSys.placidus },
                  { id: "whole", label: t.houseSys.whole },
                ]}
              />
            </div>
          </div>
          <div className="md:col-span-2">
            <Button type="submit" variant="primary" size="lg" block icon={Sparkles} loading={busy} disabled={busy} data-astro-calc>
              {t.calculate}
            </Button>
            {noTokens && <TokenShort className="mt-3" />}
          </div>
        </Card>
      </form>

      <div ref={resultRef} className="scroll-mt-24">
        {chart && <ChartResult chart={chart} lang={lang} t={t} />}
      </div>
    </div>
  );
}

function ChartResult({ chart, lang, t }) {
  const sun = chart.bodies.find((b) => b.id === "sun");
  const moon = chart.bodies.find((b) => b.id === "moon");
  const big = [
    { id: "sun", sign: sun.sign, lon: sun.lon },
    { id: "moon", sign: moon.sign, lon: moon.lon },
    ...(chart.asc ? [{ id: "asc", sign: chart.asc.sign, lon: chart.asc.lon }] : []),
  ];
  const total = Object.values(chart.elements).reduce((a, b) => a + b, 0) || 1;
  const rows = [...chart.bodies, ...(chart.asc ? [{ id: "asc", ...chart.asc }, { id: "mc", ...chart.mc }] : [])];
  const utc = chart.date.toISOString().slice(0, 16).replace("T", " ");
  const prompt = buildPrompt(chart, lang);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" data-astro-chart>
      <Card pad="p-3 sm:p-5" className="astro-panel flex flex-col items-center">
        <h2 className="sr-only">{t.chartTitle}</h2>
        <div className="w-full max-w-[560px]">
          <ChartWheel
            chart={chart}
            title={t.chartTitle}
            desc={t.chartAria(signName(sun.sign, lang), signName(moon.sign, lang), chart.asc ? signName(chart.asc.sign, lang) : null)}
          />
        </div>
        <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-caption text-ink-soft" aria-hidden="true">
          {Object.keys(ASPECT_INFO).map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              <span className="inline-block h-[3px] w-4 rounded-full" style={{ background: ASPECT_COLOR[k] }} />
              <Glyph>{ASPECT_GLYPHS[k]}</Glyph> {tr(ASPECT_INFO[k].name, lang).replace(/\s*[（(].*$/, "")}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-center text-caption text-ink-soft">
          {placeName(chart.place, lang)} · {t.utcNote(utc)}
          {chart.zodiac === "sidereal" && <> · {t.ayanamsaNote(chart.ayanamsa.toFixed(2))}</>}
        </p>
        {!chart.timeKnown && <p className="mt-1 max-w-[52ch] text-center text-caption text-ink-soft">{t.noTimeNote}</p>}
        {chart.timeKnown && chart.houseSystem === "whole" && <p className="mt-1 text-center text-caption text-ink-soft">{t.polarNote}</p>}
      </Card>

      <div className="flex flex-col gap-4">
        <Card>
          <CardTitle icon={Orbit}>{t.chartTitle}</CardTitle>
          <ul className="mt-3 flex flex-col gap-3">
            {big.map((b) => (
              <li key={b.id} className="flex items-start gap-3">
                <span className="astro-chip flex h-11 w-11 flex-none items-center justify-center rounded-full text-[1.25rem]">
                  {b.id === "asc" ? <span className="text-caption font-bold">AC</span> : <PlanetGlyph id={b.id} />}
                </span>
                <div className="min-w-0">
                  <p className="text-sm2 font-semibold text-ink">
                    {planetName(b.id, lang)} · {signName(b.sign, lang)} <span className="font-normal tabular-nums text-ink-soft">{fmtDeg(b.lon)}</span>
                  </p>
                  <p className="mt-0.5 text-sm2 leading-relaxed text-ink-soft">{t.placementText(tr(PLANET_INFO[b.id].self, lang), tr(SIGNS[b.sign].style, lang))}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardTitle icon={Triangle}>{t.elementsTitle}</CardTitle>
          <dl className="mt-3 flex flex-col gap-2">
            {Object.entries(chart.elements).map(([k, v]) => (
              <div key={k} className="grid grid-cols-[4.5rem_minmax(0,1fr)_1.5rem] items-center gap-2 text-sm2">
                <dt className="text-ink-soft">{t.elements[k]}</dt>
                <dd className="h-2.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                  <span className={`astro-bar block h-full rounded-full astro-el-${k}`} style={{ width: `${(v / total) * 100}%` }} />
                </dd>
                <dd className="text-right tabular-nums text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-caption text-ink-soft">
            {Object.entries(chart.modalities)
              .map(([k, v]) => `${t.modalities[k]} ${v}`)
              .join(" · ")}
          </p>
        </Card>
      </div>

      {/* ตารางตำแหน่งดาว (ข้อความเทียบเท่าของวงล้อ) */}
      <Card pad="p-0" className="overflow-hidden lg:col-span-2">
        <div className="px-5 pb-2 pt-5 sm:px-6">
          <CardTitle icon={Compass}>{t.placementsTitle}</CardTitle>
        </div>
        {/* มือถือ: เป็นรายการซ้อนกัน (ตารางกว้างเกินจอ) */}
        <ul className="flex flex-col px-5 pb-3 sm:hidden" data-astro-list>
          {rows.map((b) => (
            <li key={b.id} className="border-b border-line/60 py-3 last:border-0">
              <p className="flex flex-wrap items-baseline gap-x-2 text-sm2 font-medium text-ink">
                <span className="inline-block w-5 text-center text-[1.05rem] text-[var(--deck-ink)]">
                  {b.id === "asc" || b.id === "mc" ? <span className="text-[.7rem] font-bold">{b.id === "asc" ? "AC" : "MC"}</span> : <PlanetGlyph id={b.id} />}
                </span>
                {planetName(b.id, lang)}
                <span className="font-normal text-ink-soft">
                  <SignGlyph sign={b.sign} className="mx-1 text-[var(--deck-ink)]" />
                  {signName(b.sign, lang)} <span className="tabular-nums">{fmtDeg(b.lon)}</span>
                  {b.retro && <> · {t.retroLong}</>}
                  {b.house ? <> · {t.houseN(b.house)}</> : null}
                </span>
              </p>
              <p className="mt-1 pl-7 text-sm2 leading-relaxed text-ink-soft">{t.placementText(tr(PLANET_INFO[b.id].self, lang), tr(SIGNS[b.sign].style, lang))}</p>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full min-w-[520px] text-left text-sm2" data-astro-table>
            <thead>
              <tr className="border-b border-line text-caption text-ink-soft">
                <th scope="col" className="px-5 py-2 font-medium sm:px-6">{t.colPlanet}</th>
                <th scope="col" className="px-3 py-2 font-medium">{t.colSign}</th>
                <th scope="col" className="px-3 py-2 font-medium">{t.colDegree}</th>
                {chart.cusps && <th scope="col" className="px-3 py-2 font-medium">{t.colHouse}</th>}
                <th scope="col" className="px-5 py-2 font-medium sm:px-6">{t.interpTitle}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id} className="border-b border-line/60 align-top last:border-0">
                  <th scope="row" className="whitespace-nowrap px-5 py-2.5 font-medium text-ink sm:px-6">
                    <span className="mr-2 inline-block w-5 text-center text-[1.05rem] text-[var(--deck-ink)]">
                      {b.id === "asc" || b.id === "mc" ? <span className="text-[.7rem] font-bold">{b.id === "asc" ? "AC" : "MC"}</span> : <PlanetGlyph id={b.id} />}
                    </span>
                    {planetName(b.id, lang)}
                    {b.retro && <span className="ml-1 text-caption text-ink-soft" title={t.retroLong}>℞<span className="sr-only"> {t.retroLong}</span></span>}
                  </th>
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink">
                    <SignGlyph sign={b.sign} className="mr-1.5 text-[var(--deck-ink)]" />
                    {signName(b.sign, lang)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-ink">{fmtDeg(b.lon)}</td>
                  {chart.cusps && <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-ink">{b.house || (b.id === "asc" ? 1 : b.id === "mc" ? 10 : "")}</td>}
                  <td className="min-w-[240px] px-5 py-2.5 leading-relaxed text-ink-soft sm:px-6">
                    {t.placementText(tr(PLANET_INFO[b.id].self, lang), tr(SIGNS[b.sign].style, lang))}
                    {b.house ? <span className="block text-caption">{t.houseN(b.house)}: {tr(HOUSES[b.house - 1], lang)}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="lg:col-span-2">
        <CardTitle icon={Sparkles}>{t.aspectsTitle}</CardTitle>
        {chart.aspects.length ? (
          <ul className="mt-3 grid gap-x-6 gap-y-3 md:grid-cols-2" data-astro-aspects>
            {chart.aspects.slice(0, 16).map((a, i) => (
              <li key={i} className="flex gap-3 text-sm2">
                <span aria-hidden="true" className="mt-1 flex h-7 w-7 flex-none items-center justify-center rounded-full text-[1rem]" style={{ color: ASPECT_COLOR[a.type], boxShadow: `inset 0 0 0 1.5px ${ASPECT_COLOR[a.type]}` }}>
                  <Glyph>{ASPECT_GLYPHS[a.type]}</Glyph>
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-ink">
                    {planetName(a.a, lang)} – {planetName(a.b, lang)} · {tr(ASPECT_INFO[a.type].name, lang)}{" "}
                    <span className="font-normal tabular-nums text-ink-soft">({t.orb(a.orb.toFixed(1))})</span>
                  </p>
                  <p className="text-ink-soft">{tr(ASPECT_INFO[a.type].meaning, lang)}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm2 text-ink-soft">{t.aspectsNone}</p>
        )}
      </Card>

      <div className="lg:col-span-2">
        <AiSection deck="astro" prompt={prompt} labels={{ button: t.aiButton, again: t.aiAgain, thinking: t.aiThinking, title: t.aiTitle, cost: t.aiCost }} />
      </div>
    </div>
  );
}

function buildPrompt(chart, lang) {
  const name = (id) => PLANET_INFO[id].name.en;
  const lines = chart.bodies.map((b) => `${name(b.id)}: ${fmtDeg(b.lon)} ${SIGNS[b.sign].name.en}${b.house ? `, house ${b.house}` : ""}${b.retro ? " (retrograde)" : ""}`);
  if (chart.asc) lines.push(`Ascendant: ${fmtDeg(chart.asc.lon)} ${SIGNS[chart.asc.sign].name.en}`, `Midheaven: ${fmtDeg(chart.mc.lon)} ${SIGNS[chart.mc.sign].name.en}`);
  const asp = chart.aspects.slice(0, 10).map((a) => `${a.a === "asc" ? "Ascendant" : a.a === "mc" ? "Midheaven" : name(a.a)} ${a.type} ${a.b === "asc" ? "Ascendant" : a.b === "mc" ? "Midheaven" : name(a.b)} (orb ${a.orb.toFixed(1)}°)`);
  const langName = { th: "Thai", en: "English", zh: "Simplified Chinese", ja: "Japanese" }[lang] || "English";
  return (
    `Interpret this natal chart (${chart.zodiac === "sidereal" ? "Thai/Vedic sidereal zodiac, Lahiri ayanamsa" : "Western tropical zodiac"}` +
    `${chart.houseSystem ? `, ${chart.houseSystem} houses` : ", birth time unknown — no houses"}).\n` +
    `Placements:\n${lines.join("\n")}\n` +
    (asp.length ? `Major aspects:\n${asp.join("\n")}\n` : "") +
    `\nWrite a warm, insightful personality reading in ${langName}: core self (Sun), emotions (Moon), ` +
    `${chart.asc ? "outer persona (Ascendant), " : ""}love and drive, and the two most important aspects. ` +
    `End with one gentle piece of guidance. Keep it to about 4 short paragraphs.`
  );
}
