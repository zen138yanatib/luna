"use client";

/* =====================================================================
   AppContext — ค่าที่ทั้งแอปใช้ร่วมกัน: ภาษา, ธีม, สำรับที่เลือก, โมเดล AI
   ทุกค่าจำไว้ใน localStorage ด้วยคีย์ชุดเดิมของเวอร์ชัน vanilla
   ===================================================================== */

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { STORE } from "@/lib/config";
import { UI_TEXT } from "@/lib/uiText";

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [lang, setLangState] = useState("en");
  const [theme, setThemeState] = useState("light");
  const [deck, setDeck] = useState("tarot"); // tarot | poker | birthday
  const [aiModel, setModelState] = useState("claude-haiku-4-5");

  // อ่านค่าที่จำไว้หลัง mount (localStorage ไม่มีตอน render ฝั่ง server)
  useEffect(() => {
    const savedLang = localStorage.getItem(STORE.lang);
    if (savedLang === "th" || savedLang === "en") setLangState(savedLang);

    // ธีมถูกตั้งบน <html> ไปแล้วโดยสคริปต์ใน layout (กันหน้าจอกระพริบ)
    setThemeState(document.documentElement.classList.contains("dark") ? "dark" : "light");

    const savedModel = localStorage.getItem(STORE.model);
    if (savedModel) setModelState(savedModel);
  }, []);

  const setLang = useCallback((next) => {
    setLangState(next);
    localStorage.setItem(STORE.lang, next);
    document.documentElement.lang = next;
  }, []);

  const setTheme = useCallback((next) => {
    setThemeState(next);
    localStorage.setItem(STORE.theme, next);
    document.documentElement.classList.toggle("dark", next === "dark");
  }, []);

  const setAiModel = useCallback((next) => {
    setModelState(next);
    localStorage.setItem(STORE.model, next);
  }, []);

  const t = UI_TEXT[lang];

  return (
    <AppContext.Provider
      value={{ lang, setLang, theme, setTheme, deck, setDeck, aiModel, setAiModel, t }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside <AppProvider>");
  return ctx;
}
