// =====================================================================
// routes/privacy.js — สิทธิ์เจ้าของข้อมูลตาม PDPA (Lab 13) · mount ที่ /api/me
// ---------------------------------------------------------------------
//  GET  /api/legal              เวอร์ชันข้อกำหนด/นโยบายความเป็นส่วนตัวปัจจุบัน (สาธารณะ)
//  GET  /api/me/export          ดาวน์โหลดข้อมูลส่วนบุคคลทั้งหมดของฉัน (JSON)
//  PUT  /api/me/preferences     { lang, marketingOptIn } — บันทึกการเปลี่ยนความยินยอมทุกครั้ง
//  POST /api/me/delete          { password, confirm: "DELETE", forfeitBalance? } — ลบบัญชี
//
// การลบบัญชี = "ทำให้ระบุตัวตนไม่ได้" (pseudonymize) ไม่ใช่ลบทิ้งทั้งหมด:
//   • ลบ: ชื่อ รหัสผ่าน ที่อยู่ ตะกร้า token การเข้าสู่ระบบ ที่อยู่จัดส่งในออเดอร์เก่า ประวัติการดูดวง/บันทึก บทสนทนา/ความจำของแชท AI
//   • เก็บไว้ภายใต้ id สุ่ม: ประวัติการเงิน/ออเดอร์ (กฎหมายบัญชีและภาษีกำหนดให้เก็บ)
//   ⚠ ระยะเวลาเก็บและถ้อยคำนโยบาย ควรให้ผู้เชี่ยวชาญกฎหมายตรวจก่อนเปิดใช้จริง
// =====================================================================

import { randomBytes } from "node:crypto";
import { Router } from "express";
import * as db from "../pg/db.js";
import * as R from "../pg/repo.js";
import { auth } from "./auth.js";
import { verifyPassword, publicUser } from "../auth.js";
import { LANGS } from "../validate.js";
import { exportEntries } from "../history.js";

// a***@gmail.com — แสดงข้อมูลของคนอื่นแบบไม่เต็ม
const maskEmail = (m) => { const [n, d] = String(m || "").split("@"); return d ? `${n.slice(0, 1)}***@${d}` : "***"; };
import { exportChat, deleteChatData } from "../chatMemory.js";

export const TERMS_VERSION = "2026-12-12";
export const PRIVACY_VERSION = "2026-12-12";

export async function recordConsent(c, email, kind, granted, ip, version = kind === "terms" ? TERMS_VERSION : PRIVACY_VERSION) {
  await c.q(`insert into consents (email, kind, version, granted, ip) values ($1,$2,$3,$4,$5)`, [email, kind, version, granted, ip || null]);
}

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const OPEN_ORDER = `status not in ('completed','cancelled')`;

export function createPrivacyRouter() {
  const r = Router();

  r.get("/legal", (req, res) => res.json({ termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION }));

  // ข้อมูลทั้งหมดที่ระบบเก็บเกี่ยวกับผู้ใช้คนนี้ (สิทธิ์ขอรับสำเนาข้อมูล)
  r.get("/me/export", auth, wrap(async (req, res) => {
    const e = req.user.email;
    const q = (sql) => db.q(sql, [e]);
    const shop = await db.one(`select * from shops where owner_email = $1`, [e]);
    const data = {
      exportedAt: new Date().toISOString(),
      account: { ...publicUser(req.user), verified: req.user.verified, lang: req.user.lang, marketingOptIn: req.user.marketingOptIn },
      consents: await q(`select kind, version, granted, at from consents where email = $1 order by at`),
      wallet: await db.one(`select balance, updated_at from wallets where email = $1`, [e]),
      addresses: await q(`select label, name, phone, address, province, postcode, is_default from addresses where email = $1`),
      cart: await q(`select product_id, variant_id, qty from cart_items where email = $1`),
      orders: await q(`select id, shop_id, status, subtotal, shipping_fee, shipping, note, created_at from orders where buyer_email = $1 order by created_at`),
      payments: await q(`select id, method, package_id, amount_satang, tokens, status, created_at, paid_at from payments where email = $1 order by created_at`),
      ledger: await q(`select id, ts, type, status, tokens, order_id, data from ledger where email = $1 order by ts`),
      reviews: await q(`select order_id, product_id, rating, comment, photos, status, seller_reply, created_at, edited_at from reviews where buyer_email = $1 order by created_at`),
      reviewReports: await q(`select review_id, reason, detail, status, created_at from review_reports where reporter_email = $1 order by created_at`),
      linkedAccounts: await q(`select provider, provider_email, display_name, created_at, last_used_at from oauth_identities where email = $1 order by created_at`),
      notifications: await q(`select lang, tz, daily, daily_time, holy, holy_eve, orders, created_at from push_subscriptions where email = $1`),
      membership: await db.one(`select plan_id, started_at, expires_at, grants_left, next_grant_at from memberships where email = $1`, [e]),
      membershipEvents: await q(`select kind, plan_id, days, tokens, amount_satang, reason, expires_before, expires_after, at from membership_events where email = $1 order by at`),
      // การชวนเพื่อน: ฝั่งเราเป็นผู้ชวน → อีเมลเพื่อนแสดงแบบปิดบางส่วน (ข้อมูลของคนอื่น)
      referralsMade: (await q(`select referee_email, status, referrer_tokens, created_at, rewarded_at from referrals where referrer_email = $1 order by created_at`)).map(({ referee_email, ...r }) => ({ friend: maskEmail(referee_email), ...r })),
      referredBy: await db.one(`select status, referee_tokens, created_at, rewarded_at from referrals where referee_email = $1`, [e]),
      returns: await q(`select order_id, type, status, reason, detail, amount, created_at from returns where buyer_email = $1`),
      disputes: await q(`select order_id, reason, detail, status, created_at from disputes where opened_by = $1`),
      reports: await q(`select product_id, reason, detail, status, created_at from reports where reporter_email = $1`),
      activity: await q(`select type, model, feature, ts from events where email = $1 order by ts`),
      history: await exportEntries(db, e), // ประวัติการดูดวง + บันทึกส่วนตัว
      shop: shop ? R.fromRow("shops", shop) : null,
      chat: await exportChat(e), // บทสนทนากับ Selene + สิ่งที่ Selene จำไว้ (ถอดรหัสแล้ว)
    };
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Disposition", `attachment; filename="selene-my-data-${stamp}.json"`);
    res.json(data);
  }));

  r.put("/me/preferences", auth, wrap(async (req, res) => {
    const patch = {};
    if (LANGS.includes(req.body?.lang)) patch.lang = req.body.lang;
    if (typeof req.body?.marketingOptIn === "boolean") patch.marketingOptIn = req.body.marketingOptIn;
    if (!Object.keys(patch).length) return res.status(400).json({ error: "nothing_to_update" });
    const user = await db.tx(async (t) => {
      if ("marketingOptIn" in patch && patch.marketingOptIn !== req.user.marketingOptIn) {
        await recordConsent(t, req.user.email, "marketing", patch.marketingOptIn, req.ip);
      }
      return R.update(t, "users", req.user.email, patch);
    });
    res.json({ user: { ...publicUser(user), lang: user.lang, marketingOptIn: user.marketingOptIn } });
  }));

  r.post("/me/delete", auth, wrap(async (req, res) => {
    const u = req.user;
    if (req.body?.confirm !== "DELETE") return res.status(400).json({ error: "confirm_required" });
    if (!u.passHash || !(await verifyPassword(String(req.body?.password || ""), u.passHash))) return res.status(401).json({ error: "invalid_credentials" });

    // สิ่งที่ยังค้างอยู่ต้องจบก่อน (กันเงิน/ของค้างโดยไม่มีเจ้าของ)
    const blockers = [];
    if (await db.one(`select 1 from orders where buyer_email = $1 and ${OPEN_ORDER} limit 1`, [u.email])) blockers.push("open_orders");
    if (await db.one(`select 1 from returns where buyer_email = $1 and status in ('requested','approved','shipped_back') limit 1`, [u.email])) blockers.push("open_returns");
    const shop = await db.one(`select id, balance from shops where owner_email = $1`, [u.email]);
    if (shop) {
      if (await db.one(`select 1 from orders where shop_id = $1 and ${OPEN_ORDER} limit 1`, [shop.id])) blockers.push("shop_open_orders");
      if (shop.balance > 0) blockers.push("shop_balance");
      if (await db.one(`select 1 from payouts where shop_id = $1 and status = 'requested' limit 1`, [shop.id])) blockers.push("pending_payout");
    }
    if (u.role === "admin" && (await db.one(`select count(*)::int as n from users where role = 'admin' and deleted_at is null`)).n <= 1) blockers.push("last_admin");
    const wallet = await db.one(`select balance from wallets where email = $1`, [u.email]);
    if (wallet?.balance > 0 && req.body?.forfeitBalance !== true) blockers.push("wallet_balance");
    if (blockers.length) return res.status(409).json({ error: "cannot_delete_yet", blockers, walletBalance: wallet?.balance || 0 });

    const alias = `deleted+${randomBytes(8).toString("hex")}@deleted.invalid`;
    await db.tx(async (t) => {
      // 1) สร้างผู้ใช้นามแฝง  2) ย้ายข้อมูลที่ต้องเก็บไปที่นามแฝง  3) ลบผู้ใช้เดิม (ที่เหลือลบตาม cascade)
      await t.q(
        `insert into users (email, name, pass_hash, provider, role, verified, created_at, lang, marketing_opt_in, deleted_at)
         values ($1, 'ผู้ใช้ที่ลบบัญชีแล้ว', null, 'deleted', 'user', false, $2, 'th', false, now())`,
        [alias, u.createdAt]
      );
      const move = [
        ["wallets", "email"],
        ["shops", "owner_email"],
        ["orders", "buyer_email"],
        ["payments", "email"],
        ["ledger", "email"],
        ["reviews", "buyer_email"],
        ["disputes", "opened_by"],
        ["returns", "buyer_email"],
        ["reports", "reporter_email"],
        ["payouts", "requested_by"],
        ["audit", "actor"],
        ["consents", "email"],
        ["membership_events", "email"],
        ["review_reports", "reporter_email"],
        ["review_uploads", "email"],
        ["audit", "target"],
      ];
      await deleteChatData(t, u.email); // บทสนทนา/ความจำของแชท = ข้อมูลส่วนตัว ลบทิ้งทั้งหมด (ไม่ย้ายไปนามแฝง)
      for (const [table, col] of move) await t.q(`update ${table} set ${col} = $2 where ${col} = $1`, [u.email, alias]);
      await t.q(`update events set email = $2, name = null where email = $1`, [u.email, alias]);
      // อีเมลในรายละเอียดบันทึกตรวจสอบ (เช่น referrer/referee ของการชวนเพื่อน) → นามแฝง (แทนเฉพาะค่าที่ตรงทั้งสตริง)
      await t.q(
        `update audit set detail = replace(detail::text, $1, $2)::jsonb where detail::text like '%' || $1 || '%'`,
        [JSON.stringify(u.email), JSON.stringify(alias)]
      );
      // ที่อยู่จัดส่งในออเดอร์เก่า = ข้อมูลส่วนบุคคล → ลบ (ออเดอร์ทั้งหมดปิดแล้ว ไม่ต้องใช้ส่งของ)
      await t.q(`update orders set shipping = null, note = '' where buyer_email = $1`, [alias]);
      await t.q(`update shops set payout_info = null where owner_email = $1`, [alias]);
      await t.q(`update payouts set payout_info = null where shop_id in (select id from shops where owner_email = $1)`, [alias]);
      await t.q(`delete from reading_history where email = $1`, [u.email]); // ประวัติการดูดวง/บันทึก = ข้อมูลส่วนตัวล้วน ไม่ต้องเก็บ (cascade ก็ลบ — เขียนชัด ๆ ไว้)
      await t.q(`delete from users where email = $1`, [u.email]); // cascade: refresh/auth tokens, ที่อยู่, ตะกร้า
      await R.audit(t, alias, "account.delete", alias, {}, "aud_" + randomBytes(8).toString("hex"));
    });
    res.json({ ok: true });
  }));

  return r;
}
