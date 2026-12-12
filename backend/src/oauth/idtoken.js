// =====================================================================
// oauth/idtoken.js — ตรวจ ID token (OpenID Connect) ด้วย node:crypto ล้วน ๆ (ไม่พึ่งไลบรารี JWT ภายนอก)
// ---------------------------------------------------------------------
// ตรวจครบ: อัลกอริทึมที่อนุญาตต่อผู้ให้บริการ · ลายเซ็น (JWKS หรือ HS256 ด้วย client secret) ·
//          iss · aud (+ azp ถ้า aud มีหลายค่า) · exp / iat / nbf (เผื่อนาฬิกาคลาด 2 นาที) · nonce
// JWKS แคชไว้ 1 ชม. · เจอ kid ที่ไม่รู้จัก → โหลดใหม่ได้อย่างมากนาทีละครั้ง (ผู้ให้บริการหมุนคีย์)
// =====================================================================

import { createHmac, createPublicKey, timingSafeEqual, verify as cryptoVerify } from "node:crypto";

const SKEW_S = 120;
const JWKS_TTL = 60 * 60 * 1000;
const JWKS_MIN_REFETCH = 60 * 1000;
const MAX_TOKEN = 16 * 1024;

export class IdTokenError extends Error {
  constructor(reason) {
    super(reason);
    this.code = "oauth_bad_id_token";
    this.reason = reason;
  }
}
const fail = (reason) => {
  throw new IdTokenError(reason);
};

const jsonPart = (s) => {
  try {
    return JSON.parse(Buffer.from(s, "base64url").toString("utf8"));
  } catch {
    return fail("malformed");
  }
};

// ---------- JWKS ----------
const jwksCache = new Map(); // url → { keys, at, tried }
async function fetchJwks(url) {
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`jwks http ${res.status}`);
  const body = await res.json();
  if (!body || !Array.isArray(body.keys)) throw new Error("jwks malformed");
  return body.keys;
}
async function findKey(url, kid, alg) {
  const now = Date.now();
  let entry = jwksCache.get(url);
  const pick = () => entry?.keys.find((k) => (kid ? k.kid === kid : true) && keyFits(k, alg));
  if (!entry || now - entry.at > JWKS_TTL) {
    entry = { keys: await fetchJwks(url), at: now, tried: now };
    jwksCache.set(url, entry);
  }
  let jwk = pick();
  if (!jwk && now - entry.tried > JWKS_MIN_REFETCH) {
    entry = { keys: await fetchJwks(url), at: now, tried: now };
    jwksCache.set(url, entry);
    jwk = pick();
  }
  if (!jwk) fail("unknown_key");
  return createPublicKey({ key: jwk, format: "jwk" });
}
function keyFits(k, alg) {
  if (!k || typeof k !== "object") return false;
  if (k.use && k.use !== "sig") return false;
  if (k.alg && k.alg !== alg) return false;
  if (alg === "RS256") return k.kty === "RSA";
  if (alg === "ES256") return k.kty === "EC" && k.crv === "P-256";
  return false;
}
export const clearJwksCache = () => jwksCache.clear();

// ---------- ตัวตรวจหลัก ----------
// opts: { algs, jwksUrl, hsSecret, issuers, audience, nonce, now }
export async function verifyIdToken(token, opts) {
  if (typeof token !== "string" || !token || token.length > MAX_TOKEN) fail("missing");
  const parts = token.split(".");
  if (parts.length !== 3) fail("malformed");
  const header = jsonPart(parts[0]);
  const claims = jsonPart(parts[1]);
  const alg = header?.alg;
  // อัลกอริทึมต้องอยู่ในรายการของผู้ให้บริการนั้น — กัน "alg: none" และการสลับ RS256 → HS256
  if (typeof alg !== "string" || !opts.algs.includes(alg)) fail("alg_not_allowed");
  const data = Buffer.from(`${parts[0]}.${parts[1]}`);
  const sig = Buffer.from(parts[2], "base64url");

  let ok = false;
  if (alg === "HS256") {
    if (!opts.hsSecret) fail("alg_not_allowed");
    const mac = createHmac("sha256", opts.hsSecret).update(data).digest();
    ok = mac.length === sig.length && timingSafeEqual(mac, sig);
  } else {
    if (!opts.jwksUrl) fail("alg_not_allowed");
    const key = await findKey(opts.jwksUrl, typeof header.kid === "string" ? header.kid : "", alg);
    ok = cryptoVerify("sha256", data, alg === "ES256" ? { key, dsaEncoding: "ieee-p1363" } : key, sig);
  }
  if (!ok) fail("bad_signature");

  if (!claims || typeof claims !== "object") fail("malformed");
  if (!opts.issuers.includes(claims.iss)) fail("bad_issuer");
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(opts.audience)) fail("bad_audience");
  if (aud.length > 1 && claims.azp !== opts.audience) fail("bad_audience");
  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  if (typeof claims.exp !== "number" || claims.exp + SKEW_S < now) fail("expired");
  if (typeof claims.iat === "number" && claims.iat - SKEW_S > now) fail("issued_in_future");
  if (typeof claims.nbf === "number" && claims.nbf - SKEW_S > now) fail("not_yet_valid");
  if (opts.nonce !== undefined) {
    const a = Buffer.from(String(claims.nonce ?? ""));
    const b = Buffer.from(String(opts.nonce));
    if (a.length !== b.length || !timingSafeEqual(a, b)) fail("bad_nonce");
  }
  if (typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 255) fail("bad_subject");
  return claims;
}
