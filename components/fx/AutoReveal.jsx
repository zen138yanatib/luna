"use client";

/* ทำให้ทุกองค์ประกอบที่มี data-reveal ค่อย ๆ โผล่ขึ้นมา (เบลอ → ชัด + ลอยขึ้น) เมื่อเลื่อนมาถึง
   - วางไว้ครั้งเดียวทั้งแอป คอยจับองค์ประกอบใหม่ที่เพิ่งโผล่มาด้วย (เช่น ผลวันเกิดหลังกดดูดวง)
   - หลายชิ้นเข้าจอพร้อมกัน → ไล่จังหวะทีละชิ้น (stagger)
   - data-reveal="120" = หน่วงเพิ่ม 120ms
   - เปิดครั้งเดียวต่อชิ้น เลื่อนกลับขึ้นไปจะไม่ซ่อนอีก
   - เบราว์เซอร์อัตโนมัติ (เช่นสคริปต์แคปหน้าจอ) / ผู้ใช้ลดการเคลื่อนไหว → แสดงทันทีทั้งหมด */

import { useEffect } from "react";
import { reducedMotion } from "./motion";

const STAGGER = 80;

export default function AutoReveal() {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || navigator.webdriver || reducedMotion()) return;
    const root = document.documentElement;

    const show = (el, delay) => {
      el.style.setProperty("--reveal-delay", `${delay}ms`);
      // ใช้ data-* แทน className — React เขียน className ทับได้ตอน re-render แต่ไม่แตะ attribute ที่ไม่ได้ส่งเป็น prop
      el.dataset.revealed = "";
      el.dataset.revealing = "";
      // เอา transition ออกหลังเล่นจบ ไม่ให้ไปหน่วงเอฟเฟกต์ hover เดิมของชิ้นนั้น
      setTimeout(() => {
        delete el.dataset.revealing;
        el.style.removeProperty("--reveal-delay");
      }, 1000 + delay);
    };

    const io = new IntersectionObserver(
      (entries) => {
        let i = 0;
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          const extra = Number(e.target.dataset.reveal) || 0;
          show(e.target, i * STAGGER + extra);
          i++;
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );

    const watch = (el) => {
      if ("revealed" in el.dataset) return;
      io.observe(el);
    };
    document.querySelectorAll("[data-reveal]").forEach(watch);

    // จับชิ้นที่เพิ่ง render เพิ่มทีหลัง
    const mo = new MutationObserver((muts) => {
      for (const m of muts) {
        m.addedNodes.forEach((n) => {
          if (n.nodeType !== 1) return;
          if (n.hasAttribute("data-reveal")) watch(n);
          n.querySelectorAll?.("[data-reveal]").forEach(watch);
        });
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });

    root.classList.add("reveal-ready");
    return () => {
      io.disconnect();
      mo.disconnect();
      root.classList.remove("reveal-ready");
    };
  }, []);

  return null;
}
