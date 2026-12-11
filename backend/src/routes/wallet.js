// =====================================================================
// routes/wallet.js — กระเป๋าโทเคน: ดูยอด / หักค่าดูดวง / แอดมินปรับยอด
// ---------------------------------------------------------------------
// ทุกการเปลี่ยนยอดอยู่ใน tx() พร้อมแถว ledger · CHECK ในตาราง wallets กันติดลบ
// การเติมเงินจริง (payment gateway) อยู่ที่ routes/payments.js (Lab 12)
// =====================================================================

import { randomBytes } from "node:crypto";
import { Router } from "express";
import * as db from "../pg/db.js";
import * as R from "../pg/repo.js";
import { COSTS, CURRENCY, publicPackages } from "../billing.js";
import { getSettings } from "../settings.js";
import { auth, requireAdmin, findUser } from "./auth.js";
import { otherActiveAdmins } from "../market/service.js";

const newId = (prefix) => prefix + "_" + randomBytes(8).toString("hex");
export const MAX_GRANT = 1_000_000; // โทเคนต่อครั้ง (ไม่ให้ล้นคอลัมน์ integer / พิมพ์เลขศูนย์เกิน)
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

// เครดิตคำสั่งเติมเงิน (ledger type topup, status pending) เข้ากระเป๋า — ใช้ได้ครั้งเดียว
// เรียกจาก webhook ของ payment gateway หรือแอดมินยืนยันเอง
export async function creditTopup(t, ledgerId) {
  // เปลี่ยนสถานะแบบมีเงื่อนไขก่อน (ได้แถวคืน = เราเป็นคนเดียวที่เครดิต) แล้วค่อยเพิ่มยอดใน tx เดียวกัน
  const row = await t.one(
    `update ledger set status = 'paid', data = data || $2 where id = $1 and type = 'topup' and status = 'pending' returning *`,
    [String(ledgerId), JSON.stringify({ paidAt: Date.now() })]
  );
  if (!row) return null;
  await R.addToWallet(t, row.email, row.tokens);
  return R.ledgerFromRow(row);
}

// ---------------------------------------------------------------------
// หักโทเคนฝั่ง server (ใช้กับ AI ที่มีต้นทุนจริง) — หน้าเว็บข้ามขั้นตอนนี้ไม่ได้
// คืน { charged:false } เมื่อระบบคิดเงินปิด/ราคา 0 · { short:true, balance } เมื่อยอดไม่พอ
// · { charged:true, ledgerId, balance } เมื่อหักแล้ว (ใช้ ledgerId คืนเงินได้ถ้างานล้มเหลว)
// ---------------------------------------------------------------------
export async function chargeAction(email, action) {
  const cost = COSTS[action];
  if (cost === undefined) throw new Error("unknown action " + action);
  if (!(await getSettings()).billingEnabled || cost === 0) return { charged: false, cost };
  return db.tx(async (t) => {
    const w = await R.lockWallet(t, email);
    if (w.balance < cost) return { short: true, cost, balance: w.balance };
    const after = await R.addToWallet(t, email, -cost);
    const ledgerId = newId("txn");
    await R.addLedger(t, { id: ledgerId, email, type: "spend", status: "done", action, tokens: -cost, ts: Date.now() });
    return { charged: true, cost, ledgerId, balance: after.balance };
  });
}

// คืนโทเคนของการหักครั้งนั้น (เช่น AI ล่มก่อนส่งคำตอบ) — คืนได้ครั้งเดียวต่อ ledgerId
// แถวเดิมคงไว้ แล้วเพิ่มแถว spend_refund (+) คู่กัน → ยอดใน ledger รวมแล้วยังตรงกับกระเป๋าเสมอ
export async function refundCharge(email, ledgerId, reason = "ai_failed") {
  return db.tx(async (t) => {
    const row = await t.one(`select * from ledger where id = $1 and email = $2 and type = 'spend' and status = 'done' for update`, [ledgerId, email]);
    if (!row) return false;
    await R.addToWallet(t, email, -row.tokens);
    await t.q(`update ledger set status = 'refunded' where id = $1`, [ledgerId]);
    await R.addLedger(t, { id: newId("rfd"), email, type: "spend_refund", status: "done", tokens: -row.tokens, action: row.data?.action, refundOf: ledgerId, note: reason, ts: Date.now() });
    return true;
  });
}

export function createWalletRouter() {
  const r = Router();

  // ยอดคงเหลือ + แพ็กเกจ + ราคาต่อครั้ง + ประวัติล่าสุด
  r.get("/wallet", auth, wrap(async (req, res) => {
    const wallet = await R.ensureWallet(db, req.user.email);
    res.json({
      enabled: (await getSettings()).billingEnabled,
      currency: CURRENCY,
      balance: wallet.balance,
      packages: publicPackages(),
      costs: COSTS,
      ledger: await R.ledgerWhere(db, "email = $1", [req.user.email], "order by ts desc, id desc limit 30"),
    });
  }));

  // หักโทเคนตามการใช้งาน — ปิดระบบอยู่จะไม่หัก แต่ยังตอบราคาให้หน้าเว็บแสดงได้
  r.post("/wallet/spend", auth, wrap(async (req, res) => {
    const action = String(req.body?.action || "");
    const cost = COSTS[action];
    if (cost === undefined) return res.status(400).json({ error: "bad_action" });

    // AI/แชทคิดเงินฝั่ง server ตอนเรียก AI เอง — ห้ามหักซ้ำผ่านทางนี้
    if (action === "ai" || action === "chat") return res.status(400).json({ error: "charged_by_server" });
    if (!(await getSettings()).billingEnabled || cost === 0) {
      const w = await R.ensureWallet(db, req.user.email);
      return res.json({ ok: true, charged: false, cost, balance: w.balance });
    }
    const out = await db.tx(async (t) => {
      const w = await R.lockWallet(t, req.user.email);
      if (w.balance < cost) return { short: true, balance: w.balance };
      const after = await R.addToWallet(t, req.user.email, -cost);
      await R.addLedger(t, { id: newId("txn"), email: req.user.email, type: "spend", status: "done", action, tokens: -cost, ts: Date.now() });
      return { balance: after.balance };
    });
    if (out.short) return res.status(402).json({ error: "insufficient_tokens", cost, balance: out.balance });
    res.json({ ok: true, charged: true, cost, balance: out.balance });
  }));

  // แอดมินเติม/หักโทเคน (ทดสอบระบบ / ชดเชย / โอนเงินนอกระบบ)
  // กติกา: ต้องมีเหตุผล (ลง ledger + audit) · จำนวนมีเพดาน · ห้ามปรับยอดของตัวเองถ้ามีแอดมินคนอื่นทำแทนได้
  r.post("/admin/wallet/grant", auth, requireAdmin, wrap(async (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const tokens = typeof req.body?.tokens === "number" || typeof req.body?.tokens === "string" ? Number(req.body.tokens) : NaN;
    const target = await findUser(email);
    if (!target) return res.status(404).json({ error: "no_user" });
    if (!Number.isInteger(tokens) || tokens === 0 || Math.abs(tokens) > MAX_GRANT) return res.status(400).json({ error: "bad_tokens", max: MAX_GRANT });
    const reason = typeof req.body?.note === "string" ? req.body.note.trim() : "";
    if (reason.length < 3) return res.status(400).json({ error: "reason_required" });
    // ปรับยอดตัวเองได้เฉพาะเมื่อเป็นแอดมินคนเดียวในระบบ (ไม่มีใครทำแทนได้)
    if (target.email === req.user.email && (await otherActiveAdmins(db, req.user.email)) > 0) return res.status(403).json({ error: "conflict_of_interest" });

    const balance = await db.tx(async (t) => {
      const w = await R.lockWallet(t, email);
      // ยอดไม่ติดลบ: หักเกินยอดที่มี จะหักได้แค่ถึง 0 — ledger บันทึก "ยอดที่เปลี่ยนจริง"
      const delta = Math.max(-w.balance, tokens);
      const after = await R.addToWallet(t, email, delta);
      const note = reason.slice(0, 200);
      await R.addLedger(t, { id: newId("grn"), email, type: "grant", status: "done", tokens: delta, requested: tokens, by: req.user.email, note, ts: Date.now() });
      await R.audit(t, req.user.email, "wallet.grant", email, { tokens: delta, requested: tokens, note }, newId("aud"));
      return after.balance;
    });
    res.json({ ok: true, balance });
  }));

  // แอดมินยืนยันว่าคำสั่งเติมเงินนั้นจ่ายเงินมาแล้ว (โอนนอกระบบ) → เครดิตเข้ากระเป๋า
  r.post("/admin/wallet/settle", auth, requireAdmin, wrap(async (req, res) => {
    const out = await db.tx(async (t) => {
      const order = await creditTopup(t, req.body?.orderId || "");
      if (order) await R.audit(t, req.user.email, "wallet.settle", order.id, { tokens: order.tokens }, newId("aud"));
      return order;
    });
    if (!out) return res.status(400).json({ error: "no_pending_order" });
    res.json({ ok: true, order: out, balance: (await R.ensureWallet(db, out.email)).balance });
  }));

  return r;
}
