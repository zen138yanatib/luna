"use client";

/* =====================================================================
   AppContext — ค่าที่ทั้งแอปใช้ร่วมกัน: ภาษา, ธีม, สำรับที่เลือก, โมเดล AI
   ทุกค่าจำไว้ใน localStorage ด้วยคีย์ชุดเดิมของเวอร์ชัน vanilla
   ===================================================================== */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { STORE } from "@/lib/config";
import { paintTheme, resolveTheme, timeOfDay, transitionTheme } from "@/lib/theme";
import { AI_MODELS, DEFAULT_AI_MODEL, UI_TEXT } from "@/lib/uiText";
import { LANG_META, isLang, normLang } from "@/lib/i18n";

const AppContext = createContext(null);

export function AppProvider({ children }) {
  // ภาษาเริ่มต้น = ไทย (ตรงกับ <html lang="th"> ที่ server เรนเดอร์) — ค่าที่ผู้ใช้เคยเลือกอ่านหลัง mount
  const [lang, setLangState] = useState("th");
  const [theme, setThemeState] = useState("light");     // ธีมที่ใช้อยู่จริง: light | dark
  const [themePref, setPrefState] = useState("auto");    // ที่ผู้ใช้เลือก: light | auto | dark
  const [tod, setTod] = useState("day");                 // ช่วงเวลาของวัน: dawn | day | dusk | night
  const [deck, setDeck] = useState("chat"); // chat | poker | birthday | phone | prayer | market
  const [aiModel, setModelState] = useState(DEFAULT_AI_MODEL);

  // อ่านค่าที่จำไว้หลัง mount (localStorage ไม่มีตอน render ฝั่ง server)
  useEffect(() => {
    // THEME_SCRIPT ใน layout ตั้ง <html lang> จาก localStorage ไว้แล้วก่อนวาดหน้า — อ่านจากตรงนั้น
    const savedLang = document.documentElement.dataset.lang;
    if (isLang(savedLang)) setLangState(savedLang);

    // ธีมถูกตั้งบน <html> ไปแล้วโดยสคริปต์ใน layout (กันหน้าจอกระพริบ)
    const savedTheme = localStorage.getItem(STORE.theme);
    setPrefState(savedTheme === "dark" || savedTheme === "light" ? savedTheme : "auto");
    setThemeState(document.documentElement.classList.contains("dark") ? "dark" : "light");
    setTod(timeOfDay());

    const savedModel = localStorage.getItem(STORE.model);
    // รุ่นที่เคยเลือกไว้อาจเลิกใช้แล้ว (เช่น claude-haiku-4-5) → กลับไปใช้ค่าเริ่มต้น
    if (savedModel && AI_MODELS.some((x) => x.id === savedModel)) setModelState(savedModel);
  }, []);

  const setLang = useCallback((value) => {
    const next = normLang(value);
    setLangState(next);
    localStorage.setItem(STORE.lang, next);
    document.documentElement.dataset.lang = next;
    document.documentElement.lang = LANG_META[next].html;
  }, []);

  /* เลือกธีม: "light" | "dark" | "auto" — ส่ง origin ({x, y}) มาด้วยถ้าอยากได้วงแสงขยายจากจุดนั้น */
  const setTheme = useCallback((pref, origin) => {
    const next = resolveTheme(pref);
    localStorage.setItem(STORE.theme, pref);
    setPrefState(pref);
    const apply = () => {
      flushSync(() => setThemeState(next));
      paintTheme(next);
    };
    const current = document.documentElement.classList.contains("dark") ? "dark" : "light";
    if (current === next) apply();
    else transitionTheme(apply, origin);
  }, []);

  // ทุกนาที: อัปเดตช่วงเวลาของวัน (เปลี่ยนโทนฉากหลัง) และถ้าเป็นโหมด auto ก็สลับมืด/สว่างตามเวลา
  useEffect(() => {
    const tick = () => {
      const now = timeOfDay();
      setTod(now);
      const pref = localStorage.getItem(STORE.theme);
      const auto = pref !== "dark" && pref !== "light";
      const next = auto ? resolveTheme("auto") : pref;
      const current = document.documentElement.classList.contains("dark") ? "dark" : "light";
      if (next !== current) {
        setThemeState(next);
        transitionTheme(() => paintTheme(next, now), { x: window.innerWidth / 2, y: 0 });
      } else {
        document.documentElement.dataset.tod = now;
      }
    };
    const id = setInterval(tick, 60 * 1000);
    return () => clearInterval(id);
  }, []);

  const setAiModel = useCallback((next) => {
    setModelState(next);
    localStorage.setItem(STORE.model, next);
  }, []);

  const value = useMemo(
    () => ({ lang, setLang, theme, themePref, setTheme, tod, deck, setDeck, aiModel, setAiModel, t: UI_TEXT[lang] }),
    [lang, setLang, theme, themePref, setTheme, tod, deck, aiModel, setAiModel]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside <AppProvider>");
  return ctx;
}
