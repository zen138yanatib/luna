"use client";

import { useEffect } from "react";

/* ใส่ data-edge ให้แถวเลื่อนแนวนอน (คู่กับคลาส .scroll-fade-x ใน globals.css)
   none = ไม่ล้น · start = อยู่ซ้ายสุด (จางแค่ขวา) · end = อยู่ขวาสุด (จางแค่ซ้าย) · ไม่ใส่ = จางสองฝั่ง */
export default function useScrollEdge(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      const edge = max <= 1 ? "none" : el.scrollLeft <= 1 ? "start" : el.scrollLeft >= max - 1 ? "end" : "";
      if (edge) el.dataset.edge = edge;
      else delete el.dataset.edge;
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    Array.from(el.children).forEach((c) => ro?.observe(c));
    return () => {
      el.removeEventListener("scroll", update);
      ro?.disconnect();
    };
  }, [ref]);
}
