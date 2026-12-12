// =====================================================================
// payments/providers.js — ตัวเชื่อม payment gateway (Lab 12)
// ---------------------------------------------------------------------
// PAYMENT_PROVIDER=omise  → Omise (Opn Payments) ของจริง
// PAYMENT_PROVIDER=mock   → จำลอง (ตอนพัฒนา/เทสต์) — มีปุ่ม "จำลองการจ่าย"
// ไม่ตั้ง                 → ปิดการเติมเงิน
//
// ทุก provider คืน "charge" รูปแบบเดียวกัน:
//   { id, status: pending|successful|failed|expired|reversed, paid, qrUrl, authorizeUri, expiresAt, failure }
//
// Omise: ใช้เฉพาะสิ่งที่ตรวจจากไลบรารีทางการ omise-node (v1.1.0) แล้ว
//   • API https://api.omise.co · Basic auth "<secret key>:" · body JSON · หน่วยเงินเป็นสตางค์
//   • POST /charges { amount, currency: "thb", source: { type: "promptpay", amount, currency } }
//     → QR อยู่ที่ source.scannable_code.image.download_uri
//   • POST /charges { amount, currency, card: <token>, return_uri } → 3-D Secure ผ่าน authorize_uri
//   • GET /charges/:id → status ("pending"|"successful"|"failed"|"expired"|"reversed") + paid
// =====================================================================

import { randomBytes } from "node:crypto";

export class PaymentError extends Error {
  constructor(code, status = 502, detail = "") {
    super(code);
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

// ---------------------------------------------------------------- Omise
function omise() {
  async function call(method, path, body) {
    // อ่านค่าทุกครั้ง (ไม่ cache) — เปลี่ยน key / สลับ test↔live แล้วมีผลทันทีหลังรีสตาร์ท env
    const base = (process.env.OMISE_API_BASE || "https://api.omise.co").replace(/\/$/, "");
    const secret = process.env.OMISE_SECRET_KEY || "";
    if (!secret) throw new PaymentError("payment_not_configured", 503);
    let res;
    try {
      res = await fetch(base + path, {
        method,
        headers: {
          Authorization: "Basic " + Buffer.from(secret + ":").toString("base64"),
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new PaymentError("payment_unreachable", 502);
    }
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.object === "error") {
      // ข้อความ error ของ gateway ไม่ส่งต่อให้ผู้ใช้ตรง ๆ — เก็บไว้ใน log
      console.error("[omise]", method, path, res.status, data?.code, data?.message);
      throw new PaymentError(res.status === 401 ? "payment_not_configured" : "payment_declined", res.status === 401 ? 503 : 402, data?.code || "");
    }
    return data;
  }
  const norm = (c) => ({
    id: c.id,
    status: c.status,
    paid: c.paid === true,
    qrUrl: c.source?.scannable_code?.image?.download_uri || null,
    authorizeUri: c.authorize_uri || null,
    expiresAt: c.expires_at || null,
    failure: c.failure_message || c.failure_code || null,
    paymentId: typeof c.metadata?.paymentId === "string" ? c.metadata.paymentId : null, // ใช้กู้แถวที่ไม่ได้เลข charge
    amountSatang: Number.isInteger(c.amount) ? c.amount : null,
  });
  return {
    name: "omise",
    async createPromptPay({ amountSatang, metadata }) {
      return norm(await call("POST", "/charges", { amount: amountSatang, currency: "thb", source: { type: "promptpay", amount: amountSatang, currency: "thb" }, metadata }));
    },
    async createCard({ amountSatang, token, returnUri, metadata }) {
      return norm(await call("POST", "/charges", { amount: amountSatang, currency: "thb", card: token, return_uri: returnUri, metadata }));
    },
    async retrieve(id) {
      return norm(await call("GET", `/charges/${encodeURIComponent(id)}`));
    },
  };
}

// ---------------------------------------------------------------- Mock
// สถานะเก็บในหน่วยความจำ (รีสตาร์ทแล้วหาย — ใช้ตอนพัฒนาเท่านั้น)
const mockCharges = new Map();
const MOCK_QR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#fff"/>` +
      Array.from({ length: 100 }, (_, i) => ((i * 37) % 7 < 3 ? `<rect x="${20 + (i % 10) * 16}" y="${20 + Math.floor(i / 10) * 16}" width="14" height="14" fill="#222"/>` : "")).join("") +
      `<rect x="60" y="85" width="80" height="30" fill="#fff"/><text x="100" y="105" font-size="13" text-anchor="middle" font-family="sans-serif" fill="#c00">TEST QR</text></svg>`
  );

function mock() {
  const make = (extra) => {
    const c = { id: "mock_chrg_" + randomBytes(8).toString("hex"), status: "pending", paid: false, qrUrl: null, authorizeUri: null, failure: null, expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(), ...extra };
    mockCharges.set(c.id, c);
    return { ...c };
  };
  return {
    name: "mock",
    async createPromptPay({ amountSatang, metadata } = {}) {
      return make({ qrUrl: MOCK_QR, paymentId: metadata?.paymentId || null, amountSatang: amountSatang ?? null });
    },
    async createCard({ token, amountSatang, metadata } = {}) {
      const meta = { paymentId: metadata?.paymentId || null, amountSatang: amountSatang ?? null };
      // บัตรทดสอบ: tokn_mock_fail → ปฏิเสธ / อื่น ๆ → ผ่านทันที
      if (token === "tokn_mock_fail") return make({ status: "failed", failure: "insufficient_fund", ...meta });
      return make({ status: "successful", paid: true, ...meta });
    },
    async retrieve(id) {
      const c = mockCharges.get(id);
      if (!c) throw new PaymentError("payment_not_found", 404);
      if (c.status === "pending" && Date.parse(c.expiresAt) < Date.now()) c.status = "expired"; // QR หมดอายุเหมือนของจริง
      return { ...c };
    },
    // จำลองว่าผู้ใช้สแกนจ่าย / จ่ายไม่สำเร็จ / QR หมดอายุ
    simulate(id, outcome) {
      const c = mockCharges.get(id);
      if (!c) return false;
      if (outcome === "paid") Object.assign(c, { status: "successful", paid: true });
      else if (outcome === "expired") Object.assign(c, { status: "expired" });
      else Object.assign(c, { status: "failed", failure: "simulated_failure" });
      return true;
    },
  };
}

let current = null;
let currentName = null;
export function provider() {
  const name = (process.env.PAYMENT_PROVIDER || "").toLowerCase();
  if (name !== currentName) {
    currentName = name;
    // ตัวจำลองใช้ไม่ได้ใน production เด็ดขาด (กันพลาดแม้ config-check จะถูกข้าม)
    const mockOk = name === "mock" && process.env.NODE_ENV !== "production";
    current = name === "omise" ? omise() : mockOk ? mock() : null;
  }
  return current;
}

// วิธีจ่ายที่เปิดได้ตอนนี้
export function paymentConfig() {
  const p = provider();
  if (!p) return { provider: null, methods: [] };
  // บัตร (Omise): ฝั่งเซิร์ฟเวอร์รับ card token แล้ว แต่หน้าเว็บยังต้องเชื่อม Omise.js เพื่อสร้าง token
  // (ยังตรวจรูปแบบการเรียก Omise.js จากเอกสารทางการไม่ได้ จึงยังไม่เปิดตัวเลือกบัตรในโหมด omise)
  const methods = ["promptpay"];
  if (p.name === "mock") methods.push("card");
  return { provider: p.name, methods };
}
