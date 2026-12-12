/* =====================================================================
   historyApi.js — ประวัติการดูดวง: เรียก /api/history + แปลงไพ่ ↔ รหัสสั้นที่เก็บในฐานข้อมูล
   ---------------------------------------------------------------------
   หน้าเว็บเก็บแค่ "ข้อมูลตั้งต้น" (รหัสไพ่ ตั้ง/กลับหัว วันเกิด เบอร์) แล้วคำนวณคำทำนายใหม่ตอนเปิดดู
     tarot / poker  { mode, cards: [{ id, r }], q? }   ทาโรต์ id = เลขไพ่ 0–21 · ไพ่ป๊อก id = "AH" "0S" "X1" …
     birthday       { d, m, y, g }
     phone          { n }
     daily          { id, r, day }
   เปิดหน้าประวัติจากที่ไหนก็ได้: openHistory() → components/history/HistoryHost.jsx ฟังอยู่
   ===================================================================== */

import { api, getAccess } from "./api";
import { POKER_DECK } from "./pokerDeck";
import { TAROT_DECK } from "./tarotDeck";

export const HISTORY_OPEN_EVENT = "selene:history-open";
export const HISTORY_CHANGED_EVENT = "selene:history-changed";
export const HISTORY_TYPES = ["tarot", "poker", "birthday", "phone", "daily"];
export const NOTE_MAX = 2000;

// เปิดหน้าต่างประวัติ (id = เปิดรายการนั้นเลย)
export function openHistory(id = null) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(HISTORY_OPEN_EVENT, { detail: { id } }));
}
const changed = () => typeof window !== "undefined" && window.dispatchEvent(new Event(HISTORY_CHANGED_EVENT));

// ---------- ไพ่ ↔ รหัส ----------
const pokerCode = (card) => (card.img || "").split("/").pop().replace(/\.png$/, "");
export function cardKey(card) {
  return card.type === "poker" ? pokerCode(card) : card.n;
}
const POKER_BY_CODE = new Map(POKER_DECK.map((c) => [pokerCode(c), c]));
export function cardFromKey(type, key) {
  if (type === "poker") return POKER_BY_CODE.get(key) || null;
  return TAROT_DECK.find((c) => c.n === key) || null;
}

// picks ของหน้าดูไพ่ [{ card, reversed }] → ข้อมูลที่เก็บ
export function readingData(picks) {
  return {
    mode: picks.length,
    cards: picks.map(({ card, reversed }) => (card.type === "poker" ? { id: cardKey(card) } : { id: card.n, r: !!reversed })),
  };
}
// กลับกัน (รหัสที่ไม่รู้จัก = ข้าม)
export function readingPicks(type, data) {
  return (data?.cards || [])
    .map((c) => ({ card: cardFromKey(type, c.id), reversed: !!c.r }))
    .filter((p) => p.card);
}

// ---------- API ----------
// บันทึกผลดูดวง — ยังไม่ล็อกอิน/ออฟไลน์ = ไม่บันทึก (ไม่ขัดการดูดวง) · คืนรายการที่บันทึก หรือ null
export async function saveHistory({ type, data, aiText, lang }) {
  if (!getAccess()) return null;
  const r = await api("/api/history", { method: "POST", auth: true, body: { type, data, aiText: aiText || undefined, lang } });
  if (!r.ok) return null;
  changed();
  return r.data.item;
}

export function listHistory({ type, starred, cursor, limit = 20 } = {}) {
  const qs = new URLSearchParams({ limit: String(limit) });
  if (type) qs.set("type", type);
  if (starred) qs.set("starred", "1");
  if (cursor) qs.set("cursor", cursor);
  return api("/api/history?" + qs, { auth: true });
}

export const getHistory = (id) => api(`/api/history/${encodeURIComponent(id)}`, { auth: true });

export async function updateHistory(id, patch) {
  const r = await api(`/api/history/${encodeURIComponent(id)}`, { method: "PATCH", auth: true, body: patch });
  if (r.ok) changed();
  return r;
}

export async function deleteHistory(id) {
  const r = await api(`/api/history/${encodeURIComponent(id)}`, { method: "DELETE", auth: true });
  if (r.ok) changed();
  return r;
}

export async function clearHistory() {
  const r = await api("/api/history?confirm=all", { method: "DELETE", auth: true });
  if (r.ok) changed();
  return r;
}
