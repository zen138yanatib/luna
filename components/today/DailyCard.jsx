"use client";

/* ไพ่ประจำวัน — คว่ำไว้ก่อน แตะเพื่อพลิก (ฟรี ไม่ใช้โทเคน) · วันเดียวกันได้ใบเดิม · จำว่าเปิดแล้วไว้ในเครื่อง */

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Gift, WandSparkles } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { TODAY_TEXT } from "@/lib/todayText";
import { tarotArt } from "@/lib/tarotDeck";
import { tr } from "@/lib/i18n";
import { reducedMotion } from "../fx/motion";
import { Button, Card, SectionTitle } from "../ui/kit";
import { dailyCard, useRevealed } from "./todayLogic";
import { SavedToHistory } from "../history/HistoryHost";
import { ShareButton } from "../share/ShareSheet";
import { saveHistory } from "@/lib/historyApi";
import DailyCardAi from "../membership/DailyCardAi";

// หลังไพ่: กรมท่าเข้ม เส้นทองสองชั้น จันทร์เสี้ยวกลางใบ (เหมือนกันทั้งสองธีม — เป็น "วัตถุ")
function CardBack() {
  return (
    <span aria-hidden="true" className="absolute inset-0 overflow-hidden rounded-[18px] bg-[linear-gradient(160deg,#2d1b69_0%,#1a1145_55%,#0e1638_100%)] shadow-[0_24px_50px_-18px_rgba(44,20,110,.75)]">
      <span className="absolute inset-[9px] rounded-[12px] border border-[#f5b13d]/55" />
      <span className="absolute inset-[14px] rounded-[9px] border border-[#f5b13d]/25" />
      <span className="absolute inset-0 bg-[radial-gradient(rgba(255,226,138,.35)_1px,transparent_1.4px)] [background-size:14px_14px] opacity-40" />
      <svg viewBox="0 0 100 100" className="absolute left-1/2 top-1/2 h-[46%] w-[46%] -translate-x-1/2 -translate-y-1/2">
        <defs>
          <radialGradient id="todayBackHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(255,214,140,.45)" />
            <stop offset="100%" stopColor="rgba(255,214,140,0)" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="48" fill="url(#todayBackHalo)" />
        <circle cx="50" cy="50" r="30" fill="none" stroke="#f5b13d" strokeOpacity=".7" strokeWidth="1" />
        <circle cx="50" cy="50" r="36" fill="none" stroke="#f5b13d" strokeOpacity=".35" strokeWidth=".8" strokeDasharray="2 3" />
        <path d="M58 30a21 21 0 1 0 0 40 17 17 0 1 1 0-40z" fill="#ffe1a0" />
        {[
          [50, 8],
          [50, 92],
          [8, 50],
          [92, 50],
        ].map(([x, y]) => (
          <path key={`${x}-${y}`} d={`M${x} ${y - 4}l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2z`} fill="#f5b13d" />
        ))}
      </svg>
    </span>
  );
}

export default function DailyCard({ email, dayKey }) {
  const { lang, setDeck } = useApp();
  const tx = TODAY_TEXT[lang];
  const { card, reversed } = dailyCard(email, dayKey);
  const [revealed, reveal] = useRevealed(email, dayKey);
  const [animating, setAnimating] = useState(false);
  const [live, setLive] = useState("");
  const [historyId, setHistoryId] = useState(null);
  const tiltRef = useRef(null);
  const nameRef = useRef(null);

  const name = tr(card.name, lang);
  const pos = reversed ? tx.reversed : tx.upright;

  // เปลี่ยนวัน (เปิดค้างข้ามคืน) → ไพ่ใบใหม่ ไม่ต้องเล่นอนิเมชัน
  useEffect(() => setAnimating(false), [dayKey]);

  const onReveal = () => {
    navigator.vibrate?.(12);
    setAnimating(!reducedMotion());
    reveal();
    setLive(tx.announce(name, pos));
    // บันทึกลงประวัติ (วันละแถว — เซิร์ฟเวอร์กันซ้ำให้)
    saveHistory({ type: "daily", data: { id: card.n, r: reversed, day: dayKey }, lang }).then((item) => item && setHistoryId(item.id));
    // ย้ายโฟกัสไปที่ชื่อไพ่ (ปุ่มหลังไพ่หายไปแล้ว)
    setTimeout(() => nameRef.current?.focus({ preventScroll: true }), reducedMotion() ? 0 : 500);
  };

  // เอียงตามเมาส์ (เฉพาะอุปกรณ์ที่มีเมาส์ และไม่ได้ขอลดการเคลื่อนไหว)
  const canTilt = () => typeof window !== "undefined" && window.matchMedia?.("(hover: hover) and (pointer: fine)").matches && !reducedMotion();
  const onMove = (e) => {
    const el = tiltRef.current;
    if (!el || !canTilt()) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--ry", `${(x * 14).toFixed(2)}deg`);
    el.style.setProperty("--rx", `${(-y * 12).toFixed(2)}deg`);
  };
  const onLeave = () => {
    const el = tiltRef.current;
    if (!el) return;
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--rx", "0deg");
  };

  const ready = revealed !== null;
  const size = "h-[318px] w-[184px] sm:h-[358px] sm:w-[207px]";

  return (
    <Card as="section" aria-labelledby="today-card-title" className="relative flex h-full flex-col overflow-hidden" data-today-card>
      {/* แสงพื้นหลังจาง ๆ ในสีหมวดไพ่ */}
      <span aria-hidden="true" className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[130%] -translate-x-1/2 bg-[radial-gradient(closest-side,rgba(139,92,246,.16),transparent)]" />

      <SectionTitle
        overline={tx.cardOverline}
        title={<span id="today-card-title">{tx.cardTitle}</span>}
        action={
          <span className="inline-flex flex-none items-center gap-1.5 rounded-full bg-raised/80 px-3 py-1.5 text-caption font-medium text-ink-soft shadow-e1">
            <Gift aria-hidden="true" className="h-3.5 w-3.5 text-[#7c4ddf] dark:text-[#b69cff]" strokeWidth={2} />
            {tx.free}
          </span>
        }
        className="relative"
      />

      <div className="relative flex flex-1 flex-col items-center">
        {/* เวทีไพ่ */}
        <div className="today-stage relative mt-2 flex justify-center py-3" onPointerMove={onMove} onPointerLeave={onLeave}>
          <span aria-hidden="true" className="today-glow pointer-events-none absolute left-1/2 top-1/2 h-[118%] w-[170%] -translate-x-1/2 -translate-y-1/2 rounded-full" />
          <div ref={tiltRef} className="today-tilt relative">
            <div>
              <div className={`today-flip relative ${size} ${revealed ? "is-flipped" : ""} ${animating ? "is-animating" : ""} ${ready ? "" : "opacity-0"}`}>
                {/* หลังไพ่ — เป็นปุ่มจนกว่าจะเปิด */}
                {revealed ? (
                  <span className="today-face absolute inset-0">
                    <CardBack />
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={onReveal}
                    disabled={!ready}
                    aria-label={tx.revealAria}
                    data-today-reveal
                    className="today-face group absolute inset-0 rounded-[18px] transition-transform duration-200 ease-out hover:scale-[1.015] active:scale-[.985]"
                  >
                    <CardBack />
                  </button>
                )}
                {/* หน้าไพ่ */}
                <span aria-hidden={!revealed} className="today-face today-face-front absolute inset-0 overflow-hidden rounded-[18px] bg-[#1a1145] shadow-[0_24px_50px_-18px_rgba(44,20,110,.7)]">
                  <img src={tarotArt(card)} alt={revealed ? `${name} — ${pos}` : ""} draggable={false} className={`h-full w-full object-cover ${reversed ? "rotate-180" : ""}`} />
                  <span aria-hidden="true" className="absolute inset-0 rounded-[18px] ring-1 ring-inset ring-white/25" />
                  <span aria-hidden="true" className={`today-sheen absolute inset-0 ${animating ? "is-on" : ""}`} />
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ผลไพ่ */}
        {revealed ? (
          <div className={`mt-4 flex w-full max-w-[46ch] flex-col items-center text-center ${animating ? "today-rise" : ""}`}>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <h3 ref={nameRef} tabIndex={-1} className="font-display text-title text-ink outline-none" data-today-card-name>
                {name}
              </h3>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-caption font-semibold ${reversed ? "bg-rev-bg text-rev" : "bg-ok-bg text-ok"}`}>
                {reversed ? <ArrowDown aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.2} /> : <ArrowUp aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.2} />}
                {pos}
              </span>
            </div>
            <p className="mt-1.5 text-caption text-ink-soft">{tr(card.kw, lang)}</p>
            <p className="mt-3 text-body text-ink">{tr(reversed ? card.rev : card.up, lang)}</p>
            <p className="mt-3 text-caption text-ink-soft">{tx.comeBack}</p>
            {/* AI อ่านไพ่ใบนี้ — สมาชิก Selene Plus ฟรีวันละครั้ง */}
            <DailyCardAi card={card} reversed={reversed} />
          </div>
        ) : (
          <p className="mt-4 text-center text-sm2 text-ink-soft">{tx.cardHint}</p>
        )}

        <div className="mt-auto flex w-full flex-wrap justify-center gap-2.5 pt-5">
          {revealed && <ShareButton getEntry={() => ({ type: "daily", data: { id: card.n, r: reversed, day: dayKey } })} />}
          <Button variant="secondary" icon={WandSparkles} onClick={() => setDeck("tarot")} data-today-full>
            {tx.fullReading}
          </Button>
        </div>
        <SavedToHistory id={historyId} className="mt-3" />
      </div>

      <p className="sr-only" aria-live="polite" role="status">
        {live}
      </p>
    </Card>
  );
}
