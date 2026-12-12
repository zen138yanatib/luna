// =====================================================================
// market/routes.js — API ของ Marketplace (mount ที่ /api/market)
// ---------------------------------------------------------------------
// ชั้นบาง ๆ: อ่าน req → เรียก service (async) → ส่ง JSON  (กฎทั้งหมดอยู่ใน service.js)
// รับ middleware auth / requireAdmin จาก server.js เพื่อใช้ตัวเดียวกันทั้งระบบ
//
//  สาธารณะ   GET  /meta  /products  /products/:id  /shops/:slug
//  หน้าแชร์   GET  /public/shops/:slug  /public/products/:id  /public/sitemap  (ไม่ดู token, ดู public.js)
//  ผู้ใช้     GET  /me  ·  POST /shops  ·  PUT /shops/me
//            GET|PUT /cart  ·  POST /cart/items  ·  DELETE /cart/items/:productId
//            POST /orders/checkout  ·  GET /orders  /orders/:id
//            POST /orders/:id/(accept|ship|start|deliver|complete|cancel)
//            POST /orders/:id/review  /orders/:id/dispute  /orders/:id/dispute/respond
//            รีวิวสินค้า (แก้/ลบ/รูป/ตอบกลับ/รายงาน/คิวแอดมิน) → reviewRoutes.js
//            POST /products/:id/report  ·  POST /ai/recommend  ·  POST /ai/describe (ผู้ขาย)
//            GET|POST /addresses  ·  PUT|DELETE /addresses/:id  ·  POST /addresses/:id/default
//  ผู้ขาย     GET  /seller/summary  /seller/orders  /seller/products  /seller/payouts
//            POST /seller/products  /seller/uploads  /seller/payouts
//            PUT|DELETE /seller/products/:productId
//  แอดมิน    GET  /admin/(stats|shops|orders|disputes|reports|payouts|audit)
//            POST /admin/shops/:id/:action  /admin/disputes/:id/resolve
//                 /admin/reports/:id/:action  /admin/payouts/:id/:action
// =====================================================================

import { Router } from "express";
import * as M from "./models.js";
import * as svc from "./service.js";
import * as PUB from "./public.js";
import { MarketError } from "./service.js";
import { loadOwnShop, requireSeller, requireShopOwner, requireOwnProduct } from "./middleware.js";
import { saveImage, rawImageBody, checkUploadQuota, recordUpload, ownImageChecker, deleteUnusedOwned } from "./uploads.js";
import { limits } from "./ratelimit.js";
import { payoutRequested } from "../ops/alerts.js";
import { MARKET_COMMISSION_RATE } from "../billing.js";
import { AiError } from "../ai.js";
import * as marketAi from "./ai.js";
import * as SHIP from "./shipping.js";
import * as RET from "./returns.js";
import { mountReviewRoutes, reviewWriteLimit } from "./reviewRoutes.js";
import * as NOTIFY from "../mail/notify.js";
import { chargeAction, refundCharge } from "../routes/wallet.js";
import { randomBytes } from "node:crypto";
import { adminRequireMfa } from "../mfa.js";
import { mfaEnabled } from "../mfaStore.js";
import { verifyPassword } from "../auth.js";
import * as R from "../pg/repo.js";
import * as db from "../pg/db.js";

// แปลงผลลัพธ์/ข้อผิดพลาดของ service เป็น HTTP
const h = (fn) => async (req, res) => {
  try {
    const out = await fn(req, res);
    if (out !== undefined && !res.headersSent) res.json(out);
  } catch (err) {
    if (err instanceof MarketError || err instanceof AiError) {
      return res.status(err.status).json({ error: err.code, ...(err.extra || {}) });
    }
    console.error("[market]", req.method, req.originalUrl, err);
    res.status(500).json({ error: "server_error" });
  }
};

const statusQ = (req) => (typeof req.query.status === "string" ? req.query.status : undefined);
const ownerShop = (s) => M.publicShop(s, { owner: true });

export function createMarketRouter({ auth: baseAuth, requireAdmin }) {
  const r = Router();
  // แอดมินที่ยังไม่ตั้ง 2FA (เมื่อบังคับ ADMIN_REQUIRE_MFA) ใช้สิทธิ์แอดมินในตลาดไม่ได้ — เห็นเหมือนผู้ใช้ทั่วไป
  // (ไม่งั้นคนที่ขโมยรหัสผ่านแอดมินได้จะอ่านออเดอร์ทุกใบ/อีเมลผู้ซื้อผ่านเส้นทางผู้ใช้ แม้ /api/admin จะกันไว้)
  const auth = (req, res, next) =>
    baseAuth(req, res, (err) => {
      if (err || req.user?.role !== "admin" || !adminRequireMfa()) return next(err);
      mfaEnabled(db, req.user.email).then((on) => {
        if (!on) req.user = { ...req.user, adminMfaPending: true };
        next();
      }, next);
    });
  // มี token ก็ตรวจ (ให้เจ้าของเห็นสินค้าที่ซ่อนอยู่) ไม่มีก็ผ่านแบบผู้เยี่ยมชม
  const optionalAuth = (req, res, next) => (req.headers.authorization ? auth(req, res, next) : next());

  // ------------------------------------------------------------ สาธารณะ
  r.get("/meta", (req, res) => {
    res.json({
      categories: M.CATEGORIES,
      productTypes: Object.values(M.PRODUCT_TYPE),
      productStatuses: Object.values(M.PRODUCT_STATUS),
      shopStatuses: Object.values(M.SHOP_STATUS),
      orderStatuses: Object.values(M.ORDER_STATUS),
      orderTransitions: M.ORDER_TRANSITIONS,
      disputeReasons: M.DISPUTE_REASONS,
      reportReasons: M.REPORT_REASONS,
      returnTypes: RET.RETURN_TYPES,
      returnReasons: RET.RETURN_REASONS,
      limits: M.LIMITS,
      commissionRate: MARKET_COMMISSION_RATE,
      carriers: SHIP.CARRIERS,
      shipping: { methods: SHIP.SHIPPING_METHODS, rates: SHIP.RATES, defaultWeightG: SHIP.DEFAULT_WEIGHT_G, freeShippingMin: SHIP.FREE_SHIPPING_MIN },
    });
  });

  // หน้าสาธารณะ (SEO / ลิงก์แชร์) — อ่านอย่างเดียว ไม่แตะ token · ให้ CDN/เบราว์เซอร์แคชสั้น ๆ ได้
  // แคชเฉพาะคำตอบที่สำเร็จ (404 ของร้านที่เพิ่งถูกระงับต้องไม่ค้างในแคช)
  const pub = (fn) => h(async (req, res) => {
    const out = await fn(req);
    res.set("Cache-Control", "public, max-age=60");
    return out;
  });
  r.get("/public/shops/:slug", limits.publicRead, pub((req) => PUB.publicShopPage(req.params.slug)));
  r.get("/public/products/:id", limits.publicRead, pub((req) => PUB.publicProductPage(req.params.id, req.query)));
  r.get("/public/sitemap", limits.publicRead, pub(() => PUB.publicSitemap()));

  r.get("/products", h((req) => svc.searchProducts(req.query)));
  r.get("/products/:id", optionalAuth, h((req) => svc.getProductView(req.params.id, req.user)));
  r.get("/shops/:slug", optionalAuth, h((req) => svc.getShopView(req.params.slug, req.user)));

  // ------------------------------------------------------------ ผู้ใช้ทั่วไป
  r.get("/me", auth, loadOwnShop, (req, res) => {
    res.json({ isSeller: req.shop?.status === M.SHOP_STATUS.APPROVED, shop: ownerShop(req.shop) });
  });

  // Lab 2: สมัครเปิดร้าน / แก้ข้อมูลร้าน
  r.post("/shops", auth, limits.apply, h(async (req) => ({ shop: ownerShop(await svc.applyShop(req.user, req.body)) })));
  r.put("/shops/me", auth, limits.write, loadOwnShop, h(async (req) => {
    // เปลี่ยนบัญชีรับเงิน = เส้นทางที่คนขโมย session จะใช้ดูดเงินร้าน → ต้องใส่รหัสผ่านซ้ำ
    const bankChange = req.body && "payoutInfo" in req.body;
    if (bankChange) {
      const pw = typeof req.body.currentPassword === "string" ? req.body.currentPassword.slice(0, 200) : "";
      if (!pw) throw new MarketError("password_required", 403);
      if (!req.user.passHash || !(await verifyPassword(pw, req.user.passHash))) throw new MarketError("password_incorrect", 403);
    }
    const { currentPassword: _pw, ...input } = req.body || {};
    const shop = await svc.updateOwnShop(req.shop, input);
    if (bankChange) {
      await R.audit(db, req.user.email, "shop.payout_info_change", shop.id, { ip: req.ip || null }, "aud_" + randomBytes(8).toString("hex")).catch(() => {});
    }
    return { shop: ownerShop(shop) };
  }));

  // Lab 5: ตะกร้า
  r.get("/cart", auth, h((req) => svc.quoteCart(req.user)));
  r.put("/cart", auth, limits.write, h((req) => svc.setCart(req.user, req.body?.items)));
  r.post("/cart/items", auth, limits.write, h((req) => {
    const qty = req.body?.qty ?? 1;
    if (!Number.isInteger(qty) || qty < 1 || qty > M.LIMITS.qtyPerItem[1]) throw new MarketError("bad_qty");
    const variantId = req.body?.variantId ? String(req.body.variantId) : null;
    return svc.addToCart(req.user, String(req.body?.productId || ""), qty, variantId);
  }));
  r.delete("/cart/items/:productId", auth, h((req) =>
    svc.removeFromCart(req.user, req.params.productId, typeof req.query.variantId === "string" ? req.query.variantId : null)
  ));

  // Lab 15: สมุดที่อยู่
  const addrResult = (out, res) => {
    if (out.error) return res.status(out.status || 400).json({ error: out.error }), undefined;
    return { address: out.value };
  };
  r.get("/addresses", auth, h(async (req) => ({ addresses: await SHIP.listAddresses(req.user.email) })));
  r.post("/addresses", auth, limits.write, h(async (req, res) => addrResult(await SHIP.saveAddress(req.user.email, req.body || {}), res)));
  r.put("/addresses/:id", auth, limits.write, h(async (req, res) => addrResult(await SHIP.saveAddress(req.user.email, req.body || {}, req.params.id), res)));
  r.post("/addresses/:id/default", auth, limits.write, h(async (req, res) => {
    if (!(await SHIP.setDefaultAddress(req.user.email, req.params.id))) return res.status(404).json({ error: "address_not_found" });
    return { addresses: await SHIP.listAddresses(req.user.email) };
  }));
  r.delete("/addresses/:id", auth, limits.write, h(async (req, res) => {
    if (!(await SHIP.deleteAddress(req.user.email, req.params.id))) return res.status(404).json({ error: "address_not_found" });
    return { addresses: await SHIP.listAddresses(req.user.email) };
  }));

  // Lab 6: ชำระเงิน — Idempotency-Key จาก header (หรือ body) กันตัดเงินซ้ำ
  r.post("/orders/checkout", auth, limits.checkout, h(async (req, res) => {
    const out = await svc.checkout(req.user, { ...req.body, idempotencyKey: req.get("Idempotency-Key") || req.body?.idempotencyKey });
    if (!out.replay) NOTIFY.newOrder(out.order);
    res.status(out.replay ? 200 : 201);
    return { order: await svc.orderView(out.order, new Set(["buyer"])), replay: out.replay };
  }));

  // Lab 7: ออเดอร์
  r.get("/orders", auth, h(async (req) => ({ orders: await svc.listBuyerOrders(req.user) })));
  r.get("/orders/:id", auth, h(async (req) => ({ order: await svc.getOrder(req.user, req.params.id) })));

  // Lab 9: รีวิว / ข้อพิพาท (ต้องมาก่อน /:action เพื่อไม่ให้ชนกัน)
  r.post("/orders/:id/review", auth, limits.write, reviewWriteLimit, h(async (req) => ({ review: await svc.reviewOrder(req.user, req.params.id, req.body) })));
  r.post("/orders/:id/dispute", auth, limits.write, h(async (req) => ({ dispute: await svc.openDispute(req.user, req.params.id, req.body) })));
  r.post("/orders/:id/dispute/respond", auth, limits.write, h(async (req) => ({
    dispute: await svc.respondDispute(req.user, req.params.id, req.body?.text),
  })));
  // Lab 16: ขอคืนสินค้า/คืนเงิน
  r.post("/orders/:id/returns", auth, limits.write, h(async (req, res) => {
    const ret = await RET.requestReturn(req.user, req.params.id, req.body || {});
    NOTIFY.returnRequested(ret);
    res.status(201);
    return { return: ret, order: await svc.getOrder(req.user, req.params.id) };
  }));
  r.post("/returns/:id/:action", auth, limits.write, h(async (req) => {
    const ret = await RET.actOnReturn(req.user, req.params.id, req.params.action, req.body || {});
    return { return: ret, order: await svc.getOrder(req.user, ret.orderId) };
  }));
  r.get("/seller/returns", auth, requireShopOwner, h(async (req) => ({ returns: await RET.listShopReturns(req.shop, { status: statusQ(req) }) })));

  r.post("/orders/:id/:action", auth, limits.write, h(async (req) => {
    const updated = await svc.actOnOrder(req.user, req.params.id, req.params.action, req.body || {});
    if (req.params.action === "ship") NOTIFY.orderShipped(updated, SHIP.trackingInfo(updated)?.carrierName);
    return { order: await svc.getOrder(req.user, req.params.id) };
  }));

  // AI: ผู้ช่วยเลือกของมงคล (ผู้ใช้ทุกคน) / ช่วยเขียนคำอธิบายสินค้า (ผู้ขาย)
  // ผู้ช่วยเลือกของคิดเงินฝั่ง server เหมือนคำทำนาย (ราคา "ai") — AI ล้มเหลว = คืนโทเคนอัตโนมัติ
  r.post(
    "/ai/recommend",
    auth,
    limits.ai,
    h(async (req, res) => {
      const ch = await chargeAction(req.user.email, "ai");
      if (ch.short) {
        res.status(402).json({ error: "insufficient_tokens", cost: ch.cost, balance: ch.balance });
        return;
      }
      try {
        return await marketAi.recommend(req.user, req.body || {});
      } catch (err) {
        if (ch.charged) await refundCharge(req.user.email, ch.ledgerId, "ai_failed").catch(() => {});
        throw err;
      }
    })
  );
  r.post("/ai/describe", auth, requireSeller, limits.ai, h((req) => marketAi.describeProduct(req.user, req.shop, req.body || {})));

  r.post("/products/:id/report", auth, limits.report, h(async (req) => ({ report: await svc.reportProduct(req.user, req.params.id, req.body) })));

  // ------------------------------------------------------------ ผู้ขาย
  r.get("/seller/summary", auth, requireShopOwner, h((req) => svc.sellerSummary(req.shop)));
  r.get("/seller/orders", auth, requireShopOwner, h(async (req) => ({
    orders: await svc.listShopOrders(req.shop, req.user, { status: statusQ(req) }),
  })));

  // Lab 3: สินค้า + อัปโหลดรูป (ต้องเป็นร้านที่อนุมัติอยู่ ไม่ถูกระงับ)
  r.get("/seller/products", auth, requireShopOwner, h(async (req) => ({ products: await svc.listOwnProducts(req.shop) })));
  r.post("/seller/products", auth, requireSeller, limits.write, h(async (req, res) => {
    const product = await svc.createProductFor(req.shop, req.body, { imageExists: await ownImageChecker(req.shop.id) });
    res.status(201);
    return { product: await svc.productWithVariants(product, undefined, { activeOnly: false }) };
  }));
  r.put("/seller/products/:productId", auth, requireSeller, limits.write, requireOwnProduct, h(async (req) => ({
    product: await svc.productWithVariants(await svc.updateProduct(req.product, req.body, { imageExists: await ownImageChecker(req.shop.id, req.product.images) }), undefined, { activeOnly: false }),
  })));
  r.delete("/seller/products/:productId", auth, requireSeller, limits.write, requireOwnProduct, h(async (req) => {
    const { images } = await svc.deleteProduct(req.product);
    await deleteUnusedOwned(req.shop.id, images);
    return { ok: true };
  }));
  r.post("/seller/uploads", auth, requireSeller, limits.upload, rawImageBody, h(async (req, res) => {
    await checkUploadQuota(req.shop.id);
    const path = saveImage(req.body);
    await recordUpload(req.shop.id, path, req.body.length);
    res.status(201);
    return { path };
  }));

  // Lab 8: ถอนเงิน
  r.get("/seller/payouts", auth, requireShopOwner, h(async (req) => ({ payouts: (await svc.sellerSummary(req.shop)).payouts })));
  r.post("/seller/payouts", auth, requireShopOwner, limits.write, h(async (req, res) => {
    const payout = await svc.requestPayout(req.shop, req.user, req.body?.amount);
    payoutRequested(payout, req.user); // ยอดสูงกว่า ALERT_PAYOUT_MIN → แจ้งแอดมิน
    res.status(201);
    return { payout };
  }));

  // ------------------------------------------------------------ แอดมิน (Lab 10)
  const admin = [auth, requireAdmin];
  // รีวิวสินค้า: อ่าน / เขียน-แก้-ลบ / รูป / ผู้ขายตอบ / รายงาน / คิวแอดมิน (ดู reviewRoutes.js)
  mountReviewRoutes(r, { auth, admin, h, limits });
  r.get("/admin/stats", ...admin, h(() => svc.marketStats()));
  r.get("/admin/shops", ...admin, h(async (req) => ({ shops: await svc.listShops({ status: statusQ(req) }) })));
  r.post("/admin/shops/:id/:action", ...admin, h(async (req) => ({
    shop: ownerShop(await svc.moderateShop(req.user, req.params.id, req.params.action, req.body?.reason)),
  })));
  r.get("/admin/orders", ...admin, h(async (req) => ({ orders: await svc.listAllOrders({ status: statusQ(req), limit: req.query.limit }) })));
  r.get("/admin/disputes", ...admin, h(async (req) => ({ disputes: await svc.listDisputes({ status: statusQ(req) }) })));
  r.post("/admin/disputes/:id/resolve", ...admin, h(async (req) => ({
    dispute: await svc.resolveDispute(req.user, req.params.id, req.body?.outcome, req.body?.note),
  })));
  r.get("/admin/reports", ...admin, h(async (req) => ({ reports: await svc.listReports({ status: statusQ(req) }) })));
  r.post("/admin/reports/:id/:action", ...admin, h(async (req) => ({
    report: await svc.resolveReport(req.user, req.params.id, req.params.action, req.body?.note),
  })));
  r.get("/admin/payouts", ...admin, h(async (req) => ({ payouts: await svc.listPayouts({ status: statusQ(req) }) })));
  r.post("/admin/payouts/:id/:action", ...admin, h(async (req) => ({
    payout: await svc.processPayout(req.user, req.params.id, req.params.action, req.body?.note),
  })));
  r.get("/admin/audit", ...admin, h(async (req) => ({ audit: await svc.listAudit(req.query.limit) })));

  // body ที่ไม่ใช่รูป / ใหญ่เกิน จาก express.raw · error จาก middleware async
  r.use((err, req, res, next) => {
    if (err?.type === "entity.too.large") return res.status(413).json({ error: "file_too_large" });
    if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "bad_json" });
    next(err);
  });

  return r;
}
