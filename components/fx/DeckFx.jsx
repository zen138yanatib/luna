"use client";

/* ลูกเล่นทั้งแอปที่ผูกกับ "หน้า" ปัจจุบัน (สีมาจาก app/styles/themes.css)
   - DeckTheme     : ตั้ง html[data-deck] → สีออโรรา/สีลูกเล่นของหน้า
   - DeckParticles : อนุภาคประจำหน้าลอยขึ้นจากขอบล่าง (ไพ่ = ดาว/จันทร์, ไพ่ป๊อก = ดอกไพ่, แชท = หัวใจ ...)
   - DeckWash      : คลื่นสีของหน้าใหม่แผ่ออกจากจุดที่กด ตอนเปลี่ยนหน้า
   - FxLayer       : แสงตามเมาส์บนการ์ด (.fx-card) · ประกายตอนกดปุ่ม · แถบความคืบหน้าการเลื่อน
   ทุกชิ้น aria-hidden ไม่รับการคลิก และปิดเองเมื่อผู้ใช้ตั้งค่าลดการเคลื่อนไหว */

import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "./motion";
import { navOf } from "../shell/navItems";

export function DeckTheme({ deck }) {
  useEffect(() => {
    const el = document.documentElement;
    if (deck) el.setAttribute("data-deck", deck);
    else el.removeAttribute("data-deck");
    return () => el.removeAttribute("data-deck");
  }, [deck]);
  return null;
}

// สัญลักษณ์ของแต่ละหน้า (เป็นตัวอักษร จึงไม่ต้องโหลดรูป)
const GLYPHS = {
  today: ["✦", "✧", "☾", "⋆", "✦"],
  tarot: ["✦", "☾", "✧", "★", "⋆"],
  poker: ["♠", "♥", "♦", "♣"],
  chat: ["♥", "♡", "✦", "♥"],
  astro: ["♈\uFE0E", "♋\uFE0E", "♎\uFE0E", "♑\uFE0E", "☉\uFE0E", "☽\uFE0E", "✦", "✧"],
  birthday: ["●", "▲", "■", "✦", "◆"],
  phone: ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"],
  prayer: ["✿", "❀", "✦", "•", "✧"],
  market: ["◆", "✧", "✦", "◇"],
};
const COLORS = ["var(--fx-a)", "var(--fx-b)", "var(--fx-c)"];

// สุ่มแบบกำหนดผลได้ (เหมือนกันทุกครั้งที่เรนเดอร์)
function seeded(n) {
  let s = n * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

// สร้างภาพสัญลักษณ์ + แสงเรือง ไว้ล่วงหน้าครั้งเดียว (วาด shadowBlur ทุกเฟรมแพงมากบนเครื่องที่ไม่มี GPU)
function sprite(char, color, size) {
  const pad = Math.ceil(size * 0.9);
  const dim = Math.ceil(size + pad * 2);
  const c = document.createElement("canvas");
  c.width = dim * 2;
  c.height = dim * 2;
  const g = c.getContext("2d");
  g.scale(2, 2);
  g.font = `${size}px system-ui, "Segoe UI Symbol", sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = color;
  g.shadowBlur = size * 0.7;
  g.fillStyle = color;
  g.fillText(char, dim / 2, dim / 2);
  g.shadowBlur = 0;
  g.fillText(char, dim / 2, dim / 2);
  return { img: c, dim };
}

// อนุภาคประจำหน้า — วาดบน canvas เดียว ~30 เฟรม/วินาที หยุดเมื่อแท็บถูกซ่อน
export function DeckParticles({ deck }) {
  const ref = useRef(null);
  // สลับธีมสว่าง/มืด → สีของหน้าเปลี่ยน ต้องวาดสัญลักษณ์ใหม่
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const sync = () => setDark(el.classList.contains("dark"));
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);

  // เริ่มวาดหลังเบราว์เซอร์ว่าง (ไม่แย่งงานตอนโหลดหน้าแรก)
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    const ric = window.requestIdleCallback || ((f) => setTimeout(f, 1200));
    const cic = window.cancelIdleCallback || clearTimeout;
    const id = ric(() => setIdle(true), { timeout: 2500 });
    return () => cic(id);
  }, []);

  useEffect(() => {
    const cv = ref.current;
    if (!idle || !cv || reducedMotion()) return;
    const ctx = cv.getContext("2d");
    const glyphs = GLYPHS[deck] || GLYPHS.today;
    const cs = getComputedStyle(document.documentElement);
    const colors = ["--fx-a", "--fx-b", "--fx-c"].map((v) => cs.getPropertyValue(v).trim() || "#c084fc");
    const rnd = seeded(deck.length * 7 + glyphs.length);
    let w = 0;
    let h = 0;
    let parts = [];

    const build = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = w >= 768 ? 18 : 10;
      const cache = new Map();
      parts = Array.from({ length: n }, (_, i) => {
        const big = rnd() < 0.25;
        const size = Math.round(big ? 18 + rnd() * 14 : 10 + rnd() * 8);
        const char = glyphs[i % glyphs.length];
        const color = colors[i % 3];
        const key = `${char}|${color}|${size}`;
        if (!cache.has(key)) cache.set(key, sprite(char, color, size));
        return {
          ...cache.get(key),
          x: ((i + rnd()) / n) * w,
          dur: 16000 + rnd() * 16000,
          off: rnd(),
          sway: 2600 + rnd() * 3000,
          spin: (rnd() - 0.5) * 9.4,
          op: (big ? 0.42 : 0.6) + rnd() * 0.25,
        };
      });
    };
    build();

    let raf = 0;
    let last = 0;
    const draw = (now) => {
      raf = requestAnimationFrame(draw);
      if (now - last < 33) return; // ~30fps พอสำหรับของที่ลอยช้า
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (const p of parts) {
        const t = ((now / p.dur + p.off) % 1);
        const y = h + 40 - t * (h + 120);
        const x = p.x + Math.sin((now / p.sway) * Math.PI) * 18;
        const fade = t < 0.08 ? t / 0.08 : t > 0.85 ? (1 - t) / 0.15 : 1;
        ctx.globalAlpha = p.op * fade;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * p.spin);
        ctx.drawImage(p.img, -p.dim / 2, -p.dim / 2, p.dim, p.dim);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    };
    const start = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(draw);
    };
    start();
    document.addEventListener("visibilitychange", start);
    window.addEventListener("resize", build);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", start);
      window.removeEventListener("resize", build);
    };
  }, [deck, dark, idle]);

  const Emblem = navOf(deck).icon;
  return (
    <div key={deck} aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden motion-safe:animate-fade-in-lg">
      <span className="deck-emblem">
        <span className="deck-emblem-ring" />
        <Emblem className="h-full w-full" strokeWidth={0.6} />
      </span>
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
    </div>
  );
}

// จุดที่ผู้ใช้กดล่าสุด (ใช้เป็นจุดกำเนิดคลื่นสีตอนเปลี่ยนหน้า)
const lastPoint = { x: 0, y: 0, t: 0 };

export function DeckWash({ deck }) {
  const [waves, setWaves] = useState([]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reducedMotion()) return;
    const recent = performance.now() - lastPoint.t < 1500;
    const x = recent ? lastPoint.x : window.innerWidth / 2;
    const y = recent ? lastPoint.y : 80;
    const id = Math.random();
    setWaves((w) => [...w, { id, x, y }]);
    const tm = setTimeout(() => setWaves((w) => w.filter((v) => v.id !== id)), 950);
    return () => clearTimeout(tm);
  }, [deck]);
  return (
    <div aria-hidden="true">
      {waves.map((w) => (
        <span key={w.id} className="deck-wash" style={{ left: w.x, top: w.y }} />
      ))}
    </div>
  );
}

const SPARK_CHARS = ["✦", "✧", "⋆", "✦", "•", "✧"];

export function FxLayer() {
  const bar = useRef(null);

  useEffect(() => {
    const reduce = reducedMotion();
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    // 1) แสงตามเมาส์บนการ์ด — อัปเดตครั้งเดียวต่อเฟรม
    let raf = 0;
    let pending = null;
    const onMove = (e) => {
      pending = e;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const ev = pending;
        const card = ev.target instanceof Element ? ev.target.closest(".fx-card") : null;
        if (!card) return;
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${ev.clientX - r.left}px`);
        card.style.setProperty("--my", `${ev.clientY - r.top}px`);
      });
    };

    // 2) ประกายตอนกดปุ่ม/ลิงก์ + จำจุดที่กด (ให้คลื่นสีตอนเปลี่ยนหน้าเริ่มจากตรงนั้น)
    const onDown = (e) => {
      lastPoint.x = e.clientX;
      lastPoint.y = e.clientY;
      lastPoint.t = performance.now();
      if (reduce) return;
      const target = e.target instanceof Element ? e.target.closest("button, a, [role=button], [role=menuitem], [role=option]") : null;
      if (!target || target.disabled) return;
      const frag = document.createDocumentFragment();
      const nodes = [];
      const ring = document.createElement("span");
      ring.className = "tap-ring";
      ring.style.left = `${e.clientX}px`;
      ring.style.top = `${e.clientY}px`;
      nodes.push(ring);
      const n = 7;
      for (let i = 0; i < n; i++) {
        const s = document.createElement("span");
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
        const d = 26 + Math.random() * 30;
        s.className = "tap-spark";
        s.textContent = SPARK_CHARS[i % SPARK_CHARS.length];
        s.style.left = `${e.clientX}px`;
        s.style.top = `${e.clientY}px`;
        s.style.fontSize = `${9 + Math.random() * 9}px`;
        s.style.color = COLORS[i % 3];
        s.style.textShadow = `0 0 8px ${COLORS[(i + 1) % 3]}`;
        s.style.setProperty("--dx", `${Math.cos(a) * d}px`);
        s.style.setProperty("--dy", `${Math.sin(a) * d - 8}px`);
        s.style.setProperty("--rot", `${(Math.random() - 0.5) * 360}deg`);
        nodes.push(s);
      }
      nodes.forEach((nd) => {
        nd.setAttribute("aria-hidden", "true");
        frag.appendChild(nd);
      });
      document.body.appendChild(frag);
      setTimeout(() => nodes.forEach((nd) => nd.remove()), 760);
    };

    // 3) แถบความคืบหน้าการเลื่อน
    let sraf = 0;
    const onScroll = () => {
      if (sraf) return;
      sraf = requestAnimationFrame(() => {
        sraf = 0;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const p = max > 40 ? Math.min(1, window.scrollY / max) : 0;
        bar.current?.style.setProperty("--p", p.toFixed(4));
      });
    };

    if (fine && !reduce) window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
      cancelAnimationFrame(sraf);
    };
  }, []);

  return <div ref={bar} aria-hidden="true" className="scroll-progress" />;
}
