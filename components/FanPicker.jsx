"use client";

/* กองไพ่ให้ผู้ใช้เลือกเอง — สับไพ่ (แยกกอง-สอดกลับ) แล้วกางออกจากกลางเป็นพัดโค้ง
   • จอที่มีเมาส์และกว้างพอ: พัดทั้งสำรับพอดีจอ ชี้แล้วไพ่ยกขึ้น
   • จอสัมผัส/จอแคบ: ปัดซ้าย-ขวาเลื่อนผ่านพัด (snap ทีละใบ) ใบตรงกลางยกขึ้น
   • คีย์บอร์ด: ลูกศรเลื่อนโฟกัสไปตามพัด · Enter/Space เลือก
   มุมเอียง/ความโค้งคำนวณจากระยะห่างจากกลางจอ แล้วเขียนลง CSS variable ตรง ๆ (ไม่ re-render ตอนเลื่อน) */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import CardBack from "./cards/CardBack";
import { reducedMotion } from "./fx/motion";
import { useApp } from "@/context/AppContext";
import { CARDS_TEXT } from "@/lib/cardsText";

const RIFFLE = 8; // จำนวนใบในอนิเมชันสับ
const LIFT = 26;

// ขนาดไพ่ ระยะห่าง และรูปแบบพัด ตามความกว้างกล่อง
export function fanGeometry(width, count, coarse, ratio) {
  const small = width < 640;
  const cw = small ? 70 : 86;
  const ch = Math.round(cw * ratio);
  const fitStep = (width - cw - 56) / Math.max(1, count - 1);
  const fit = !coarse && fitStep >= 10;
  const step = fit ? Math.min(30, fitStep) : small ? 40 : 46;
  const row = cw + (count - 1) * step;
  const pad = fit ? Math.max(0, (width - row) / 2) : width / 2 - cw / 2;
  return {
    cw,
    ch,
    step,
    pad,
    fit,
    span: fit ? Math.max(row / 2, 1) : width / 2,
    maxRot: fit ? 26 : 16,
    drop: fit ? Math.min(44, row * 0.055) : 26,
    top: LIFT + 12,
    height: ch + LIFT + 12 + (fit ? 56 : 58),
  };
}

export default function FanPicker({ cards, phase, taken, onPick, tone = "tarot", ratio = 1.6 }) {
  const { lang } = useApp();
  const c = CARDS_TEXT[lang];
  const boxRef = useRef(null);
  const scrollRef = useRef(null);
  const btnRefs = useRef([]);
  const raf = useRef(0);
  const [width, setWidth] = useState(0);
  const [coarse, setCoarse] = useState(false);
  const [open, setOpen] = useState(false); // กางพัดแล้วหรือยัง (เริ่มจากกองกลาง)
  const [opening, setOpening] = useState(false);
  // roving tabindex: Tab เข้ามาที่ไพ่ใบเดียว แล้วใช้ลูกศรเลื่อนไปใบอื่น
  const [active, setActive] = useState(0);

  const count = cards.length;
  const g = useMemo(() => (width && count ? fanGeometry(width, count, coarse, ratio) : null), [width, count, coarse, ratio]);

  // วัดความกว้างจริงของกล่อง + ตรวจว่าเป็นจอสัมผัสไหม
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const mq = window.matchMedia?.("(pointer: coarse)");
    setCoarse(!!mq?.matches);
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // สำรับใหม่ → เริ่มโฟกัสที่ใบกลาง
  useEffect(() => {
    setActive(Math.floor(count / 2));
  }, [cards, count]);

  // วางไพ่บนเส้นโค้งตามตำแหน่งที่เลื่อนอยู่ (เรียกตอนเลื่อน/เปลี่ยนขนาด)
  const layout = useCallback(() => {
    const sc = scrollRef.current;
    if (!sc || !g) return;
    const center = sc.clientWidth / 2 + sc.scrollLeft;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < count; i++) {
      const el = btnRefs.current[i];
      if (!el) continue;
      const cx = g.pad + i * g.step + g.cw / 2;
      const u = Math.max(-1.3, Math.min(1.3, (cx - center) / g.span));
      el.style.setProperty("--rot", (u * g.maxRot).toFixed(2) + "deg");
      el.style.setProperty("--y", (u * u * g.drop).toFixed(1) + "px");
      el.style.setProperty("--home", (center - cx).toFixed(1) + "px");
      const d = Math.abs(cx - center);
      if (!taken.has(i) && d < bestD) {
        bestD = d;
        best = i;
      }
    }
    // โหมดเลื่อน: ใบที่อยู่กลางจอยกขึ้น บอกว่า "แตะใบนี้ได้"
    for (let i = 0; i < count; i++) {
      const el = btnRefs.current[i];
      if (!el) continue;
      if (!g.fit && i === best) el.setAttribute("data-center", "");
      else el.removeAttribute("data-center");
    }
  }, [g, count, taken]);

  useLayoutEffect(() => {
    if (phase === "fan" || phase === "closing") layout();
  }, [layout, phase]);

  // เปิดพัด: จัดให้ใบกลางอยู่กลางจอ แล้วกางออกจากกอง
  const geoKey = g ? `${g.fit}-${g.step}-${g.pad}` : "";
  useLayoutEffect(() => {
    if (phase !== "fan" || !g) return;
    const sc = scrollRef.current;
    if (sc && !g.fit && !open) sc.scrollLeft = Math.floor(count / 2) * g.step;
    layout();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, geoKey]);

  useEffect(() => {
    if (phase !== "fan") {
      setOpen(false);
      setOpening(false);
      return;
    }
    if (open || !g) return;
    if (reducedMotion()) {
      setOpen(true);
      return;
    }
    let inner = 0;
    const id = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => {
        setOpening(true);
        setOpen(true);
      });
    });
    return () => {
      cancelAnimationFrame(id);
      cancelAnimationFrame(inner);
    };
  }, [phase, g, open]);

  // จบช่วงกางพัด → เอาดีเลย์รายใบออก (ชี้/โฟกัสแล้วยกขึ้นทันที)
  useEffect(() => {
    if (!opening) return;
    const t = setTimeout(() => setOpening(false), 950);
    return () => clearTimeout(t);
  }, [opening]);

  function onScroll() {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(layout);
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  // ใบที่ยังหยิบได้ใกล้ index ที่สุด (ข้ามใบที่ถูกหยิบไปแล้ว)
  const nearestFree = (from, dir) => {
    for (let i = from; i >= 0 && i < count; i += dir) if (!taken.has(i)) return i;
    return -1;
  };
  const cur = Math.min(active, Math.max(0, count - 1));
  const focusable = taken.has(cur) ? Math.max(nearestFree(cur, 1), nearestFree(cur, -1)) : cur;

  // โหมดเลื่อน: เลื่อนให้ใบนั้นมาอยู่กลางจอ
  function centerOn(i) {
    const sc = scrollRef.current;
    if (!sc || !g || g.fit) return;
    sc.scrollTo({ left: i * g.step, behavior: reducedMotion() ? "auto" : "smooth" });
  }

  function moveTo(i) {
    if (i < 0) return;
    setActive(i);
    btnRefs.current[i]?.focus({ preventScroll: true });
    centerOn(i);
  }

  function onKeyDown(e, i) {
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = nearestFree(i + 1, 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = nearestFree(i - 1, -1);
    else if (e.key === "Home") next = nearestFree(0, 1);
    else if (e.key === "End") next = nearestFree(count - 1, -1);
    else return;
    e.preventDefault();
    moveTo(next);
  }

  function pick(i, card, viaKeys) {
    const el = btnRefs.current[i];
    const r = el?.getBoundingClientRect();
    const rot = parseFloat(el?.style.getPropertyValue("--rot")) || 0;
    const from = r && g ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: g.cw, h: g.ch, rot } : null;
    // เลือกด้วยคีย์บอร์ด → โฟกัสไปใบถัดไป (เมาส์/นิ้วไม่ต้อง ไม่งั้นใบข้าง ๆ ยกขึ้นเอง)
    const hadFocus = viaKeys && boxRef.current?.contains(document.activeElement);
    onPick(i, card, from);
    // ย้ายโฟกัสไปใบถัดไปที่ยังว่าง (ใบที่หยิบแล้วหายไป)
    const next = nearestFree(i + 1, 1) !== -1 ? nearestFree(i + 1, 1) : nearestFree(i - 1, -1);
    if (next !== -1) {
      setActive(next);
      if (hadFocus) requestAnimationFrame(() => btnRefs.current[next]?.focus({ preventScroll: true }));
    }
  }

  if (phase === "idle") return null;
  const boxH = g ? g.height : 220;

  return (
    <div
      ref={boxRef}
      className={`relative w-full transition-[opacity,transform] duration-300 ease-out ${
        phase === "closing" ? "pointer-events-none translate-y-2 opacity-0" : ""
      }`}
      style={{ height: boxH, "--deck-glow": tone === "poker" ? "rgba(255,122,89,.6)" : "rgba(139,92,246,.6)" }}
    >
      {phase === "shuffle" || !g ? (
        // สับไพ่: กองไพ่แยกซ้าย-ขวาแล้วสอดกลับสองรอบ
        <div aria-hidden="true" className="absolute left-1/2 -translate-x-1/2" style={{ top: g ? g.top + 6 : 30, width: g?.cw || 86, height: g?.ch || 140 }}>
          {Array.from({ length: RIFFLE }, (_, i) => {
            const side = i % 2 ? 1 : -1;
            const k = Math.floor(i / 2) + 1;
            return (
              <span
                key={i}
                className="riffle2 absolute inset-0"
                style={{ "--sx": `${side * (18 + k * 9)}px`, "--sr": `${side * (4 + k * 2.5)}deg`, "--d": `${(i % 4) * 0.03}s`, zIndex: i }}
              >
                <CardBack tone={tone} className="h-full w-full rounded-[10px]" />
              </span>
            );
          })}
        </div>
      ) : (
        <div
          ref={scrollRef}
          onScroll={onScroll}
          data-mode={g.fit ? "fit" : "scroll"}
          className={`fan2-scroll fan2 h-full w-full ${g.fit ? "overflow-visible" : "overflow-x-auto overflow-y-hidden"} ${open ? "is-open" : ""} ${opening ? "is-opening" : ""}`}
        >
          <div
            role="group"
            aria-label={c.fanAria}
            className="flex w-max items-start"
            style={{ paddingLeft: g.pad, paddingRight: g.pad, paddingTop: g.top }}
          >
            {cards.map((card, i) => (
              <button
                key={i}
                ref={(el) => (btnRefs.current[i] = el)}
                type="button"
                aria-label={c.cardOf(i + 1, count)}
                tabIndex={i === focusable ? 0 : -1}
                disabled={taken.has(i)}
                data-fan-card=""
                onFocus={() => {
                  setActive(i);
                  centerOn(i);
                }}
                onKeyDown={(e) => onKeyDown(e, i)}
                onClick={(e) => pick(i, card, e.detail === 0)}
                className="fan2-card rounded-[10px] p-0 outline-none"
                style={{ width: g.cw, height: g.ch, marginLeft: i ? g.step - g.cw : 0, zIndex: i + 1, "--i": Math.abs(i - (count - 1) / 2) }}
              >
                <CardBack tone={tone} className="h-full w-full rounded-[10px]" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
