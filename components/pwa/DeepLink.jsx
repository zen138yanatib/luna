"use client";

/* =====================================================================
   DeepLink — เปิดแอปตรงไปยังส่วนที่ลิงก์ระบุ
   ---------------------------------------------------------------------
   /?section=today|tarot|poker|chat|astro|birthday|phone|prayer|market   (shortcut ของไอคอนแอป)
   /?product=<id>  /?shop=<slug>                          (ปุ่ม "เปิดใน Selene" ของหน้าสาธารณะ)
   &lang=th|en|zh|ja → ใช้เป็นภาษาเริ่มต้น ถ้าผู้ใช้ยังไม่เคยเลือกภาษาเอง
   • ยังไม่ล็อกอิน: ตั้งค่าไว้ก่อน (state อยู่ใน provider ที่ครอบหน้าล็อกอิน) → ล็อกอินเสร็จเห็นหน้านั้นเลย
   • เก็บสำรองใน sessionStorage จนกว่าจะล็อกอิน (เผื่อรีเฟรชหน้าระหว่างทาง)
   • ลบพารามิเตอร์ของเราออกจาก URL ทันที — ไม่แตะ ?verify= / ?reset= ของ AuthContext
   • แตะการแจ้งเตือนตอนแอปเปิดอยู่แล้ว → service worker ส่ง { type: "OPEN_SECTION", section } มาที่นี่
   ===================================================================== */

import { useEffect, useRef } from "react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { useMarket } from "@/context/MarketContext";
import { STORE } from "@/lib/config";
import { isLang } from "@/lib/i18n";

import { DECKS } from "../shell/navItems";
const KEYS = ["section", "product", "shop", "lang", "source"];
const SAVE = "selene_deeplink";

function readLink() {
  const q = new URLSearchParams(location.search);
  if (!KEYS.some((k) => q.has(k))) return JSON.parse(sessionStorage.getItem(SAVE) || "null");
  const link = {
    section: q.get("section"),
    product: (q.get("product") || "").slice(0, 80) || null,
    shop: (q.get("shop") || "").slice(0, 120) || null,
    lang: q.get("lang"),
  };
  sessionStorage.setItem(SAVE, JSON.stringify(link));
  for (const k of KEYS) q.delete(k);
  const rest = q.toString();
  history.replaceState(history.state, "", location.pathname + (rest ? `?${rest}` : "") + location.hash);
  return link;
}

export default function DeepLink() {
  const { setDeck, setLang } = useApp();
  const { go } = useMarket();
  const { user } = useAuth();
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return; // StrictMode เรียก effect ซ้ำในโหมด dev
    done.current = true;
    let link = null;
    try {
      link = readLink();
    } catch {
      /* storage ถูกปิด / JSON เสีย — ข้าม */
    }
    if (!link) return;
    try {
      if (isLang(link.lang) && !localStorage.getItem(STORE.lang)) setLang(link.lang);
    } catch {
      /* ignore */
    }
    if (link.product) {
      setDeck("market");
      go("product", link.product);
    } else if (link.shop) {
      setDeck("market");
      go("shop", link.shop);
    } else if (DECKS.includes(link.section)) {
      setDeck(link.section);
    }
  }, [go, setDeck, setLang]);

  // แตะการแจ้งเตือน (public/sw.js) ขณะแอปเปิดอยู่ → ไปหมวดนั้นเลย ไม่ต้องโหลดหน้าใหม่
  useEffect(() => {
    const sw = typeof navigator !== "undefined" ? navigator.serviceWorker : null;
    if (!sw) return;
    const onMsg = (e) => {
      if (e.data?.type === "OPEN_SECTION" && DECKS.includes(e.data.section)) setDeck(e.data.section);
    };
    sw.addEventListener("message", onMsg);
    return () => sw.removeEventListener("message", onMsg);
  }, [setDeck]);

  // ล็อกอินแล้ว = ลิงก์ถูกใช้ไปแล้ว ไม่ต้องจำต่อ
  useEffect(() => {
    if (!user) return;
    try {
      sessionStorage.removeItem(SAVE);
    } catch {
      /* ignore */
    }
  }, [user]);

  return null;
}
