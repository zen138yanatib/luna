"use client";

/* หน้าดูไพ่ (ทาโรต์ / ไพ่ป๊อก — สลับสำรับที่ DeckHeader)
   เลือกจำนวนไพ่ → กด "สับไพ่" (หักโทเคน) → อนิเมชันสับ → กางเป็นพัดให้เลือกเอง
   → ไพ่ที่เลือกบินไปวางในช่อง (อดีต/ปัจจุบัน/อนาคต) → ครบแล้วพลิกเปิดทีละใบ → ให้ AI ทำนายต่อได้ */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { RotateCcw, Shuffle } from "lucide-react";
import AiSection from "./AiSection";
import FanPicker from "./FanPicker";
import ReadingCard, { CARD_RATIO, buzz } from "./ReadingCard";
import CardBack from "./cards/CardBack";
import { SavedToHistory } from "./history/HistoryHost";
import { ShareButton } from "./share/ShareSheet";
import { reducedMotion } from "./fx/motion";
import { colorOf } from "./shell/navItems";
import { Button, Card, Chip, Segmented } from "./ui/kit";
import TokenShort from "./ui/TokenShort";
import { useApp } from "@/context/AppContext";
import { useWallet } from "@/context/WalletContext";
import { trackEvent } from "@/lib/api";
import { readingData, saveHistory, updateHistory } from "@/lib/historyApi";
import { CARDS_TEXT } from "@/lib/cardsText";
import { POKER_DECK } from "@/lib/pokerDeck";
import { SPREAD_LABELS, TAROT_DECK } from "@/lib/tarotDeck";
import { tr } from "@/lib/i18n";

const DECKS = { tarot: TAROT_DECK, poker: POKER_DECK };
const SHUFFLE_MS = 1000;
const FLY_MS = 560;

// สับสำรับ (Fisher–Yates)
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ไพ่ที่กำลังบินจากพัดไปช่องวาง (ชั้นลอยเหนือหน้า ใช้ Web Animations)
function Flight({ f, tone, onDone }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const dx = f.to.x - f.from.x;
    const dy = f.to.y - f.from.y;
    const s = f.to.w / f.from.w;
    const anim = el.animate(
      [
        { transform: `translate(0px,0px) rotate(${f.from.rot}deg) scale(1)` },
        { transform: `translate(${dx * 0.45}px,${dy * 0.45 - 46}px) rotate(${f.from.rot * 0.3}deg) scale(${(1 + s) / 2 + 0.12})`, offset: 0.5 },
        { transform: `translate(${dx}px,${dy}px) rotate(0deg) scale(${s})` },
      ],
      { duration: FLY_MS, easing: "cubic-bezier(.3,.7,.2,1)", fill: "forwards" }
    );
    anim.onfinish = () => onDone(f.id);
    return () => anim.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <span
      ref={ref}
      className="absolute"
      style={{ left: f.from.x - f.from.w / 2, top: f.from.y - f.from.h / 2, width: f.from.w, height: f.from.h, transform: `rotate(${f.from.rot}deg)` }}
    >
      <CardBack tone={tone} className="h-full w-full rounded-[10px] shadow-e3" />
    </span>
  );
}

// กองไพ่ตอนยังไม่เริ่ม — ชวนให้ตั้งคำถามแล้วสับ
function IdleDeck({ tone, ratio, c }) {
  return (
    <div className="flex flex-col items-center py-6 text-center sm:py-10">
      <div aria-hidden="true" className="pile-float relative w-[92px] sm:w-[112px]" style={{ aspectRatio: `1 / ${ratio}` }}>
        <span className="card-halo" />
        {[-9, -4, 3, 0].map((r, i) => (
          <span key={i} className="absolute inset-0" style={{ transform: `translate(${(i - 1.5) * 3}px, ${-i * 2}px) rotate(${r}deg)` }}>
            <CardBack tone={tone} motif={i === 3} className="h-full w-full rounded-[12px]" />
          </span>
        ))}
      </div>
      <h2 className="mt-7 font-display text-h2 text-ink">{c.idleTitle}</h2>
      <p className="mt-1 max-w-[42ch] text-sm2 text-ink-soft">{c.idleBody}</p>
    </div>
  );
}

export default function ReadingSection() {
  const { lang, deck } = useApp();
  const { charge, wallet } = useWallet();
  const c = CARDS_TEXT[lang];
  const tone = deck === "poker" ? "poker" : "tarot";
  const ratio = CARD_RATIO[tone];
  const color = colorOf(deck);

  const [mode, setMode] = useState(1);            // จำนวนไพ่ที่จะเปิด
  const [phase, setPhase] = useState("idle");     // idle | shuffle | fan | closing | done
  const [pile, setPile] = useState([]);           // สำรับที่สับแล้ว (กองให้เลือก)
  const [taken, setTaken] = useState(new Set());  // ใบที่ถูกหยิบไปแล้ว
  const [picks, setPicks] = useState([]);         // ไพ่ที่เลือก + ตั้ง/กลับหัว
  const [landed, setLanded] = useState(0);        // จำนวนใบที่บินถึงช่องแล้ว
  const [flights, setFlights] = useState([]);
  const [drawId, setDrawId] = useState(0);        // เปลี่ยนค่า = เริ่มรอบใหม่ (ล้างกล่อง AI)
  const [noTokens, setNoTokens] = useState(false); // โทเคนไม่พอ (เกิดได้เมื่อเปิดระบบคิดเงินแล้ว)
  const [isCharging, setCharging] = useState(false);
  const [wide, setWide] = useState(true);         // จอกว้าง (md+) = ผล 3 ใบเรียงเป็นแถว
  const [touch, setTouch] = useState(false);      // จอสัมผัส → คำแนะนำแบบ "ปัด/แตะ"
  const [seen, setSeen] = useState(0);            // มือถือ: ใบที่ปัดไปถึงแล้ว (เปิดเมื่อเห็น)
  const [slide, setSlide] = useState(0);
  const [historyId, setHistoryId] = useState(null); // แถวในประวัติของรอบนี้ (บันทึกอัตโนมัติเมื่อเปิดไพ่ครบ)
  const [aiText, setAiText] = useState("");

  const stageRef = useRef(null);
  const shuffleBtn = useRef(null);
  const slotRefs = useRef([]);
  const stripRef = useRef(null);
  const charging = useRef(false); // กันกด "สับไพ่" รัว ๆ แล้วโดนหักโทเคนหลายครั้ง
  const timers = useRef([]);
  const flightSeq = useRef(0);
  const pickCount = useRef(0); // นับใบที่เลือกทันที (กันแตะรัว ๆ ก่อน state อัปเดต)
  const savedDraw = useRef(-1); // รอบที่บันทึกลงประวัติแล้ว (กันบันทึกซ้ำ)
  const historyRef = useRef({ draw: -1, id: null, ai: "" });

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

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const on = () => {
      setWide(mq.matches);
      setTouch(!!window.matchMedia("(pointer: coarse)").matches);
    };
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const reset = useCallback(() => {
    clearTimers();
    setPhase("idle");
    setPile([]);
    setTaken(new Set());
    setPicks([]);
    pickCount.current = 0;
    setLanded(0);
    setFlights([]);
    setSeen(0);
    setSlide(0);
    setHistoryId(null);
    setAiText("");
    setDrawId((n) => n + 1);
  }, [clearTimers]);

  // เปลี่ยนสำรับแล้วเริ่มใหม่
  useEffect(() => {
    reset();
  }, [deck, reset]);

  const smooth = () => (reducedMotion() ? "auto" : "smooth");

  // กดปุ่ม "สับไพ่" → หักโทเคน แล้วโชว์อนิเมชันสับไพ่ ก่อนกางพัดให้เลือกเอง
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
    requestAnimationFrame(() => stageRef.current?.scrollIntoView({ behavior: smooth(), block: "nearest" }));
    later(() => setPhase("fan"), reducedMotion() ? 0 : SHUFFLE_MS);
  }

  // ผู้ใช้เลือกไพ่หนึ่งใบจากพัด → บินไปช่องวาง
  function onPick(index, card, from) {
    if (phase !== "fan" || taken.has(index) || pickCount.current >= mode) return;
    pickCount.current += 1;

    // ไพ่ทาโร่มีโอกาสกลับหัว ส่วนไพ่ป๊อกไม่มี
    const reversed = card.type === "poker" ? false : Math.random() < 0.35;
    const slot = pickCount.current - 1;
    setTaken((prev) => new Set(prev).add(index));
    setPicks((prev) => [...prev, { card, reversed }]);
    buzz(12);

    // โหลดรูปหน้าไพ่ทาโรต์ล่วงหน้า ตอนพลิกจะได้ไม่ว่าง (ไพ่ป๊อกวาดเป็น SVG ไม่ต้องโหลด)
    if (card.type !== "poker") {
      const img = new Image();
      img.src = "/assets/tarot/" + String(card.n).padStart(2, "0") + ".jpg";
    }

    const target = slotRefs.current[slot]?.getBoundingClientRect();
    if (!from || !target || reducedMotion()) setLanded((n) => n + 1);
    else {
      const to = { x: target.left + target.width / 2, y: target.top + target.height / 2, w: target.width };
      setFlights((fs) => [...fs, { id: ++flightSeq.current, from, to }]);
    }

    if (pickCount.current >= mode) trackEvent(deck); // เก็บสถิติการดูดวง
  }

  const onLanded = useCallback((id) => {
    setFlights((fs) => fs.filter((f) => f.id !== id));
    setLanded((n) => n + 1);
  }, []);

  // ครบทุกใบและบินถึงช่องแล้ว → เก็บพัด แล้วเปิดผล
  useEffect(() => {
    if (phase !== "fan" || picks.length < mode || landed < mode) return;
    const rm = reducedMotion();
    later(() => setPhase("closing"), rm ? 0 : 260);
    later(() => {
      setPhase("done");
      // ผลสูงกว่าจอ → ชิดบน · พอดีจอ → เลื่อนเท่าที่จำเป็น
      requestAnimationFrame(() => {
        const el = stageRef.current;
        if (el) el.scrollIntoView({ behavior: smooth(), block: el.offsetHeight > window.innerHeight - 90 ? "start" : "nearest" });
      });
    }, rm ? 0 : 620);
  }, [phase, picks.length, landed, mode, later]);

  // เปิดไพ่ครบแล้ว → บันทึกลงประวัติ (ครั้งเดียวต่อรอบ) · คำทำนาย AI ที่ได้ก่อนบันทึกเสร็จถูกแนบไปด้วย
  useEffect(() => {
    if (phase !== "done" || picks.length < mode || savedDraw.current === drawId) return;
    savedDraw.current = drawId;
    historyRef.current = { draw: drawId, id: null, ai: "" };
    saveHistory({ type: deck === "poker" ? "poker" : "tarot", data: readingData(picks), lang }).then((item) => {
      const h = historyRef.current;
      if (!item || h.draw !== drawId) return;
      h.id = item.id;
      setHistoryId(item.id);
      if (h.ai) updateHistory(item.id, { aiText: h.ai });
    });
  }, [phase, picks, mode, drawId, deck, lang]);

  function onAiDone(text) {
    setAiText(text);
    const h = historyRef.current;
    if (h.draw !== drawId) return;
    h.ai = text;
    if (h.id) updateHistory(h.id, { aiText: text });
  }

  function changeMode(next) {
    if (next === mode) return;
    setMode(next);
    reset(); // เปลี่ยนจำนวนไพ่แล้วเริ่มใหม่: ล้างกองและไพ่ที่เลือกไว้
  }

  function startOver() {
    reset();
    requestAnimationFrame(() => {
      shuffleBtn.current?.focus({ preventScroll: true });
      shuffleBtn.current?.scrollIntoView({ behavior: smooth(), block: "center" });
    });
  }

  // มือถือ: ผล 3 ใบปัดซ้าย-ขวา — จำใบที่เห็นอยู่ (ใบที่ยังไม่เคยเห็นจะรอพลิกตอนปัดไปถึง)
  function onStripScroll() {
    const el = stripRef.current;
    if (!el) return;
    const w = el.firstElementChild?.getBoundingClientRect().width || el.clientWidth;
    const i = Math.max(0, Math.min(mode - 1, Math.round(el.scrollLeft / (w + 12))));
    setSlide(i);
    setSeen((s) => Math.max(s, i));
  }
  function goSlide(i) {
    const el = stripRef.current;
    const item = el?.children[i];
    if (!el || !item) return;
    el.scrollTo({ left: item.offsetLeft - el.offsetLeft - (el.clientWidth - item.clientWidth) / 2, behavior: smooth() });
  }

  // ข้อความใต้แถบควบคุม
  let hint;
  if (phase === "shuffle") hint = c.shuffling;
  else if (phase === "fan") hint = picks.length >= mode ? c.allChosen : c.pickMore(mode - picks.length);
  else if (phase === "closing" || phase === "done") hint = c.allChosen;
  else hint = mode === 1 ? c.hint1 : c.hint3;

  const action = (deck === "poker" ? "poker" : "tarot") + mode;
  const cost = wallet?.enabled ? wallet?.costs?.[action] : 0;
  const labels = tr(SPREAD_LABELS[mode], lang);
  const picking = phase === "shuffle" || phase === "fan" || phase === "closing";
  const slotW = wide ? 66 : 54;

  return (
    <div className="mx-auto w-full max-w-[1080px] overflow-x-clip px-5 pb-12 text-left sm:px-8" style={{ "--deck-glow": color.glow }}>
      {/* แถบควบคุม: จำนวนไพ่ + ปุ่มสับไพ่ (ปุ่มหลักปุ่มเดียวของหน้า) */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <Segmented
          label={c.spreadAria}
          value={mode}
          onChange={changeMode}
          options={[
            { id: 1, label: c.spread1 },
            { id: 3, label: c.spread3 },
          ]}
        />
        <Button
          ref={shuffleBtn}
          variant="primary"
          size="lg"
          icon={Shuffle}
          loading={isCharging}
          onClick={startPick}
          disabled={phase === "shuffle" || isCharging}
          data-shuffle=""
        >
          {c.shuffle}
        </Button>
      </div>
      <p className="mt-3 text-sm2 text-ink-soft" aria-live="polite">
        {hint}
        {cost > 0 && phase === "idle" && <span className="tabular-nums"> · {c.cost(cost)}</span>}
      </p>
      {noTokens && <TokenShort className="mt-3 !justify-start" />}

      <div ref={stageRef} className="scroll-mt-[84px]">
        {phase === "idle" && <IdleDeck tone={tone} ratio={ratio} c={c} />}

        {picking && (
          <div className="mt-5">
            {/* ช่องวางไพ่ */}
            <ol aria-label={c.slotsAria} className="flex items-start justify-center gap-4 sm:gap-6">
              {Array.from({ length: mode }, (_, i) => {
                const filled = i < landed;
                return (
                  <li key={i} className="flex flex-col items-center gap-1.5">
                    <span
                      ref={(el) => (slotRefs.current[i] = el)}
                      className={`relative block rounded-[10px] ${filled ? "" : "slot-frame"}`}
                      style={{ width: slotW, height: Math.round(slotW * ratio) }}
                    >
                      {filled && <CardBack tone={tone} className="slot-land h-full w-full rounded-[10px] shadow-e2" />}
                      {!filled && <span className="sr-only">{c.slotEmpty}</span>}
                    </span>
                    <span className="text-caption font-medium text-ink-soft">{labels[i]}</span>
                  </li>
                );
              })}
            </ol>

            <div className="relative -mx-5 mt-3 sm:mx-0">
              <FanPicker cards={pile} phase={phase === "shuffle" ? "shuffle" : phase === "closing" ? "closing" : "fan"} taken={taken} onPick={onPick} tone={tone} ratio={ratio} />
            </div>
            {phase === "fan" && <p className="mt-1 text-center text-caption text-ink-soft">{touch || !wide ? c.pickHow : c.pickHowPointer}</p>}
          </div>
        )}

        {phase === "done" && picks.length > 0 && (
          <section aria-label={c.resultsAria} className="mt-6">
            {mode === 1 ? (
              <Card pad="p-6 sm:p-8 md:p-10" className="mx-auto max-w-[900px]">
                <ReadingCard key={`${drawId}-0`} item={picks[0]} label={labels[0]} deck={deck} layout="single" revealDelay={220} />
              </Card>
            ) : wide ? (
              <div className="grid grid-cols-3 gap-4 lg:gap-5">
                {picks.map((item, i) => (
                  <Card key={`${drawId}-${i}`} pad="p-5 lg:p-6">
                    <ReadingCard item={item} label={labels[i]} deck={deck} revealDelay={220 + i * 420} />
                  </Card>
                ))}
              </div>
            ) : (
              <>
                <div
                  ref={stripRef}
                  onScroll={onStripScroll}
                  tabIndex={0}
                  role="region"
                  aria-label={c.resultsAria}
                  className="results-strip -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2"
                >
                  {picks.map((item, i) => (
                    <Card key={`${drawId}-${i}`} pad="p-5" className="w-[84%] flex-none snap-center">
                      {i <= seen ? (
                        <ReadingCard item={item} label={labels[i]} deck={deck} revealDelay={i === 0 ? 220 : 120} />
                      ) : (
                        <div className="flex flex-col items-center gap-5">
                          <CardBack tone={tone} className="card-face-shadow w-[164px] rounded-[16px]" style={{ aspectRatio: `1 / ${ratio}` }} />
                          <p className="text-overline uppercase text-ink-soft">{labels[i]}</p>
                        </div>
                      )}
                    </Card>
                  ))}
                </div>
                <div className="mt-3 flex justify-center gap-2">
                  {labels.map((l, i) => (
                    <Chip key={l} selected={slide === i} onClick={() => goSlide(i)} aria-label={c.showCard(l)}>
                      {l}
                    </Chip>
                  ))}
                </div>
              </>
            )}

            <AiSection
              key={drawId}
              picks={picks}
              deck={deck}
              onDone={onAiDone}
              extra={
                <>
                  <ShareButton size="lg" getEntry={() => ({ type: deck === "poker" ? "poker" : "tarot", data: readingData(picks), aiText })} />
                  <Button variant="secondary" size="lg" icon={RotateCcw} onClick={startOver} data-reset="">
                    {c.reset}
                  </Button>
                </>
              }
            />
            <SavedToHistory id={historyId} className="mt-4" />
          </section>
        )}
      </div>

      {/* ไพ่ที่กำลังบิน */}
      {flights.length > 0 && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[70]">
          {flights.map((f) => (
            <Flight key={f.id} f={f} tone={tone} onDone={onLanded} />
          ))}
        </div>
      )}
    </div>
  );
}
