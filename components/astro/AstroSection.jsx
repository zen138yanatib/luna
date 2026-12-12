"use client";

/* หมวด "ดวงดาว": ดวงตามราศี · ผังดาวเกิด · ดูดวงคู่ (สลับด้วยแถบแบ่งช่อง)
   ตำแหน่งดาวคำนวณในเครื่องด้วย astronomy-engine (lib/astro/*) — ไม่ต้องเรียกเซิร์ฟเวอร์ ยกเว้นปุ่ม AI */

import { useEffect, useState } from "react";
import { HeartHandshake, Orbit, Sparkles } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ASTRO_TEXT } from "@/lib/astroText";
import { Segmented } from "../ui/kit";
import Compatibility from "./Compatibility";
import Horoscope from "./Horoscope";
import NatalChart from "./NatalChart";

const TABS = ["horoscope", "natal", "compat"];
const TAB_KEY = "selene_astro_tab";

export default function AstroSection() {
  const { lang } = useApp();
  const t = ASTRO_TEXT[lang];
  const [tab, setTab] = useState("horoscope");

  // จำแท็บล่าสุดไว้ระหว่างเปิดแอป (sessionStorage)
  useEffect(() => {
    try {
      const v = sessionStorage.getItem(TAB_KEY);
      if (TABS.includes(v)) setTab(v);
    } catch {
      /* storage ถูกปิด */
    }
  }, []);
  const pick = (v) => {
    setTab(v);
    try {
      sessionStorage.setItem(TAB_KEY, v);
    } catch {
      /* ignore */
    }
  };

  return (
    <section className="relative z-[1] mx-auto w-full max-w-[1080px] px-5 pb-12 text-left sm:px-8 motion-safe:animate-fade-in-lg" data-astro={tab}>
      <div className="mb-5">
        <Segmented
          className="!flex w-full sm:!inline-flex sm:w-auto [&>button]:min-w-0 [&>button]:flex-1 [&>button]:justify-center [&>button]:px-2 sm:[&>button]:px-4 max-sm:[&>button>svg]:hidden"
          label={t.tabsAria}
          value={tab}
          onChange={pick}
          options={[
            { id: "horoscope", label: t.tabs.horoscope, icon: Sparkles },
            { id: "natal", label: t.tabs.natal, icon: Orbit },
            { id: "compat", label: t.tabs.compat, icon: HeartHandshake },
          ]}
        />
      </div>
      <div key={tab} className="motion-safe:animate-fade-in">
        {tab === "horoscope" ? <Horoscope /> : tab === "natal" ? <NatalChart /> : <Compatibility />}
      </div>
      <p className="mt-8 text-center text-caption text-ink-soft">{t.disclaimer}</p>
    </section>
  );
}
