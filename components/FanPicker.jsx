"use client";

/* กองไพ่ให้ผู้ใช้เลือกเอง — เริ่มด้วยอนิเมชันสับไพ่ แล้วกางเป็นรูปพัด
   ตำแหน่ง/องศาของไพ่แต่ละใบคำนวณจากความกว้างจริงของกล่อง (จัดใหม่เมื่อจอเปลี่ยนขนาด) */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/context/AppContext";

const SHUFFLE_CARDS = [
  { x: "-64px", r: "-16deg", delay: "0s" },
  { x: "-32px", r: "-8deg", delay: "0.04s" },
  { x: "0px", r: "0deg", delay: "0.08s" },
  { x: "32px", r: "8deg", delay: "0.04s" },
  { x: "64px", r: "16deg", delay: "0s" },
];

// จัดตำแหน่งไพ่ในกองให้โค้งเป็นรูปพัด
function layoutFan(count, viewport) {
  const narrow = viewport < 521;
  const cw = narrow ? 60 : 78;
  const ch = narrow ? 90 : 116;

  // เว้นขอบ (cw/2 + ระยะเผื่อการหมุนของไพ่ปลายพัด) สองข้าง ให้พัดพอดีจอโดยไม่ต้องเลื่อน
  let step = (viewport - cw - 64) / (count - 1);
  step = Math.min(step, 30); // ไพ่น้อยใบไม่ต้องกางกว้างเกินไป
  if (step < 6) step = 6;

  const center = viewport / 2;
  const mid = (count - 1) / 2;
  const angStep = Math.min(0.9, 42 / mid); // องศาความกาง จำกัดไม่ให้บานเกินไป

  const cards = Array.from({ length: count }, (_, i) => {
    const off = i - mid;
    return {
      x: (center + off * step - cw / 2).toFixed(1) + "px",
      y: (38 + off * off * 0.04).toFixed(1) + "px",
      rot: (off * angStep).toFixed(2) + "deg",
    };
  });

  return { width: viewport, height: ch + 74, cards };
}

export default function FanPicker({ cards, phase, taken, onPick }) {
  const { t } = useApp();
  const boxRef = useRef(null);
  const btnRefs = useRef([]);
  const [viewport, setViewport] = useState(0);
  // roving tabindex: กด Tab เข้ามาที่ไพ่ใบเดียว แล้วใช้ลูกศรเลื่อนไปใบอื่น
  const [active, setActive] = useState(0);

  // วัดความกว้างจริงของกล่องก่อนวาดพัด
  useLayoutEffect(() => {
    const measure = () => setViewport(boxRef.current?.clientWidth || 900);
    measure();
  }, [phase]);

  // จัดรูปพัดใหม่เมื่อขนาดหน้าจอเปลี่ยน
  useEffect(() => {
    if (phase !== "fan") return;
    let timer;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setViewport(boxRef.current?.clientWidth || 900), 150);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      clearTimeout(timer);
    };
  }, [phase]);

  const fan = useMemo(
    () => (cards.length && viewport ? layoutFan(cards.length, viewport) : null),
    [cards.length, viewport]
  );

  // ใบที่ยังหยิบได้ใกล้ index ที่สุด (ข้ามใบที่ถูกหยิบไปแล้ว)
  const nearestFree = (from, dir) => {
    for (let i = from; i >= 0 && i < cards.length; i += dir) if (!taken.has(i)) return i;
    return -1;
  };
  const cur = Math.min(active, Math.max(0, cards.length - 1));
  const focusable = taken.has(cur) ? Math.max(nearestFree(cur, 1), nearestFree(cur, -1)) : cur;

  function moveTo(i) {
    if (i < 0) return;
    setActive(i);
    btnRefs.current[i]?.focus();
  }

  function onKeyDown(e, i) {
    const last = cards.length - 1;
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = nearestFree(i + 1, 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = nearestFree(i - 1, -1);
    else if (e.key === "Home") next = nearestFree(0, 1);
    else if (e.key === "End") next = nearestFree(last, -1);
    else return;
    e.preventDefault();
    moveTo(next);
  }

  function pick(i, card) {
    onPick(i, card);
    // ย้ายโฟกัสไปใบถัดไปที่ยังว่าง (ใบที่หยิบแล้วจะหายไป)
    const next = nearestFree(i + 1, 1) !== -1 ? nearestFree(i + 1, 1) : nearestFree(i - 1, -1);
    if (next !== -1 && boxRef.current?.contains(document.activeElement)) {
      requestAnimationFrame(() => moveTo(next));
    }
  }

  if (phase === "idle") return null;

  return (
    <section
      ref={boxRef}
      className={`mx-auto mt-[22px] max-w-picker overflow-hidden pb-1.5 [transition:opacity_.5s_ease,transform_.5s_ease] ${
        phase === "closing" ? "pointer-events-none scale-[.97] opacity-0" : ""
      }`}
    >
      {phase === "shuffle" ? (
        <div aria-hidden="true" className="relative mx-auto my-10 h-[300px] w-[200px]">
          {SHUFFLE_CARDS.map((s, i) => (
            <span
              key={i}
              className="riffle-card absolute inset-0 rounded-card border-2 border-dashed border-gold bg-deck-back shadow-shuffle"
              style={{ "--x": s.x, "--r": s.r, animationDelay: s.delay }}
            >
              <span className="absolute inset-0 flex items-center justify-center text-[2.4rem] text-gold opacity-50">
                ✦
              </span>
            </span>
          ))}
        </div>
      ) : (
        fan && (
          <div
            role="group"
            aria-label={t.pickAria}
            className="relative mx-auto animate-fade-in-fan"
            style={{ width: fan.width, height: fan.height }}
          >
            {cards.map((card, i) => (
              <button
                key={i}
                ref={(el) => (btnRefs.current[i] = el)}
                type="button"
                aria-label={t.cardOf.replace("{n}", i + 1).replace("{total}", cards.length)}
                tabIndex={i === focusable ? 0 : -1}
                disabled={taken.has(i)}
                onFocus={() => setActive(i)}
                onKeyDown={(e) => onKeyDown(e, i)}
                onClick={() => pick(i, card)}
                style={{
                  "--x": fan.cards[i].x,
                  "--y": fan.cards[i].y,
                  "--rot": fan.cards[i].rot,
                  zIndex: i,
                }}
                className={`fan-card absolute left-0 top-0 flex h-[116px] w-[78px] origin-[50%_100%] items-center justify-center rounded-[11px] border-2 border-dashed border-gold bg-deck-back p-0 shadow-pile [transition:transform_.22s_cubic-bezier(.2,.7,.2,1),box-shadow_.2s_ease,opacity_.45s_ease] hover:shadow-pile-hover max-[520px]:h-[90px] max-[520px]:w-[60px] ${
                  taken.has(i) ? "taken" : ""
                }`}
              >
                <span aria-hidden="true" className="text-[1.7rem] text-gold opacity-85 max-[520px]:text-[1.35rem]">
                  {card.type === "poker" ? "🂠" : "✦"}
                </span>
              </button>
            ))}
          </div>
        )
      )}
    </section>
  );
}
