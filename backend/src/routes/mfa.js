// =====================================================================
// routes/mfa.js — ตั้งค่ายืนยันตัวตนสองชั้นของผู้ใช้ · mount ใต้ /api/auth (ผ่าน createAuthRouter)
// ---------------------------------------------------------------------
//  GET  /mfa                   สถานะ { enabled, pending, enabledAt, recoveryRemaining, adminRequired }
//  POST /mfa/setup             { password }          → { secret, otpauthUri } (ยังไม่เปิดใช้จนกว่าจะยืนยัน)
//  POST /mfa/enable            { code }              → เปิดใช้ + รหัสกู้คืน 10 ชุด (แสดงครั้งเดียว) + เครื่องอื่นออกจากระบบ
//  POST /mfa/recovery-codes    { password, code }    → รหัสกู้คืนชุดใหม่ (ชุดเดิมใช้ไม่ได้)
//  POST /mfa/disable           { password, code }    → ปิด 2FA (code = รหัสจากแอป หรือรหัสกู้คืน)
// ทุกคำสั่งที่เปลี่ยนข้อมูลบันทึก audit · รหัสผ่านผิด = 401 invalid_credentials (แบบเดียวกับเปลี่ยนรหัสผ่าน)
// รหัส 2FA ผิด = 400 invalid_code (ไม่ใช้ 401 เพราะหน้าเว็บจะเข้าใจว่า token หมดอายุแล้วลองต่ออายุ)
// =====================================================================

import { randomBytes } from "node:crypto";
import * as db from "../pg/db.js";
import * as R from "../pg/repo.js";
import { verifyPassword, publicUser } from "../auth.js";
import { adminRequireMfa } from "../mfa.js";
import * as S from "../mfaStore.js";

const auditId = () => "aud_" + randomBytes(8).toString("hex");
const str = (v, max = 200) => (typeof v === "string" ? v.slice(0, max) : "");
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

const passwordOk = async (u, pw) => !!(u.passHash && pw && (await verifyPassword(pw, u.passHash)));

export function mountMfaRoutes(r, { auth, requireAuthHeader, limit, issueTokens, revokeAllSessions }) {
  r.get("/mfa", auth, wrap(async (req, res) => {
    res.json({ ...(await S.mfaSummary(db, req.user.email)), adminRequired: req.user.role === "admin" && adminRequireMfa() });
  }));

  r.post("/mfa/setup", limit, requireAuthHeader, auth, wrap(async (req, res) => {
    const u = req.user;
    if (!(await passwordOk(u, str(req.body?.password)))) return res.status(401).json({ error: "invalid_credentials" });
    const out = await S.startSetup(u.email);
    if (!out) return res.status(409).json({ error: "mfa_already_enabled" });
    await R.audit(db, u.email, "auth.mfa_setup", u.email, { ip: req.ip || null }, auditId());
    res.json({ ok: true, ...out, account: u.email, issuer: "Selene" });
  }));

  r.post("/mfa/enable", limit, requireAuthHeader, auth, wrap(async (req, res) => {
    const u = req.user;
    const m = await S.getMfa(db, u.email);
    if (!m) return res.status(409).json({ error: "mfa_not_started" });
    if (m.enabled) return res.status(409).json({ error: "mfa_already_enabled" });
    if ((await S.useTotp(db, u.email, str(req.body?.code, 20), { enabled: false })) === null) return res.status(400).json({ error: "invalid_code" });
    const out = await db.tx(async (t) => {
      if (!(await S.enableMfa(t, u.email))) return null;
      const codes = await S.replaceRecoveryCodes(t, u.email);
      // เปิด 2FA = เริ่ม session ใหม่ (เครื่องอื่นที่อาจถูกยึดไว้ต้องล็อกอินใหม่พร้อมรหัส) · เครื่องนี้ได้ token ใหม่ต่อเลย
      const user = await revokeAllSessions(t, u.email);
      await R.audit(t, u.email, "auth.mfa_enable", u.email, { ip: req.ip || null }, auditId());
      return { codes, user };
    });
    if (!out) return res.status(409).json({ error: "mfa_already_enabled" });
    const accessToken = await issueTokens(req, res, out.user, true);
    res.json({ ok: true, recoveryCodes: out.codes, accessToken, user: publicUser(out.user) });
  }));

  r.post("/mfa/recovery-codes", limit, requireAuthHeader, auth, wrap(async (req, res) => {
    const u = req.user;
    if (!(await S.mfaEnabled(db, u.email))) return res.status(409).json({ error: "mfa_not_enabled" });
    if (!(await passwordOk(u, str(req.body?.password)))) return res.status(401).json({ error: "invalid_credentials" });
    if ((await S.useTotp(db, u.email, str(req.body?.code, 20))) === null) return res.status(400).json({ error: "invalid_code" });
    const codes = await db.tx(async (t) => {
      const c = await S.replaceRecoveryCodes(t, u.email);
      await R.audit(t, u.email, "auth.mfa_recovery_regenerate", u.email, { ip: req.ip || null }, auditId());
      return c;
    });
    res.json({ ok: true, recoveryCodes: codes });
  }));

  r.post("/mfa/disable", limit, requireAuthHeader, auth, wrap(async (req, res) => {
    const u = req.user;
    if (!(await S.mfaEnabled(db, u.email))) return res.status(409).json({ error: "mfa_not_enabled" });
    if (!(await passwordOk(u, str(req.body?.password)))) return res.status(401).json({ error: "invalid_credentials" });
    const code = str(req.body?.code, 40);
    const via = (await S.useTotp(db, u.email, code)) !== null ? "totp" : (await S.useRecovery(db, u.email, code)) ? "recovery" : null;
    if (!via) return res.status(400).json({ error: "invalid_code" });
    await db.tx(async (t) => {
      await S.removeMfa(t, u.email);
      await R.audit(t, u.email, "auth.mfa_disable", u.email, { via, ip: req.ip || null }, auditId());
    });
    res.json({ ok: true });
  }));
}
