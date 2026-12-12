// =====================================================================
// routes/history.js — ประวัติการดูดวงของผู้ใช้ที่ล็อกอิน (ข้อมูล/กฎอยู่ที่ src/history.js)
// ---------------------------------------------------------------------
//  GET    /api/history?type=&starred=1&cursor=&limit=   รายการ (ใหม่ → เก่า) + counts ต่อหมวด (หน้าแรก)
//  POST   /api/history          { type, data, aiText?, lang? }   → 201 { item } (ไพ่ประจำวันซ้ำ → 200 แถวเดิม)
//  GET    /api/history/:id
//  PATCH  /api/history/:id      { note?, starred?, aiText? }
//  DELETE /api/history/:id
//  DELETE /api/history?confirm=all                              ลบทั้งหมดของฉัน
// ไม่ใช่เจ้าของแถว = 404 (ไม่บอกว่ามีแถวนั้นอยู่)
// =====================================================================

import { Router } from "express";
import { auth } from "./auth.js";
import { rateLimit } from "../market/ratelimit.js";
import {
  HISTORY_TYPES,
  PAGE_MAX,
  addEntry,
  cleanAi,
  cleanEntry,
  cleanNote,
  clearEntries,
  countEntries,
  deleteEntry,
  getEntry,
  isHistoryId,
  listEntries,
  parseCursor,
  updateEntry,
} from "../history.js";

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const MIN = 60 * 1000;

export function createHistoryRouter() {
  const r = Router();
  const readLimit = rateLimit({ name: "history-read", windowMs: MIN, max: 120 });
  const writeLimit = rateLimit({ name: "history-write", windowMs: MIN, max: 60 });

  r.use("/history", auth);

  r.get("/history", readLimit, wrap(async (req, res) => {
    const type = req.query.type ? String(req.query.type) : null;
    if (type && !HISTORY_TYPES.includes(type)) return res.status(400).json({ error: "bad_type" });
    const cursor = parseCursor(req.query.cursor);
    if (cursor === false) return res.status(400).json({ error: "bad_cursor" });
    const n = req.query.limit === undefined ? 20 : Number(req.query.limit);
    if (!Number.isInteger(n) || n < 1 || n > PAGE_MAX) return res.status(400).json({ error: "bad_limit" });
    const starred = req.query.starred === "1" || req.query.starred === "true";
    const page = await listEntries(req.user.email, { type, starred, cursor, limit: n });
    // จำนวนต่อหมวด (ป้ายบนชิปตัวกรอง) — เฉพาะหน้าแรก
    if (!cursor) page.counts = await countEntries(req.user.email);
    res.json(page);
  }));

  r.post("/history", writeLimit, wrap(async (req, res) => {
    const b = req.body || {};
    const clean = cleanEntry(b.type, b.data);
    if (clean.error) return res.status(400).json({ error: clean.error });
    const ai = cleanAi(b.aiText);
    if (ai.error) return res.status(400).json({ error: ai.error });
    if (ai.value && b.type !== "tarot" && b.type !== "poker") return res.status(400).json({ error: "bad_ai_text" });
    const out = await addEntry(req.user.email, {
      type: b.type,
      data: clean.data,
      dedupeKey: clean.dedupeKey,
      aiText: ai.value ?? null,
      lang: typeof b.lang === "string" ? b.lang : req.user.lang,
    });
    res.status(out.created ? 201 : 200).json({ item: out.item });
  }));

  // ลบทั้งหมด — ต้องส่ง confirm=all มาด้วย กันพลาดลบด้วย DELETE เปล่า ๆ
  r.delete("/history", writeLimit, wrap(async (req, res) => {
    if (req.query.confirm !== "all") return res.status(400).json({ error: "confirm_required" });
    res.json({ ok: true, deleted: await clearEntries(req.user.email) });
  }));

  r.param("id", (req, res, next, id) => (isHistoryId(id) ? next() : res.status(404).json({ error: "not_found" })));

  r.get("/history/:id", readLimit, wrap(async (req, res) => {
    const item = await getEntry(req.user.email, req.params.id);
    if (!item) return res.status(404).json({ error: "not_found" });
    res.json({ item });
  }));

  r.patch("/history/:id", writeLimit, wrap(async (req, res) => {
    const b = req.body || {};
    const patch = {};
    if (b.note !== undefined) {
      const n = cleanNote(b.note);
      if (n.error) return res.status(400).json({ error: n.error });
      patch.note = n.value;
    }
    if (b.starred !== undefined) {
      if (typeof b.starred !== "boolean") return res.status(400).json({ error: "bad_starred" });
      patch.starred = b.starred;
    }
    if (b.aiText !== undefined) {
      const ai = cleanAi(b.aiText);
      if (ai.error) return res.status(400).json({ error: ai.error });
      patch.aiText = ai.value;
    }
    if (!Object.keys(patch).length) return res.status(400).json({ error: "nothing_to_update" });
    if ("aiText" in patch && patch.aiText) {
      const cur = await getEntry(req.user.email, req.params.id);
      if (!cur) return res.status(404).json({ error: "not_found" });
      if (cur.type !== "tarot" && cur.type !== "poker") return res.status(400).json({ error: "bad_ai_text" });
    }
    const item = await updateEntry(req.user.email, req.params.id, patch);
    if (!item) return res.status(404).json({ error: "not_found" });
    res.json({ item });
  }));

  r.delete("/history/:id", writeLimit, wrap(async (req, res) => {
    if (!(await deleteEntry(req.user.email, req.params.id))) return res.status(404).json({ error: "not_found" });
    res.json({ ok: true });
  }));

  return r;
}
