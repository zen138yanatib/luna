/* =====================================================================
   navItems.js — หมวดทั้งหมดของแอป + ไอคอน + สีประจำหมวด (ใช้ร่วมกันทั้งเมนู หัวหน้า และการ์ด)
   ---------------------------------------------------------------------
   deck (ค่าใน AppContext) ≠ รายการเมนูเสมอไป: เมนู "ไพ่" ครอบสองสำรับ (tarot | poker)
   ===================================================================== */

import { BookOpenText, Cake, CalendarHeart, LayoutGrid, MessageCircleHeart, Orbit, ShoppingBag, Smartphone, WandSparkles } from "lucide-react";

// ทุก deck ที่เปิดได้ (ลิงก์ ?section= ใช้รายการนี้ตรวจ)
export const DECKS = ["today", "tarot", "poker", "chat", "astro", "birthday", "phone", "prayer", "market"];
export const CARD_DECKS = ["tarot", "poker"];

// สีประจำหมวด: tint = สีไอคอน/จุด · soft = พื้นจางหลังไอคอน
// grad = พื้นไล่สีของแบนเนอร์/ไอคอนใหญ่ — ink = สีตัวหนังสือบน grad (ผ่าน WCAG)
export const DECK_COLORS = {
  today: { dot: "#e0457b", tint: "#d6336c", grad: "linear-gradient(135deg,#ff5a8a,#8b5cf6)", glow: "rgba(236,79,128,.4)", ink: "#ffffff" },
  cards: { dot: "#8b5cf6", tint: "#7c4ddf", grad: "linear-gradient(135deg,#7c4ddf,#d63a6c)", glow: "rgba(139,92,246,.4)", ink: "#ffffff" },
  chat: { dot: "#ec4f80", tint: "#d6336c", grad: "linear-gradient(135deg,#d63a6c,#7c4ddf)", glow: "rgba(236,79,128,.45)", ink: "#ffffff" },
  poker: { dot: "#ff7a59", tint: "#e0582f", grad: "linear-gradient(135deg,#ffb347,#ff7a59 50%,#ff5a7a)", glow: "rgba(255,122,89,.45)", ink: "#2a0d05" },
  tarot: { dot: "#8b5cf6", tint: "#7c4ddf", grad: "linear-gradient(135deg,#7c4ddf,#d63a6c)", glow: "rgba(139,92,246,.45)", ink: "#ffffff" },
  astro: { dot: "#d4a94e", tint: "#9a6b12", grad: "linear-gradient(135deg,#1e1b4b,#3b2f7a 55%,#b8860b)", glow: "rgba(212,169,78,.45)", ink: "#fde9b0" },
  birthday: { dot: "#14b8a6", tint: "#0f9488", grad: "linear-gradient(135deg,#2dd4bf,#38bdf8)", glow: "rgba(45,212,191,.45)", ink: "#032b30" },
  phone: { dot: "#a78bfa", tint: "#7c5ce0", grad: "linear-gradient(135deg,#7c5ce0,#d63a6c 60%,#e65a32)", glow: "rgba(167,139,250,.45)", ink: "#ffffff" },
  prayer: { dot: "#f5b13d", tint: "#c27c0e", grad: "linear-gradient(135deg,#ffd166,#f5b13d 45%,#ff9a5c)", glow: "rgba(245,177,61,.45)", ink: "#2e1b00" },
  market: { dot: "#38bdf8", tint: "#0284c7", grad: "linear-gradient(135deg,#0284c7,#4f46e5 55%,#7c3aed)", glow: "rgba(56,189,248,.45)", ink: "#ffffff" },
  more: { dot: "#94a3b8", tint: "#64748b", grad: "linear-gradient(135deg,#94a3b8,#64748b)", glow: "rgba(148,163,184,.4)", ink: "#ffffff" },
};

// รายการเมนู (ลำดับ = ลำดับที่แสดง) · decks = deck ที่ทำให้รายการนี้ "อยู่หน้านี้"
export const NAV = [
  { id: "today", icon: CalendarHeart, decks: ["today"] },
  { id: "cards", icon: WandSparkles, decks: CARD_DECKS },
  { id: "chat", icon: MessageCircleHeart, decks: ["chat"] },
  { id: "astro", icon: Orbit, decks: ["astro"] },
  { id: "birthday", icon: Cake, decks: ["birthday"] },
  { id: "phone", icon: Smartphone, decks: ["phone"] },
  { id: "prayer", icon: BookOpenText, decks: ["prayer"] },
  { id: "market", icon: ShoppingBag, decks: ["market"] },
];
export const MORE_ICON = LayoutGrid;

// แถบล่างบนมือถือ: 4 หลัก + "เพิ่มเติม" (ที่เหลืออยู่ในแผ่นล่าง)
export const TAB_IDS = ["today", "cards", "chat", "market"];
export const MORE_IDS = ["astro", "birthday", "phone", "prayer"];

export const navOf = (deck) => NAV.find((n) => n.decks.includes(deck)) || NAV[0];
export const colorOf = (deck) => DECK_COLORS[deck] || DECK_COLORS.today;
