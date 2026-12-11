"use client";

/* ส่วนดูดวงด้วยไพ่ป๊อก (เมนูไพ่ทาโร่ถูกแทนด้วย "แชทกับ AI" แล้ว — สำรับทาโร่ยังอยู่ใน lib/tarotDeck.js)
   กดสับไพ่ → อนิเมชันสับ → กางเป็นพัดให้เลือกเอง → ไพ่ที่เลือกบินมาพลิกบนกระดาน */

import { useCallback, useEffect, useRef, useState } from "react";
import AiSection from "./AiSection";
import FanPicker from "./FanPicker";
import ReadingCard from "./ReadingCard";
import { useApp } from "@/context/AppContext";
import { useWallet } from "@/context/WalletContext";
import TokenShort from "./ui/TokenShort";
import { trackEvent } from "@/lib/api";
import { POKER_DECK } from "@/lib/pokerDeck";
import { SPREAD_LABELS, TAROT_DECK } from "@/lib/tarotDeck";
import { tr } from "@/lib/i18n";

const DECKS = { tarot: TAROT_DECK, poker: POKER_DECK };

// สับสำรับ (Fisher–Yates)
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function ReadingSection() {
  const { lang, t, deck } = useApp();
  const { charge } = useWallet();

  const [mode, setMode] = useState(1);            // จำนวนไพ่ที่จะเปิด
  const [phase, setPhase] = useState("idle");     // idle | shuffle | fan | closing
  const [pile, setPile] = useState([]);           // สำรับที่สับแล้ว (กองให้เลือก)
  const [taken, setTaken] = useState(new Set());  // ใบที่ถูกหยิบไปแล้ว
  const [picks, setPicks] = useState([]);         // ไพ่ที่เลือก + ตั้ง/กลับหัว
  const [drawId, setDrawId] = useState(0);        // เปลี่ยนค่า = เริ่มรอบใหม่ (ล้างกล่อง AI)
  const [noTokens, setNoTokens] = useState(false); // โทเคนไม่พอ (เกิดได้เมื่อเปิดระบบคิดเงินแล้ว)
  const [isCharging, setCharging] = useState(false);

  const pickerRef = useRef(null);
  const boardRef = useRef(null);
  const charging = useRef(false); // กันกด "สับไพ่" รัว ๆ แล้วโดนหักโทเคนหลายครั้ง
  const timers = useRef([]);

  // setTimeout ที่ถูกล้างเมื่อเริ่มรอบใหม่/ออกจากหน้า (ไม่ไปเปลี่ยน state หลังคอมโพเนนต์หายไป)
  const later = useCallback((fn, ms) => {
    const id = setTimeout(() => {
      timers.current = timers.current.filter((x) => x !== id);
      fn();
    }, ms);
    timers.current.push(id);
  }, []);
  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);
  useEffect(() => clearTimers, [clearTimers]);

  const reset = useCallback(() => {
    clearTimers();
    setPhase("idle");
    setPile([]);
    setTaken(new Set());
    setPicks([]);
    setDrawId((n) => n + 1);
  }, [clearTimers]);

  // เปลี่ยนสำรับแล้วเริ่มใหม่
  useEffect(() => {
    reset();
  }, [deck, reset]);

  // กดปุ่ม "สับไพ่" → หักโทเคน แล้วโชว์อนิเมชันสับไพ่ ก่อนวางกองให้เลือกเอง
  async function startPick() {
    if (phase === "shuffle" || charging.current) return;

    // คิดเงินตรงนี้ เพราะเป็นจุดที่ผู้ใช้ตัดสินใจดูดวงรอบใหม่
    const action = (deck === "poker" ? "poker" : "tarot") + mode;
    charging.current = true;
    setCharging(true);
    const ok = await charge(action);
    charging.current = false;
    setCharging(false);
    if (!ok) {
      setNoTokens(true);
      return;
    }
    setNoTokens(false);

    reset();
    setPile(shuffle(DECKS[deck]));
    setPhase("shuffle");
    requestAnimationFrame(() =>
      pickerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
    );
    later(() => setPhase("fan"), 780);
  }

  // ผู้ใช้แตะเลือกไพ่หนึ่งใบจากกอง → ย้ายมาที่กระดานแล้วพลิกเผยความหมาย
  function onPick(index, card) {
    if (taken.has(index) || picks.length >= mode) return;

    // ไพ่ทาโร่มีโอกาสกลับหัว ส่วนไพ่ป๊อกไม่มี
    const reversed = card.type === "poker" ? false : Math.random() < 0.35;
    const next = [...picks, { card, reversed }];
    setTaken((prev) => new Set(prev).add(index));
    setPicks(next);

    if (next.length >= mode) {
      trackEvent(deck); // เก็บสถิติการดูดวง
      setPhase("closing");
      later(() => setPhase("idle"), 560);
      later(() => boardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 160);
    }
  }

  function changeMode(next) {
    if (next === mode) return;
    setMode(next);
    reset(); // เปลี่ยนจำนวนไพ่แล้วเริ่มใหม่: ล้างกองและไพ่ที่เลือกไว้
  }

  // ข้อความใต้ปุ่มเลือกจำนวนไพ่
  let hint;
  if (phase === "shuffle" || (phase === "idle" && picks.length === 0)) {
    hint = mode === 1 ? t.hint1 : t.hint3;
  } else if (picks.length >= mode) {
    hint = t.pickDone;
  } else {
    hint = t.pickRemaining.replace("{n}", mode - picks.length);
  }

  const labels = tr(SPREAD_LABELS[mode], lang);

  return (
    <>
      <section className="mx-auto mb-2.5 mt-[30px] max-w-[480px] px-5">
        <div role="group" aria-label={t.modeChooserAria} className="inline-flex gap-1 rounded-full bg-card-bg p-1.5 shadow-deck">
          {[
            { value: 1, label: t.mode1 },
            { value: 3, label: t.mode3 },
          ].map((m) => (
            <button
              key={m.value}
              type="button"
              aria-pressed={mode === m.value}
              onClick={() => changeMode(m.value)}
              className={`min-h-[44px] rounded-full px-[22px] py-2.5 text-base transition-all duration-[250ms] ${
                mode === m.value ? "bg-accent-grad text-white shadow-accent" : "text-ink-soft"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <p className="my-4 text-[.92rem] text-ink-soft" aria-live="polite">{hint}</p>

        {noTokens && <TokenShort className="mb-3.5" />}

        <button
          type="button"
          onClick={startPick}
          disabled={phase === "shuffle" || isCharging}
          aria-busy={isCharging}
          className={`rounded-full bg-accent-grad px-[42px] py-3.5 font-display text-[1.25rem] text-white shadow-accent-lg [transition:transform_.15s_ease,box-shadow_.2s_ease] enabled:hover:-translate-y-0.5 enabled:hover:shadow-accent-xl enabled:active:translate-y-0 enabled:active:scale-[.97] ${
            phase === "shuffle" ? "animate-wiggle" : ""
          }`}
        >
          <span>{t.draw}</span> ✨
        </button>
      </section>

      <div ref={pickerRef}>
        <FanPicker cards={pile} phase={phase} taken={taken} onPick={onPick} />
      </div>

      <section
        ref={boardRef}
        className="mx-auto flex max-w-board flex-wrap items-start justify-center gap-[22px] px-5 pb-[60px] pt-[34px]"
      >
        {picks.map((item, i) => (
          <ReadingCard
            key={`${drawId}-${i}`}
            item={item}
            label={labels[i]}
            revealDelay={260}
          />
        ))}
      </section>

      <AiSection key={drawId} picks={picks} deck={deck} />
    </>
  );
}
