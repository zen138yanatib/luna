"use client";

/* ดูดวงคู่: วันเกิดสองคน (+ เวลา/เบอร์โทร ถ้ามี) → คะแนนรวมจาก 4 ศาสตร์ + เกจคะแนน + การ์ดแยกแต่ละศาสตร์ + คำแนะนำ
   บันทึก "คน" ไว้ในเครื่อง (localStorage) เพื่อเรียกใช้ซ้ำ — ไม่ส่งขึ้นเซิร์ฟเวอร์ */

import { useEffect, useId, useRef, useState } from "react";
import { Bookmark, Heart, HeartHandshake, Phone, Trash2, UserRound } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useWallet } from "@/context/WalletContext";
import { ASTRO_TEXT } from "@/lib/astroText";
import { ADVICE, CHINESE_REL, DAY_LEVEL, ELEMENT_PAIRS, PHONE_RATING, STRENGTH, SUN_DIST, TIERS } from "@/lib/astroData";
import { DAYS } from "@/lib/dayMatch";
import { ZODIAC } from "@/lib/birthday";
import { STORE } from "@/lib/config";
import { trackReading } from "@/lib/analytics";
import { tr } from "@/lib/i18n";
import { formatTyping } from "@/lib/phone";
import { compatibility } from "@/lib/astro/compat";
import BirthCalendar from "../BirthCalendar";
import CountUp from "../fx/CountUp";
import { reducedMotion } from "../fx/motion";
import TokenShort from "../ui/TokenShort";
import { useToast } from "../ui/Toast";
import { Checkbox, FieldError, INPUT_CLS } from "../ui/Field";
import { Button, Card, IconButton } from "../ui/kit";
import { CardTitle, SignGlyph, cx, fromYmd, signName, toYmd, useStored, weekdayOf } from "./shared";

const EMPTY = { name: "", date: "", time: "", wedNight: false, phone: "" };
const MAX_PEOPLE = 20;

function PersonForm({ who, value, onChange, invalid, t, onSave }) {
  const uid = useId().replace(/:/g, "");
  const set = (patch) => onChange({ ...value, ...patch });
  const d = fromYmd(value.date);
  const isWed = d && weekdayOf(d) === 3;
  return (
    <Card pad="p-4 sm:p-5" className="flex flex-col gap-3" data-person={who}>
      <CardTitle icon={UserRound}>{who === "a" ? t.personA : t.personB}</CardTitle>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}-name`} className="pl-1 text-sm2 font-medium text-ink-soft">
          {t.name}
        </label>
        <input id={`${uid}-name`} value={value.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} placeholder={t.namePlaceholder} autoComplete="off" className={INPUT_CLS} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span id={`${uid}-date`} className="pl-1 text-sm2 font-medium text-ink-soft">
          {t.birthDate}
        </span>
        <BirthCalendar selected={d} onSelect={(x) => set({ date: toYmd(x) })} labelledBy={`${uid}-date`} invalid={invalid} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-time`} className="pl-1 text-sm2 font-medium text-ink-soft">
            {t.timeOptional}
          </label>
          <input id={`${uid}-time`} type="time" value={value.time} onChange={(e) => set({ time: e.target.value })} className={cx(INPUT_CLS, "tabular-nums")} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-phone`} className="pl-1 text-sm2 font-medium text-ink-soft">
            {t.phoneLabel}
          </label>
          <input id={`${uid}-phone`} type="tel" inputMode="tel" autoComplete="off" value={value.phone} onChange={(e) => set({ phone: formatTyping(e.target.value) })} placeholder="08x-xxx-xxxx" className={cx(INPUT_CLS, "tabular-nums")} />
        </div>
      </div>
      {isWed && !value.time && (
        <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 pl-1 text-sm2 text-ink">
          <Checkbox checked={!!value.wedNight} onChange={(e) => set({ wedNight: e.target.checked })} />
          {t.wedNight}
        </label>
      )}
      <Button variant="ghost" size="sm" icon={Bookmark} onClick={onSave} disabled={!d} className="self-start">
        {t.savePerson}
      </Button>
    </Card>
  );
}

// เกจครึ่งวงกลม (คะแนน 0–100) — วิ่งขึ้นเมื่อแสดงผล (ปิดเองเมื่อผู้ใช้ตั้งค่าลดการเคลื่อนไหว)
function Gauge({ score, label, uid }) {
  const [shown, setShown] = useState(() => (reducedMotion() ? score : 0));
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(score));
    return () => cancelAnimationFrame(id);
  }, [score]);
  return (
    <div role="img" aria-label={label} className="relative mx-auto w-full max-w-[320px]" data-astro-gauge={score}>
      <svg viewBox="0 0 240 140" aria-hidden="true" className="block w-full">
        <defs>
          <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#fb7185" />
            <stop offset="45%" stopColor="#f3cf7a" />
            <stop offset="100%" stopColor="#5eead4" />
          </linearGradient>
        </defs>
        <path d="M20 120 A100 100 0 0 1 220 120" fill="none" stroke="currentColor" className="text-line" strokeWidth="16" strokeLinecap="round" />
        <path
          d="M20 120 A100 100 0 0 1 220 120"
          fill="none"
          stroke={`url(#${uid}-g)`}
          strokeWidth="16"
          strokeLinecap="round"
          pathLength="100"
          strokeDasharray="100"
          strokeDashoffset={100 - shown}
          className="astro-gauge-arc"
        />
        {Array.from({ length: 11 }, (_, i) => {
          const a = Math.PI - (i / 10) * Math.PI;
          return <line key={i} x1={120 + 82 * Math.cos(a)} y1={120 - 82 * Math.sin(a)} x2={120 + 76 * Math.cos(a)} y2={120 - 76 * Math.sin(a)} stroke="currentColor" className="text-ink-soft/50" strokeWidth="1.5" />;
        })}
      </svg>
      <div className="absolute inset-x-0 bottom-1 flex flex-col items-center">
        <span className="font-display text-[3rem] leading-none text-ink">
          <CountUp value={shown} duration={1200} />
        </span>
        <span className="text-caption text-ink-soft">/ 100</span>
      </div>
    </div>
  );
}

export default function Compatibility() {
  const { lang } = useApp();
  const { charge } = useWallet();
  const toast = useToast();
  const t = ASTRO_TEXT[lang];
  const uid = useId().replace(/:/g, "");
  const [a, setA] = useState(EMPTY);
  const [b, setB] = useState(EMPTY);
  const [people, setPeople] = useStored(STORE.astroPeople, []);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [noTokens, setNoTokens] = useState(false);
  const [result, setResult] = useState(null);
  const resultRef = useRef(null);
  const list = Array.isArray(people) ? people : [];

  function save(p) {
    if (!fromYmd(p.date)) return;
    const entry = { id: `${p.name.trim()}|${p.date}`, name: p.name.trim() || p.date, date: p.date, time: p.time || "", wedNight: !!p.wedNight, phone: p.phone || "" };
    setPeople((cur) => [entry, ...(Array.isArray(cur) ? cur : []).filter((x) => x.id !== entry.id)].slice(0, MAX_PEOPLE));
    toast({ tone: "ok", message: t.saved });
  }

  async function check(e) {
    e.preventDefault();
    if (!fromYmd(a.date) || !fromYmd(b.date)) return setMissing(true);
    setMissing(false);
    if (busy) return;
    setBusy(true);
    const paid = await charge("astro");
    setBusy(false);
    if (!paid) return setNoTokens(true);
    setNoTokens(false);
    setResult({ r: compatibility(a, b), names: [a.name.trim() || t.personA, b.name.trim() || t.personB] });
    trackReading();
    setTimeout(() => resultRef.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" }), 0);
  }

  return (
    <div className="flex flex-col gap-5">
      <Card pad="p-4 sm:p-5">
        <CardTitle icon={Bookmark}>{t.savedTitle}</CardTitle>
        {list.length ? (
          <ul className="mt-3 flex flex-col gap-2" data-astro-people>
            {list.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-[16px] bg-raised/60 px-3 py-2 shadow-e1">
                <span className="min-w-0 flex-1 truncate text-sm2 font-medium text-ink">
                  {p.name} <span className="font-normal tabular-nums text-ink-soft">· {p.date}</span>
                </span>
                <Button size="sm" onClick={() => setA({ ...EMPTY, ...p })} aria-label={t.usePersonAs(p.name, t.personA)}>
                  {t.personA}
                </Button>
                <Button size="sm" onClick={() => setB({ ...EMPTY, ...p })} aria-label={t.usePersonAs(p.name, t.personB)}>
                  {t.personB}
                </Button>
                <IconButton icon={Trash2} label={t.removePerson(p.name)} onClick={() => setPeople((cur) => cur.filter((x) => x.id !== p.id))} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm2 text-ink-soft">{t.savedEmpty}</p>
        )}
      </Card>

      <form onSubmit={check} noValidate className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <PersonForm who="a" value={a} onChange={setA} invalid={missing && !fromYmd(a.date)} t={t} onSave={() => save(a)} />
          <PersonForm who="b" value={b} onChange={setB} invalid={missing && !fromYmd(b.date)} t={t} onSave={() => save(b)} />
        </div>
        <FieldError id={`${uid}-missing`}>{missing ? t.needBoth : null}</FieldError>
        <Button type="submit" variant="primary" size="lg" block icon={HeartHandshake} loading={busy} disabled={busy} data-astro-match>
          {t.checkCompat}
        </Button>
        {noTokens && <TokenShort />}
      </form>

      <div ref={resultRef} className="scroll-mt-24">
        {result && <MatchResult key={JSON.stringify(result.r.parts)} r={result.r} names={result.names} lang={lang} t={t} />}
      </div>
    </div>
  );
}

function PartCard({ title, score, children, id }) {
  return (
    <Card pad="p-4 sm:p-5" className="flex flex-col gap-2" data-part={id}>
      <div className="flex items-center justify-between gap-3">
        <h4 className="font-display text-h3 text-ink">{title}</h4>
        <span className="font-display text-h2 tabular-nums text-[var(--deck-ink)]">{score}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <span className="astro-bar block h-full rounded-full bg-[linear-gradient(90deg,#fb7185,#f3cf7a,#5eead4)] bg-[length:320px_100%]" style={{ width: `${score}%` }} />
      </div>
      <div className="text-sm2 leading-relaxed text-ink-soft">{children}</div>
    </Card>
  );
}

function MatchResult({ r, names, lang, t }) {
  const uid = useId().replace(/:/g, "");
  const tier = TIERS[r.tier];
  const w = r.parts.western;
  const dayName = (d) => tr(DAYS[d], lang);
  const signs = (s1, s2, approx1, approx2) => (
    <>
      <SignGlyph sign={s1} className="mr-1" />
      {signName(s1, lang)}
      {approx1 ? ` (${t.moonApprox})` : ""} × <SignGlyph sign={s2} className="mr-1" />
      {signName(s2, lang)}
      {approx2 ? ` (${t.moonApprox})` : ""}
    </>
  );
  return (
    <div className="grid gap-4 md:grid-cols-2" data-astro-match-result>
      <Card className="astro-panel flex flex-col items-center text-center md:col-span-2">
        <p className="flex items-center gap-2 text-sm2 font-medium text-ink-soft">
          {names[0]} <Heart aria-hidden="true" className="h-4 w-4 fill-[#fb7185] text-[#fb7185]" /> {names[1]}
        </p>
        <div className="mt-3 w-full">
          <Gauge score={r.score} label={t.scoreAria(r.score, tr(tier.title, lang))} uid={uid} />
        </div>
        <h2 className="mt-3 font-display text-h2 text-ink">{tr(tier.title, lang)}</h2>
        <p className="mt-1 max-w-[60ch] text-body text-ink-soft">{tr(tier.body, lang)}</p>
      </Card>

      <h3 className="sr-only">{t.breakdownTitle}</h3>
      <PartCard id="western" title={t.parts.western} score={w.score}>
        <p>
          <span className="font-medium text-ink">{t.sunPair}:</span> {signs(r.a.sunSign, r.b.sunSign)}
        </p>
        <p>
          <span className="font-medium text-ink">{t.moonPair}:</span> {signs(r.a.moonSign, r.b.moonSign, r.a.moonApprox, r.b.moonApprox)}
        </p>
        <p className="mt-1">{tr(SUN_DIST[w.sunDist], lang)}</p>
        <p className="mt-1">{tr(ELEMENT_PAIRS[w.elements], lang)}</p>
      </PartCard>
      <PartCard id="thai" title={t.parts.thai} score={r.parts.thai.score}>
        <p>
          <span className="font-medium text-ink">{t.dayPair(dayName(r.a.day), dayName(r.b.day))}</span>
        </p>
        <p>
          {names[0]} → {names[1]}: {tr(DAY_LEVEL[r.parts.thai.ab], lang)}
        </p>
        <p>
          {names[1]} → {names[0]}: {tr(DAY_LEVEL[r.parts.thai.ba], lang)}
        </p>
      </PartCard>
      <PartCard id="chinese" title={t.parts.chinese} score={r.parts.chinese.score}>
        <p>
          <span className="font-medium text-ink">{t.yearPair(tr(ZODIAC[r.a.animal], lang), tr(ZODIAC[r.b.animal], lang))}</span>
        </p>
        <p>{tr(CHINESE_REL[r.parts.chinese.relation], lang)}</p>
      </PartCard>
      {r.parts.phone ? (
        <PartCard id="phone" title={t.parts.phone} score={r.parts.phone.score}>
          <p>
            <span className="font-medium text-ink">{t.phonePair(r.parts.phone.roots[0], r.parts.phone.roots[1])}</span>
          </p>
          <p>{tr(PHONE_RATING[r.parts.phone.rating], lang)}</p>
        </PartCard>
      ) : (
        <Card pad="p-4 sm:p-5" className="flex items-center gap-3 text-sm2 text-ink-soft">
          <Phone aria-hidden="true" className="h-5 w-5 flex-none" strokeWidth={1.8} />
          {t.phoneMissing}
        </Card>
      )}

      <Card className="md:col-span-2">
        <CardTitle icon={HeartHandshake}>{t.adviceTitle}</CardTitle>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-caption font-medium text-ink-soft">{t.strengthLabel}</dt>
            <dd className="mt-0.5 text-sm2 text-ink">{tr(STRENGTH[r.strongest], lang)}</dd>
          </div>
          <div>
            <dt className="text-caption font-medium text-ink-soft">{t.workOnLabel}</dt>
            <dd className="mt-0.5 text-sm2 text-ink">{tr(ADVICE[r.weakest], lang)}</dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}
