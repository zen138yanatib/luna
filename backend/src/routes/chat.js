// =====================================================================
// routes/chat.js — บทสนทนากับ Selene ที่เก็บฝั่ง server + ความจำ (ผู้ใช้ควบคุมเองตาม PDPA)
// ---------------------------------------------------------------------
//  GET    /api/chat/conversations            รายการบทสนทนาของฉัน (ใหม่สุดก่อน)
//  POST   /api/chat/conversations            { title? } เริ่มบทสนทนาใหม่ (บทก่อนหน้าถูกสรุปเข้าความจำ)
//  DELETE /api/chat/conversations            ลบบทสนทนาทั้งหมด
//  GET    /api/chat/conversations/:id        { conversation, messages }
//  PATCH  /api/chat/conversations/:id        { title } เปลี่ยนชื่อ
//  DELETE /api/chat/conversations/:id        ลบ
//  GET    /api/chat/memory                   { enabled, items, limit }
//  PUT    /api/chat/memory/settings          { enabled } เปิด/ปิดความจำ
//  DELETE /api/chat/memory/:id               ลบความจำข้อเดียว
//  DELETE /api/chat/memory                   ลืมทุกอย่าง
// การส่งข้อความ = POST /api/ai/chat { conversationId, message, model } (server.js — ใช้ runAi ร่วมกับ AI อื่น)
// ทุกคำสั่งตรวจเจ้าของ (email) ในคำสั่ง SQL เอง — ของคนอื่น = 404
// =====================================================================

import { Router } from "express";
import { auth } from "./auth.js";
import { rateLimit } from "../market/ratelimit.js";
import * as C from "../chatMemory.js";

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const readLimit = rateLimit({ name: "chat-read", windowMs: 60 * 1000, max: 120 });
const writeLimit = rateLimit({ name: "chat-write", windowMs: 60 * 1000, max: 60 });

export function createChatRouter() {
  const r = Router();
  r.use(auth);

  r.get("/conversations", readLimit, wrap(async (req, res) => {
    res.json({ conversations: await C.listConversations(req.user.email), limit: C.LIMITS.conversations });
  }));

  r.post("/conversations", writeLimit, wrap(async (req, res) => {
    const title = typeof req.body?.title === "string" ? req.body.title : "";
    const conversation = await C.createConversation(req.user.email, title);
    // บทก่อนหน้าจบแล้ว → สกัดความจำ/สรุป ก่อนผู้ใช้ส่งข้อความแรก (รอไม่นาน — ช้าก็ปล่อยทำต่อเบื้องหลัง)
    await C.finalizeOthers(req.user, conversation.id).catch((e) => console.error("[chat memory]", e.message));
    res.status(201).json({ conversation });
  }));

  r.delete("/conversations", writeLimit, wrap(async (req, res) => {
    res.json({ ok: true, deleted: await C.deleteAllConversations(req.user.email) });
  }));

  r.get("/conversations/:id", readLimit, wrap(async (req, res) => {
    const conversation = await C.getConversation(req.user.email, req.params.id);
    if (!conversation) return res.status(404).json({ error: "not_found" });
    res.json({ conversation, messages: await C.getMessages(req.user.email, conversation.id) });
  }));

  r.patch("/conversations/:id", writeLimit, wrap(async (req, res) => {
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    if (!title || title.length > C.LIMITS.titleChars) return res.status(400).json({ error: "bad_title" });
    const conversation = await C.renameConversation(req.user.email, req.params.id, title);
    if (!conversation) return res.status(404).json({ error: "not_found" });
    res.json({ conversation });
  }));

  r.delete("/conversations/:id", writeLimit, wrap(async (req, res) => {
    if (!(await C.deleteConversation(req.user.email, req.params.id))) return res.status(404).json({ error: "not_found" });
    res.json({ ok: true });
  }));

  r.get("/memory", readLimit, wrap(async (req, res) => {
    const e = req.user.email;
    res.json({ enabled: await C.memoryEnabled(e), items: await C.listMemory(e), limit: C.LIMITS.memoryItems });
  }));

  r.put("/memory/settings", writeLimit, wrap(async (req, res) => {
    if (typeof req.body?.enabled !== "boolean") return res.status(400).json({ error: "bad_enabled" });
    await C.setMemoryEnabled(req.user.email, req.body.enabled);
    res.json({ enabled: req.body.enabled });
  }));

  r.delete("/memory/:id", writeLimit, wrap(async (req, res) => {
    if (!(await C.deleteMemory(req.user.email, req.params.id))) return res.status(404).json({ error: "not_found" });
    res.json({ ok: true });
  }));

  r.delete("/memory", writeLimit, wrap(async (req, res) => {
    await C.forgetAll(req.user.email);
    res.json({ ok: true });
  }));

  return r;
}
