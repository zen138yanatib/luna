// =====================================================================
// mfaStore.js — ข้อมูล 2FA ในฐานข้อมูล (ตาราง user_mfa / mfa_recovery_codes / mfa_challenges)
// ---------------------------------------------------------------------
// ทุกการ "ใช้" ของที่ใช้ได้ครั้งเดียวทำด้วย update/delete แบบมีเงื่อนไขคำสั่งเดียว (atomic)
// → ยิงคำขอพร้อมกันด้วยรหัสเดียวกัน ผ่านได้แค่คำขอเดียว
//   • รหัสจากแอป: update last_step เฉพาะเมื่อค่าใหม่ > ค่าเดิม
//   • รหัสกู้คืน: update used_at เฉพาะแถวที่ยังไม่ถูกใช้
//   • mfaToken (ขั้นที่สองของการล็อกอิน): delete … returning
// =====================================================================

import { createHash, randomBytes } from "node:crypto";
import * as db from "./pg/db.js";
import * as M from "./mfa.js";

export const CHALLENGE_TTL = 5 * 60 * 1000; // mfaToken อายุ 5 นาที
export const CHALLENGE_MAX_ATTEMPTS = 5; // กรอกผิดได้ 5 ครั้งต่อ mfaToken แล้วต้องเริ่มล็อกอินใหม่
const sha = (t) => createHash("sha256").update(String(t)).digest("hex");

export async function getMfa(c, email) {
  const r = await c.one(`select * from user_mfa where email = $1`, [email]);
  return r ? { enabled: r.enabled, lastStep: Number(r.last_step), secretEnc: r.secret_enc, enabledAt: r.enabled_at ? new Date(r.enabled_at).toISOString() : null } : null;
}

export async function mfaEnabled(c, email) {
  return !!(await c.one(`select 1 from user_mfa where email = $1 and enabled`, [email]));
}

export async function recoveryRemaining(c, email) {
  return (await c.one(`select count(*)::int as n from mfa_recovery_codes where email = $1 and used_at is null`, [email])).n;
}

// สรุปสถานะ (ใช้ทั้งหน้าตั้งค่าของผู้ใช้และหน้ารายละเอียดผู้ใช้ของแอดมิน) — ไม่มี secret
export async function mfaSummary(c, email) {
  const m = await getMfa(c, email);
  return {
    enabled: !!m?.enabled,
    pending: !!m && !m.enabled,
    enabledAt: m?.enabled ? m.enabledAt : null,
    recoveryRemaining: m?.enabled ? await recoveryRemaining(c, email) : 0,
  };
}

// เริ่มตั้งค่า: สร้าง secret ใหม่ (ทับของเดิมที่ยังไม่ได้ยืนยัน) — เปิดใช้อยู่แล้วคืน null
export async function startSetup(email) {
  const secret = M.newSecret();
  const row = await db.one(
    `insert into user_mfa (email, secret_enc, enabled) values ($1, $2, false)
     on conflict (email) do update set secret_enc = excluded.secret_enc, last_step = 0, created_at = now()
       where user_mfa.enabled = false
     returning email`,
    [email, M.encryptSecret(secret, email)]
  );
  if (!row) return null;
  const b32 = M.base32Encode(secret);
  return { secret: b32, otpauthUri: M.otpauthUri(b32, email) };
}

// ตรวจรหัสจากแอป + กันใช้ซ้ำ → คืน time-step ที่ใช้ไป หรือ null
// enabled: true = ต้องเปิดใช้แล้ว · false = ต้องอยู่ระหว่างตั้งค่า (ยังไม่ยืนยัน)
export async function useTotp(c, email, code, { enabled = true } = {}) {
  if (!M.normalizeTotp(code)) return null;
  const m = await getMfa(c, email);
  if (!m || m.enabled !== enabled) return null;
  let secret;
  try {
    secret = M.decryptSecret(m.secretEnc, email);
  } catch (e) {
    // คีย์เปลี่ยน (เช่น เปลี่ยน JWT_SECRET โดยไม่ได้ตั้ง MFA_ENC_KEY) → ใช้รหัสกู้คืนแทน
    console.error("[mfa] cannot decrypt secret for", email, "—", e.message);
    return null;
  }
  const step = M.verifyTotp(secret, code, { lastStep: m.lastStep });
  if (step === null) return null;
  const won = await c.one(`update user_mfa set last_step = $2 where email = $1 and last_step < $2 and enabled = $3 returning email`, [email, step, enabled]);
  return won ? step : null;
}

// ใช้รหัสกู้คืน (ครั้งเดียว) → true/false
export async function useRecovery(c, email, code) {
  if (!M.normalizeRecovery(code)) return false;
  const row = await c.one(
    `update mfa_recovery_codes set used_at = now()
      where id = (select id from mfa_recovery_codes where email = $1 and code_hash = $2 and used_at is null limit 1) and used_at is null
      returning id`,
    [email, M.hashRecovery(code)]
  );
  return !!row;
}

// สร้างรหัสกู้คืนชุดใหม่ (ชุดเดิมใช้ไม่ได้ทันที) — คืนรหัสตัวจริงให้แสดงครั้งเดียว
export async function replaceRecoveryCodes(c, email) {
  const codes = M.newRecoveryCodes();
  await c.q(`delete from mfa_recovery_codes where email = $1`, [email]);
  for (const code of codes) await c.q(`insert into mfa_recovery_codes (email, code_hash) values ($1, $2)`, [email, M.hashRecovery(code)]);
  return codes;
}

export async function enableMfa(c, email) {
  return !!(await c.one(`update user_mfa set enabled = true, enabled_at = now() where email = $1 and enabled = false returning email`, [email]));
}

export async function removeMfa(c, email) {
  const r = await c.one(`delete from user_mfa where email = $1 returning enabled`, [email]);
  await c.q(`delete from mfa_recovery_codes where email = $1`, [email]);
  await c.q(`delete from mfa_challenges where email = $1`, [email]);
  return !!r?.enabled;
}

// ---------- ขั้นที่สองของการล็อกอิน ----------
export async function createChallenge(email, persistent) {
  const t = Date.now();
  if (Math.random() < 0.05) db.q(`delete from mfa_challenges where expires <= $1`, [t]).catch(() => {});
  const token = randomBytes(32).toString("base64url");
  await db.q(`insert into mfa_challenges (token, email, persistent, expires, created_at) values ($1,$2,$3,$4,$5)`, [sha(token), email, !!persistent, t + CHALLENGE_TTL, t]);
  return token;
}

// นับครั้งที่ลอง (ก่อนตรวจรหัส) — หมดอายุ/ลองครบ/ไม่มี → null
export async function claimChallenge(token) {
  const raw = typeof token === "string" ? token.slice(0, 200) : "";
  if (!raw) return null;
  const row = await db.one(
    `update mfa_challenges set attempts = attempts + 1 where token = $1 and expires > $2 and attempts < $3 returning email, persistent, attempts`,
    [sha(raw), Date.now(), CHALLENGE_MAX_ATTEMPTS]
  );
  return row ? { email: row.email, persistent: row.persistent, attemptsLeft: CHALLENGE_MAX_ATTEMPTS - Number(row.attempts) } : null;
}

// ใช้ mfaToken จริง (ครั้งเดียว) — คำขอที่มาพร้อมกันได้ true แค่คำขอเดียว
export async function finishChallenge(token) {
  return !!(await db.one(`delete from mfa_challenges where token = $1 and expires > $2 returning email`, [sha(String(token).slice(0, 200)), Date.now()]));
}
