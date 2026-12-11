// =====================================================================
// payments/service.js — เติมโทเคนด้วยเงินจริง (Lab 12)
// ---------------------------------------------------------------------
// 1) ผู้ใช้เลือกแพ็กเกจ + วิธีจ่าย → สร้าง charge ที่ gateway → บันทึก payments (pending)
// 2) พร้อมเพย์: แสดง QR ให้สแกน · บัตร: ผ่านทันที หรือไปยืนยัน 3-D Secure (authorizeUri)
// 3) รู้ผลได้ 3 ทาง — ทุกทาง "ถามสถานะจาก gateway เอง" ไม่เชื่อข้อมูลที่ส่งเข้ามา:
//      • webhook จาก gateway   • หน้าเว็บถามซ้ำ (poll)   • งานตามเวลา (sweep)
// 4) จ่ายสำเร็จ → เครดิตโทเคนเข้ากระเป๋า + ledger topup (ครั้งเดียวเท่านั้น: lock แถว + เช็คสถานะ)
// =====================================================================

import * as db from "../pg/db.js";
import * as R from "../pg/repo.js";
import { newId } from "../market/models.js";
import { findPackage, packageTokens, CURRENCY } from "../billing.js";
import { provider, PaymentError } from "./providers.js";
import * as NOTIFY from "../mail/notify.js";

const fromRow = (r) => (r ? R.fromRow("payments", r) : null);
const FRONTEND_URL = () => (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");

export function publicPayment(p) {
  if (!p) return null;
  return {
    id: p.id,
    method: p.method,
    packageId: p.packageId,
    amount: p.amountSatang / 100, // บาท
    currency: CURRENCY,
    tokens: p.tokens,
    status: p.status,
    qrUrl: p.status === "pending" ? p.qrUrl : null,
    authorizeUri: p.status === "pending" ? p.authorizeUri : null,
    failure: p.failure,
    expiresAt: p.expiresAt,
    createdAt: p.createdAt,
    paidAt: p.paidAt,
    provider: p.provider,
  };
}

// ---------------------------------------------------------------------
// สร้างคำสั่งเติมเงิน
// ---------------------------------------------------------------------
export async function createTopup(user, { packageId, method, cardToken } = {}) {
  const p = provider() || (() => { throw new PaymentError("payment_not_configured", 503); })();
  const pack = findPackage(packageId);
  if (!pack) throw new PaymentError("bad_package", 400);
  if (!["promptpay", "card"].includes(method)) throw new PaymentError("bad_method", 400);
  if (method === "card" && (typeof cardToken !== "string" || !/^tokn_[A-Za-z0-9_]{4,60}$/.test(cardToken))) throw new PaymentError("bad_card_token", 400);

  // กันกดรัว: มีพร้อมเพย์ที่ยังรอจ่ายอยู่ไม่เกิน 3 รายการ
  const pending = (await db.one(`select count(*)::int as n from payments where email = $1 and status = 'pending'`, [user.email])).n;
  if (pending >= 3) throw new PaymentError("too_many_pending", 429);

  const id = newId("pay");
  const amountSatang = pack.amount * 100;
  const metadata = { paymentId: id, email: user.email, packageId: pack.id };
  const charge =
    method === "promptpay"
      ? await p.createPromptPay({ amountSatang, metadata })
      : await p.createCard({ amountSatang, token: cardToken, returnUri: `${FRONTEND_URL()}/?payment=${id}`, metadata });

  await db.q(
    `insert into payments (id, email, provider, method, package_id, amount_satang, tokens, status, provider_ref, qr_url, authorize_uri, expires_at)
     values ($1,$2,$3,$4,$5,$6,$7,'pending',$8,$9,$10,$11)`,
    [id, user.email, p.name, method, pack.id, amountSatang, packageTokens(pack), charge.id, charge.qrUrl, charge.authorizeUri, charge.expiresAt]
  );
  // บัตรที่ไม่ต้องยืนยัน 3-D Secure ได้ผลทันที
  return applyCharge(id, charge);
}

// ---------------------------------------------------------------------
// นำผลจาก gateway มาใช้ — ปลอดภัยที่จะเรียกซ้ำกี่ครั้งก็ได้
// ---------------------------------------------------------------------
async function applyCharge(paymentId, charge) {
  let justPaid = null; // ส่งใบเสร็จหลัง commit เท่านั้น
  const out = await db.tx(async (t) => {
    const pay = fromRow(await t.one(`select * from payments where id = $1 for update`, [paymentId]));
    if (!pay) throw new PaymentError("payment_not_found", 404);
    if (pay.status !== "pending") return pay; // จบไปแล้ว (เช่น webhook มาซ้ำ) — ไม่ทำซ้ำ
    if (charge.id !== pay.providerRef) throw new PaymentError("charge_mismatch", 409);

    if (charge.status === "successful" && charge.paid) {
      await R.addToWallet(t, pay.email, pay.tokens);
      await R.addLedger(t, {
        id: newId("top"),
        ts: Date.now(),
        email: pay.email,
        type: "topup",
        status: "paid",
        tokens: pay.tokens,
        amount: pay.amountSatang / 100,
        currency: CURRENCY,
        packageId: pay.packageId,
        paymentId: pay.id,
        provider: pay.provider,
        method: pay.method,
      });
      await R.audit(t, pay.email, "payment.paid", pay.id, { tokens: pay.tokens, amount: pay.amountSatang / 100, ref: pay.providerRef }, newId("aud"));
      justPaid = fromRow(await t.one(`update payments set status = 'paid', paid_at = now(), updated_at = now() where id = $1 returning *`, [pay.id]));
      return justPaid;
    }
    if (["failed", "reversed"].includes(charge.status)) {
      return fromRow(await t.one(`update payments set status = 'failed', failure = $2, updated_at = now() where id = $1 returning *`, [pay.id, charge.failure || charge.status]));
    }
    if (charge.status === "expired") {
      return fromRow(await t.one(`update payments set status = 'expired', updated_at = now() where id = $1 returning *`, [pay.id]));
    }
    return pay; // ยังรอจ่าย
  });
  if (justPaid) NOTIFY.paymentPaid(justPaid);
  return out;
}

// ถามสถานะล่าสุดจาก gateway แล้วนำมาใช้
export async function refreshPayment(paymentId) {
  const pay = fromRow(await db.one(`select * from payments where id = $1`, [paymentId]));
  if (!pay) throw new PaymentError("payment_not_found", 404);
  if (pay.status !== "pending") return pay;
  const p = provider();
  if (!p || p.name !== pay.provider) return pay;
  const charge = await p.retrieve(pay.providerRef);
  return applyCharge(pay.id, charge);
}

export async function getPayment(user, paymentId) {
  const pay = fromRow(await db.one(`select * from payments where id = $1 and email = $2`, [paymentId, user.email]));
  if (!pay) throw new PaymentError("payment_not_found", 404);
  return refreshPayment(pay.id).catch(() => pay); // gateway ล่ม → ตอบสถานะเดิมไปก่อน
}

export async function listPayments(user) {
  return (await R.all(db, "payments", "email = $1", [user.email], "order by created_at desc limit 20")).map(publicPayment);
}

// webhook: รับแค่ "เลข charge" จาก body แล้วไปถามสถานะจริงจาก gateway เอง
// (ปลอมคำขอมาก็ทำได้แค่ทำให้เราไปเช็คสถานะ — เครดิตเงินปลอมไม่ได้)
export async function handleWebhook(body) {
  const chargeId = body?.data?.object === "charge" ? body.data.id : body?.data?.id;
  if (typeof chargeId !== "string" || chargeId.length > 100) return { ignored: true };
  const pay = fromRow(await db.one(`select * from payments where provider_ref = $1`, [chargeId]));
  if (!pay) return { ignored: true };
  const out = await refreshPayment(pay.id);
  return { ok: true, status: out.status };
}

// โหมดจำลองเท่านั้น
export async function simulate(user, paymentId, outcome) {
  const p = provider();
  if (p?.name !== "mock") throw new PaymentError("not_mock_mode", 403);
  const pay = fromRow(await db.one(`select * from payments where id = $1 and email = $2`, [paymentId, user.email]));
  if (!pay) throw new PaymentError("payment_not_found", 404);
  p.simulate(pay.providerRef, outcome);
  return refreshPayment(pay.id);
}

// งานตามเวลา: ตามสถานะรายการที่ค้าง (เผื่อ webhook ไม่มา)
export async function sweepPayments() {
  const rows = await db.q(`select id from payments where status = 'pending' and created_at < now() - interval '1 minute' order by created_at limit 50`);
  for (const { id } of rows) await refreshPayment(id).catch(() => {});
  return rows.length;
}
