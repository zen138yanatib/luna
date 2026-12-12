"use client";

/* ตั้ง html[data-deck] → สีออโรรา/สีลูกเล่นของหน้า (app/styles/themes.css)
   แยกจาก DeckFx เพื่อให้สีของหน้ามาทันที ส่วนลูกเล่นหนัก ๆ ค่อยโหลดตามมา */

import { useEffect } from "react";

export function DeckTheme({ deck }) {
  useEffect(() => {
    const el = document.documentElement;
    if (deck) el.setAttribute("data-deck", deck);
    else el.removeAttribute("data-deck");
    return () => el.removeAttribute("data-deck");
  }, [deck]);
  return null;
}
