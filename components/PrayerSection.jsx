"use client";

/* บทสวดมนต์ เสริมดวง — ค้นหาจากชื่อ · เลือกหมวดด้วยชิป · แตะการ์ดเพื่อกางอ่าน (ทีละบท)
   ตัวคาถาอยู่ในแผ่นอ่านตัวใหญ่ ระยะบรรทัดโปร่ง · ข้อมูลทั้งหมดอยู่ใน lib/prayers.js (ใช้ออฟไลน์ได้) */

import { Fragment, useId, useMemo, useState } from "react";
import { BookOpen, Check, ChevronDown, Coins, Copy, HandHeart, Heart, Library, Search, SearchX, ShieldCheck, Sparkles, X } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { PRAYER_CATEGORIES, PRAYER_COUNT, PRAYER_TEXT } from "@/lib/prayers";
import { tr } from "@/lib/i18n";
import { Button, Card, Chip } from "./ui/kit";

// ไอคอนประจำหมวด (แทน emoji เดิม)
const CAT_ICON = { all: Library, fate: Sparkles, wealth: Coins, charm: Heart, worship: HandHeart, protect: ShieldCheck };
const iconOf = (id) => CAT_ICON[id] || BookOpen;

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
// (ใช้ nowrap แทน keep-all — Chrome ยังตัดคำไทยตามพจนานุกรมแม้ตั้ง keep-all)

// ไม้ยมก / ไปยาลน้อย ต้องอยู่ติดคำหน้าเสมอ ห้ามหลุดไปขึ้นบรรทัดใหม่
const CLING = ["ๆ", "ฯ"];

function tokenize(text) {
  const out = [];
  for (const tok of text.split(" ")) {
    if (!tok) continue; // ช่องว่างซ้อนในต้นฉบับ
    // เชื่อมด้วย non-breaking space ( ) กว้างเท่าช่องว่างปกติแต่ไม่ตัดบรรทัด
    if (CLING.includes(tok) && out.length) out[out.length - 1] += " " + tok;
    else out.push(tok);
  }
  return out;
}

function Phrase({ text }) {
  return tokenize(text).map((tok, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span className={tok.length <= KEEP_MAX ? "whitespace-nowrap" : undefined}>{tok}</span>
    </Fragment>
  ));
}

/* หนึ่งท่อนคาถา : แยกเป็นย่อหน้าตามบรรทัดในต้นฉบับ
   บรรทัดที่มี " — " คือคำกำกับชื่อคาถา แยกออกมาแสดงเป็นตัวเล็กต่อท้ายวรรคนั้น */
function VerseBody({ text }) {
  const paras = text.split("\n");

  return paras.map((raw, i) => {
    const line = raw.trim();
    if (!line) return <div key={i} className="h-4" />; // บรรทัดว่าง = เว้นช่วง

    const [chant, tag] = line.split(" — ");
    return (
      <p key={i} className={`text-[1.16rem] leading-[2.05] text-ink [overflow-wrap:break-word] [text-rendering:optimizeLegibility] sm:text-[1.24rem] ${i > 0 ? "mt-1" : ""}`}>
        <Phrase text={chant} />
        {tag && <span className="ml-2 text-sm2 italic text-ink-soft [word-break:keep-all]">— {tag}</span>}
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
  const [state, setState] = useState("idle"); // idle | done | fail

  async function copy() {
    try {
      await navigator.clipboard.writeText(plainText(prayer, lang));
      setState("done");
      navigator.vibrate?.(10);
    } catch {
      // เบราว์เซอร์ไม่ให้สิทธิ์คลิปบอร์ด
      setState("fail");
    }
    setTimeout(() => setState("idle"), 1800);
  }

  return (
    <>
      <Button size="sm" variant="secondary" icon={state === "done" ? Check : Copy} onClick={copy}>
        {state === "done" ? t.copied : t.copy}
      </Button>
      <span className="sr-only-live" role="status">
        {state === "done" ? t.copied : state === "fail" ? t.copyFail : ""}
      </span>
    </>
  );
}

function Prayer({ prayer, index, lang, t, open, onToggle }) {
  const uid = useId().replace(/:/g, "");
  return (
    <li className={`rounded-[20px] bg-card-bg shadow-e1 backdrop-blur-xl transition-shadow duration-300 ${open ? "shadow-e2" : ""}`}>
      <h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={`${uid}-body`}
          id={`${uid}-head`}
          className="group flex min-h-[60px] w-full items-center gap-3 rounded-[20px] px-4 py-3 text-left transition-colors duration-200 hover:bg-hover/60 sm:px-5"
        >
          <span className="w-6 flex-none font-display text-caption tabular-nums text-ink-soft">{String(index).padStart(2, "0")}</span>
          <span className="flex-1 font-display text-h3 text-ink">{tr(prayer.name, lang)}</span>
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 flex-none items-center justify-center rounded-full transition-[transform,background-color,color] duration-300 ease-out ${
              open ? "rotate-180 bg-inverse text-on-inverse" : "bg-raised/80 text-ink-soft shadow-e1 group-hover:text-ink"
            }`}
          >
            <ChevronDown className="h-4 w-4" strokeWidth={2.2} />
          </span>
        </button>
      </h3>

      {/* กาง/พับด้วย grid-template-rows (0fr → 1fr) ให้ความสูงลื่น · พับแล้ว invisible = ไม่โฟกัส/ไม่ถูกอ่าน */}
      <div
        id={`${uid}-body`}
        className={`grid transition-[grid-template-rows,visibility] duration-300 ease-out ${open ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]"}`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="px-4 pb-5 pt-1 sm:px-5 sm:pb-6">
            {prayer.lead && (
              <p className="mb-4 whitespace-pre-line border-l-2 border-gold/60 pl-3.5 text-sm2 italic text-ink-soft">{tr(prayer.lead, lang)}</p>
            )}

            {/* ตัวคาถา — แผ่นอ่าน ตัวใหญ่ ระยะบรรทัดโปร่ง อ่านตามได้สบาย */}
            <div lang="th" data-verse="" className="rounded-[18px] bg-raised/75 px-5 py-5 shadow-e1 sm:px-7 sm:py-6">
              {prayer.verses.map((v, i) => (
                <div key={i} className={i > 0 ? "mt-6 border-t border-line pt-5" : ""}>
                  {v.label && (
                    <span lang={lang} className="mb-3 inline-block rounded-full bg-gold/20 px-3 py-[3px] font-display text-caption font-semibold text-ink">
                      {tr(v.label, lang)}
                    </span>
                  )}
                  <div className="max-w-[62ch]">
                    <VerseBody text={v.text} />
                  </div>
                </div>
              ))}
            </div>

            {prayer.note && (
              <p className="mt-4 flex gap-2 pl-1 text-sm2 text-ink-soft">
                <Sparkles aria-hidden="true" className="mt-1 h-3.5 w-3.5 flex-none text-[#a4650a] dark:text-gold" strokeWidth={2} />
                <span>{tr(prayer.note, lang)}</span>
              </p>
            )}

            <div className="mt-4 flex justify-end">
              <CopyButton prayer={prayer} lang={lang} t={t} />
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}

export default function PrayerSection() {
  const { lang } = useApp();
  const t = PRAYER_TEXT[lang];

  const [catId, setCatId] = useState("all"); // all = ทุกหมวด
  const [openId, setOpenId] = useState(null); // เปิดอ่านได้ทีละบท
  const [query, setQuery] = useState("");

  // ค้นจากชื่อบท (ภาษาที่เลือก + ไทย + อังกฤษ) — ไม่สนตัวพิมพ์เล็ก/ใหญ่
  const q = query.trim().toLowerCase();
  const matches = useMemo(() => {
    const hit = (p) => !q || [tr(p.name, lang), p.name.th, p.name.en].some((s) => s && s.toLowerCase().includes(q));
    return PRAYER_CATEGORIES.map((c) => ({ ...c, prayers: c.prayers.filter(hit) }));
  }, [q, lang]);

  const shown = matches.filter((c) => (catId === "all" || c.id === catId) && c.prayers.length);
  const total = shown.reduce((n, c) => n + c.prayers.length, 0);
  const countIn = (id) => (id === "all" ? (q ? matches.reduce((n, c) => n + c.prayers.length, 0) : PRAYER_COUNT) : matches.find((c) => c.id === id).prayers.length);

  function chooseCat(id) {
    setCatId(id);
    setOpenId(null); // เปลี่ยนหมวดแล้วพับบทที่ค้างอยู่
  }

  const chips = [{ id: "all", label: t.all }, ...PRAYER_CATEGORIES.map((c) => ({ id: c.id, label: tr(c.name, lang) }))];

  return (
    <section className="relative z-[1] mx-auto w-full max-w-[1080px] px-5 pb-12 sm:px-8 motion-safe:animate-fade-in-lg">
      <div className="mx-auto max-w-[760px] text-left">
        {/* ค้นหา */}
        <div className="flex min-h-[52px] items-center gap-2 rounded-full bg-field pl-4 pr-1.5 shadow-e1 transition-shadow focus-within:ring-2 focus-within:ring-[#c27c0e]/50">
          <Search aria-hidden="true" className="h-[18px] w-[18px] flex-none text-ink-soft" strokeWidth={1.9} />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpenId(null);
            }}
            aria-label={t.search}
            placeholder={t.searchPlaceholder}
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent py-3 text-body text-ink outline-none placeholder:text-ink-soft focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={t.clearSearch}
              className="flex h-10 w-10 flex-none items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-hover hover:text-ink"
            >
              <X aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} />
            </button>
          )}
        </div>

        {/* แถบเลือกหมวด — มือถือเลื่อนแนวนอน · จอใหญ่ขึ้นบรรทัดใหม่เอง */}
        <div
          role="group"
          aria-label={t.chooseCat}
          className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-2 pt-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {chips.map((c) => {
            const n = countIn(c.id);
            return (
              <Chip key={c.id} selected={catId === c.id} icon={iconOf(c.id)} onClick={() => chooseCat(c.id)}>
                {c.label}
                <span className="ml-0.5 text-caption tabular-nums opacity-70">{n}</span>
              </Chip>
            );
          })}
        </div>

        <p className="mt-2 text-caption tabular-nums text-ink-soft" aria-live="polite">
          {t.countLabel(total)}
        </p>

        {/* รายการบทสวด */}
        {shown.length === 0 ? (
          <Card className="mt-4 flex flex-col items-center py-12 text-center">
            <SearchX aria-hidden="true" className="h-9 w-9 text-ink-soft" strokeWidth={1.6} />
            <p className="mt-3 text-body text-ink">{t.noResults}</p>
            <Button size="sm" className="mt-4" icon={X} onClick={() => setQuery("")}>
              {t.clearSearch}
            </Button>
          </Card>
        ) : (
          <div className="mt-4 flex flex-col gap-7">
            {shown.map((cat) => {
              const Icon = iconOf(cat.id);
              return (
                <section key={cat.id} aria-labelledby={`cat-${cat.id}`} data-reveal="">
                  <div className="mb-3 flex items-center gap-3 px-1">
                    <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-[13px] bg-gold/20 text-[#a4650a] shadow-e1 dark:text-gold">
                      <Icon className="h-5 w-5" strokeWidth={1.9} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 id={`cat-${cat.id}`} className="flex items-center gap-2 font-display text-h2 text-ink">
                        {tr(cat.name, lang)}
                        <span className="rounded-full bg-raised/80 px-2 py-0.5 font-body text-caption font-medium tabular-nums text-ink-soft shadow-e1">
                          {t.countLabel(cat.prayers.length)}
                        </span>
                      </h2>
                      <p className="text-sm2 text-ink-soft">{tr(cat.blurb, lang)}</p>
                    </div>
                  </div>
                  <ul className="flex flex-col gap-2.5">
                    {cat.prayers.map((p) => (
                      <Prayer
                        key={p.id}
                        prayer={p}
                        index={PRAYER_CATEGORIES.find((c) => c.id === cat.id).prayers.indexOf(p) + 1}
                        lang={lang}
                        t={t}
                        open={openId === p.id}
                        onToggle={() => setOpenId(openId === p.id ? null : p.id)}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}

        <p className="mt-6 text-caption italic text-ink-soft">{t.scriptNote}</p>
      </div>
    </section>
  );
}
