// =====================================================================
// mail/notify.js — อีเมลแจ้งเตือนตามเหตุการณ์ (เรียกหลัง transaction สำเร็จแล้วเท่านั้น)
// ---------------------------------------------------------------------
// ทั้งหมดเป็น fire-and-forget: อีเมลล้มไม่กระทบคำสั่งซื้อ/การจ่ายเงิน
// อีเมลแจ้งสถานะคำสั่งซื้อเป็น "อีเมลธุรกรรม" ไม่ต้องขอความยินยอมทางการตลาด (marketing)
// =====================================================================

import * as db from "../pg/db.js";
import { sendMail } from "./mailer.js";
import { render } from "./templates.js";
import { pushToUser } from "../push/service.js";

const short = (id) => (id || "").split("_")[1]?.slice(0, 8).toUpperCase() || id;
const isDeleted = (u) => !u || u.deleted_at || /@deleted\.invalid$/.test(u.email);

async function userOf(email) {
  return db.one(`select email, name, lang, deleted_at from users where email = $1`, [email]);
}

async function mailUser(email, template, data) {
  const u = await userOf(email);
  // บัญชีที่ลบแล้ว / ชื่อผู้ใช้ที่ไม่ใช่อีเมล (เช่น "admin") → ไม่ส่ง
  if (isDeleted(u) || !u.email.includes("@")) return false;
  return sendMail({ to: u.email, ...render(template, { lang: u.lang, name: u.name, ...data }) });
}

const fire = (p) => {
  p.catch((err) => console.error("[notify]", err.message));
};

export function paymentPaid(payment) {
  fire(mailUser(payment.email, "paymentReceipt", { amount: payment.amountSatang / 100, tokens: payment.tokens, paymentId: payment.id }));
}

export function newOrder(order) {
  fire(
    (async () => {
      const shop = await db.one(`select name, owner_email from shops where id = $1`, [order.shopId]);
      const items = await db.q(`select title, variant_name as "variantName", qty from order_items where order_id = $1`, [order.id]);
      await mailUser(shop.owner_email, "newOrderSeller", { shopName: shop.name, orderShort: short(order.id), total: order.subtotal + (order.shippingFee || 0), items });
      await pushToUser(shop.owner_email, "orderNew", { order: short(order.id) }); // Web Push (ถ้าผู้ขายเปิดไว้)
    })()
  );
}

export function orderShipped(order, carrierName) {
  fire(
    (async () => {
      const shop = await db.one(`select name from shops where id = $1`, [order.shopId]);
      await mailUser(order.buyerEmail, "orderShipped", { orderShort: short(order.id), shopName: shop.name, carrierName, trackingNo: order.trackingNo });
      await pushToUser(order.buyerEmail, "orderShipped", { order: short(order.id) });
    })()
  );
}

export function returnRequested(ret) {
  fire(
    (async () => {
      const shop = await db.one(`select owner_email from shops where id = $1`, [ret.shopId]);
      await mailUser(shop.owner_email, "returnRequested", { orderShort: short(ret.orderId), amount: ret.amount + ret.shippingRefund });
    })()
  );
}

// แอดมินจัดการออเดอร์โดยตรง → แจ้งทั้งผู้ซื้อและร้าน (หลัง commit แล้วเท่านั้น)
//   kind: "cancel" (amount = คืนผู้ซื้อ, rest = เข้าร้าน) · "release" (amount = เข้าร้าน)
export function adminOrderUpdate(order, kind, { amount = 0, rest = 0 } = {}) {
  fire(
    (async () => {
      const shop = await db.one(`select owner_email from shops where id = $1`, [order.shopId]);
      const data = { orderShort: short(order.id), amount, rest };
      await mailUser(order.buyerEmail, "adminOrderUpdate", { ...data, kind: `${kind}Buyer` });
      if (shop) await mailUser(shop.owner_email, "adminOrderUpdate", { ...data, kind: `${kind}Seller` });
    })()
  );
}

// แอดมินตัดสินคำขอคืน (approve = คืนเงินแล้ว / reject)
export function returnDecided(ret, action) {
  fire(
    (async () => {
      const shop = await db.one(`select owner_email from shops where id = $1`, [ret.shopId]);
      const kind = action === "approve" ? "returnApproved" : "returnRejected";
      const data = { orderShort: short(ret.orderId), amount: ret.amount + ret.shippingRefund };
      await mailUser(ret.buyerEmail, "adminOrderUpdate", { ...data, kind: `${kind}Buyer` });
      if (shop) await mailUser(shop.owner_email, "adminOrderUpdate", { ...data, kind: `${kind}Seller` });
    })()
  );
}
