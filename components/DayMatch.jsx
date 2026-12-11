"use client";

/* วงล้อ "วันเกิดของคุณถูกกับวันไหน" + เลขที่ถูก/ควรเลี่ยง + วิธีทำบุญ (ข้อมูลใน lib/dayMatch.js)
   ตรงกลาง = วันเกิดของเรา · รอบวง = วันอื่น ๆ (สีประจำวันแบบไทย)
   เส้นโยง = ระดับความถูกโฉลก (สี + ลายเส้น + สัญลักษณ์บนป้าย จึงไม่พึ่งสีอย่างเดียว) */

import { useState } from "react";
import { CircleCheck, CircleMinus, CircleX, Minus, Star } from "lucide-react";
import { DAYS, dayMatches, LEVEL_COLOR, LEVEL_ICON, LEVELS, MATCH_TEXT, meritFor, ownDay } from "@/lib/dayMatch";
import { tr } from "@/lib/i18n";
import { Card, SectionTitle, Segmented } from "./ui/kit";

const SIZE = 340;
const C = SIZE / 2;
const RING_R = 124;
const NODE_R = 27;
const CENTER_R = 44;

const LINE_STYLE = {
  best: { width: 5, dash: undefined, opacity: 0.95 },
  good: { width: 3.5, dash: undefined, opacity: 0.9 },
  mixed: { width: 3, dash: "7 5", opacity: 0.9 },
  bad: { width: 3, dash: "2 6", opacity: 0.9 },
  none: { width: 1.5, dash: "1 6", opacity: 0.45 },
};
// ไอคอนประจำระดับ (ใช้คู่กับข้อความเสมอ ไม่พึ่งสีอย่างเดียว)
const LEVEL_LUCIDE = { best: Star, good: CircleCheck, mixed: CircleMinus, bad: CircleX, none: Minus };

function nodePos(i, n) {
  const a = (-90 + (360 / n) * i) * (Math.PI / 180);
  return [C + RING_R * Math.cos(a), C + RING_R * Math.sin(a)];
}

function LevelIcon({ lv, className = "h-4 w-4" }) {
  const Icon = LEVEL_LUCIDE[lv];
  return <Icon aria-hidden="true" className={`flex-none ${className}`} style={{ color: LEVEL_COLOR[lv] }} strokeWidth={2.1} />;
}

export default function DayMatch({ d3, lang }) {
  const t = MATCH_TEXT[lang];
  const [wedNight, setWedNight] = useState(false);
  const [active, setActive] = useState(null);

  const own = ownDay(d3, wedNight);
  const m = dayMatches(own);
  const ownDay_ = DAYS[own];
  const sel = m.others.find((o) => o.day === active);
  const name = (d) => (lang === "th" ? (d === 8 ? "" : "วัน") : "") + tr(DAYS[d], lang);

  return (
    <>
      <Card as="section" aria-labelledby="daymatch-title" data-reveal="">
        <SectionTitle overline={t.overline} title={<span id="daymatch-title">{t.title}</span>} />

        {/* พุธ: เลือกกลางวัน/กลางคืน (ปฏิทินเลือกได้แค่วันที่ ไม่มีเวลาเกิด) */}
        {d3 === 4 && (
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm2 text-ink-soft">
            <span>{t.wedLabel}</span>
            <Segmented
              size="sm"
              label={t.wedLabel.replace(/[\s—-]+$/, "")}
              value={wedNight ? "n" : "d"}
              onChange={(v) => {
                setWedNight(v === "n");
                setActive(null);
              }}
              options={[
                { id: "d", label: t.wedDay },
                { id: "n", label: t.wedNight },
              ]}
            />
          </div>
        )}

        <div className="grid items-center gap-5 md:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
          <div>
            <svg
              viewBox={`0 0 ${SIZE} ${SIZE}`}
              className="mx-auto w-full max-w-[340px]"
              role="img"
              aria-label={`${t.title}: ` + m.others.map((o) => `${name(o.day)} ${t.levels[o.lv]}`).join(", ")}
              onMouseLeave={() => setActive(null)}
            >
              {/* วงแหวนจาง ๆ ด้านหลัง */}
              <circle cx={C} cy={C} r={RING_R} fill="none" className="stroke-line-strong" strokeWidth="1" strokeDasharray="2 5" />

              {/* เส้นโยงจากเรา → วันอื่น */}
              {m.others.map((o, i) => {
                const [x, y] = nodePos(i, m.others.length);
                const len = Math.hypot(x - C, y - C);
                const ux = (x - C) / len;
                const uy = (y - C) / len;
                const s = LINE_STYLE[o.lv];
                const dim = active && active !== o.day;
                return (
                  <line
                    key={o.day}
                    x1={C + ux * CENTER_R}
                    y1={C + uy * CENTER_R}
                    x2={x - ux * NODE_R}
                    y2={y - uy * NODE_R}
                    stroke={LEVEL_COLOR[o.lv]}
                    strokeWidth={active === o.day ? s.width + 1.5 : s.width}
                    strokeDasharray={s.dash}
                    strokeLinecap="round"
                    opacity={dim ? 0.15 : s.opacity}
                    className="line-draw"
                    style={{ animationDelay: `${i * 70}ms`, transition: "opacity .25s ease, stroke-width .25s ease" }}
                  />
                );
              })}

              {/* วันอื่น ๆ รอบวง */}
              {m.others.map((o, i) => {
                const [x, y] = nodePos(i, m.others.length);
                const d = DAYS[o.day];
                const on = active === o.day;
                const dim = active && !on;
                return (
                  <g
                    key={o.day}
                    className="cursor-pointer"
                    style={{ opacity: dim ? 0.4 : 1, transition: "opacity .25s ease" }}
                    onMouseEnter={() => setActive(o.day)}
                    onClick={() => setActive(on ? null : o.day)}
                  >
                    <circle cx={x} cy={y} r={on ? NODE_R + 3 : NODE_R} fill={d.color} fillOpacity=".16" stroke={d.color} strokeWidth="2.5" style={{ transition: "r .2s ease" }} />
                    <text x={x} y={y} textAnchor="middle" dominantBaseline="central" className="fill-ink font-display" fontSize={o.day === 8 ? 12 : 14} fontWeight="600">
                      {tr(d.short, lang)}
                    </text>
                    {/* ป้ายระดับ: สัญลักษณ์ + สี */}
                    <circle cx={x + 19} cy={y - 19} r="9.5" fill={LEVEL_COLOR[o.lv]} stroke="var(--raised, #fff)" strokeWidth="2" />
                    <text x={x + 19} y={y - 18.5} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize="11" fontWeight="700">
                      {LEVEL_ICON[o.lv]}
                    </text>
                  </g>
                );
              })}

              {/* ตรงกลาง: วันเกิดของเรา */}
              <circle cx={C} cy={C} r={CENTER_R + 8} fill={ownDay_.color} opacity=".14" className="motion-safe:animate-pulse-soft" style={{ transformBox: "fill-box", transformOrigin: "center" }} />
              <circle cx={C} cy={C} r={CENTER_R} fill={ownDay_.color} stroke="#fff" strokeOpacity=".6" strokeWidth="2.5" />
              <text x={C} y={C - 8} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize="11.5" opacity=".92" style={{ paintOrder: "stroke" }} stroke="rgba(0,0,0,.18)" strokeWidth="2">
                {t.you}
              </text>
              <text x={C} y={C + 10} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize={own === 8 ? 15 : 17} fontWeight="700" className="font-display" style={{ paintOrder: "stroke" }} stroke="rgba(0,0,0,.18)" strokeWidth="2">
                {tr(DAYS[own].short, lang)}
              </text>
            </svg>

            {/* คำอธิบายสัญลักษณ์ */}
            <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-caption text-ink-soft">
              {LEVELS.filter((lv) => m.others.some((o) => o.lv === lv)).map((lv) => (
                <span key={lv} className="inline-flex items-center gap-1.5">
                  <svg width="22" height="8" aria-hidden="true">
                    <line x1="2" y1="4" x2="20" y2="4" stroke={LEVEL_COLOR[lv]} strokeWidth={Math.min(LINE_STYLE[lv].width, 4)} strokeDasharray={LINE_STYLE[lv].dash} strokeLinecap="round" />
                  </svg>
                  {t.levels[lv]}
                </span>
              ))}
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            {/* รายละเอียดของวันที่เลือก */}
            <div className="min-h-[52px] rounded-[16px] bg-raised/60 px-4 py-3 text-sm2 text-ink shadow-e1" aria-live="polite">
              {sel ? (
                <p className="flex flex-wrap items-center gap-x-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: DAYS[sel.day].color }} aria-hidden="true" />
                  <b>{name(sel.day)}</b>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <LevelIcon lv={sel.lv} />
                    {t.levels[sel.lv]}
                  </span>
                  {sel.note && <span className="text-ink-soft">— {tr(sel.note, lang)}</span>}
                </p>
              ) : (
                <p className="text-ink-soft">{t.tapHint}</p>
              )}
            </div>

            {/* รายการแยกตามระดับ */}
            <ul className="flex flex-col divide-y divide-line">
              {["best", "good", "mixed", "bad"].map((lv) => {
                const list = m.others.filter((o) => o.lv === lv);
                if (!list.length) return null;
                return (
                  <li key={lv} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-start">
                    <span className="inline-flex w-[120px] flex-none items-center gap-1.5 pt-1.5 text-sm2 font-semibold text-ink">
                      <LevelIcon lv={lv} />
                      {t.levels[lv]}
                    </span>
                    <div className="flex flex-1 flex-wrap gap-1.5">
                      {list.map((o) => (
                        <button
                          key={o.day}
                          type="button"
                          aria-pressed={active === o.day}
                          onClick={() => setActive(active === o.day ? null : o.day)}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-sm2 transition-colors duration-150 ${
                            active === o.day ? "bg-inverse text-on-inverse shadow-e2" : "bg-raised/80 text-ink shadow-e1 hover:bg-hover"
                          }`}
                        >
                          <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: DAYS[o.day].color }} />
                          {name(o.day)}
                          <span className={`tabular-nums ${active === o.day ? "opacity-75" : "text-ink-soft"}`}>({o.day})</span>
                        </button>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </Card>

      {/* เลขที่ถูก / ควรเลี่ยง */}
      <Card as="section" aria-labelledby="daymatch-nums" data-reveal="">
        <SectionTitle overline={t.overline} title={<span id="daymatch-nums">{t.numbersTitle}</span>} />
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            [t.luckyNums, m.lucky, "good"],
            [t.avoidNums, m.avoid, "bad"],
          ].map(
            ([label, nums, lv]) =>
              nums.length > 0 && (
                <div key={label} className="rounded-[18px] bg-raised/60 p-4 shadow-e1">
                  <p className="mb-3 inline-flex items-center gap-1.5 text-sm2 font-medium text-ink">
                    <LevelIcon lv={lv} />
                    {label}
                  </p>
                  <ul className="flex flex-wrap gap-2">
                    {nums.map((n) => (
                      <li
                        key={n}
                        className="flex h-11 w-11 items-center justify-center rounded-[14px] font-display text-[1.25rem] font-semibold tabular-nums text-ink"
                        style={{ background: `color-mix(in srgb, ${LEVEL_COLOR[lv]} 18%, transparent)`, boxShadow: `inset 0 0 0 1.5px ${LEVEL_COLOR[lv]}` }}
                      >
                        {n}
                      </li>
                    ))}
                  </ul>
                </div>
              )
          )}
        </div>
        {m.nine && <p className="mt-3 text-caption text-ink-soft">{t.nineNote}</p>}
      </Card>

      {/* วิธีทำบุญ */}
      <Card as="section" aria-labelledby="daymatch-merit" data-reveal="">
        <SectionTitle overline={t.meritOverline} title={<span id="daymatch-merit">{t.meritTitle}</span>} />
        <ul className="grid gap-3">
          {meritFor(d3, wedNight).map((x) => (
            <li key={x.animal.th} className="flex items-center gap-4 rounded-[18px] bg-raised/60 p-4 shadow-e1">
              <span aria-hidden="true" className="flex h-14 w-14 flex-none items-center justify-center rounded-[16px] bg-hover text-[2rem] leading-none">
                {x.emoji}
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-h3 text-ink">{tr(x.animal, lang)}</h3>
                <p className="mt-0.5 text-sm2 text-ink-soft">{tr(x.items, lang)}</p>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
