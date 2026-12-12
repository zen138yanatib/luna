"use client";

/* หางดาวตกตามเมาส์ — วาดบน canvas เต็มจอ (ไม่บังการคลิก)
   - เส้นหางเรียวจางตามหลังเมาส์ (ย้อนหลัง ~150ms)
   - หัวดาวเรืองแสงที่ปลายเมาส์
   - ฝุ่นดาว + ดาว ✦ 4 แฉก หลุดร่วงจากหาง ค่อย ๆ จางหาย
   ทำงานเฉพาะตอนมีการเคลื่อนไหว (หยุดลูป rAF เองเมื่อไม่มีอะไรต้องวาด)
   ปิดอัตโนมัติบนจอสัมผัส และเมื่อผู้ใช้ตั้งค่าลดการเคลื่อนไหว */

import { useEffect, useRef } from "react";
import { canHoverFx } from "./motion";

// สีฝุ่นดาว: ธีมมืดใช้สีสว่างเรือง / ธีมสว่างใช้สีเข้มขึ้นให้เห็นบนพื้นอ่อน
const DARK = [[255, 140, 200], [192, 132, 252], [255, 226, 138], [124, 192, 255], [255, 255, 255]];
const LIGHT = [[236, 72, 153], [168, 85, 247], [245, 158, 11], [99, 102, 241], [244, 114, 182]];
const TRAIL_MS = 150;

// สีของหน้าปัจจุบัน (--fx-a/b/c จาก app/styles/themes.css) — อ่านใหม่ทุก ~300ms ให้ตามสีที่กำลังไหลเปลี่ยน
let fxCache = { at: 0, pal: null };
function deckPalette() {
  const now = performance.now();
  if (fxCache.pal && now - fxCache.at < 300) return fxCache.pal;
  const cs = getComputedStyle(document.documentElement);
  const pal = ["--fx-a", "--fx-b", "--fx-c"]
    .map((v) => cs.getPropertyValue(v).match(/\d+(\.\d+)?/g))
    .filter((m) => m && m.length >= 3)
    .map((m) => m.slice(0, 3).map(Number));
  fxCache = { at: now, pal: pal.length === 3 ? pal : null };
  return fxCache.pal;
}

function starPath(ctx, x, y, r, rot) {
  // ดาว 4 แฉกแบบ ✦ (แฉกยาว เว้าเข้า)
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + (i * Math.PI) / 4;
    const rr = i % 2 === 0 ? r : r * 0.28;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

export default function CursorTrail() {
  const ref = useRef(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !canHoverFx()) return;
    const ctx = cv.getContext("2d");
    let w = 0;
    let h = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const parts = [];
    const trail = [];
    let last = null;
    let raf = 0;
    let carry = 0; // ระยะสะสม — ปล่อยฝุ่น 1 เม็ดทุก ๆ SPACING px ไม่ว่าเมาส์จะส่ง event ถี่แค่ไหน
    const SPACING = 16;

    const spawn = (x, y, vx, vy, dark) => {
      const deckPal = document.documentElement.hasAttribute("data-deck") ? deckPalette() : null;
      const pal = deckPal ? [...deckPal, deckPal[0], dark ? [255, 255, 255] : deckPal[1]] : dark ? DARK : LIGHT;
      const star = Math.random() < 0.1;
      parts.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 0.7 - vx * 0.02,
        vy: (Math.random() - 0.5) * 0.7 - vy * 0.02 + 0.1,
        life: 0,
        max: 380 + Math.random() * 420,
        r: star ? 3.2 + Math.random() * 2.6 : 0.7 + Math.random() * 1.5,
        c: pal[Math.floor(Math.random() * pal.length)],
        star,
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.08,
      });
      if (parts.length > 140) parts.splice(0, parts.length - 140);
    };

    let prevT = performance.now();
    const tick = (now) => {
      const dt = Math.min(48, now - prevT);
      prevT = now;
      const dark = document.documentElement.classList.contains("dark");
      ctx.clearRect(0, 0, w, h);

      // ---- เส้นหาง ----
      while (trail.length && now - trail[0].t > TRAIL_MS) trail.shift();
      if (trail.length > 1) {
        ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
        ctx.lineCap = "round";
        const dp = document.documentElement.hasAttribute("data-deck") ? deckPalette() : null;
        const rgb = dp ? dp[0].join(",") : dark ? "255,200,240" : "236,72,153";
        const rgb2 = dp ? dp[1].join(",") : dark ? "192,132,252" : "168,85,247";
        for (let i = 1; i < trail.length; i++) {
          const k = i / trail.length; // 0 = ปลายหาง, 1 = หัว
          const p = trail[i - 1];
          const q = trail[i];
          // ชั้นเรืองแสงกว้าง
          ctx.strokeStyle = `rgba(${rgb2},${k * 0.18})`;
          ctx.lineWidth = k * 9;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
          // แกนกลางคม
          ctx.strokeStyle = `rgba(${rgb},${k * 0.75})`;
          ctx.lineWidth = k * 2.6;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
        }
        // หัวดาว
        const head = trail[trail.length - 1];
        const g = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 14);
        g.addColorStop(0, dark ? "rgba(255,255,255,.9)" : "rgba(255,255,255,.95)");
        g.addColorStop(0.3, dark ? "rgba(255,170,230,.5)" : "rgba(236,72,153,.35)");
        g.addColorStop(1, "rgba(192,132,252,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 14, 0, Math.PI * 2);
        ctx.fill();
      }

      // ---- ฝุ่นดาว ----
      ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
      const step = dt / 16;
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life += dt;
        if (p.life >= p.max) {
          parts.splice(i, 1);
          continue;
        }
        p.vx *= 0.975;
        p.vy = p.vy * 0.975 + 0.012 * step;
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.rot += p.spin * step;
        const t = p.life / p.max;
        const a = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85; // ค่อย ๆ ติดแล้วค่อย ๆ จาง
        const [r, g2, b] = p.c;
        if (p.star) {
          ctx.fillStyle = `rgba(${r},${g2},${b},${a})`;
          starPath(ctx, p.x, p.y, p.r * (1 - t * 0.4), p.rot);
          ctx.fill();
          ctx.fillStyle = `rgba(${r},${g2},${b},${a * 0.15})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 1.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(${r},${g2},${b},${a * (dark ? 0.16 : 0.1)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 2.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(${r},${g2},${b},${a})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalCompositeOperation = "source-over";

      if (parts.length || trail.length > 1) raf = requestAnimationFrame(tick);
      else {
        raf = 0;
        ctx.clearRect(0, 0, w, h);
      }
    };

    const kick = () => {
      if (!raf) {
        prevT = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };

    const onMove = (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      const x = e.clientX;
      const y = e.clientY;
      const now = performance.now();
      trail.push({ x, y, t: now });
      if (last) {
        const dx = x - last.x;
        const dy = y - last.y;
        const dist = Math.hypot(dx, dy);
        const dark = document.documentElement.classList.contains("dark");
        // ยิ่งเร็วยิ่งมีฝุ่นมาก (จำกัดไว้ไม่ให้หนักเครื่อง)
        carry += dist;
        const n = Math.min(4, Math.floor(carry / SPACING));
        carry -= n * SPACING;
        for (let i = 1; i <= n; i++) spawn(last.x + (dx * i) / n, last.y + (dy * i) / n, dx, dy, dark);
      }
      last = { x, y };
      kick();
    };
    const onLeave = () => {
      last = null;
      trail.length = 0;
    };

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[90]" />;
}
