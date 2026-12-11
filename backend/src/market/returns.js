// =====================================================================
// market/returns.js — ขอคืนสินค้า / คืนเงินบางส่วน (Lab 16)
// ---------------------------------------------------------------------
// แยกจากข้อพิพาท: ผู้ซื้อกับผู้ขายตกลงกันเองก่อน — ถ้าผู้ขายปฏิเสธ ผู้ซื้อค่อยเปิดข้อพิพาท
//
// ประเภท:
//   refund_only    ขอคืนเงินโดยไม่ต้องส่งของกลับ (ของเสียหาย/ราคาถูก/บริการ)
//   return_refund  ส่งของกลับก่อน ร้านยืนยันว่าได้รับ แล้วค่อยคืนเงิน + คืนสต็อก
//
// สถานะ:  requested → approved → shipped_back → refunded
//                   ↘ rejected (ผู้ซื้อเปิดข้อพิพาทต่อได้)     ↘ cancelled (ผู้ซื้อยกเลิก/ไม่ส่งของกลับ)
//          refund_only: requested → (approve) → refunded ทันที
//
// เวลา (เหมือนแพลตฟอร์มใหญ่ — คุ้มครองผู้ซื้อ):
//   ร้านไม่ตอบใน 3 วัน → อนุมัติอัตโนมัติ
//   ผู้ซื้อไม่ส่งของกลับใน 7 วันหลังอนุมัติ → คำขอถูกยกเลิก
//   ร้านไม่ยืนยันรับของคืนใน 7 วันหลังผู้ซื้อส่ง → คืนเงินอัตโนมัติ
//
// เงิน (ตอนคืนเงิน — ทำใน tx เดียว):
//   คืนผู้ซื้อ X = ค่าสินค้าที่คืน + ค่าส่ง (เฉพาะกรณีคืนครบทุกชิ้น)
//   ที่เหลือใน escrow → ร้าน โดยคิดค่าคอมใหม่จาก "ค่าสินค้าที่ไม่ได้คืน" เท่านั้น
//   ถ้าคืนครบ → ออเดอร์ยกเลิก / คืนบางส่วน → ออเดอร์สำเร็จด้วยยอดที่เหลือ
// =====================================================================

import * as db from "../pg/db.js";
import * as R from "../pg/repo.js";
import * as M from "./models.js";
import * as SHIP from "./shipping.js";
import { calcMarketFee } from "../billing.js";
import { MarketError, audit, restockOrder, PLATFORM_ACCOUNT, assertNoConflict } from "./service.js";

const fail = (code, status = 400, extra) => {
  throw new MarketError(code, status, extra);
};
const unwrap = (r) => (r.error ? fail(r.error) : r.value);
const DAY = 24 * 60 * 60 * 1000;
export const RETURN_RESPONSE_MS = 3 * DAY; // ร้านต้องตอบภายใน
export const RETURN_SHIP_MS = 7 * DAY; // ผู้ซื้อต้องส่งของกลับภายใน / ร้านต้องยืนยันรับภายใน
export const RESUME_COMPLETE_MS = 3 * DAY; // คำขอจบแบบไม่คืนเงิน → ออเดอร์ปิดเองหลังจากนี้ (ให้เวลาเปิดข้อพิพาท)

export const RETURN_TYPES = ["refund_only", "return_refund"];
export const RETURN_REASONS = ["damaged", "wrong_item", "not_as_described", "missing_parts", "other"];
export const ACTIVE = ["requested", "approved", "shipped_back"];
const iso = (ms) => new Date(ms).toISOString();

const ledger = (t, entry) => R.addLedger(t, { id: M.newId("txn"), status: "done", ts: Date.now(), ...entry });
const SPEC_JSON = ["items", "history"];
const fromRow = (r) => {
  if (!r) return null;
  const x = R.fromRow("returns", r);
  return x;
};
async function insertReturn(t, obj) {
  const cols = Object.keys(obj).map((k) => k.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase()));
  const vals = Object.entries(obj).map(([k, v]) => (SPEC_JSON.includes(k) ? JSON.stringify(v) : v));
  return fromRow(await t.one(`insert into returns (${cols.join(",")}) values (${vals.map((_, i) => `$${i + 1}`).join(",")}) returning *`, vals));
}
async function updateReturn(t, id, patch) {
  const entries = Object.entries(patch);
  const sets = entries.map(([k], i) => `${k.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase())} = $${i + 1}`);
  const vals = entries.map(([k, v]) => (SPEC_JSON.includes(k) ? JSON.stringify(v) : v));
  vals.push(id);
  return fromRow(await t.one(`update returns set ${sets.join(",")}, updated_at = now() where id = $${vals.length} returning *`, vals));
}
const step = (ret, status, by, note) => [...ret.history, { status, at: M.nowISO(), by, ...(note ? { note } : {}) }];

export async function activeReturnFor(orderId, c = db) {
  return fromRow(await c.one(`select * from returns where order_id = $1 and status = any($2)`, [orderId, ACTIVE]));
}

export async function returnsForOrders(orderIds, c = db) {
  if (!orderIds.length) return new Map();
  const rows = (await c.q(`select * from returns where order_id = any($1) order by created_at desc`, [orderIds])).map(fromRow);
  const latest = new Map();
  for (const r of rows) if (!latest.has(r.orderId)) latest.set(r.orderId, r);
  return latest;
}

// ปุ่มที่ผู้ดูทำได้กับคำขอคืนนี้
export function returnActions(ret, roles) {
  if (!ret) return [];
  const out = [];
  if (roles.has("seller")) {
    if (ret.status === "requested") out.push("approve", "reject");
    if (ret.status === "shipped_back") out.push("received");
  }
  if (roles.has("buyer")) {
    if (["requested", "approved"].includes(ret.status)) out.push("cancel");
    if (ret.status === "approved" && ret.type === "return_refund") out.push("ship");
  }
  return out;
}

// ผู้ซื้อขอคืนได้ไหม: ออเดอร์ส่งมอบแล้ว และยังไม่เคยมีคำขอ (ยกเว้นที่ยกเลิกเอง)
// ยกเลิกเองได้ไม่เกิน MAX_CANCELLED ครั้ง — กันวน "ขอ → ยกเลิก → ขอใหม่" เพื่อดองเงินผู้ขายไว้ใน escrow ไม่รู้จบ
export const MAX_CANCELLED_RETURNS = 1;
export async function canRequestReturn(order, c = db) {
  if (order.status !== M.ORDER_STATUS.DELIVERED) return false;
  const r = await c.one(
    `select count(*) filter (where status <> 'cancelled')::int as active, count(*) filter (where status = 'cancelled')::int as cancelled
       from returns where order_id = $1`,
    [order.id]
  );
  return r.active === 0 && r.cancelled <= MAX_CANCELLED_RETURNS;
}

// ---------------------------------------------------------------------
// ผู้ซื้อยื่นคำขอ
// ---------------------------------------------------------------------
export async function requestReturn(user, orderId, input = {}) {
  const type = input.type;
  if (!RETURN_TYPES.includes(type)) fail("bad_return_type");
  if (!RETURN_REASONS.includes(input.reason)) fail("bad_reason");
  const detail = M.cleanText(input.detail ?? "", { multiline: true });
  if (detail.length < 10 || detail.length > 2000) fail("detail_length");
  if (!Array.isArray(input.items) || !input.items.length || input.items.length > 50) fail("bad_return_items");

  return db.tx(async (t) => {
    const order = await R.getOrder(t, orderId, { lock: true });
    if (!order || order.buyerEmail !== user.email) fail("order_not_found", 404);
    if (order.status !== M.ORDER_STATUS.DELIVERED) fail("return_not_allowed", 409, { status: order.status });
    if (!(await canRequestReturn(order, t))) fail("return_exists", 409);

    const items = new Map((await R.all(t, "order_items", "order_id = $1", [order.id])).map((i) => [i.id, i]));
    const seen = new Set();
    const lines = [];
    for (const raw of input.items) {
      const it = items.get(raw?.orderItemId);
      if (!it || seen.has(it.id) || !Number.isInteger(raw.qty) || raw.qty < 1 || raw.qty > it.qty) fail("bad_return_items");
      seen.add(it.id);
      lines.push({ orderItemId: it.id, qty: raw.qty, title: it.title, variantName: it.variantName ?? null, unitPrice: it.unitPrice });
    }
    // บริการ/ออเดอร์ที่ไม่มีของส่ง ส่งของคืนไม่ได้ → คืนเงินอย่างเดียว
    if (type === "return_refund" && (!order.needsShipping || lines.some((l) => items.get(l.orderItemId).type === "service"))) {
      fail("return_refund_needs_goods");
    }
    const amount = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
    const full = [...items.values()].every((it) => lines.find((l) => l.orderItemId === it.id)?.qty === it.qty);

    const ret = await insertReturn(t, {
      id: M.newId("ret"),
      orderId: order.id,
      buyerEmail: user.email,
      shopId: order.shopId,
      type,
      status: "requested",
      reason: input.reason,
      detail,
      items: lines,
      amount,
      shippingRefund: full ? order.shippingFee || 0 : 0,
      history: [{ status: "requested", at: M.nowISO(), by: user.email }],
      dueAt: iso(Date.now() + RETURN_RESPONSE_MS),
    });
    // ระหว่างมีคำขอ ออเดอร์ต้องไม่ปิดเอง (เงินยังพักอยู่ใน escrow)
    await R.updateOrder(t, order.id, { autoCompleteAt: null });
    await audit(t, user.email, "return.request", ret.id, { orderId: order.id, amount, type });
    return ret;
  });
}

// ---------------------------------------------------------------------
// คืนเงิน (ใช้ตอนอนุมัติ refund_only / ยืนยันรับของคืน / อัตโนมัติ)
// ---------------------------------------------------------------------
async function settle(t, ret, actor) {
  const order = await R.getOrder(t, ret.orderId, { lock: true });
  if (order.status !== M.ORDER_STATUS.DELIVERED || order.escrow.status !== M.ESCROW_STATUS.HELD) fail("order_not_refundable", 409);
  const refund = ret.amount + ret.shippingRefund;
  if (refund > order.escrow.amount) fail("refund_exceeds_escrow", 409);

  await R.addToWallet(t, order.buyerEmail, refund);
  await ledger(t, { email: order.buyerEmail, type: M.LEDGER_TYPE.REFUND, tokens: refund, orderId: order.id, returnId: ret.id });

  const remainingGoods = order.subtotal - ret.amount;
  const remainingShip = (order.shippingFee || 0) - ret.shippingRefund;
  const rest = order.escrow.amount - refund;
  const now = Date.now();
  let patch;
  if (rest > 0) {
    const fee = calcMarketFee(remainingGoods, order.commissionRate);
    const net = remainingGoods - fee + remainingShip;
    await R.addToShop(t, order.shopId, net);
    await ledger(t, { shopId: order.shopId, type: M.LEDGER_TYPE.RELEASE, tokens: net, orderId: order.id });
    if (fee > 0) await ledger(t, { account: PLATFORM_ACCOUNT, type: M.LEDGER_TYPE.FEE, tokens: fee, orderId: order.id });
    // ยอดขายนับเฉพาะชิ้นที่ไม่ได้คืน
    const returned = new Map(ret.items.map((l) => [l.orderItemId, l.qty]));
    for (const it of await R.all(t, "order_items", "order_id = $1", [order.id])) {
      const kept = it.qty - (returned.get(it.id) || 0);
      if (kept > 0) await t.q(`update products set sold_count = sold_count + $2 where id = $1`, [it.productId, kept]);
    }
    patch = { status: M.ORDER_STATUS.COMPLETED, fee, sellerNet: net, escrow: { status: M.ESCROW_STATUS.RELEASED, amount: order.escrow.amount } };
  } else {
    patch = { status: M.ORDER_STATUS.CANCELLED, fee: 0, sellerNet: 0, escrow: { status: M.ESCROW_STATUS.REFUNDED, amount: order.escrow.amount } };
  }
  if (ret.type === "return_refund") await restockOrder(t, order.id, new Map(ret.items.map((l) => [l.orderItemId, l.qty])));

  await R.updateOrder(t, order.id, {
    ...patch,
    refundedAmount: refund,
    autoCompleteAt: null,
    history: [...order.history, { status: patch.status, at: iso(now), by: actor, note: rest > 0 ? "partial_refund" : "full_refund" }],
  });
  const out = await updateReturn(t, ret.id, { status: "refunded", resolvedAt: iso(now), dueAt: null, history: step(ret, "refunded", actor) });
  await audit(t, actor, "return.refunded", ret.id, { orderId: order.id, refund, released: rest });
  return out;
}

// ปิดคำขอโดยไม่คืนเงิน → ออเดอร์กลับมานับเวลาปิดเอง (ผู้ซื้อเปิดข้อพิพาทได้ในช่วงนี้)
async function resumeOrder(t, orderId) {
  await R.updateOrder(t, orderId, { autoCompleteAt: iso(Date.now() + RESUME_COMPLETE_MS) });
}

// ---------------------------------------------------------------------
// การกระทำกับคำขอ
// ---------------------------------------------------------------------
export async function actOnReturn(user, returnId, action, body = {}) {
  return db.tx(async (t) => {
    const ret = fromRow(await t.one(`select * from returns where id = $1 for update`, [returnId]));
    if (!ret) fail("return_not_found", 404);
    const shop = await R.get(t, "shops", ret.shopId);
    const roles = new Set();
    if (ret.buyerEmail === user.email) roles.add("buyer");
    if (shop?.ownerEmail === user.email) roles.add("seller");
    if (!roles.size) fail("return_not_found", 404);
    if (!returnActions(ret, roles).includes(action)) fail("bad_return_action", 409, { status: ret.status });

    const note = M.cleanText(body.note ?? "", { multiline: true }).slice(0, 500);
    switch (action) {
      case "approve":
        if (ret.type === "refund_only") return settle(t, { ...ret, history: step(ret, "approved", user.email, note) }, user.email);
        await audit(t, user.email, "return.approve", ret.id);
        return updateReturn(t, ret.id, {
          status: "approved",
          sellerNote: note,
          dueAt: iso(Date.now() + RETURN_SHIP_MS),
          history: step(ret, "approved", user.email, note),
        });
      case "reject":
        if (note.length < 5) fail("reason_required");
        await resumeOrder(t, ret.orderId);
        await audit(t, user.email, "return.reject", ret.id, { note });
        return updateReturn(t, ret.id, { status: "rejected", sellerNote: note, dueAt: null, resolvedAt: M.nowISO(), history: step(ret, "rejected", user.email, note) });
      case "ship": {
        const tr = unwrap(SHIP.validateTracking(body));
        return updateReturn(t, ret.id, {
          status: "shipped_back",
          returnCarrier: tr.carrier,
          returnTrackingNo: tr.trackingNo,
          dueAt: iso(Date.now() + RETURN_SHIP_MS),
          history: step(ret, "shipped_back", user.email),
        });
      }
      case "received":
        return settle(t, { ...ret, history: step(ret, "received", user.email, note) }, user.email);
      case "cancel":
        await resumeOrder(t, ret.orderId);
        return updateReturn(t, ret.id, { status: "cancelled", dueAt: null, resolvedAt: M.nowISO(), history: step(ret, "cancelled", user.email) });
    }
  });
}

// ---------------------------------------------------------------------
// งานตามเวลา (เรียกพร้อม sweepOrders ทุกนาที)
// ---------------------------------------------------------------------
export async function sweepReturns(now = Date.now()) {
  const due = await db.q(`select id, status from returns where status = any($1) and due_at <= $2`, [ACTIVE, iso(now)]);
  let done = 0;
  for (const { id } of due) {
    try {
      await db.tx(async (t) => {
        const ret = fromRow(await t.one(`select * from returns where id = $1 for update`, [id]));
        if (ret.status === "requested") {
          // ร้านไม่ตอบ → อนุมัติให้ผู้ซื้ออัตโนมัติ
          if (ret.type === "refund_only") await settle(t, { ...ret, history: step(ret, "approved", "system", "auto_approved") }, "system");
          else await updateReturn(t, id, { status: "approved", dueAt: iso(now + RETURN_SHIP_MS), history: step(ret, "approved", "system", "auto_approved") });
        } else if (ret.status === "approved") {
          // ผู้ซื้อไม่ส่งของกลับ → ยกเลิกคำขอ
          await resumeOrder(t, ret.orderId);
          await updateReturn(t, id, { status: "cancelled", dueAt: null, resolvedAt: iso(now), history: step(ret, "cancelled", "system", "not_shipped_back") });
        } else if (ret.status === "shipped_back") {
          // ร้านไม่ยืนยันรับของคืน → คืนเงินอัตโนมัติ
          await settle(t, { ...ret, history: step(ret, "received", "system", "auto_received") }, "system");
        }
      });
      done++;
    } catch (err) {
      console.error("sweepReturns", id, err.message);
    }
  }
  return done;
}

// ---------------------------------------------------------------------
// แอดมินตัดสินคำขอคืนเอง (ร้านไม่ตอบ / ตกลงกันไม่ได้ / ของหายระหว่างส่งกลับ)
//   approve → คืนเงินทันทีตามยอดที่ขอ (ใช้ settle เดียวกับร้านกดยืนยัน — ledger/escrow ถูกต้องเหมือนกัน)
//   reject  → ปิดคำขอ ออเดอร์กลับมานับเวลาปิดเอง (ผู้ซื้อยังเปิดข้อพิพาทได้)
// ต้องมีเหตุผล · ห้ามตัดสินเรื่องของตัวเอง (assertNoConflict) · requestId ซ้ำ = คืนผลเดิม ไม่ทำซ้ำ
// ---------------------------------------------------------------------
export async function adminDecideReturn(admin, returnId, action, { reason, requestId } = {}) {
  if (!["approve", "reject"].includes(action)) fail("bad_action", 404);
  const why = M.cleanText(reason ?? "", { multiline: true }).slice(0, 500);
  if (why.length < 3) fail("reason_required");
  const rid = typeof requestId === "string" && requestId.length >= 8 && requestId.length <= 100 ? requestId : null;
  return db.tx(async (t) => {
    const ret = fromRow(await t.one(`select * from returns where id = $1 for update`, [returnId]));
    if (!ret) fail("return_not_found", 404);
    await assertNoConflict(t, admin, { shopId: ret.shopId, buyerEmail: ret.buyerEmail });
    // กดซ้ำ/เน็ตหลุดแล้วส่งใหม่ด้วย requestId เดิม → คืนสถานะปัจจุบัน ไม่คืนเงินซ้ำ
    if (rid && (await t.one(`select 1 from audit where target = $1 and detail->>'requestId' = $2`, [ret.id, rid]))) return { return: ret, replay: true };
    if (!ACTIVE.includes(ret.status)) fail("return_closed", 409, { status: ret.status });
    let out;
    if (action === "approve") {
      out = await settle(t, { ...ret, history: step(ret, "approved", admin.email, "admin_approved") }, admin.email);
    } else {
      await resumeOrder(t, ret.orderId);
      out = await updateReturn(t, ret.id, { status: "rejected", dueAt: null, resolvedAt: M.nowISO(), history: step(ret, "rejected", admin.email, "admin_rejected") });
    }
    await audit(t, admin.email, `return.admin_${action}`, ret.id, { orderId: ret.orderId, reason: why, amount: ret.amount + ret.shippingRefund, ...(rid ? { requestId: rid } : {}) });
    return { return: out, replay: false };
  });
}

// แอดมินยกเลิกออเดอร์ที่มีคำขอคืนค้างอยู่ → ปิดคำขอนั้นก่อน (เงินคืนผ่านการยกเลิกแทน) — เรียกภายใน tx ที่ lock ออเดอร์แล้ว
export async function closeActiveReturnByAdmin(t, orderId, actor, note) {
  const ret = fromRow(await t.one(`select * from returns where order_id = $1 and status = any($2) for update`, [orderId, ACTIVE]));
  if (!ret) return null;
  return updateReturn(t, ret.id, { status: "cancelled", dueAt: null, resolvedAt: M.nowISO(), history: step(ret, "cancelled", actor, note) });
}

// ทุกคำขอคืนของออเดอร์ (มุมมองแอดมิน — ไม่ใช่แค่อันล่าสุด)
export async function returnsOfOrder(orderId, c = db) {
  return (await c.q(`select * from returns where order_id = $1 order by created_at desc`, [orderId])).map(fromRow);
}

export async function listShopReturns(shop, { status } = {}) {
  return R.all(db, "returns", status ? "shop_id = $1 and status = $2" : "shop_id = $1", status ? [shop.id, status] : [shop.id], "order by created_at desc");
}
