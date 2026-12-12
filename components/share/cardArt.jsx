"use client";

/* รูปหน้าไพ่สำหรับวาดลง canvas ของรูปแชร์ (lib/shareCard.js)
   - ทาโรต์: รูปจริง /assets/tarot/NN.jpg (เว็บเดียวกัน → canvas ไม่ติด taint ส่งออก PNG ได้)
   - ไพ่ป๊อก: วาด <PokerFace> ตัวเดียวกับในแอปลง div ที่ไม่ได้แปะในหน้า แล้วแปลง SVG เป็นรูป (data: URL)
     ฟอนต์เว็บใช้ในรูป SVG ไม่ได้ → ตัวเลขมุมไพ่ใช้ฟอนต์ serif ของระบบแทน (ยังเป็นสีทองเหมือนเดิม) */

import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import PokerFace from "../cards/PokerFace";
import { tarotArt } from "@/lib/tarotDeck";

const SVG_NS = "http://www.w3.org/2000/svg";

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null); // โหลดไม่ได้ → รูปแชร์วาดหลังไพ่แทน ไม่ล้มทั้งรูป
    img.src = src;
  });
}

export function pokerSvgMarkup(card) {
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    flushSync(() => root.render(<PokerFace card={card} title="" />));
    const svg = host.querySelector("svg");
    if (!svg) return null;
    svg.setAttribute("xmlns", SVG_NS);
    svg.setAttribute("width", "452");
    svg.setAttribute("height", "628");
    svg.removeAttribute("class");
    return new XMLSerializer().serializeToString(svg).replace(/var\(--font-display\)/g, "Georgia, 'Times New Roman', serif");
  } finally {
    root.unmount();
  }
}

// cards = [{ card }] (ไพ่จาก lib/tarotDeck หรือ lib/pokerDeck) → HTMLImageElement[] ลำดับเดียวกัน (ใบที่โหลดไม่ได้ = null)
export async function loadCardArt(cards) {
  // ออกจาก call stack ของ React ก่อน (เรียกจาก effect/handler ได้) — flushSync ใช้ระหว่าง React กำลังวาดไม่ได้
  await new Promise((r) => setTimeout(r, 0));
  return Promise.all(
    cards.map(({ card }) => {
      if (card.type === "poker") {
        const markup = pokerSvgMarkup(card);
        return markup ? loadImage("data:image/svg+xml;charset=utf-8," + encodeURIComponent(markup)) : null;
      }
      return loadImage(tarotArt(card));
    })
  );
}
