"use client";

/* บทสวดมนต์ เสริมดวง — เลือกหมวดด้านบน แล้วแตะชื่อบทเพื่อกางอ่าน
   ดีไซน์เรียบ : รายการบทคั่นด้วยเส้นบาง ตัวคาถาอยู่ในแผ่นสีอ่อนอ่านง่าย */

import { Fragment, useState } from "react";
import { useApp } from "@/context/AppContext";
import { PRAYER_CATEGORIES, PRAYER_COUNT, PRAYER_TEXT } from "@/lib/prayers";
import { tr } from "@/lib/i18n";

/* ---------------------------------------------------------------------
   ตัวคาถาเป็นบาลีเขียนด้วยอักษรไทย มีช่องว่างคั่นเป็นวรรค ๆ อยู่แล้ว
   แต่เบราว์เซอร์เดาขอบเขตคำไทยเอง เลยตัดบรรทัดกลางวรรคจนอ่านสะดุด
   จึงหุ้มแต่ละวรรคด้วย word-break:keep-all ปิดจุดตัดที่เบราว์เซอร์เดาเอง
   เหลือให้ตัดได้เฉพาะช่องว่างเดิมระหว่างวรรค

   ยกเว้นวรรคที่ยาวเกิน KEEP_MAX ซึ่งคือประโยคไทยล้วน (คำแปล/คำอธิบาย)
   ปล่อยให้ตัดตามปกติ เพราะเบราว์เซอร์แบ่งคำไทยจริงได้ถูกอยู่แล้ว

   ย่อหน้าตั้ง overflow-wrap:break-word ไว้เป็นตาข่ายรับ เผื่อวรรคเดียว
   ยาวเกินความกว้างจอ จะได้ตัดลงบรรทัดแทนที่จะล้นออกไปทางขวา
   --------------------------------------------------------------------- */
const KEEP_MAX = 28;

// ไม้ยมก / ไปยาลน้อย ต้องอยู่ติดคำหน้าเสมอ ห้ามหลุดไปขึ้นบรรทัดใหม่
const CLING = ["ๆ", "ฯ"];

function tokenize(text) {
  const out = [];
  for (const tok of text.split(" ")) {
    if (!tok) continue; // ช่องว่างซ้อนในต้นฉบับ
    // เชื่อมด้วย non-breaking space ( ) กว้างเท่าช่องว่างปกติแต่ไม่ตัดบรรทัด
    if (CLING.includes(tok) && out.length) out[out.length - 1] += " " + tok;
    else out.push(tok);
  }
  return out;
}

function Phrase({ text }) {
  return tokenize(text).map((tok, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span className={tok.length <= KEEP_MAX ? "[word-break:keep-all]" : undefined}>
        {tok}
      </span>
    </Fragment>
  ));
}

/* หนึ่งท่อนคาถา : แยกเป็นย่อหน้าตามบรรทัดในต้นฉบับ
   บรรทัดที่มี " — " คือคำกำกับชื่อคาถา แยกออกมาแสดงเป็นตัวเล็กต่อท้ายวรรคนั้น */
function VerseBody({ text }) {
  const paras = text.split("\n");

  return paras.map((raw, i) => {
    const line = raw.trim();
    if (!line) return <div key={i} className="h-3.5" />; // บรรทัดว่าง = เว้นช่วง

    const [chant, tag] = line.split(" — ");
    return (
      <p key={i} className={`text-[1.1rem] leading-[2.02] text-ink [overflow-wrap:break-word] ${
          i > 0 ? "mt-1" : ""
        }`}>
        <Phrase text={chant} />
        {tag && (
          <span className="ml-2 text-[.82rem] italic text-accent-deep [word-break:keep-all]">
            — {tag}
          </span>
        )}
      </p>
    );
  });
}

function plainText(prayer, lang) {
  const out = [tr(prayer.name, lang)];
  if (prayer.lead) out.push(`(${tr(prayer.lead, lang)})`);
  prayer.verses.forEach((v) => {
    if (v.label) out.push(tr(v.label, lang));
    out.push(v.text);
  });
  if (prayer.note) out.push(tr(prayer.note, lang));
  return out.join("\n\n");
}

function CopyButton({ prayer, lang, t }) {
  const [done, setDone] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(plainText(prayer, lang));
      setDone(true);
      setTimeout(() => setDone(false), 1600);
    } catch {
      /* เบราว์เซอร์ไม่ให้สิทธิ์คลิปบอร์ด — เงียบไว้ ไม่ต้องรบกวนผู้อ่าน */
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="rounded-full border border-cream-deep px-4 py-[5px] text-[.82rem] text-ink-soft transition-colors duration-200 hover:border-accent-deep hover:text-accent-deep"
    >
      {done ? t.copied : t.copy}
    </button>
  );
}

function Prayer({ prayer, index, lang, t, open, onToggle }) {
  return (
    <div className="border-b border-cream-deep/55 last:border-b-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`group flex w-full items-center gap-3 rounded-xl px-2 py-[14px] text-left transition-colors duration-200 ${
          open ? "bg-hover" : "hover:bg-hover"
        }`}
      >
        <span className="w-[24px] flex-none font-display text-[.88rem] tabular-nums text-gold">
          {String(index).padStart(2, "0")}
        </span>
        <span className="flex-1 font-display text-[1.08rem] leading-snug text-ink">
          {tr(prayer.name, lang)}
        </span>
        <span
          aria-hidden="true"
          className={`flex h-7 w-7 flex-none items-center justify-center rounded-full transition-all duration-300 ${
            open ? "rotate-180 bg-accent-deep/10 text-accent-deep" : "text-ink-soft group-hover:bg-cream group-hover:text-accent-deep"
          }`}
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </button>

      {open && (
        <div className="animate-fade-in pb-6 pl-2 pr-2 pt-1">
          {prayer.lead && (
            <p className="mb-4 whitespace-pre-line border-l-2 border-gold/45 pl-3.5 text-[.92rem] italic leading-[1.85] text-ink-soft">
              {tr(prayer.lead, lang)}
            </p>
          )}

          {/* ตัวคาถา — แผ่นสีอ่อน ตัวใหญ่ ระยะบรรทัดโปร่ง อ่านตามได้สบาย */}
          <div className="rounded-[18px] border border-cream-deep bg-surface-soft px-[18px] py-5 sm:px-6">
            {prayer.verses.map((v, i) => (
              <div key={i} className={i > 0 ? "mt-6 border-t border-cream-deep pt-5" : ""}>
                {v.label && (
                  <span className="mb-2.5 inline-block rounded-full bg-gold/15 px-3 py-[3px] font-display text-[.85rem] tracking-[.05em] text-accent-deep">
                    {tr(v.label, lang)}
                  </span>
                )}
                <VerseBody text={v.text} />
              </div>
            ))}
          </div>

          {prayer.note && (
            <p className="mt-3.5 pl-1 text-[.87rem] leading-[1.8] text-ink-soft">
              <span className="mr-1.5 text-gold" aria-hidden="true">
                ✧
              </span>
              {tr(prayer.note, lang)}
            </p>
          )}

          <div className="mt-4 flex justify-end pr-1">
            <CopyButton prayer={prayer} lang={lang} t={t} />
          </div>
        </div>
      )}
    </div>
  );
}

export default function PrayerSection() {
  const { lang } = useApp();
  const t = PRAYER_TEXT[lang];

  const [catId, setCatId] = useState("all"); // all = ทุกหมวด
  const [openId, setOpenId] = useState(null); // เปิดอ่านได้ทีละบท

  const shown =
    catId === "all"
      ? PRAYER_CATEGORIES
      : PRAYER_CATEGORIES.filter((c) => c.id === catId);
  const total =
    catId === "all"
      ? PRAYER_COUNT
      : shown.reduce((n, c) => n + c.prayers.length, 0);

  function chooseCat(id) {
    setCatId(id);
    setOpenId(null); // เปลี่ยนหมวดแล้วพับบทที่ค้างอยู่
  }

  const chips = [
    { id: "all", emoji: null, label: t.all },
    ...PRAYER_CATEGORIES.map((c) => ({
      id: c.id,
      emoji: c.emoji,
      label: tr(c.name, lang),
    })),
  ];

  return (
    <section className="relative z-[1] mx-auto mt-6 max-w-reading animate-fade-in-lg px-5 pb-10">
      {/* แถบเลือกหมวด — ขึ้นบรรทัดใหม่เอง เห็นครบทุกหมวดโดยไม่ต้องเลื่อนหา */}
      <div role="group" aria-label={t.chooseCat} className="flex flex-wrap justify-center gap-2">
        {chips.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => chooseCat(c.id)}
            aria-pressed={catId === c.id}
            className={`min-h-[40px] whitespace-nowrap rounded-full border px-[15px] py-[7px] text-[.9rem] transition-all duration-200 ${
              catId === c.id
                ? "border-accent-fill bg-accent-fill text-white shadow-accent"
                : "border-cream-deep bg-card-bg text-ink-soft hover:border-accent-deep"
            }`}
          >
            {c.emoji ? `${c.emoji} ${c.label}` : c.label}
          </button>
        ))}
      </div>

      <p className="mt-4 text-[.82rem] tabular-nums text-ink-soft">{t.countLabel(total)}</p>

      {/* รายการบทสวด */}
      <div data-reveal="" className="mt-3 rounded-[22px] border border-cream-deep bg-surface px-[18px] py-1 text-left shadow-card sm:px-[22px]">
        {shown.map((cat, i) => (
          <div key={cat.id} className={i > 0 ? "mt-4" : ""}>
            <div className="flex items-baseline justify-between gap-3 border-b border-cream-deep px-2 pb-3 pt-5">
              <h2 className="font-display text-[1.14rem] font-semibold text-ink">
                <span className="mr-2 text-gold" aria-hidden="true">
                  {cat.emoji}
                </span>
                {tr(cat.name, lang)}
              </h2>
              <span className="flex-none text-[.78rem] tabular-nums text-ink-soft">
                {t.countLabel(cat.prayers.length)}
              </span>
            </div>
            <p className="px-2 pb-1 pt-2.5 text-[.86rem] text-ink-soft">
              {tr(cat.blurb, lang)}
            </p>

            {cat.prayers.map((p, n) => (
              <Prayer
                key={p.id}
                prayer={p}
                index={n + 1}
                lang={lang}
                t={t}
                open={openId === p.id}
                onToggle={() => setOpenId(openId === p.id ? null : p.id)}
              />
            ))}
          </div>
        ))}
      </div>

      <p className="mt-4 text-[.8rem] italic text-ink-soft">{t.scriptNote}</p>
    </section>
  );
}
