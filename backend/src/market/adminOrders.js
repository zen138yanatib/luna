// =====================================================================
// market/adminOrders.js — แอดมินจัดการออเดอร์โดยตรง (ไม่ต้องรอให้มีข้อพิพาท)
// ---------------------------------------------------------------------
//  ดูออเดอร์ครบทุกมุม: สินค้า ผู้ซื้อ ร้าน ไทม์ไลน์ เงิน/escrow ค่าส่ง คำขอคืน ข้อพิพาท ledger บันทึกภายใน
//  ยกเลิก + คืนเงินเต็ม/บางส่วน  ·  ปล่อยเงินให้ร้าน (บังคับจบ)  ·  บันทึกภายใน
//  (ตัดสินคำขอคืนอยู่ที่ returns.js → adminDecideReturn)
//
// กฎ (เหมือนส่วนอื่นของตลาด):
//   • ทุกการกระทำต้องมีเหตุผล → บันทึก audit (ใคร ทำอะไร กับออเดอร์ไหน เหตุผล ยอดเงิน)
//   • ห้ามตัดสินออเดอร์ของร้านตัวเอง/ที่ตัวเองซื้อ (assertNoConflict)
//   • lock ออเดอร์ก่อนเสมอ + เช็คสถานะหลัง lock → กดซ้ำ/สองแอดมินกดพร้อมกัน ทำได้ครั้งเดียว
//   • requestId (จากหน้าเว็บ) ซ้ำ → คืนผลเดิมแบบ replay ไม่ทำซ้ำ ไม่ error
//   • เงินทุกบาทเดินผ่าน ledger คู่กับยอดจริงใน tx เดียว → ตรวจยอด (walletCheck / moneyCheck) ยังเป็นศูนย์
//
// คืนเงินบางส่วน X จาก escrow E:
//   ผู้ซื้อได้ X (market_refund) · ที่เหลือ E−X → ร้าน โดยหักค่าคอมใหม่จาก "ค่าสินค้าที่เหลือ" เท่านั้น
//   (X ตัดจากค่าสินค้าก่อน แล้วค่อยตัดค่าส่ง) → ร้าน + ค่าคอม = E−X พอดี
// =====================================================================

import * as db from "../pg/db.js";
import * as R from "../pg/repo.js";
import * as M from "./models.js";
import { calcMarketFee } from "../billing.js";
import { MarketError, PLATFORM_ACCOUNT, assertNoConflict, audit, orderView, refundEscrow, releaseEscrow } from "./service.js";
import * as RET from "./returns.js";
import { queryTransactions } from "../adminTx.js";

const fail = (code, status = 400, extra) => {
  throw new MarketError(code, status, extra);
};
const OS = M.ORDER_STATUS;
const ESC = M.ESCROW_STATUS;
const ledger = (t, entry) => R.addLedger(t, { id: M.newId("txn"), status: "done", ts: Date.now(), ...entry });

const isOpen = (o) => !M.FINAL_ORDER_STATUSES.includes(o.status) && [ESC.HELD, ESC.FROZEN].includes(o.escrow.status);
const reasonOf = (v) => {
  const r = M.cleanText(v ?? "", { multiline: true }).slice(0, 500);
  if (r.length < 3) fail("reason_required");
  return r;
};
const requestIdOf = (v) => (typeof v === "string" && v.length >= 8 && v.length <= 100 ? v : null);

// requestId นี้เคยทำกับเป้าหมายนี้สำเร็จแล้วหรือยัง (ดูจาก audit ที่เขียนใน tx เดียวกับการกระทำ)
const seen = async (t, target, rid) => !!rid && !!(await t.one(`select 1 from audit where target = $1 and detail->>'requestId' = $2`, [target, rid]));

// ปุ่มที่แอดมินกดได้ (หน้าเว็บไม่ต้องเดากฎเอง)
function adminActions(order, activeReturn) {
  const out = ["note"];
  if (isOpen(order)) {
    out.push("cancel");
    if (!activeReturn) out.push("release");
  }
  return out;
}

// ปิดข้อพิพาทที่เปิดค้างอยู่ให้สอดคล้องกับผลที่แอดมินเลือก
async function closeDispute(t, orderId, admin, outcome, reason) {
  await t.q(
    `update disputes set status = $2, resolution = $3, resolved_by = $4, resolved_at = now(), updated_at = now() where order_id = $1 and status = 'open'`,
    [orderId, outcome === "refund" ? M.DISPUTE_STATUS.REFUNDED : M.DISPUTE_STATUS.RELEASED, reason, admin.email]
  );
}

const historyStep = (order, status, by, note) => [...order.history, { status, at: M.nowISO(), by, note }];

// ---------------------------------------------------------------------
// รายละเอียดออเดอร์ (มุมมองแอดมิน)
// ---------------------------------------------------------------------
export async function adminOrderDetail(orderId) {
  const order = (await R.getOrder(db, String(orderId))) || fail("order_not_found", 404);
  const view = await orderView(order, new Set(["admin"]));
  const buyer = await db.one(
    `select u.email, u.name, u.status, u.verified, u.created_at, coalesce(w.balance, 0)::int as balance,
            (select count(*)::int from orders o where o.buyer_email = u.email) as orders
       from users u left join wallets w on w.email = u.email where u.email = $1`,
    [order.buyerEmail]
  );
  const shop = R.fromRow("shops", await db.one(`select id, name, slug, status, owner_email, balance from shops where id = $1`, [order.shopId]));
  const returns = await RET.returnsOfOrder(order.id);
  const targets = [order.id, ...returns.map((r) => r.id), ...(view.dispute ? [view.dispute.id] : [])];
  const auditRows = (await db.q(`select * from audit where target = any($1) order by at desc limit 200`, [targets])).map((a) => R.fromRow("audit", a));
  const activeReturn = returns.find((r) => RET.ACTIVE.includes(r.status)) || null;
  return {
    order: view,
    buyer: buyer && {
      email: buyer.email,
      name: buyer.name,
      status: buyer.status,
      verified: buyer.verified,
      createdAt: buyer.created_at instanceof Date ? buyer.created_at.toISOString() : buyer.created_at,
      balance: buyer.balance,
      orders: buyer.orders,
    },
    shop: shop && { id: shop.id, name: shop.name, slug: shop.slug, status: shop.status, ownerEmail: shop.ownerEmail, balance: shop.balance },
    money: {
      paid: order.escrow.amount,
      subtotal: order.subtotal,
      shippingFee: order.shippingFee || 0,
      fee: order.fee,
      sellerNet: order.sellerNet,
      refunded: order.refundedAmount || 0,
      commissionRate: order.commissionRate,
      escrow: order.escrow,
    },
    returns,
    ledger: (await queryTransactions({ orderId: order.id })).rows,
    notes: auditRows.filter((a) => a.action === "order.note").map((a) => ({ id: a.id, by: a.actor, at: a.at, text: a.detail?.text || "" })),
    audit: auditRows.filter((a) => a.action !== "order.note"),
    adminActions: adminActions(order, activeReturn),
    activeReturnId: activeReturn?.id || null,
  };
}

// ---------------------------------------------------------------------
// ยกเลิก + คืนเงิน (เต็มจำนวน = ไม่ส่ง refund หรือ refund = ยอด escrow)
// ---------------------------------------------------------------------
const lockReturnsOf = (t, orderId) => t.q(`select id from returns where order_id = $1 order by id for update`, [String(orderId)]);

export async function adminCancelOrder(admin, orderId, { reason, refund, requestId } = {}) {
  const why = reasonOf(reason);
  const rid = requestIdOf(requestId);
  return db.tx(async (t) => {
    // ล็อกคำขอคืนของออเดอร์นี้ "ก่อน" ออเดอร์ — ลำดับเดียวกับทางคืนสินค้า (returns.js ล็อก return → order)
    // ถ้าสลับกัน สองคำขอที่ทำพร้อมกันจะรอกันเอง (deadlock) แล้วฐานข้อมูลยกเลิกไปหนึ่งคำขอ
    await lockReturnsOf(t, orderId);
    const order = (await R.getOrder(t, String(orderId), { lock: true })) || fail("order_not_found", 404);
    await assertNoConflict(t, admin, { shopId: order.shopId, buyerEmail: order.buyerEmail });
    if (await seen(t, order.id, rid)) return { order, refund: order.refundedAmount || 0, replay: true };
    if (!isOpen(order)) fail("order_closed", 409, { status: order.status });

    const escrow = order.escrow.amount;
    const amount = refund === undefined || refund === null || refund === "" ? escrow : Number(refund);
    if (!Number.isInteger(amount) || amount < 1 || amount > escrow) fail("bad_refund_amount", 400, { max: escrow });

    // คำขอคืน/ข้อพิพาทที่ค้าง จบไปพร้อมการยกเลิกนี้
    await RET.closeActiveReturnByAdmin(t, order.id, admin.email, "admin_order_cancelled");
    await closeDispute(t, order.id, admin, "refund", why);

    let patch;
    if (amount === escrow) {
      // คืนเต็ม: escrow ทั้งก้อน → ผู้ซื้อ + คืนสต็อก (เหมือนยกเลิกปกติ)
      patch = { escrow: await refundEscrow(t, order), fee: 0, sellerNet: 0 };
    } else {
      // คืนบางส่วน: ผู้ซื้อได้ amount · ที่เหลือ → ร้าน (หักค่าคอมจากค่าสินค้าที่เหลือ) · ไม่คืนสต็อก (ของไม่ได้กลับมา)
      const refundGoods = Math.min(amount, order.subtotal);
      const refundShip = amount - refundGoods;
      const keptGoods = order.subtotal - refundGoods;
      const keptShip = (order.shippingFee || 0) - refundShip;
      const fee = calcMarketFee(keptGoods, order.commissionRate);
      const net = keptGoods - fee + keptShip;
      await R.addToWallet(t, order.buyerEmail, amount);
      await ledger(t, { email: order.buyerEmail, type: M.LEDGER_TYPE.REFUND, tokens: amount, orderId: order.id, by: admin.email });
      if (net > 0) {
        await R.addToShop(t, order.shopId, net);
        await ledger(t, { shopId: order.shopId, type: M.LEDGER_TYPE.RELEASE, tokens: net, orderId: order.id, by: admin.email });
      }
      if (fee > 0) await ledger(t, { account: PLATFORM_ACCOUNT, type: M.LEDGER_TYPE.FEE, tokens: fee, orderId: order.id });
      patch = { escrow: { status: ESC.RELEASED, amount: escrow }, fee, sellerNet: net };
    }
    const updated = await R.updateOrder(t, order.id, {
      ...patch,
      status: OS.CANCELLED,
      refundedAmount: amount,
      autoCancelAt: null,
      autoCompleteAt: null,
      history: historyStep(order, OS.CANCELLED, admin.email, amount === escrow ? "admin_cancel_full" : "admin_cancel_partial"),
    });
    await audit(t, admin.email, "order.admin_cancel", order.id, {
      reason: why,
      refund: amount,
      released: escrow - amount,
      from: order.status,
      ...(rid ? { requestId: rid } : {}),
    });
    return { order: updated, refund: amount, replay: false };
  });
}

// ---------------------------------------------------------------------
// ปล่อยเงินให้ร้าน / บังคับจบออเดอร์ (เช่น ผู้ซื้อได้ของแล้วแต่ไม่กดยืนยัน ระบบนับเวลาค้าง)
// มีคำขอคืนค้าง → ต้องตัดสินคำขอนั้นก่อน (ไม่งั้นเงินที่ผู้ซื้อขอคืนจะถูกปล่อยไปให้ร้าน)
// ---------------------------------------------------------------------
export async function adminReleaseOrder(admin, orderId, { reason, requestId } = {}) {
  const why = reasonOf(reason);
  const rid = requestIdOf(requestId);
  return db.tx(async (t) => {
    const order = (await R.getOrder(t, String(orderId), { lock: true })) || fail("order_not_found", 404);
    await assertNoConflict(t, admin, { shopId: order.shopId, buyerEmail: order.buyerEmail });
    if (await seen(t, order.id, rid)) return { order, replay: true };
    if (!isOpen(order)) fail("order_closed", 409, { status: order.status });
    if (await RET.activeReturnFor(order.id, t)) fail("return_in_progress", 409);

    await closeDispute(t, order.id, admin, "release", why);
    const escrow = await releaseEscrow(t, order);
    const updated = await R.updateOrder(t, order.id, {
      status: OS.COMPLETED,
      escrow,
      autoCancelAt: null,
      autoCompleteAt: null,
      history: historyStep(order, OS.COMPLETED, admin.email, "admin_release"),
    });
    await audit(t, admin.email, "order.admin_release", order.id, {
      reason: why,
      released: order.sellerNet,
      fee: order.fee,
      from: order.status,
      ...(rid ? { requestId: rid } : {}),
    });
    return { order: updated, replay: false };
  });
}

// ---------------------------------------------------------------------
// บันทึกภายใน (เห็นเฉพาะแอดมิน) — เก็บเป็นแถว audit "order.note" จึงแก้/ลบย้อนหลังไม่ได้
// ---------------------------------------------------------------------
export async function adminAddNote(admin, orderId, { text, requestId } = {}) {
  const body = M.cleanText(text ?? "", { multiline: true }).slice(0, 2000);
  if (body.length < 3) fail("reason_required");
  const rid = requestIdOf(requestId);
  return db.tx(async (t) => {
    const order = (await R.getOrder(t, String(orderId), { lock: true })) || fail("order_not_found", 404);
    await assertNoConflict(t, admin, { shopId: order.shopId, buyerEmail: order.buyerEmail });
    if (await seen(t, order.id, rid)) return { replay: true };
    await audit(t, admin.email, "order.note", order.id, { text: body, ...(rid ? { requestId: rid } : {}) });
    return { replay: false };
  });
}
