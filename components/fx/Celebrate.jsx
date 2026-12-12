"use client";

/* พลุ + กระดาษสีฉลอง — วาดบน canvas เต็มจอ (ไม่บังการคลิก) วางไว้ครั้งเดียวทั้งแอป
   เรียกจากที่ไหนก็ได้: celebrate(x, y)  → ยิงพลุ 3 ลูกรอบจุดนั้น + โปรยกระดาษสี
   หยุดลูป rAF เองเมื่อไม่มีอะไรต้องวาด / ผู้ใช้ลดการเคลื่อนไหว → ไม่เล่น */

import { useEffect, useRef } from "react";
import { reducedMotion } from "./motion";

const EVENT = "selene:celebrate";
const COLORS = ["#ff8cc8", "#f472b6", "#c084fc", "#a78bfa", "#ffd166", "#ffe28a", "#7cc0ff", "#ffffff"];

export function celebrate(x, y) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { x, y } }));
}

export default function Celebrate() {
  const ref = useRef(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    let w = 0;
    let h = 0;
    let raf = 0;
    const sparks = [];
    const confetti = [];
    const timers = [];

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

    // พลุหนึ่งลูก: ประกายแตกเป็นวงกลม มีแรงโน้มถ่วง และหางสั้น ๆ
    const firework = (x, y, hue) => {
      const n = 46;
      const speed = 3.2 + Math.random() * 1.6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.1;
        const v = speed * (0.6 + Math.random() * 0.5);
        sparks.push({
          x, y, px: x, py: y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          life: 0,
          max: 900 + Math.random() * 500,
          c: hue ?? COLORS[Math.floor(Math.random() * COLORS.length)],
          r: 1.4 + Math.random() * 1.4,
        });
      }
      // แสงวาบกลางพลุ
      sparks.push({ x, y, px: x, py: y, vx: 0, vy: 0, life: 0, max: 260, c: "#ffffff", r: 26, flash: true });
    };

    const rain = (x, y) => {
      for (let i = 0; i < 70; i++) {
        confetti.push({
          x: x + (Math.random() - 0.5) * 60,
          y: y + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 9,
          vy: -4 - Math.random() * 7,
          rot: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 0.35,
          wob: Math.random() * Math.PI * 2,
          w: 6 + Math.random() * 6,
          h: 3 + Math.random() * 4,
          c: COLORS[Math.floor(Math.random() * (COLORS.length - 1))],
          life: 0,
          max: 2200 + Math.random() * 900,
        });
      }
    };

    let prevT = 0;
    const tick = (now) => {
      const dt = Math.min(40, now - (prevT || now));
      prevT = now;
      const s = dt / 16;
      ctx.clearRect(0, 0, w, h);

      ctx.globalCompositeOperation = "lighter";
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.life += dt;
        if (p.life >= p.max) {
          sparks.splice(i, 1);
          continue;
        }
        const t = p.life / p.max;
        if (p.flash) {
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * (1 + t * 2));
          g.addColorStop(0, `rgba(255,255,255,${0.9 * (1 - t)})`);
          g.addColorStop(1, "rgba(255,180,230,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * (1 + t * 2), 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        p.px = p.x;
        p.py = p.y;
        p.vx *= Math.pow(0.965, s);
        p.vy = p.vy * Math.pow(0.965, s) + 0.06 * s;
        p.x += p.vx * s;
        p.y += p.vy * s;
        const a = 1 - t * t;
        ctx.strokeStyle = p.c;
        ctx.globalAlpha = a;
        ctx.lineWidth = p.r;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p.px - p.vx * 2.2, p.py - p.vy * 2.2);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        // ประกายวิบวับตอนท้าย
        if (t > 0.55 && Math.random() < 0.3) {
          ctx.fillStyle = "#fff";
          ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
        }
      }

      ctx.globalCompositeOperation = "source-over";
      for (let i = confetti.length - 1; i >= 0; i--) {
        const c = confetti[i];
        c.life += dt;
        if (c.life >= c.max || c.y > h + 30) {
          confetti.splice(i, 1);
          continue;
        }
        c.vx *= Math.pow(0.985, s);
        c.vy = Math.min(c.vy + 0.18 * s, 3.2);
        c.wob += 0.12 * s;
        c.x += (c.vx + Math.sin(c.wob) * 0.8) * s;
        c.y += c.vy * s;
        c.rot += c.spin * s;
        const t = c.life / c.max;
        ctx.globalAlpha = t > 0.75 ? (1 - t) / 0.25 : 1;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.scale(1, Math.cos(c.wob)); // พลิกไปมาเหมือนกระดาษ
        ctx.fillStyle = c.c;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      if (sparks.length || confetti.length) raf = requestAnimationFrame(tick);
      else {
        raf = 0;
        prevT = 0;
        ctx.clearRect(0, 0, w, h);
      }
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const onCelebrate = (e) => {
      if (reducedMotion()) return;
      const { x, y } = e.detail;
      rain(x, y);
      firework(x, y + 40);
      timers.push(setTimeout(() => { firework(x - 140 + Math.random() * 40, y + 120 + Math.random() * 60, "#c084fc"); kick(); }, 220));
      timers.push(setTimeout(() => { firework(x + 110 - Math.random() * 40, y + 170 + Math.random() * 60, "#ffd166"); kick(); }, 430));
      kick();
    };

    window.addEventListener(EVENT, onCelebrate);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      window.removeEventListener(EVENT, onCelebrate);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[95]" />;
}
