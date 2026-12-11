"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useApp } from "@/context/AppContext";
import useScrollEdge from "./ui/useScrollEdge";
import { BIRTH_TEXT } from "@/lib/birthday";
import { PRAYER_TEXT } from "@/lib/prayers";
import { MARKET_TEXT } from "@/lib/marketText";
import { PHONE_TEXT } from "@/lib/phone";
import { CHAT_TEXT } from "@/lib/chat";

// แต่ละหมวดมีสีประจำตัว: จุดสีตอนยังไม่เลือก / พื้นไล่สีตอนเลือกอยู่
// ink = สีตัวหนังสือบนพื้นไล่สี — พื้นสว่าง (ส้ม/มิ้นต์/ทอง) ใช้ตัวเข้ม พื้นเข้มใช้ตัวขาว ให้อ่านชัด (WCAG)
export const DECK_COLORS = {
  chat: { dot: "#ec4f80", grad: "linear-gradient(120deg,#d63a6c,#7c4ddf)", glow: "rgba(236,79,128,.45)", ink: "#ffffff" },
  poker: { dot: "#ff7a59", grad: "linear-gradient(120deg,#ffb347,#ff8a5c 45%,#ff7a8a)", glow: "rgba(255,122,89,.45)", ink: "#2a0d05" },
  birthday: { dot: "#2dd4bf", grad: "linear-gradient(120deg,#2dd4bf,#38bdf8)", glow: "rgba(45,212,191,.45)", ink: "#032b30" },
  phone: { dot: "#a78bfa", grad: "linear-gradient(120deg,#7c5ce0,#d63a6c 55%,#e65a32)", glow: "rgba(167,139,250,.45)", ink: "#ffffff" },
  prayer: { dot: "#f5b13d", grad: "linear-gradient(120deg,#ffd166,#f5b13d 40%,#ff9a5c)", glow: "rgba(245,177,61,.45)", ink: "#2e1b00" },
  market: { dot: "#38bdf8", grad: "linear-gradient(120deg,#0284c7,#4f46e5 55%,#7c3aed)", glow: "rgba(56,189,248,.45)", ink: "#ffffff" },
};

// ตัดอีโมจิ/สัญลักษณ์นำหน้าออก ให้เมนูดูสะอาดแบบสมัยใหม่ (ใช้จุดสีแทน)
const clean = (s) => s.replace(/^[^\p{L}\p{N}]+/u, "").trim();

// useLayoutEffect เตือนตอน render ฝั่ง server — ใช้ useEffect แทนเฉพาะตอนนั้น
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export default function DeckBar() {
  const { lang, t, deck, setDeck } = useApp();
  const barRef = useRef(null);
  const btnRefs = useRef({});
  const [pill, setPill] = useState(null); // { left, top, width, height }
  const [ready, setReady] = useState(false); // ครั้งแรกวางเลย ไม่ต้องเลื่อน
  useScrollEdge(barRef);

  const decks = [
    { id: "chat", label: CHAT_TEXT[lang].deckBtn },
    { id: "poker", label: t.deckPoker },
    { id: "birthday", label: BIRTH_TEXT[lang].deckBtn },
    { id: "phone", label: PHONE_TEXT[lang].deckBtn },
    { id: "prayer", label: PRAYER_TEXT[lang].deckBtn },
    { id: "market", label: MARKET_TEXT[lang].deckBtn },
  ];

  // วัดตำแหน่ง/ขนาดของปุ่มที่เลือก แล้วย้ายพื้นไฮไลต์ไปทับ
  const measure = useCallback(() => {
    const b = btnRefs.current[deck];
    if (!b) return;
    setPill({ left: b.offsetLeft, top: b.offsetTop, width: b.offsetWidth, height: b.offsetHeight });
  }, [deck]);

  useIsoLayoutEffect(() => {
    measure();
  }, [measure, lang]);

  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  // ขนาดปุ่มเปลี่ยนเมื่อฟอนต์โหลดเสร็จ/หน้าจอเปลี่ยนขนาด → วัดใหม่
  useEffect(() => {
    if (typeof ResizeObserver === "undefined" || !barRef.current) return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(barRef.current);
    Object.values(btnRefs.current).forEach((b) => b && ro.observe(b));
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [measure]);

  // จอแคบ: เลื่อนแถบให้ปุ่มที่เลือกอยู่กลางจอ (ไม่เลื่อนทั้งหน้า)
  useEffect(() => {
    const bar = barRef.current;
    const b = btnRefs.current[deck];
    if (!bar || !b || bar.scrollWidth <= bar.clientWidth) return;
    bar.scrollTo({ left: b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2, behavior: "smooth" });
  }, [deck]);

  return (
    // เว้นที่ด้านบนให้แถบผู้ใช้/ภาษา (fixed มุมขวาบน สูง ~62px) — มี 6 เมนูแล้วจึงวางแถวเดียวกันไม่ได้
    // จอแคบ: เลื่อนซ้าย-ขวาได้แทนการตกบรรทัด
    <div className="relative z-[1] flex justify-center px-3 pt-[78px] sm:px-5">
      <div
        ref={barRef}
        role="group"
        aria-label={t.deckChooserAria}
        className="scroll-fade-x relative inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-card-bg p-1.5 shadow-deck backdrop-blur-md"
      >
        {/* พื้นไฮไลต์ที่เลื่อนตาม — ซ้อนสีของทุกหมวดไว้ แล้วค่อย ๆ เฟดสลับสี */}
        {pill && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute rounded-full"
            style={{
              left: pill.left,
              top: pill.top,
              width: pill.width,
              height: pill.height,
              boxShadow: `0 8px 24px ${DECK_COLORS[deck].glow}, inset 0 1px 0 rgba(255,255,255,.3)`,
              transition: ready
                ? "left .55s cubic-bezier(.65,0,.25,1.15), width .55s cubic-bezier(.65,0,.25,1.15), top .3s ease, height .3s ease, box-shadow .5s ease"
                : "none",
            }}
          >
            {Object.entries(DECK_COLORS).map(([id, c]) => (
              <span
                key={id}
                className="absolute inset-0 rounded-full transition-opacity duration-500"
                style={{ background: c.grad, opacity: id === deck ? 1 : 0 }}
              />
            ))}
            {/* ประกายวิ่งผ่านตอนเปลี่ยนเมนู */}
            <span key={deck} className="absolute inset-0 overflow-hidden rounded-full">
              <span className="absolute inset-y-0 -left-1/2 w-1/2 animate-[pillShine_.9s_ease-out_.15s_both] bg-[linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent)]" />
            </span>
          </span>
        )}

        {decks.map((d) => {
          const c = DECK_COLORS[d.id];
          const on = deck === d.id;
          return (
            <button
              key={d.id}
              ref={(el) => (btnRefs.current[d.id] = el)}
              type="button"
              onClick={() => setDeck(d.id)}
              aria-pressed={on}
              className={`relative z-[1] inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-[.92rem] font-medium transition-colors duration-300 sm:px-5 ${
                // ตัวหนังสือเปลี่ยนสีตอนพื้นไฮไลต์เลื่อนมาถึงพอดี (ไม่งั้นจะเป็นสีอ่อนบนพื้นอ่อนแวบหนึ่ง)
                on ? "delay-200" : "text-ink-soft hover:text-ink"
              }`}
              style={on ? { color: c.ink } : undefined}
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 flex-none rounded-full transition-all duration-300"
                style={{
                  background: on ? "currentColor" : c.dot,
                  boxShadow: on ? "0 0 8px 2px rgba(255,255,255,.6)" : `0 0 8px 1px ${c.glow}`,
                  transform: on ? "scale(1.25)" : "scale(1)",
                }}
              />
              {clean(d.label)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
