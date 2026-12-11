"use client";

/* วงล้อ "วันเกิดของคุณถูกกับวันไหน" + เลขที่ถูก/ควรเลี่ยง + วิธีทำบุญ (ข้อมูลใน lib/dayMatch.js)
   ตรงกลาง = วันเกิดของเรา · รอบวง = วันอื่น ๆ (สีประจำวันแบบไทย)
   เส้นโยง = ระดับความถูกโฉลก (สี + ลายเส้น + สัญลักษณ์บนป้าย จึงไม่พึ่งสีอย่างเดียว) */

import { useState } from "react";
import { DAYS, dayMatches, LEVEL_COLOR, LEVEL_ICON, LEVELS, MATCH_TEXT, meritFor, ownDay } from "@/lib/dayMatch";
import { tr } from "@/lib/i18n";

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

function nodePos(i, n) {
  const a = (-90 + (360 / n) * i) * (Math.PI / 180);
  return [C + RING_R * Math.cos(a), C + RING_R * Math.sin(a)];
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
    <div className="mt-8 text-center">
      <h3 className="mb-1 font-display text-[1.1rem] font-semibold text-accent-deep">{t.title}</h3>

      {/* พุธ: เลือกกลางวัน/กลางคืน (ปฏิทินเลือกได้แค่วันที่ ไม่มีเวลาเกิด) */}
      {d3 === 4 && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-[.86rem] text-ink-soft">
          <span>{t.wedLabel}</span>
          <div className="inline-flex gap-1 rounded-full bg-cream p-1 dark:bg-field">
            {[
              [false, t.wedDay],
              [true, t.wedNight],
            ].map(([v, label]) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setWedNight(v);
                  setActive(null);
                }}
                aria-pressed={wedNight === v}
                className={`rounded-full px-3.5 py-1.5 transition-all duration-200 ${
                  wedNight === v ? "bg-accent-grad text-white shadow-accent" : "text-ink-soft hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div data-reveal="" className="mt-3 rounded-[22px] border border-cream-deep bg-surface-soft px-3 py-5 shadow-card">
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="mx-auto w-full max-w-[340px]"
          role="img"
          aria-label={`${t.title}: ` + m.others.map((o) => `${name(o.day)} ${t.levels[o.lv]}`).join(", ")}
          onMouseLeave={() => setActive(null)}
        >
          {/* วงแหวนจาง ๆ ด้านหลัง */}
          <circle cx={C} cy={C} r={RING_R} fill="none" className="stroke-cream-deep" strokeWidth="1" strokeDasharray="2 5" />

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
                <circle cx={x + 19} cy={y - 19} r="9.5" fill={LEVEL_COLOR[o.lv]} stroke="var(--sky-base, #fff)" strokeWidth="2" />
                <text x={x + 19} y={y - 18.5} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize="11" fontWeight="700">
                  {LEVEL_ICON[o.lv]}
                </text>
              </g>
            );
          })}

          {/* ตรงกลาง: วันเกิดของเรา */}
          <circle cx={C} cy={C} r={CENTER_R + 8} fill={ownDay_.color} opacity=".12" className="animate-pulse-soft" style={{ transformBox: "fill-box", transformOrigin: "center" }} />
          <circle cx={C} cy={C} r={CENTER_R} fill={ownDay_.color} stroke="#fff" strokeOpacity=".55" strokeWidth="2.5" />
          <text x={C} y={C - 8} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize="11.5" opacity=".9">
            {t.you}
          </text>
          <text x={C} y={C + 10} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize={own === 8 ? 15 : 17} fontWeight="700" className="font-display">
            {tr(DAYS[own].short, lang)}
          </text>
        </svg>

        {/* รายละเอียดของวันที่เลือก */}
        <div className="mx-auto mt-2 min-h-[46px] max-w-[46ch] text-[.95rem] text-ink" aria-live="polite">
          {sel ? (
            <p>
              <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: DAYS[sel.day].color }} />
              <b>{name(sel.day)}</b> ·{" "}
              <span className="font-semibold" style={{ color: LEVEL_COLOR[sel.lv] }}>
                {LEVEL_ICON[sel.lv]} {t.levels[sel.lv]}
              </span>
              {sel.note && <span className="text-ink-soft"> — {tr(sel.note, lang)}</span>}
            </p>
          ) : (
            <p className="text-[.85rem] text-ink-soft">{t.tapHint}</p>
          )}
        </div>

        {/* คำอธิบายสัญลักษณ์ */}
        <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-[.8rem] text-ink-soft">
          {LEVELS.filter((lv) => m.others.some((o) => o.lv === lv)).map((lv) => (
            <span key={lv} className="inline-flex items-center gap-1.5">
              <svg width="22" height="8" aria-hidden="true">
                <line x1="2" y1="4" x2="20" y2="4" stroke={LEVEL_COLOR[lv]} strokeWidth={Math.min(LINE_STYLE[lv].width, 4)} strokeDasharray={LINE_STYLE[lv].dash} strokeLinecap="round" />
              </svg>
              {LEVEL_ICON[lv]} {t.levels[lv]}
            </span>
          ))}
        </div>
      </div>

      {/* รายการแยกตามระดับ */}
      <div className="mt-3 flex flex-col gap-2 text-left">
        {["best", "good", "mixed", "bad"].map((lv) => {
          const list = m.others.filter((o) => o.lv === lv);
          if (!list.length) return null;
          return (
            <div key={lv} className="flex items-start gap-1.5">
              <span className="w-[92px] flex-none pt-0.5 text-[.84rem] font-semibold" style={{ color: LEVEL_COLOR[lv] }}>
                {LEVEL_ICON[lv]} {t.levels[lv]}
              </span>
              <div className="flex flex-1 flex-wrap gap-1.5">
              {list.map((o) => (
                <button
                  key={o.day}
                  type="button"
                  onClick={() => setActive(o.day)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-cream-deep bg-surface px-2.5 py-0.5 text-[.86rem] text-ink transition-colors hover:bg-hover"
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: DAYS[o.day].color }} />
                  {name(o.day)}
                  <span className="text-ink-soft">({o.day})</span>
                </button>
              ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* เลขที่ถูก / ควรเลี่ยง */}
      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {[
          [t.luckyNums, m.lucky, LEVEL_COLOR.good],
          [t.avoidNums, m.avoid, LEVEL_COLOR.bad],
        ].map(
          ([label, nums, color]) =>
            nums.length > 0 && (
              <div key={label} className="rounded-[18px] border border-cream-deep bg-surface px-4 py-3">
                <div className="mb-2 text-[.82rem] text-ink-soft">{label}</div>
                <div className="flex flex-wrap justify-center gap-2">
                  {nums.map((n) => (
                    <span
                      key={n}
                      className="flex h-10 w-10 items-center justify-center rounded-full font-display text-[1.25rem] font-semibold text-white"
                      style={{ background: color }}
                    >
                      {n}
                    </span>
                  ))}
                </div>
              </div>
            )
        )}
      </div>
      {m.nine && <p className="mt-1.5 text-[.78rem] text-ink-soft">{t.nineNote}</p>}

      {/* วิธีทำบุญ */}
      <h3 className="mb-3 mt-7 font-display text-[1.1rem] font-semibold text-accent-deep">{t.meritTitle}</h3>
      <div className="flex flex-col gap-3">
        {meritFor(d3, wedNight).map((x) => (
          <div
            key={x.animal.th}
            data-reveal=""
            className="flex items-center gap-4 rounded-[20px] border border-cream-deep bg-surface-soft px-[22px] py-4 text-left shadow-card"
          >
            <span className="flex-none text-[2.6rem] leading-none">{x.emoji}</span>
            <div>
              <div className="font-display text-[1.15rem] text-ink">{tr(x.animal, lang)}</div>
              <p className="mt-0.5 text-[.98rem] leading-[1.6] text-ink-soft">{tr(x.items, lang)}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
