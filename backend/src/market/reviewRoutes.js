// =====================================================================
// market/reviewRoutes.js — API รีวิวสินค้า (ต่อเข้า router ของ /api/market ใน routes.js)
// ---------------------------------------------------------------------
//  สาธารณะ  GET    /products/:id/reviews?sort=newest|highest|lowest|photos&page=&limit=
//                  /shops/:slug/reviews?sort=&page=
//  ผู้ซื้อ    POST   /orders/:id/review            { itemId, rating, comment, photos[] }  (อยู่ใน routes.js เดิม)
//           PUT    /reviews/:id                  { rating?, comment?, photos? }  ภายใน 30 วัน
//           DELETE /reviews/:id
//           POST   /reviews/uploads              (ไฟล์รูปดิบ เหมือน /seller/uploads)
//  ทุกคน     POST   /reviews/:id/report           { reason, detail }
//  ผู้ขาย    GET    /seller/reviews?filter=unreplied&page=
//           PUT    /reviews/:id/reply            { text }  ·  DELETE /reviews/:id/reply
//  แอดมิน   GET    /admin/reviews?queue=open|hidden
//           POST   /admin/reviews/:id/(hide|restore|dismiss)  { reason }
// กฎทั้งหมดอยู่ใน reviews.js
// =====================================================================

import * as REV from "./reviews.js";
import { shopBySlug, MarketError } from "./service.js";
import { rawImageBody } from "./uploads.js";
import { rateLimit } from "./ratelimit.js";
import { requireShopOwner } from "./middleware.js";
import { SHOP_STATUS } from "./models.js";

const MIN = 60 * 1000;
// เพดานเฉพาะงานรีวิว (นอกเหนือจาก limits.write ทั่วไป) — กันปั่นรีวิว/รายงาน/อัปโหลดรัว ๆ
const reviewLimits = {
  write: rateLimit({ name: "review-write", windowMs: 60 * MIN, max: 40 }),
  upload: rateLimit({ name: "review-upload", windowMs: 60 * MIN, max: 30 }),
  report: rateLimit({ name: "review-report", windowMs: 60 * MIN, max: 20 }),
  read: rateLimit({ name: "review-read", windowMs: MIN, max: 120, key: (req) => req.ip }),
};

export function mountReviewRoutes(r, { auth, admin, h, limits }) {
  // ------------------------------------------------------------ อ่าน (ไม่ต้องล็อกอิน)
  r.get("/products/:id/reviews", reviewLimits.read, h(async (req) => {
    const id = String(req.params.id).slice(0, 80);
    // สินค้าที่ไม่ได้วางขาย = ไม่มีรีวิวให้ดู (ไม่บอกว่ามีอยู่จริง)
    const listed = await REV.isListedProduct(id);
    if (!listed) throw new MarketError("product_not_found", 404);
    return { ...(await REV.listReviews({ productId: id }, req.query)), summary: await REV.reviewSummary({ productId: id }) };
  }));
  r.get("/shops/:slug/reviews", reviewLimits.read, h(async (req) => {
    const shop = await shopBySlug(String(req.params.slug).slice(0, 120));
    if (!shop || shop.status !== SHOP_STATUS.APPROVED) throw new MarketError("shop_not_found", 404);
    return { ...(await REV.listReviews({ shopId: shop.id }, req.query)), summary: await REV.reviewSummary({ shopId: shop.id }) };
  }));

  // ------------------------------------------------------------ ผู้ซื้อ
  r.post("/reviews/uploads", auth, reviewLimits.upload, limits.upload, rawImageBody, h(async (req, res) => {
    const path = await REV.saveReviewPhoto(req.user, req.body);
    res.status(201);
    return { path };
  }));
  r.put("/reviews/:id", auth, limits.write, reviewLimits.write, h(async (req) => ({ review: await REV.updateReview(req.user, req.params.id, req.body) })));
  r.delete("/reviews/:id", auth, limits.write, reviewLimits.write, h((req) => REV.deleteReview(req.user, req.params.id)));
  r.post("/reviews/:id/report", auth, reviewLimits.report, h(async (req, res) => {
    const out = await REV.reportReview(req.user, req.params.id, req.body);
    res.status(201);
    return out;
  }));

  // ------------------------------------------------------------ ผู้ขาย
  r.get("/seller/reviews", auth, requireShopOwner, h((req) => REV.listShopReviews(req.shop, req.query)));
  r.put("/reviews/:id/reply", auth, limits.write, reviewLimits.write, h(async (req) => ({ review: await REV.replyToReview(req.user, req.params.id, req.body?.text) })));
  r.delete("/reviews/:id/reply", auth, limits.write, h(async (req) => ({ review: await REV.deleteReply(req.user, req.params.id) })));

  // ------------------------------------------------------------ แอดมิน
  r.get("/admin/reviews", ...admin, h(async (req) => ({
    reviews: await REV.adminListReviews({ queue: req.query.queue === "hidden" ? "hidden" : "open", limit: req.query.limit }),
  })));
  r.post("/admin/reviews/:id/:action", ...admin, h(async (req) => ({
    review: await REV.moderateReview(req.user, req.params.id, req.params.action, req.body?.reason),
  })));
}

// สำหรับ create ผ่าน /orders/:id/review — เพดานเดียวกับการเขียนรีวิวอื่น
export const reviewWriteLimit = reviewLimits.write;
