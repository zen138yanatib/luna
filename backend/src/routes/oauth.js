// =====================================================================
// routes/oauth.js — เข้าสู่ระบบด้วย Google / Facebook / LINE · mount ที่ /api/auth/oauth
// ---------------------------------------------------------------------
//  GET    /:provider/start?remember=&lang=     เริ่มล็อกอิน → 302 ไปหน้าผู้ให้บริการ
//  GET    /:provider/start?ticket=             เริ่มผูกบัญชี / ยืนยันตัวตนซ้ำ (ticket จาก POST /:provider/intent)
//  GET    /:provider/callback                  ผู้ให้บริการส่งกลับมา → แลก code ฝั่ง server → 302 กลับหน้าเว็บ
//  POST   /:provider/intent  { intent: "link"|"reauth", password? }   (ล็อกอินอยู่) → { path } ไว้เปิด start
//  POST   /complete          { ticket, acceptTerms, marketingOptIn, lang }  สมัครใหม่หลังยอมรับข้อกำหนด → token
//  GET    /identities                          บัญชีที่ผูกไว้ + มีรหัสผ่านไหม + ผู้ให้บริการที่เปิดอยู่
//  DELETE /identities/:provider                ยกเลิกการผูก (ห้ามลบวิธีเข้าสู่ระบบสุดท้าย)
//  POST   /set-password      { ticket, newPassword }   บัญชีที่ไม่มีรหัสผ่าน ตั้งรหัสได้หลังยืนยันตัวตนซ้ำกับผู้ให้บริการ
//
// ความปลอดภัย
//  • authorization code + PKCE (S256) + state (สุ่ม เก็บแบบ hash ใช้ได้ครั้งเดียว อายุ 10 นาที) + nonce (OIDC)
//  • state ผูกกับเบราว์เซอร์ที่เริ่ม flow ด้วย cookie HttpOnly (selene_oauth) — ลิงก์ callback ที่คนอื่นส่งมา
//    เปิดในเบราว์เซอร์เราแล้วใช้ไม่ได้ (กัน login CSRF / บังคับให้ล็อกอินเป็นบัญชีคนร้าย)
//  • แลก code ฝั่ง server ด้วย client secret · ID token ตรวจลายเซ็น (JWKS / HS256 ของ LINE) + iss + aud + exp + nonce
//  • ผลลัพธ์กลับหน้าเว็บทาง URL fragment (#oauth=…) ซึ่งไม่ถูกส่งไปเซิร์ฟเวอร์/ไม่ติด Referer
//    ไม่มี token อายุยาวใน URL: ล็อกอินสำเร็จ = callback ตั้ง refresh cookie แล้วหน้าเว็บเรียก /api/auth/refresh เอง
//    ที่อยู่ใน fragment มีแค่ตั๋วใช้ครั้งเดียวอายุสั้น (mfaToken 5 นาที / ตั๋วสมัคร 15 นาที / ตั๋วยืนยันตัวตน 5 นาที)
//
// กฎการผูกบัญชี
//  1) ตัวตนนี้ (provider + id) เคยผูกแล้ว → เข้าบัญชีนั้น
//  2) ผู้ให้บริการยืนยันอีเมลแล้ว (Google email_verified · Facebook/LINE ส่งอีเมลมา = ยืนยันแล้ว) และตรงกับบัญชีที่มีอยู่
//     → ผูกให้อัตโนมัติ — ยกเว้นบัญชีแอดมิน/อีเมลใน ADMIN_EMAILS (ต้องล็อกอินด้วยรหัสผ่านแล้วผูกจากหน้าตั้งค่าเอง)
//     บัญชีเดิมยัง "ไม่ยืนยันอีเมล" = อาจมีคนสมัครดักไว้ → ล้างรหัสผ่านของบัญชีนั้นทิ้งก่อนผูก
//  3) อีเมลยังไม่ยืนยันแต่ตรงกับบัญชีที่มีอยู่ → ไม่ผูก ไม่สมัครซ้ำ (ให้ล็อกอินด้วยรหัสผ่านแล้วผูกจากหน้าตั้งค่า)
//  4) ไม่ตรงใคร → สมัครใหม่ (ต้องยอมรับข้อกำหนดก่อน) · เป็น user เสมอ ไม่มีทางได้แอดมิน
//     อีเมลยังไม่ยืนยัน/ไม่มีอีเมล → ใช้อีเมลแทน …@users.oauth.invalid (ไม่ยึดอีเมลที่ไม่ได้พิสูจน์ความเป็นเจ้าของ)
//     อีเมลใน ADMIN_EMAILS → ไม่ให้สมัครผ่านช่องทางนี้
// =====================================================================

import { createHash, randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import * as db from "../pg/db.js";
import * as R from "../pg/repo.js";
import { hashPassword, isAdminIdentity, publicUser, verifyPassword } from "../auth.js";
import { auth, findUser, hashToken, issueTokens, logLogin, requireAuthHeader, revokeAllSessions } from "./auth.js";
import { rateLimit } from "../market/ratelimit.js";
import { isProd } from "../security.js";
import { getSettings } from "../settings.js";
import { normLang, validateEmail, validateName, validatePassword } from "../validate.js";
import { recordConsent } from "./privacy.js";
import * as MFA from "../mfaStore.js";
import { PROVIDERS, enabledProviders, frontendUrl, providerConfig, redirectUri } from "../oauth/providers.js";
import { verifyIdToken } from "../oauth/idtoken.js";

const now = () => Date.now();
const MIN = 60 * 1000;
const FLOW_TTL = 10 * MIN;
const START_TTL = 2 * MIN;
const SIGNUP_TTL = 15 * MIN;
const REAUTH_TTL = 5 * MIN;
const BIND_COOKIE = "selene_oauth";
const BIND_PATH = "/api/auth/oauth";

const str = (v, max = 1000) => (typeof v === "string" ? v.slice(0, max) : "");
const rand = (n) => randomBytes(n).toString("base64url");
const auditId = () => "aud_" + randomBytes(8).toString("hex");
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const isProvider = (p) => PROVIDERS.includes(p);
const safeEq = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

class OAuthError extends Error {
  constructor(code, detail) {
    super(detail || code);
    this.code = code;
  }
}

// ---------- cookie ผูก flow กับเบราว์เซอร์ ----------
// SameSite=Lax: ผู้ให้บริการพากลับมาแบบ top-level GET → เบราว์เซอร์ส่ง cookie นี้มาด้วย
function bindCookieFlags() {
  const secure = isProd() || (process.env.COOKIE_SECURE || "").toLowerCase() === "on";
  return `Path=${BIND_PATH}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}
function readCookie(req, name) {
  for (const part of String(req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return "";
}
// ใช้ค่าเดิมถ้ามี (เปิดหลายแท็บพร้อมกันได้) แล้วต่ออายุ
function ensureBinding(req, res) {
  let v = readCookie(req, BIND_COOKIE);
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(v)) v = rand(32);
  res.append("Set-Cookie", `${BIND_COOKIE}=${v}; ${bindCookieFlags()}; Max-Age=${Math.floor(FLOW_TTL / 1000)}`);
  return v;
}

// ---------- ตั๋วใช้ครั้งเดียว (เก็บแบบ hash) ----------
async function createTicket(kind, email, data, ttl) {
  const token = rand(32);
  if (Math.random() < 0.05) db.q(`delete from oauth_tickets where expires <= $1`, [now()]).catch(() => {});
  await db.q(`insert into oauth_tickets (token_hash, kind, email, data, expires) values ($1,$2,$3,$4,$5)`, [hashToken(token), kind, email || null, JSON.stringify(data || {}), now() + ttl]);
  return token;
}
async function consumeTicket(kind, raw) {
  const token = str(raw, 200);
  if (!token) return null;
  const row = await db.one(`delete from oauth_tickets where token_hash = $1 and kind = $2 returning email, data, expires`, [hashToken(token), kind]);
  if (!row || Number(row.expires) <= now()) return null;
  return { email: row.email, data: typeof row.data === "string" ? JSON.parse(row.data) : row.data || {} };
}

// ---------- กลับหน้าเว็บ ----------
function back(res, params) {
  res.set("Referrer-Policy", "no-referrer");
  res.redirect(302, `${frontendUrl()}/#${new URLSearchParams(params).toString()}`);
}
const backError = (res, code) => back(res, { oauth: "error", code });

// ---------- คุยกับผู้ให้บริการ (server-to-server) ----------
async function postForm(url, params) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || typeof data !== "object") throw new OAuthError("oauth_failed", `token endpoint http ${res.status}${data?.error ? " " + data.error : ""}`);
  return data;
}
async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || typeof data !== "object") throw new OAuthError("oauth_failed", `profile http ${res.status}`);
  return data;
}

const cleanEmail = (v) => {
  const e = typeof v === "string" ? v.trim().toLowerCase() : "";
  return e && !validateEmail(e) ? e : "";
};

// แลก code → ตัวตนจากผู้ให้บริการ { sub, email, emailVerified, name }
async function fetchProfile(cfg, code, flow) {
  const base = { code, redirect_uri: redirectUri(cfg.id), client_id: cfg.clientId, client_secret: cfg.clientSecret, code_verifier: flow.code_verifier };
  if (cfg.id === "facebook") {
    // Graph API: แลก code แบบ GET ตามเอกสาร → ดึงโปรไฟล์ด้วย appsecret_proof (กันเอา access token ที่หลุดไปใช้กับแอปอื่น)
    const tokenRes = await fetch(`${cfg.tokenUrl}?${new URLSearchParams(base)}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
    const tok = await tokenRes.json().catch(() => null);
    if (!tokenRes.ok || !tok?.access_token) throw new OAuthError("oauth_failed", `facebook token http ${tokenRes.status}`);
    const proof = createHmac("sha256", cfg.clientSecret).update(tok.access_token).digest("hex");
    const me = await getJson(`${cfg.profileUrl}?${new URLSearchParams({ fields: "id,name,email", access_token: tok.access_token, appsecret_proof: proof })}`);
    const sub = typeof me.id === "string" || typeof me.id === "number" ? String(me.id) : "";
    if (!sub || sub.length > 255) throw new OAuthError("oauth_failed", "facebook profile without id");
    const email = cleanEmail(me.email);
    // Facebook ส่งอีเมลมาเฉพาะที่ยืนยันแล้ว
    return { sub, email, emailVerified: !!email, name: str(me.name, 200) };
  }

  const tok = await postForm(cfg.tokenUrl, { grant_type: "authorization_code", ...base });
  const claims = await verifyIdToken(tok.id_token, {
    algs: cfg.algs,
    jwksUrl: cfg.jwksUrl,
    hsSecret: cfg.algs.includes("HS256") ? cfg.clientSecret : null,
    issuers: cfg.issuers,
    audience: cfg.clientId,
    nonce: flow.nonce,
  });
  const email = cleanEmail(claims.email);
  // Google: เชื่อเฉพาะ email_verified === true · LINE: ได้อีเมลเฉพาะเมื่อได้สิทธิ์ email และ LINE ยืนยันอีเมลนั้นแล้ว
  const emailVerified = !!email && (cfg.id === "google" ? claims.email_verified === true || claims.email_verified === "true" : true);
  return { sub: claims.sub, email, emailVerified, name: str(claims.name, 200) };
}

// ---------- ช่วยจัดการบัญชี ----------
const findIdentity = (p, sub) => db.one(`select * from oauth_identities where provider = $1 and provider_user_id = $2`, [p, sub]);

async function insertIdentity(c, email, p, profile) {
  await c.q(
    `insert into oauth_identities (provider, provider_user_id, email, provider_email, display_name, last_used_at) values ($1,$2,$3,$4,$5, now())`,
    [p, profile.sub, email, profile.email || null, profile.name ? profile.name.slice(0, 120) : null]
  );
}

const isProtectedAccount = (u) => u.role === "admin" || isAdminIdentity(u.email);
const placeholderEmail = (p) => `${p}-${randomBytes(8).toString("hex")}@users.oauth.invalid`;
function cleanName(name, email) {
  const n = String(name || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 60);
  if (!validateName(n)) return n;
  const local = String(email || "").split("@")[0];
  return !validateName(local) && !local.includes("oauth") ? local.slice(0, 60) : "Selene member";
}

// ล็อกอินผ่านทุกขั้นแล้ว: ระงับ? → 2FA? → ออก refresh cookie แล้วพากลับหน้าเว็บ
// หมายเหตุ: ไม่เรียก resolveRole — การเข้าสู่ระบบผ่านผู้ให้บริการภายนอก "ไม่" ยกสิทธิ์แอดมินตาม ADMIN_EMAILS
async function finishLogin(req, res, user, p, remember) {
  if (user.status === "suspended") {
    await logLogin(user.email, false, "suspended", req);
    return backError(res, "account_suspended");
  }
  await db.q(`update oauth_identities set last_used_at = now() where email = $1 and provider = $2`, [user.email, p]);
  if (await MFA.mfaEnabled(db, user.email)) {
    const mfaToken = await MFA.createChallenge(user.email, remember);
    return back(res, { oauth: "mfa", mfaToken });
  }
  await db.q(`update users set last_login_at = now(), last_login_ip = $2 where email = $1`, [user.email, req.ip || null]);
  await logLogin(user.email, true, `oauth_${p}`, req);
  await issueTokens(req, res, user, remember);
  back(res, { oauth: "ok", provider: p });
}

// ---------- จำกัดความถี่ ----------
const byIp = (req) => req.ip;
const byUser = (req) => req.user?.email || req.ip;
const limits = {
  start: rateLimit({ name: "oauth-start", windowMs: 15 * MIN, max: 60, key: byIp }),
  callback: rateLimit({ name: "oauth-callback", windowMs: 15 * MIN, max: 60, key: byIp }),
  complete: rateLimit({ name: "oauth-complete", windowMs: 15 * MIN, max: 20, key: byIp }),
  account: rateLimit({ name: "oauth-account", windowMs: 15 * MIN, max: 20, key: byUser }),
};

export function createOAuthRouter() {
  const r = Router();

  // ---------------------------------------------------------------- เริ่ม flow
  r.get("/:provider/start", limits.start, wrap(async (req, res) => {
    const p = req.params.provider;
    const cfg = isProvider(p) && providerConfig(p);
    if (!cfg) return backError(res, "oauth_unavailable");

    let intent = "login";
    let email = null;
    if (req.query.ticket) {
      const t = await consumeTicket("start", req.query.ticket);
      if (!t || t.data.provider !== p || !["link", "reauth"].includes(t.data.intent)) return backError(res, "oauth_expired");
      // ต้องเป็นเบราว์เซอร์เดียวกับที่ขอ /intent (cookie ผูก flow ถูกตั้งตอนนั้น) — กันการส่งลิงก์นี้ให้คนอื่นกดแล้วผูกตัวตนของเขาเข้าบัญชีผู้ส่ง
      const b0 = readCookie(req, BIND_COOKIE);
      if (!t.data.bh || !b0 || !safeEq(hashToken(b0), t.data.bh)) return backError(res, "oauth_expired");
      intent = t.data.intent;
      email = t.email;
    }

    const state = rand(32);
    const verifier = rand(48); // RFC 7636: 43–128 ตัว
    const nonce = rand(24);
    const binding = ensureBinding(req, res);
    const t = now();
    if (Math.random() < 0.05) db.q(`delete from oauth_flows where expires <= $1`, [t]).catch(() => {});
    await db.q(
      `insert into oauth_flows (state_hash, provider, intent, code_verifier, nonce, binding_hash, email, remember, lang, expires, created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [hashToken(state), p, intent, verifier, nonce, hashToken(binding), email, req.query.remember !== "0", normLang(req.query.lang), t + FLOW_TTL, t]
    );

    const q = new URLSearchParams({
      response_type: "code",
      client_id: cfg.clientId,
      redirect_uri: redirectUri(p),
      scope: cfg.scope,
      state,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
    });
    if (cfg.oidc) q.set("nonce", nonce);
    if (p === "google") q.set("prompt", "select_account");
    // ยืนยันตัวตนซ้ำ = ขอให้ผู้ให้บริการถามรหัสอีกครั้ง
    if (intent === "reauth") {
      if (p === "facebook") q.set("auth_type", "reauthenticate");
      else q.set("max_age", "0");
    }
    res.redirect(302, `${cfg.authUrl}?${q}`);
  }));

  // ---------------------------------------------------------------- ผู้ให้บริการส่งกลับ
  r.get("/:provider/callback", limits.callback, async (req, res) => {
    const p = req.params.provider;
    try {
      const state = str(req.query.state, 200);
      const flow = state ? await db.one(`delete from oauth_flows where state_hash = $1 returning *`, [hashToken(state)]) : null;
      const binding = readCookie(req, BIND_COOKIE);
      // state ไม่รู้จัก/หมดอายุ/ใช้ไปแล้ว หรือมาจากเบราว์เซอร์อื่น → ปฏิเสธ
      if (!flow || flow.provider !== p || Number(flow.expires) <= now() || !binding || !safeEq(hashToken(binding), flow.binding_hash)) {
        return backError(res, "oauth_state");
      }
      if (req.query.error) return backError(res, req.query.error === "access_denied" ? "oauth_cancelled" : "oauth_failed");
      const cfg = providerConfig(p);
      if (!cfg) return backError(res, "oauth_unavailable");
      const code = str(req.query.code, 2048);
      if (!code) return backError(res, "oauth_failed");

      let profile;
      try {
        profile = await fetchProfile(cfg, code, flow);
      } catch (e) {
        console.warn(`[oauth ${p}] sign-in rejected: ${e.reason || e.message}`);
        return backError(res, e.code === "oauth_bad_id_token" ? "oauth_bad_token" : "oauth_failed");
      }
      const remember = flow.remember !== false;
      const ident = await findIdentity(p, profile.sub);

      // ----- ผูกบัญชีเพิ่ม (จากหน้าตั้งค่า) -----
      if (flow.intent === "link") {
        const owner = flow.email && (await findUser(flow.email));
        if (!owner) return backError(res, "oauth_expired");
        if (owner.status === "suspended") return backError(res, "account_suspended");
        if (ident) return ident.email === owner.email ? back(res, { oauth: "linked", provider: p }) : backError(res, "oauth_already_linked");
        try {
          await db.tx(async (t) => {
            await insertIdentity(t, owner.email, p, profile);
            await R.audit(t, owner.email, "auth.oauth_link", owner.email, { provider: p, via: "settings", ip: req.ip || null }, auditId());
          });
        } catch (e) {
          if (e?.code === db.PG.UNIQUE) return backError(res, "oauth_provider_already_linked");
          throw e;
        }
        return back(res, { oauth: "linked", provider: p });
      }

      // ----- ยืนยันตัวตนซ้ำ (บัญชีที่ไม่มีรหัสผ่าน ก่อนตั้งรหัสผ่าน) -----
      if (flow.intent === "reauth") {
        if (!ident || ident.email !== flow.email) return backError(res, "oauth_reauth_mismatch");
        const ticket = await createTicket("reauth", flow.email, { provider: p }, REAUTH_TTL);
        return back(res, { oauth: "reauth", provider: p, ticket });
      }

      // ----- เข้าสู่ระบบ -----
      // 1) เคยผูกแล้ว
      if (ident) {
        const user = await findUser(ident.email);
        if (!user) return backError(res, "oauth_failed");
        return finishLogin(req, res, user, p, remember);
      }
      const existing = profile.email ? await findUser(profile.email) : null;
      if (existing) {
        // 3) อีเมลยังไม่ยืนยันโดยผู้ให้บริการ → ไม่ผูก
        if (!profile.emailVerified) {
          await logLogin(existing.email, false, `oauth_${p}_unverified_email`, req);
          return backError(res, "oauth_email_unverified");
        }
        // บัญชีแอดมินไม่ผูกอัตโนมัติ
        if (isProtectedAccount(existing)) {
          await logLogin(existing.email, false, `oauth_${p}_admin_link_refused`, req);
          return backError(res, "oauth_link_admin");
        }
        if (existing.status === "suspended") {
          await logLogin(existing.email, false, "suspended", req);
          return backError(res, "account_suspended");
        }
        // 2) อีเมลยืนยันแล้ว → ผูกกับบัญชีเดิม
        let user;
        try {
          user = await db.tx(async (t) => {
            let u = existing;
            if (!u.verified) {
              // บัญชีที่ยังไม่ยืนยันอีเมล อาจเป็นของคนที่สมัครดักอีเมลนี้ไว้ (รู้รหัสผ่าน) → ล้างรหัสผ่านและ session ทิ้ง
              await t.q(`update users set verified = true, pass_hash = null where email = $1`, [u.email]);
              await t.q(`delete from auth_tokens where email = $1`, [u.email]);
              u = await revokeAllSessions(t, u.email);
            }
            await insertIdentity(t, u.email, p, profile);
            await R.audit(t, u.email, "auth.oauth_link", u.email, { provider: p, via: "verified_email", wasVerified: existing.verified === true, ip: req.ip || null }, auditId());
            return u;
          });
        } catch (e) {
          // บัญชีนี้ผูก provider เดียวกันไว้แล้ว (คนละไอดี) → ไม่ผูกทับ
          if (e?.code === db.PG.UNIQUE) return backError(res, "oauth_provider_already_linked");
          throw e;
        }
        return finishLogin(req, res, user, p, remember);
      }

      // 4) สมัครใหม่ → ต้องยอมรับข้อกำหนดก่อน (หน้าเว็บโชว์ขั้นยอมรับ แล้วเรียก POST /complete)
      const s = await getSettings();
      if (s.maintenance) return backError(res, "maintenance");
      if (!s.signupsOpen) return backError(res, "signups_closed");
      let email = profile.email && profile.emailVerified ? profile.email : null;
      if (email && isAdminIdentity(email)) {
        await logLogin(email, false, `oauth_${p}_admin_signup_refused`, req);
        return backError(res, "oauth_admin_email");
      }
      const ticket = await createTicket(
        "signup",
        null,
        { provider: p, sub: profile.sub, email, providerEmail: profile.email || null, name: profile.name, remember, lang: flow.lang, bh: flow.binding_hash },
        SIGNUP_TTL
      );
      return back(res, { oauth: "consent", provider: p, ticket });
    } catch (e) {
      console.error(`[oauth ${p}] callback error:`, e?.message || e);
      if (!res.headersSent) backError(res, "oauth_failed");
    }
  });

  // ---------------------------------------------------------------- สมัครใหม่ (หลังยอมรับข้อกำหนด)
  r.post("/complete", limits.complete, wrap(async (req, res) => {
    if (req.body?.acceptTerms !== true) return res.status(400).json({ error: "terms_required" });
    const t = await consumeTicket("signup", req.body?.ticket);
    if (!t) return res.status(400).json({ error: "oauth_expired" });
    const d = t.data;
    // ต้องเป็นเบราว์เซอร์เดียวกับที่ล็อกอินผู้ให้บริการ — กันการส่งลิงก์สมัครของตัวเองให้คนอื่นกด (login CSRF)
    const b0 = readCookie(req, BIND_COOKIE);
    if (!d.bh || !b0 || !safeEq(hashToken(b0), d.bh)) return res.status(400).json({ error: "oauth_expired" });
    if (!isProvider(d.provider) || typeof d.sub !== "string") return res.status(400).json({ error: "oauth_expired" });
    const s = await getSettings();
    if (s.maintenance) return res.status(503).json({ error: "maintenance" });
    if (!s.signupsOpen) return res.status(403).json({ error: "signups_closed" });

    // อีเมลจริงที่ยืนยันแล้ว (ถ้ายังว่าง) · ไม่งั้นใช้อีเมลแทน
    let email = d.email && !isAdminIdentity(d.email) && !(await findUser(d.email)) ? d.email : placeholderEmail(d.provider);
    const marketing = req.body?.marketingOptIn === true && !email.endsWith(".invalid");
    let user;
    try {
      user = await db.tx(async (c) => {
        const u = await R.insert(c, "users", {
          name: cleanName(d.name, d.providerEmail),
          email,
          passHash: null,
          provider: d.provider,
          role: "user", // ไม่มีทางได้แอดมินผ่านการสมัครด้วยผู้ให้บริการภายนอก
          verified: true, // อีเมลจริง = ผู้ให้บริการยืนยันแล้ว · อีเมลแทน = ไม่มีใครรับอีเมลได้อยู่แล้ว
          lang: normLang(req.body?.lang || d.lang),
          marketingOptIn: marketing,
        });
        await recordConsent(c, email, "terms", true, req.ip);
        await recordConsent(c, email, "privacy", true, req.ip);
        await recordConsent(c, email, "marketing", marketing, req.ip);
        await insertIdentity(c, email, d.provider, { sub: d.sub, email: d.providerEmail, name: d.name });
        await R.audit(c, email, "auth.oauth_signup", email, { provider: d.provider, ip: req.ip || null }, auditId());
        return u;
      });
    } catch (e) {
      // ตัวตนนี้ถูกผูกไปแล้ว (กดสมัครซ้อน) → ให้เริ่มล็อกอินใหม่ (จะเข้าบัญชีที่สร้างไปแล้ว)
      if (e?.code === db.PG.UNIQUE) return res.status(409).json({ error: "oauth_already_linked" });
      throw e;
    }
    await db.q(`update users set last_login_at = now(), last_login_ip = $2 where email = $1`, [user.email, req.ip || null]);
    await logLogin(user.email, true, `oauth_${d.provider}_signup`, req);
    const accessToken = await issueTokens(req, res, user, d.remember !== false);
    res.json({ accessToken, user: publicUser(user), created: true });
  }));

  // ---------------------------------------------------------------- ขอเริ่มผูก/ยืนยันตัวตนซ้ำ (ล็อกอินอยู่)
  r.post("/:provider/intent", limits.account, requireAuthHeader, auth, wrap(async (req, res) => {
    const p = req.params.provider;
    if (!isProvider(p) || !providerConfig(p)) return res.status(404).json({ error: "oauth_unavailable" });
    const intent = req.body?.intent;
    const u = req.user;
    const mine = await db.q(`select provider from oauth_identities where email = $1`, [u.email]);
    if (intent === "link") {
      // ผูกบัญชีใหม่ = อีกช่องทางเข้าบัญชีถาวร → ถามรหัสผ่านซ้ำ (กันคนที่ขโมย session ไปผูกบัญชีตัวเองไว้)
      if (u.passHash && !(await verifyPassword(str(req.body?.password, 200), u.passHash))) return res.status(401).json({ error: "invalid_credentials" });
      if (mine.some((m) => m.provider === p)) return res.status(409).json({ error: "oauth_provider_already_linked" });
    } else if (intent === "reauth") {
      if (!mine.some((m) => m.provider === p)) return res.status(409).json({ error: "oauth_not_linked" });
    } else {
      return res.status(400).json({ error: "bad_intent" });
    }
    const binding = ensureBinding(req, res); // ผูกตั๋วกับเบราว์เซอร์ที่ขอ — /start ตรวจ cookie นี้
    const ticket = await createTicket("start", u.email, { provider: p, intent, bh: hashToken(binding) }, START_TTL);
    res.json({ path: `/api/auth/oauth/${p}/start?${new URLSearchParams({ ticket })}` });
  }));

  // ---------------------------------------------------------------- บัญชีที่ผูกไว้
  r.get("/identities", auth, wrap(async (req, res) => {
    const rows = await db.q(
      `select provider, provider_email, display_name, created_at, last_used_at from oauth_identities where email = $1 order by created_at`,
      [req.user.email]
    );
    res.json({
      identities: rows.map((x) => ({
        provider: x.provider,
        email: x.provider_email || null,
        name: x.display_name || null,
        linkedAt: x.created_at ? new Date(x.created_at).toISOString() : null,
        lastUsedAt: x.last_used_at ? new Date(x.last_used_at).toISOString() : null,
      })),
      hasPassword: !!req.user.passHash,
      providers: enabledProviders(),
    });
  }));

  r.delete("/identities/:provider", limits.account, requireAuthHeader, auth, wrap(async (req, res) => {
    const p = req.params.provider;
    const u = req.user;
    if (!isProvider(p)) return res.status(404).json({ error: "oauth_not_linked" });
    const out = await db.tx(async (t) => {
      const fresh = await t.one(`select pass_hash from users where email = $1 for update`, [u.email]);
      const rows = await t.q(`select provider from oauth_identities where email = $1`, [u.email]);
      if (!rows.some((x) => x.provider === p)) return { status: 404, error: "oauth_not_linked" };
      // ต้องเหลือทางเข้าสู่ระบบอย่างน้อยหนึ่งทาง: รหัสผ่าน หรือผู้ให้บริการอื่นที่ยังเปิดใช้อยู่
      const enabled = enabledProviders();
      const others = rows.filter((x) => x.provider !== p && enabled.includes(x.provider));
      if (!fresh?.pass_hash && !others.length) return { status: 409, error: "last_sign_in_method" };
      await t.q(`delete from oauth_identities where email = $1 and provider = $2`, [u.email, p]);
      await R.audit(t, u.email, "auth.oauth_unlink", u.email, { provider: p, ip: req.ip || null }, auditId());
      return null;
    });
    if (out) return res.status(out.status).json({ error: out.error });
    res.json({ ok: true });
  }));

  // ---------------------------------------------------------------- ตั้งรหัสผ่าน (บัญชีที่สมัครด้วยผู้ให้บริการภายนอก)
  r.post("/set-password", limits.account, requireAuthHeader, auth, wrap(async (req, res) => {
    const u = req.user;
    if (u.passHash) return res.status(409).json({ error: "password_exists" });
    const pw = str(req.body?.newPassword, 200);
    const pwErr = validatePassword(pw);
    if (pwErr) return res.status(400).json({ error: pwErr });
    const t = await consumeTicket("reauth", req.body?.ticket);
    if (!t || t.email !== u.email) return res.status(403).json({ error: "reauth_required" });
    const user = await db.tx(async (c) => {
      await c.q(`update users set pass_hash = $2 where email = $1`, [u.email, await hashPassword(pw)]);
      const updated = await revokeAllSessions(c, u.email);
      await R.audit(c, u.email, "auth.password_set", u.email, { via: t.data.provider, ip: req.ip || null }, auditId());
      return updated;
    });
    const accessToken = await issueTokens(req, res, user, true);
    res.json({ ok: true, accessToken, user: publicUser(user) });
  }));

  return r;
}
