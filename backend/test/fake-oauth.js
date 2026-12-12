// ผู้ให้บริการ OAuth/OIDC จำลอง (Google / Facebook / LINE) สำหรับเทสต์ — HTTP server ในเครื่อง
// • /<p>/authorize  อนุมัติทันที → 302 กลับ redirect_uri พร้อม code + state (โปรไฟล์ตั้งผ่าน fake.next หรือ POST /__next)
// • /<p>/token      ตรวจ client secret + redirect_uri + PKCE (S256) แล้วออก ID token (google: RS256 + JWKS, line: HS256 ด้วย channel secret)
//                   facebook: GET แบบ Graph API → access token · /facebook/me ตรวจ appsecret_proof
// • /<p>/jwks       กุญแจสาธารณะ (JWK)
// tamper: { badSig, aud, iss, nonce, exp, alg, emailVerified } — ทำ ID token ให้ผิดเพื่อทดสอบการปฏิเสธ
import http from "node:http";
import { createHash, createHmac, generateKeyPairSync, randomBytes, sign as cryptoSign } from "node:crypto";

export const CLIENTS = {
  google: { id: "google-client-123", secret: "google-secret-abc" },
  facebook: { id: "fb-app-456", secret: "fb-secret-def" },
  line: { id: "1650000000", secret: "line-channel-secret-ghi" },
};

const b64 = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");

export async function startFakeProvider({ port = 0 } = {}) {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const evil = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
  const kid = "fake-key-1";
  const jwk = { ...publicKey.export({ format: "jwk" }), kid, use: "sig", alg: "RS256" };
  const codes = new Map();
  const fbTokens = new Map();
  const fake = { next: null, base: "", calls: [], server: null };

  function idToken(p, rec) {
    const t = rec.tamper || {};
    const nowS = Math.floor(Date.now() / 1000);
    const prof = rec.profile;
    const claims = {
      iss: t.iss ?? `${fake.base}/${p}`,
      aud: t.aud ?? CLIENTS[p].id,
      sub: prof.sub,
      iat: nowS,
      exp: t.exp ?? nowS + 3600,
      nonce: t.nonce ?? rec.nonce,
      name: prof.name,
    };
    if (prof.email) claims.email = prof.email;
    if (p === "google" && prof.email) claims.email_verified = prof.emailVerified !== false;
    if (p === "google") {
      const header = { alg: t.alg ?? "RS256", kid, typ: "JWT" };
      const data = `${b64(header)}.${b64(claims)}`;
      if (header.alg === "none") return `${data}.`;
      if (header.alg === "HS256") return `${data}.${createHmac("sha256", CLIENTS.google.secret).update(data).digest("base64url")}`;
      return `${data}.${cryptoSign("sha256", Buffer.from(data), t.badSig ? evil : privateKey).toString("base64url")}`;
    }
    const header = { alg: "HS256", typ: "JWT" };
    const data = `${b64(header)}.${b64(claims)}`;
    return `${data}.${createHmac("sha256", t.badSig ? "not-the-channel-secret" : CLIENTS.line.secret).update(data).digest("base64url")}`;
  }

  // ตรวจคำขอแลก code แบบเดียวกับผู้ให้บริการจริง
  function redeem(p, params) {
    const c = CLIENTS[p];
    if (params.get("client_id") !== c.id || params.get("client_secret") !== c.secret) return { status: 401, body: { error: "invalid_client" } };
    const rec = codes.get(params.get("code"));
    codes.delete(params.get("code"));
    if (!rec || rec.p !== p) return { status: 400, body: { error: "invalid_grant" } };
    if (params.get("redirect_uri") !== rec.redirectUri) return { status: 400, body: { error: "invalid_grant", error_description: "redirect_uri mismatch" } };
    const challenge = createHash("sha256").update(params.get("code_verifier") || "").digest("base64url");
    if (challenge !== rec.challenge) return { status: 400, body: { error: "invalid_grant", error_description: "pkce" } };
    return { rec };
  }

  const send = (res, status, body) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, fake.base);
    const [, p, action] = url.pathname.split("/");
    let raw = "";
    for await (const ch of req) raw += ch;
    fake.calls.push({ method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams) });

    if (url.pathname === "/__next" && req.method === "POST") {
      fake.next = JSON.parse(raw || "null");
      return send(res, 200, { ok: true });
    }
    if (!CLIENTS[p]) return send(res, 404, { error: "not_found" });

    if (action === "authorize") {
      const q = url.searchParams;
      const next = fake.next || { profile: { sub: "anon-" + randomBytes(4).toString("hex"), name: "Anon" } };
      fake.next = null;
      if (q.get("client_id") !== CLIENTS[p].id) return send(res, 400, { error: "unknown client" });
      const back = new URL(q.get("redirect_uri"));
      back.searchParams.set("state", q.get("state") || "");
      if (next.deny) back.searchParams.set("error", "access_denied");
      else {
        const code = randomBytes(16).toString("hex");
        codes.set(code, { p, redirectUri: q.get("redirect_uri"), challenge: q.get("code_challenge"), method: q.get("code_challenge_method"), nonce: q.get("nonce"), profile: next.profile, tamper: next.tamper });
        back.searchParams.set("code", code);
      }
      res.writeHead(302, { Location: back.toString() });
      return res.end();
    }
    if (action === "jwks") return send(res, 200, { keys: [jwk] });

    if (action === "token" && p === "facebook" && req.method === "GET") {
      const out = redeem(p, url.searchParams);
      if (!out.rec) return send(res, out.status, out.body);
      const at = "fbat-" + randomBytes(12).toString("hex");
      fbTokens.set(at, out.rec.profile);
      return send(res, 200, { access_token: at, token_type: "bearer", expires_in: 5000 });
    }
    if (action === "token" && req.method === "POST") {
      if (!String(req.headers["content-type"] || "").includes("application/x-www-form-urlencoded")) return send(res, 400, { error: "invalid_request" });
      const params = new URLSearchParams(raw);
      if (params.get("grant_type") !== "authorization_code") return send(res, 400, { error: "unsupported_grant_type" });
      const out = redeem(p, params);
      if (!out.rec) return send(res, out.status, out.body);
      return send(res, 200, { access_token: "at-" + randomBytes(8).toString("hex"), token_type: "Bearer", expires_in: 3600, id_token: idToken(p, out.rec) });
    }
    if (action === "me" && p === "facebook") {
      const at = url.searchParams.get("access_token");
      const prof = fbTokens.get(at);
      const proof = createHmac("sha256", CLIENTS.facebook.secret).update(at || "").digest("hex");
      if (!prof || url.searchParams.get("appsecret_proof") !== proof) return send(res, 400, { error: { message: "Invalid OAuth access token", code: 190 } });
      const out = { id: prof.sub, name: prof.name };
      if (prof.email) out.email = prof.email;
      return send(res, 200, out);
    }
    send(res, 404, { error: "not_found" });
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  fake.base = `http://127.0.0.1:${server.address().port}`;
  fake.server = server;
  fake.close = () => new Promise((r) => server.close(() => r()));
  return fake;
}

// ตัวแปรแวดล้อมของ backend ให้ชี้มาที่ผู้ให้บริการจำลอง · only = เปิดเฉพาะบางราย
export function fakeOAuthEnv(base, only = ["google", "facebook", "line"]) {
  const env = {};
  if (only.includes("google")) {
    Object.assign(env, {
      GOOGLE_CLIENT_ID: CLIENTS.google.id,
      GOOGLE_CLIENT_SECRET: CLIENTS.google.secret,
      OAUTH_GOOGLE_AUTH_URL: `${base}/google/authorize`,
      OAUTH_GOOGLE_TOKEN_URL: `${base}/google/token`,
      OAUTH_GOOGLE_JWKS_URL: `${base}/google/jwks`,
      OAUTH_GOOGLE_ISSUER: `${base}/google`,
    });
  }
  if (only.includes("facebook")) {
    Object.assign(env, {
      FACEBOOK_APP_ID: CLIENTS.facebook.id,
      FACEBOOK_APP_SECRET: CLIENTS.facebook.secret,
      OAUTH_FACEBOOK_AUTH_URL: `${base}/facebook/authorize`,
      OAUTH_FACEBOOK_TOKEN_URL: `${base}/facebook/token`,
      OAUTH_FACEBOOK_PROFILE_URL: `${base}/facebook/me`,
    });
  }
  if (only.includes("line")) {
    Object.assign(env, {
      LINE_CHANNEL_ID: CLIENTS.line.id,
      LINE_CHANNEL_SECRET: CLIENTS.line.secret,
      OAUTH_LINE_AUTH_URL: `${base}/line/authorize`,
      OAUTH_LINE_TOKEN_URL: `${base}/line/token`,
      OAUTH_LINE_JWKS_URL: `${base}/line/jwks`,
      OAUTH_LINE_ISSUER: `${base}/line`,
    });
  }
  return env;
}
