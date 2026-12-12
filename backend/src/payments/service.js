// =====================================================================
// payments/service.js — เติมโทเคนด้วยเงินจริง (Lab 12)
// ---------------------------------------------------------------------
// 1) ผู้ใช้เลือกแพ็กเกจ + วิธีจ่าย → สร้าง charge ที่ gateway → บันทึก payments (pending)
// 2) พร้อมเพย์: แสดง QR ให้สแกน · บัตร: ผ่านทันที หรือไปยืนยัน 3-D Secure (authorizeUri)
// 3) รู้ผลได้ 3 ทาง — ทุกทาง "ถามสถานะจาก gateway เอง" ไม่เชื่อข้อมูลที่ส่งเข้ามา:
//      • webhook จาก gateway   • หน้าเว็บถามซ้ำ (poll)   • งานตามเวลา (sweep)
// 4) จ่ายสำเร็จ → เครดิตโทเคนเข้ากระเป๋า + ledger topup (ครั้งเดียวเท่านั้น: lock แถว + update แบบมีเงื่อนไข
//    status = 'pending' ใน tx เดียวกับ ledger — ทุกทางข้างบนวิ่งผ่าน applyCharge() ที่เดียว)
// =====================================================================

import * as db from "../pg/db.js";
import * as R from "../pg/repo.js";
import { newId } from "../market/models.js";
import { findPackage, packageTokens, findPlan, MEMBERSHIP, CURRENCY } from "../billing.js";
import { provider, PaymentError } from "./providers.js";
import * as NOTIFY from "../mail/notify.js";
import * as MEM from "../membership.js";
import * as REF from "../referral.js";
import { getSettings } from "../settings.js";

// เพดานรายการรอจ่ายต่อคน (กันสร้าง QR รัว ๆ / ยิง gateway แทนเรา)
export const MAX_PENDING = 3;
const fromRow = (r) => (r ? R.fromRow("payments", r) : null);
const FRONTEND_URL = () => (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");

export function publicPayment(p) {
  if (!p) return null;
  return {
    id: p.id,
    method: p.method,
    kind: p.kind || "topup",
    packageId: p.packageId, // kind = membership → รหัสแผนสมาชิก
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
  const pack = findPackage(packageId);
  if (!pack) throw new PaymentError("bad_package", 400);
  return createCharge(user, { kind: "topup", itemId: pack.id, amountSatang: pack.amount * 100, tokens: packageTokens(pack), method, cardToken });
}

// สมาชิก Selene Plus — ใช้ทางเดียวกับเติมเงินทุกขั้น (QR/บัตร · webhook · poll · sweep · กันเครดิตซ้ำ)
// tokens ในแถว payments = โทเคนรายเดือนที่จะได้ (ไว้แสดงผล) · การเปิดสิทธิ์จริงอยู่ใน membership.activateFromPayment()
export async function createMembershipPayment(user, { planId, method, cardToken } = {}) {
  const s = await getSettings();
  if (!s.billingEnabled || !s.membershipEnabled) throw new PaymentError("membership_unavailable", 503);
  const plan = findPlan(planId);
  if (!plan) throw new PaymentError("bad_plan", 400);
  return createCharge(user, { kind: "membership", itemId: plan.id, amountSatang: plan.amount * 100, tokens: MEMBERSHIP.grantTokens, method, cardToken });
}

async function createCharge(user, { kind, itemId, amountSatang, tokens, method, cardToken }) {
  const p = provider() || (() => { throw new PaymentError("payment_not_configured", 503); })();
  if (!["promptpay", "card"].includes(method)) throw new PaymentError("bad_method", 400);
  if (method === "card" && (typeof cardToken !== "string" || !/^tokn_[A-Za-z0-9_]{4,60}$/.test(cardToken))) throw new PaymentError("bad_card_token", 400);

  // กันกดรัว: รอจ่ายค้างได้ไม่เกิน MAX_PENDING รายการต่อคน
  // เดิมนับนอก transaction แล้วไปเรียก gateway ก่อนค่อย insert → กดพร้อมกันหลายแท็บ ทุกคำขอนับได้ 0 แล้วผ่านหมด
  // ตอนนี้ "จองแถว" ก่อนใน tx เดียวกับการนับ โดย lock แถวกระเป๋าของผู้ใช้ไว้ (คำขอของคนเดียวกันต่อคิวกันที่จุดนี้)
  const id = newId("pay");
  await db.tx(async (t) => {
    await R.lockWallet(t, user.email);
    const pending = (await t.one(`select count(*)::int as n from payments where email = $1 and status = 'pending'`, [user.email])).n;
    if (pending >= MAX_PENDING) throw new PaymentError("too_many_pending", 429);
    await t.q(
      `insert into payments (id, email, provider, method, package_id, amount_satang, tokens, status, kind)
       values ($1,$2,$3,$4,$5,$6,$7,'pending',$8)`,
      [id, user.email, p.name, method, itemId, amountSatang, tokens, kind]
    );
  });

  // เรียก gateway นอก transaction (อาจช้าหลายวินาที — ไม่ถือ lock ค้างไว้)
  const metadata = { paymentId: id, email: user.email, packageId: itemId, kind };
  let charge;
  try {
    charge =
      method === "promptpay"
        ? await p.createPromptPay({ amountSatang, metadata })
        : await p.createCard({ amountSatang, token: cardToken, returnUri: `${FRONTEND_URL()}/?payment=${id}`, metadata });
  } catch (err) {
    // สร้าง charge ไม่สำเร็จ → ปิดแถวที่จองไว้ ไม่ให้กินโควตารอจ่าย
    await db.q(`update payments set status = 'failed', failure = $2, updated_at = now() where id = $1 and status = 'pending'`, [id, err?.code || "gateway_error"]);
    throw err;
  }
  await db.q(
    `update payments set provider_ref = $2, qr_url = $3, authorize_uri = $4, expires_at = $5, updated_at = now() where id = $1`,
    [id, charge.id, charge.qrUrl, charge.authorizeUri, charge.expiresAt]
  );
  // บัตรที่ไม่ต้องยืนยัน 3-D Secure ได้ผลทันที
  return applyCharge(id, charge);
}

// ---------------------------------------------------------------------
// นำผลจาก gateway มาใช้ — ปลอดภัยที่จะเรียกซ้ำกี่ครั้งก็ได้
// ---------------------------------------------------------------------
async function applyCharge(paymentId, charge) {
  let justPaid = null; // ส่งใบเสร็จหลัง commit เท่านั้น
  let activated = null; // สมาชิก: ผลการเปิดสิทธิ์ (แจ้งอีเมลหลัง commit)
  const out = await db.tx(async (t) => {
    const pay = fromRow(await t.one(`select * from payments where id = $1 for update`, [paymentId]));
    if (!pay) throw new PaymentError("payment_not_found", 404);
    if (pay.status !== "pending") return pay; // จบไปแล้ว (เช่น webhook มาซ้ำ) — ไม่ทำซ้ำ
    if (!pay.providerRef || charge.id !== pay.providerRef) throw new PaymentError("charge_mismatch", 409);

    if (charge.status === "successful" && charge.paid) {
      // "จอง" การเปลี่ยนสถานะก่อนเครดิต: update แบบมีเงื่อนไข status = 'pending' ได้แถวคืนมาแค่คำขอเดียว
      // (ซ้อนกับ lock ด้านบนอีกชั้น — ถึงจะมีทางใดเรียกโดยไม่ lock ก็เครดิตซ้ำไม่ได้) · ทั้งหมดอยู่ใน tx เดียวกับ ledger
      const claimed = fromRow(
        await t.one(`update payments set status = 'paid', paid_at = now(), updated_at = now() where id = $1 and status = 'pending' returning *`, [pay.id])
      );
      if (!claimed) return fromRow(await t.one(`select * from payments where id = $1`, [pay.id]));
      if (claimed.kind === "membership") {
        activated = await MEM.activateFromPayment(t, claimed);
        await R.audit(t, claimed.email, "payment.paid", claimed.id, { kind: "membership", plan: claimed.packageId, amount: claimed.amountSatang / 100, ref: claimed.providerRef }, newId("aud"));
        justPaid = claimed;
        return claimed;
      }
      await R.addToWallet(t, claimed.email, claimed.tokens);
      await R.addLedger(t, {
        id: newId("top"),
        ts: Date.now(),
        email: claimed.email,
        type: "topup",
        status: "paid",
        tokens: claimed.tokens,
        amount: claimed.amountSatang / 100,
        currency: CURRENCY,
        packageId: claimed.packageId,
        paymentId: claimed.id,
        provider: claimed.provider,
        method: claimed.method,
      });
      await R.audit(t, claimed.email, "payment.paid", claimed.id, { tokens: claimed.tokens, amount: claimed.amountSatang / 100, ref: claimed.providerRef }, newId("aud"));
      justPaid = claimed;
      return claimed;
    }
    if (["failed", "reversed"].includes(charge.status)) {
      return fromRow(await t.one(`update payments set status = 'failed', failure = $2, updated_at = now() where id = $1 and status = 'pending' returning *`, [pay.id, charge.failure || charge.status])) || pay;
    }
    if (charge.status === "expired") {
      return fromRow(await t.one(`update payments set status = 'expired', updated_at = now() where id = $1 and status = 'pending' returning *`, [pay.id])) || pay;
    }
    return pay; // ยังรอจ่าย
  });
  if (justPaid) {
    if (activated) MEM.notifyActivated(justPaid.email, activated);
    else NOTIFY.paymentPaid(justPaid);
    await REF.rewardSoon(justPaid.email); // ซื้อครั้งแรก → รางวัลชวนเพื่อน (ถ้าเข้าเงื่อนไข) · ไม่ throw
  }
  return out;
}

// ถามสถานะล่าสุดจาก gateway แล้วนำมาใช้
export async function refreshPayment(paymentId) {
  const pay = fromRow(await db.one(`select * from payments where id = $1`, [paymentId]));
  if (!pay) throw new PaymentError("payment_not_found", 404);
  if (pay.status !== "pending") return pay;
  if (!pay.providerRef) return pay; // เพิ่งจองแถว กำลังสร้าง charge อยู่ — ยังไม่มีอะไรให้ถาม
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
  if (!pay) return recoverOrphan(chargeId);
  const out = await refreshPayment(pay.id);
  return { ok: true, status: out.status };
}

// charge ที่ gateway สร้างสำเร็จ แต่ฝั่งเราไม่ได้คำตอบ (timeout / เน็ตหลุด / เซิร์ฟเวอร์ล่มระหว่างเรียก)
// → แถวไม่มีเลข charge และถูกปิดเป็น failed ไปแล้ว — ถ้าผู้ใช้สแกนจ่าย QR นั้นจริง webhook จะหาแถวไม่เจอ = เงินหาย
// ถามสถานะจาก gateway เอง (ไม่เชื่อ body) แล้วผูกกลับด้วย metadata.paymentId ที่เราใส่ไว้ตอนสร้าง
// ต้องตรงทั้งเลขแถว + ยอดเงิน + แถวยังไม่เคยผูก charge อื่น — ผูกได้ครั้งเดียว (update แบบมีเงื่อนไข)
async function recoverOrphan(chargeId) {
  const p = provider();
  if (!p) return { ignored: true };
  let charge;
  try {
    charge = await p.retrieve(chargeId);
  } catch {
    return { ignored: true };
  }
  if (!charge?.paymentId || charge.id !== chargeId) return { ignored: true };
  const linked = await db.one(
    `update payments set provider_ref = $2, status = 'pending', failure = null, updated_at = now()
      where id = $1 and provider_ref is null and status in ('pending', 'failed') and ($3::int is null or amount_satang = $3)
      returning id, email`,
    [charge.paymentId, charge.id, charge.amountSatang]
  );
  if (!linked) return { ignored: true };
  await R.audit(db, linked.email, "payment.recovered", linked.id, { ref: charge.id }, newId("aud")).catch(() => {});
  const out = await applyCharge(linked.id, charge);
  return { ok: true, status: out.status, recovered: true };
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
  // แถวที่จองไว้แต่ไม่เคยได้เลข charge (เซิร์ฟเวอร์ล่มระหว่างเรียก gateway) → ปิดทิ้ง ไม่ให้กินโควตารอจ่ายตลอดไป
  await db.q(`update payments set status = 'failed', failure = 'gateway_incomplete', updated_at = now()
               where status = 'pending' and provider_ref is null and created_at < now() - interval '10 minutes'`);
  const rows = await db.q(`select id from payments where status = 'pending' and created_at < now() - interval '1 minute' order by created_at limit 50`);
  for (const { id } of rows) await refreshPayment(id).catch(() => {});
  return rows.length;
}
