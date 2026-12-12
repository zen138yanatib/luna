// =====================================================================
// ai.js — จุดเดียวที่คุยกับ Claude (ผ่าน @anthropic-ai/sdk)
// ---------------------------------------------------------------------
// • ใช้ทั้งคำทำนาย (/api/ai/interpret) และ AI ในตลาด (src/market/ai.js)
// • credential: ANTHROPIC_API_KEY ใน .env (SDK หาเองจาก env / โปรไฟล์ `ant auth login`)
// • รุ่นเริ่มต้น claude-opus-5-5 — ผู้ใช้เลือกรุ่นอื่นในหน้าตั้งค่าได้ (เฉพาะใน AI_MODELS)
// • เปิด refusal fallback ไว้ (fallbacks: "default") — ถ้าโมเดลปฏิเสธคำขอ
//   ฝั่ง API จะส่งต่อให้โมเดลสำรองตอบในคำขอเดียวกัน (Haiku ไม่มีตัวเลือกนี้)
// • ผิดพลาด → throw AiError(code, status) ให้ route แปลงเป็น JSON
// =====================================================================

import Anthropic from "@anthropic-ai/sdk";
import * as db from "./pg/db.js";
import { AI_MODELS, DEFAULT_MODEL } from "./ai-models.js";
import { dailyLimitFor } from "./membership.js";

export { AI_MODELS, DEFAULT_MODEL };

// เลือกรุ่นจากที่ผู้ใช้ขอ — ต้องอยู่ในรายการที่แอดมินเปิดไว้ (settings.aiModels)
// ไม่ส่ง allowed มา (โค้ดเก่า/เทสต์) = ใช้รายการเต็ม
export const pickModel = (m, allowed = AI_MODELS) => {
  if (allowed.includes(m)) return m;
  return allowed.includes(DEFAULT_MODEL) ? DEFAULT_MODEL : allowed[0] || DEFAULT_MODEL;
};

// เพดานความยาวคำตอบต่องาน — กันค่าใช้จ่ายบานปลายถ้ามีคนพยายามขอคำตอบยาวมาก ๆ
// (คำทำนาย/แชทจริงยาวไม่กี่ร้อยคำ — เพดานนี้เผื่อไว้หลายเท่าแล้ว)
export const MAX_OUTPUT = { reading: 4000, chat: 3000, short: 4000, json: 8000 };

export class AiError extends Error {
  constructor(code, status = 502) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

let client = null;
function getClient() {
  // สร้างครั้งแรกที่ใช้ — ให้เซิร์ฟเวอร์เปิดได้แม้ยังไม่ตั้ง key (ฟีเจอร์อื่นยังใช้ได้)
  // ANTHROPIC_BASE_URL (ถ้าตั้ง) ใช้ชี้ไปเซิร์ฟเวอร์จำลองตอนรันเทสต์
  if (!client) client = new Anthropic({ maxRetries: 2, timeout: 120_000 });
  return client;
}

// ใช้ในเทสต์เท่านั้น: ล้าง client เพื่อให้อ่าน env ใหม่
export function _resetClient() {
  client = null;
}

function fallbackParams(model) {
  return model === "claude-haiku-5-5" ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };
}

// แปลง error ของ SDK เป็นรหัสที่หน้าเว็บเข้าใจ (เรียงจากเจาะจงไปกว้าง)
function toAiError(err) {
  if (err instanceof AiError) return err;
  if (err instanceof Anthropic.AuthenticationError) return new AiError("server_no_api_key", 503);
  if (err instanceof Anthropic.RateLimitError) return new AiError("ai_busy", 429);
  if (err instanceof Anthropic.BadRequestError) return new AiError("ai_bad_request", 502);
  if (err instanceof Anthropic.APIConnectionError) return new AiError("upstream_unreachable", 502);
  if (err instanceof Anthropic.APIError) return new AiError("upstream_error", 502);
  // ไม่มี credential เลย SDK จะ throw ตอนสร้าง/ส่งคำขอ (ไม่ใช่ APIError)
  if (/api.?key|auth/i.test(String(err?.message))) return new AiError("server_no_api_key", 503);
  console.error("[ai]", err);
  return new AiError("upstream_error", 502);
}

function checkStop(msg) {
  if (msg.stop_reason === "refusal") throw new AiError("ai_refused", 422);
}

// ---------------------------------------------------------------------
// โควตาต่อวัน (DAILY_LIMIT ใน .env, 0 = ไม่จำกัด) — นับทุกการเรียก AI · สมาชิก Selene Plus ได้มากขึ้น (membership.dailyLimitFor)
// ---------------------------------------------------------------------
// งานเบื้องหลังที่ผู้ใช้ไม่ได้สั่งเอง (สกัดความจำแชท — src/chatMemory.js) บันทึกเป็นการใช้ AI ให้แอดมินเห็นค่าใช้จ่าย
// แต่ไม่นับเข้าโควตารายวันของผู้ใช้
const QUOTA_FILTER = `and coalesce(feature, '') <> 'chatMemory'`;

const dayStartMs = () => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return start.getTime();
};

export async function overQuota(email) {
  const limit = await dailyLimitFor(email);
  if (!limit) return false;
  const r = await db.one(`select count(*)::int as n from events where email = $1 and type = 'ai' and ts >= $2 ${QUOTA_FILTER}`, [email, dayStartMs()]);
  return r.n >= limit;
}

export async function recordAiUse(user, model, feature) {
  await db.q(`insert into events (email, name, type, model, feature, ts) values ($1,$2,'ai',$3,$4,$5)`, [user.email, user.name, model, feature, Date.now()]);
}

// จองโควตา "ก่อน" เรียก AI (บันทึกก่อนแล้วค่อยนับ) — ยิงพร้อมกันหลายคำขอก็เกินโควตาไม่ได้
// คืน id ของแถวที่จอง หรือ null ถ้าเกินโควตา · งานล้มเหลว → releaseAiUse(id) คืนโควตา
export async function reserveAiUse(user, model, feature) {
  const row = await db.one(
    `insert into events (email, name, type, model, feature, ts) values ($1,$2,'ai',$3,$4,$5) returning id`,
    [user.email, user.name, model, feature, Date.now()]
  );
  const limit = await dailyLimitFor(user.email);
  if (limit) {
    // นับเฉพาะแถวที่จองก่อนหน้าเรา (id น้อยกว่า) → คำขอที่มาพร้อมกันตัดสินได้ตรงกันเสมอ
    const r = await db.one(`select count(*)::int as n from events where email = $1 and type = 'ai' and ts >= $2 and id <= $3 ${QUOTA_FILTER}`, [user.email, dayStartMs(), row.id]);
    if (r.n > limit) {
      await releaseAiUse(row.id);
      return null;
    }
  }
  return row.id;
}

export async function releaseAiUse(id) {
  if (id) await db.q(`delete from events where id = $1 and type = 'ai'`, [id]).catch(() => {});
}

// ---------------------------------------------------------------------
// สตรีมข้อความ — onText(chunk) ถูกเรียกทุกครั้งที่มีข้อความใหม่
// ส่ง prompt (ข้อความเดียว) หรือ messages (บทสนทนาหลายรอบ [{role, content}]) อย่างใดอย่างหนึ่ง
// คืนข้อความเต็มเมื่อจบ
// ---------------------------------------------------------------------
export async function streamText({ model, system, prompt, messages, effort = "low", maxTokens = MAX_OUTPUT.reading, signal, onText }) {
  try {
    const stream = getClient().beta.messages.stream({
      model,
      max_tokens: maxTokens,
      output_config: { effort },
      system,
      messages: messages || [{ role: "user", content: prompt }],
      ...fallbackParams(model),
    }, signal ? { signal } : undefined);
    stream.on("text", (t) => onText(t));
    const msg = await stream.finalMessage();
    checkStop(msg);
    return msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  } catch (err) {
    throw toAiError(err);
  }
}

// ---------------------------------------------------------------------
// ขอข้อความสั้น ๆ แบบไม่สตรีม
// ---------------------------------------------------------------------
export async function createText({ model, system, prompt, effort = "low" }) {
  try {
    const msg = await getClient().beta.messages.create({
      model,
      max_tokens: MAX_OUTPUT.short,
      output_config: { effort },
      system,
      messages: [{ role: "user", content: prompt }],
      ...fallbackParams(model),
    });
    checkStop(msg);
    const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    if (!text) throw new AiError("ai_empty", 502);
    return text;
  } catch (err) {
    throw toAiError(err);
  }
}

// ---------------------------------------------------------------------
// ขอผลลัพธ์เป็น JSON ตาม schema (structured outputs) — คืน object ที่ parse แล้ว
// ---------------------------------------------------------------------
export async function createJSON({ model, system, prompt, schema, effort = "low" }) {
  try {
    const msg = await getClient().beta.messages.create({
      model,
      max_tokens: MAX_OUTPUT.json,
      output_config: { effort, format: { type: "json_schema", schema } },
      system,
      messages: [{ role: "user", content: prompt }],
      ...fallbackParams(model),
    });
    checkStop(msg);
    const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    try {
      return JSON.parse(text);
    } catch {
      throw new AiError("ai_bad_output", 502);
    }
  } catch (err) {
    throw toAiError(err);
  }
}
