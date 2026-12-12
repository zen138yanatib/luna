// =====================================================================
// history.js — ประวัติการดูดวง + บันทึกส่วนตัว (migration 015_history)
// ---------------------------------------------------------------------
// เก็บเฉพาะ "ข้อมูลตั้งต้น" ที่สั้นและพอจะวาดผลเดิมกลับมาได้ (หน้าเว็บคำนวณคำทำนายใหม่เอง):
//   tarot / poker  { mode: 1|3, cards: [{ id, r? }], q? }   id ทาโรต์ = 0–21 · ไพ่ป๊อก = "AH" "0S" "X1" …
//   birthday       { d, m, y, g: "f"|"m" }
//   phone          { n: "0812345678" }
//   daily          { id, r, day: "YYYY-MM-DD" }               ไพ่ประจำวัน — วันละแถวเดียว (dedupe_key)
// + ข้อความ AI (ถ้าผู้ใช้กดให้ AI ทำนาย — คำนวณใหม่ไม่ได้ จึงเก็บทั้งข้อความ) + โน้ต + ติดดาว
// ทุกคำสั่งมี email ของเจ้าของใน where เสมอ → คนอื่นอ่าน/แก้/ลบแถวของเราไม่ได้ (ตอบ 404 เหมือนไม่มีแถวนั้น)
// แต่ละคนเก็บได้ไม่เกิน HISTORY_MAX แถว (ค่าเริ่มต้น 1000) — เกินแล้วลบแถวเก่าสุดที่ไม่ได้ติดดาวก่อน
// =====================================================================

import { randomBytes } from "node:crypto";
import * as db from "./pg/db.js";
import { LANGS } from "./validate.js";

export const HISTORY_TYPES = ["tarot", "poker", "birthday", "phone", "daily"];
export const NOTE_MAX = 2000;
export const AI_MAX = 8000;
export const QUESTION_MAX = 300;
export const PAGE_MAX = 50;
export const historyCap = () => Math.max(1, parseInt(process.env.HISTORY_MAX || "1000", 10) || 1000);

const TAROT_COUNT = 22;
const POKER_ID = /^(?:[A789JQK0][HDCS]|X[12])$/;
const ID_RE = /^h_[0-9a-f]{16}$/;
export const isHistoryId = (id) => typeof id === "string" && ID_RE.test(id);

const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

function validDate(y, m, d) {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}
function validDay(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
  return !!m && validDate(+m[1], +m[2], +m[3]);
}

// ข้อความหลายบรรทัดจากผู้ใช้: \r\n → \n · ตัดอักขระควบคุม (ยกเว้นขึ้นบรรทัด/แท็บ)
// eslint-disable-next-line no-control-regex
const cleanText = (s) => String(s).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");

// ตรวจและสร้างข้อมูลใหม่จากฟิลด์ที่รู้จักเท่านั้น (ฟิลด์อื่นทิ้ง) → { data, dedupeKey } หรือ { error }
export function cleanEntry(type, raw) {
  if (!HISTORY_TYPES.includes(type)) return { error: "bad_type" };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { error: "bad_data" };

  if (type === "tarot" || type === "poker") {
    const mode = raw.mode;
    if (mode !== 1 && mode !== 3) return { error: "bad_mode" };
    if (!Array.isArray(raw.cards) || raw.cards.length !== mode) return { error: "bad_cards" };
    const cards = [];
    for (const c of raw.cards) {
      if (!c || typeof c !== "object") return { error: "bad_cards" };
      if (type === "tarot") {
        if (!isInt(c.id, 0, TAROT_COUNT - 1)) return { error: "bad_cards" };
        cards.push({ id: c.id, r: c.r === true });
      } else {
        if (typeof c.id !== "string" || !POKER_ID.test(c.id) || c.r === true) return { error: "bad_cards" };
        cards.push({ id: c.id });
      }
    }
    if (new Set(cards.map((c) => c.id)).size !== cards.length) return { error: "bad_cards" };
    const data = { mode, cards };
    if (raw.q !== undefined && raw.q !== null && raw.q !== "") {
      if (typeof raw.q !== "string" || raw.q.length > QUESTION_MAX) return { error: "bad_question" };
      const q = cleanText(raw.q).trim();
      if (q) data.q = q;
    }
    return { data };
  }

  if (type === "birthday") {
    const { d, m, y, g } = raw;
    const thisYear = new Date().getUTCFullYear();
    if (!isInt(y, 1920, thisYear) || !isInt(m, 1, 12) || !isInt(d, 1, 31) || !validDate(y, m, d)) return { error: "bad_date" };
    if (g !== "f" && g !== "m") return { error: "bad_gender" };
    return { data: { d, m, y, g } };
  }

  if (type === "phone") {
    if (typeof raw.n !== "string" || !/^0\d{8,9}$/.test(raw.n)) return { error: "bad_phone" };
    return { data: { n: raw.n } };
  }

  // daily
  if (!isInt(raw.id, 0, TAROT_COUNT - 1) || typeof raw.r !== "boolean" || !validDay(raw.day)) return { error: "bad_daily" };
  return { data: { id: raw.id, r: raw.r, day: raw.day }, dedupeKey: "daily:" + raw.day };
}

export function cleanAi(v) {
  if (v === undefined) return { skip: true };
  if (v === null || v === "") return { value: null };
  if (typeof v !== "string" || v.length > AI_MAX) return { error: "bad_ai_text" };
  const t = cleanText(v).trim();
  return { value: t || null };
}

export function cleanNote(v) {
  if (typeof v !== "string") return { error: "bad_note" };
  const t = cleanText(v);
  if (t.length > NOTE_MAX) return { error: "note_too_long" };
  return { value: t.trim() ? t : "" };
}

export function toItem(r) {
  if (!r) return null;
  return {
    id: r.id,
    type: r.type,
    data: r.data,
    aiText: r.ai_text ?? null,
    note: r.note,
    starred: r.starred,
    lang: r.lang,
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  };
}

const newId = () => "h_" + randomBytes(8).toString("hex");
// เวลาสร้างไม่ซ้ำกันในโปรเซสเดียว (บันทึก 2 ครั้งในมิลลิวินาทีเดียวกันยังเรียงตามลำดับที่ส่งมา)
let lastTs = 0;
const stamp = (now) => (lastTs = Math.max(now, lastTs + 1));

// เพิ่มแถวใหม่ + ตัดแถวเก่าที่เกินเพดาน (ใน tx เดียว) · ไพ่ประจำวันซ้ำวันเดิม → คืนแถวเดิม (created:false)
export async function addEntry(email, { type, data, dedupeKey, aiText = null, lang = "th" }, at = Date.now()) {
  const now = stamp(at);
  return db.tx(async (t) => {
    const id = newId();
    const row = await t.one(
      `insert into reading_history (id, email, type, data, ai_text, lang, dedupe_key, created_at, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$8)
       on conflict (email, dedupe_key) where dedupe_key is not null do nothing
       returning *`,
      [id, email, type, JSON.stringify(data), aiText, LANGS.includes(lang) ? lang : "th", dedupeKey || null, now]
    );
    if (!row) {
      const existing = await t.one(`select * from reading_history where email = $1 and dedupe_key = $2`, [email, dedupeKey]);
      return { item: toItem(existing), created: false };
    }
    // เก็บแถวใหม่ไว้เสมอ แล้วเหลือแถวอื่นได้อีก cap-1 แถว (ติดดาวอยู่ก่อน แล้วใหม่ → เก่า)
    await t.q(
      `delete from reading_history where id in (
         select id from reading_history where email = $1 and id <> $2
         order by starred desc, created_at desc, id desc offset $3)`,
      [email, id, historyCap() - 1]
    );
    return { item: toItem(row), created: true };
  });
}

// cursor = "<created_at>.<id>" ของแถวสุดท้ายในหน้าก่อน
export function parseCursor(s) {
  if (s === undefined || s === "") return null;
  const m = /^(\d{1,16})\.(h_[0-9a-f]{16})$/.exec(String(s));
  return m ? { ts: Number(m[1]), id: m[2] } : false;
}

export async function listEntries(email, { type = null, starred = false, cursor = null, limit = 20 } = {}) {
  const where = ["email = $1"];
  const params = [email];
  if (type) where.push(`type = $${params.push(type)}`);
  if (starred) where.push("starred");
  if (cursor) where.push(`(created_at, id) < ($${params.push(cursor.ts)}, $${params.push(cursor.id)})`);
  const rows = await db.q(
    `select * from reading_history where ${where.join(" and ")} order by created_at desc, id desc limit $${params.push(limit + 1)}`,
    params
  );
  const more = rows.length > limit;
  const items = rows.slice(0, limit).map(toItem);
  const last = items[items.length - 1];
  return { items, nextCursor: more && last ? `${last.createdAt}.${last.id}` : null };
}

export async function countEntries(email) {
  const rows = await db.q(`select type, count(*)::int as n, count(*) filter (where starred)::int as s from reading_history where email = $1 group by type`, [email]);
  const counts = { all: 0, starred: 0 };
  for (const t of HISTORY_TYPES) counts[t] = 0;
  for (const r of rows) {
    counts[r.type] = r.n;
    counts.all += r.n;
    counts.starred += r.s;
  }
  return counts;
}

export const getEntry = async (email, id) => toItem(await db.one(`select * from reading_history where id = $1 and email = $2`, [id, email]));

// patch = { note?, starred?, aiText? } (ตรวจแล้ว) — คืนแถวใหม่ หรือ null ถ้าไม่ใช่ของผู้ใช้คนนี้
export async function updateEntry(email, id, patch, now = Date.now()) {
  const sets = [];
  const params = [id, email];
  if ("note" in patch) sets.push(`note = $${params.push(patch.note)}`);
  if ("starred" in patch) sets.push(`starred = $${params.push(patch.starred)}`);
  if ("aiText" in patch) sets.push(`ai_text = $${params.push(patch.aiText)}`);
  sets.push(`updated_at = $${params.push(now)}`);
  return toItem(await db.one(`update reading_history set ${sets.join(", ")} where id = $1 and email = $2 returning *`, params));
}

export async function deleteEntry(email, id) {
  return (await db.q(`delete from reading_history where id = $1 and email = $2 returning id`, [id, email])).length > 0;
}

export async function clearEntries(email) {
  return (await db.q(`delete from reading_history where email = $1 returning id`, [email])).length;
}

// สำหรับ /api/me/export (PDPA) — ทุกแถว เรียงเก่า → ใหม่
export async function exportEntries(c, email) {
  const rows = await c.q(`select * from reading_history where email = $1 order by created_at, id`, [email]);
  return rows.map((r) => {
    const { id, type, data, aiText, note, starred, lang, createdAt, updatedAt } = toItem(r);
    return { id, type, data, aiText, note, starred, lang, createdAt: new Date(createdAt).toISOString(), updatedAt: new Date(updatedAt).toISOString() };
  });
}
