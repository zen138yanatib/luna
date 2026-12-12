// =====================================================================
// oauth/providers.js — ค่าตั้งของผู้ให้บริการเข้าสู่ระบบภายนอก (Google / Facebook / LINE)
// ---------------------------------------------------------------------
// ไฟล์นี้ "ไม่" import ฐานข้อมูล — security.js (ตรวจค่าตอนเปิดเซิร์ฟเวอร์) และ settings.js (/api/config) ใช้ได้
//
// เปิดใช้ผู้ให้บริการใด = ตั้ง client id + secret ของรายนั้นครบคู่:
//   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET      (OpenID Connect — ID token เซ็น RS256 ตรวจด้วย JWKS)
//   FACEBOOK_APP_ID / FACEBOOK_APP_SECRET        (OAuth 2.0 + Graph API /me — Facebook ไม่ออก ID token ใน flow นี้)
//   LINE_CHANNEL_ID / LINE_CHANNEL_SECRET        (OpenID Connect — เว็บล็อกอินได้ ID token เซ็น HS256 ด้วย channel secret)
// ตั้งไม่ครบคู่ = ปิด (ปุ่มไม่แสดงบนหน้าเว็บ)
//
// ที่อยู่ endpoint เปลี่ยนได้ด้วย OAUTH_<PROVIDER>_<AUTH|TOKEN|JWKS|PROFILE>_URL และ OAUTH_<PROVIDER>_ISSUER
// — มีไว้สำหรับเทสต์ (ผู้ให้บริการจำลองในเครื่อง) เท่านั้น: production ไม่ยอมเปิดถ้าตั้งไว้ (ดู oauthConfigCheck)
// =====================================================================

// ไม่ import security.js (security.js import ไฟล์นี้ — กันวงจร import)
const isProd = () => process.env.NODE_ENV === "production";

export const PROVIDERS = ["google", "facebook", "line"];

const FB_VER = "v19.0";
const DEFS = {
  google: {
    idEnv: "GOOGLE_CLIENT_ID",
    secretEnv: "GOOGLE_CLIENT_SECRET",
    oidc: true,
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    jwksUrl: "https://www.googleapis.com/oauth2/v3/certs",
    issuers: ["https://accounts.google.com", "accounts.google.com"],
    scope: "openid email profile",
    algs: ["RS256"],
  },
  facebook: {
    idEnv: "FACEBOOK_APP_ID",
    secretEnv: "FACEBOOK_APP_SECRET",
    oidc: false,
    authUrl: `https://www.facebook.com/${FB_VER}/dialog/oauth`,
    tokenUrl: `https://graph.facebook.com/${FB_VER}/oauth/access_token`,
    profileUrl: `https://graph.facebook.com/${FB_VER}/me`,
    scope: "public_profile,email",
  },
  line: {
    idEnv: "LINE_CHANNEL_ID",
    secretEnv: "LINE_CHANNEL_SECRET",
    oidc: true,
    authUrl: "https://access.line.me/oauth2/v2.1/authorize",
    tokenUrl: "https://api.line.me/oauth2/v2.1/token",
    jwksUrl: "https://api.line.me/oauth2/v2.1/certs",
    issuers: ["https://access.line.me"],
    scope: "openid profile email",
    // เว็บล็อกอินของ LINE เซ็น ID token ด้วย HS256 (คีย์ = channel secret) · แอป/LIFF ใช้ ES256 (JWKS)
    algs: ["HS256", "ES256"],
  },
};

const env = (k) => String(process.env[k] || "").trim();
const overrideKey = (p, what) => `OAUTH_${p.toUpperCase()}_${what}`;
const OVERRIDES = ["AUTH_URL", "TOKEN_URL", "JWKS_URL", "PROFILE_URL", "ISSUER"];

// ค่าตั้งของผู้ให้บริการ (null = ปิด)
export function providerConfig(p) {
  const d = DEFS[p];
  if (!d) return null;
  const clientId = env(d.idEnv);
  const clientSecret = env(d.secretEnv);
  if (!clientId || !clientSecret) return null;
  // ทางลัดของเทสต์ — production ไม่อ่าน (และ config-check ไม่ยอมเปิดเซิร์ฟเวอร์ถ้าตั้งไว้)
  const o = (what) => (isProd() ? "" : env(overrideKey(p, what)));
  return {
    id: p,
    clientId,
    clientSecret,
    oidc: d.oidc,
    scope: d.scope,
    algs: d.algs || [],
    authUrl: o("AUTH_URL") || d.authUrl,
    tokenUrl: o("TOKEN_URL") || d.tokenUrl,
    jwksUrl: o("JWKS_URL") || d.jwksUrl,
    profileUrl: o("PROFILE_URL") || d.profileUrl,
    issuers: o("ISSUER") ? [o("ISSUER")] : d.issuers,
  };
}

export const enabledProviders = () => PROVIDERS.filter((p) => providerConfig(p));

const trimSlash = (s) => String(s || "").trim().replace(/\/+$/, "");

// ที่อยู่สาธารณะของ backend (ใช้สร้าง redirect_uri ที่ต้องลงทะเบียนไว้กับผู้ให้บริการ)
// production ต้องตั้ง API_PUBLIC_URL เอง (เช่น https://api.selene.example.com) · ตอนพัฒนา = http://localhost:PORT
export function apiPublicUrl() {
  return trimSlash(env("API_PUBLIC_URL")) || (isProd() ? "" : `http://localhost:${process.env.PORT || 8787}`);
}
export const redirectUri = (p) => `${apiPublicUrl()}/api/auth/oauth/${p}/callback`;

// หน้าเว็บที่จะพาผู้ใช้กลับไปหลังล็อกอินกับผู้ให้บริการ
export function frontendUrl() {
  const f = trimSlash(env("FRONTEND_URL"));
  if (f) return f;
  const cors = env("CORS_ORIGIN").split(",").map(trimSlash).find((o) => o && o !== "*");
  return cors || "http://localhost:3000";
}

// ตรวจค่าตอนเปิดเซิร์ฟเวอร์ (security.js → checkConfig) — คืน { errors, warnings }
export function oauthConfigCheck() {
  const errors = [];
  const warnings = [];
  const prod = isProd();
  for (const p of PROVIDERS) {
    const d = DEFS[p];
    const id = env(d.idEnv);
    const secret = env(d.secretEnv);
    if (!!id !== !!secret) warnings.push(`${d.idEnv} and ${d.secretEnv} must both be set — ${p} sign-in stays off until they are.`);
    if (prod && OVERRIDES.some((w) => env(overrideKey(p, w)))) {
      errors.push(`OAUTH_${p.toUpperCase()}_* endpoint overrides are for tests only — remove them in production.`);
    }
  }
  if (enabledProviders().length && prod) {
    const api = env("API_PUBLIC_URL");
    if (!api) errors.push("Social sign-in is configured but API_PUBLIC_URL is not set — set it to the public https URL of this backend (used for OAuth redirect URIs).");
    else if (!/^https:\/\//i.test(api)) errors.push("API_PUBLIC_URL must start with https:// in production (OAuth redirect URIs).");
    if (!env("FRONTEND_URL")) warnings.push("FRONTEND_URL is not set — after social sign-in users are sent to the first CORS_ORIGIN.");
  }
  return { errors, warnings };
}
