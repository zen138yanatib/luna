// =====================================================================
// market/public.js — ข้อมูลตลาดสำหรับ "หน้าสาธารณะ" (แชร์ลิงก์ / SEO / sitemap)
// ---------------------------------------------------------------------
// ใช้โดยหน้า /shop/[slug] และ /product/[id] ของ Next.js (เรนเดอร์ฝั่ง server ไม่มี token)
//  • อ่านอย่างเดียว ไม่สนใจ token เลย — เจ้าของร้าน/แอดมินก็เห็นเท่าคนทั่วไป
//  • เฉพาะร้านที่อนุมัติแล้ว + สินค้า active เท่านั้น อย่างอื่น = 404 (ไม่บอกว่ามีอยู่จริง)
//  • ส่งเฉพาะฟิลด์ใน whitelist ด้านล่าง — ห้ามมี payoutInfo / อีเมล / ยอดเงิน / สถานะภายใน
//    (เขียนทีละฟิลด์แทนการ spread ข้อมูลเดิม: เพิ่มคอลัมน์ใหม่ในอนาคตจะไม่หลุดออกมาเอง)
// =====================================================================

import * as db from "../pg/db.js";
import { getProductView, getShopView, MarketError } from "./service.js";
import { listReviews, reviewSummary } from "./reviews.js";

const SITEMAP_MAX = 5000; // ต่อชนิด (ร้าน / สินค้า) — sitemap หนึ่งไฟล์รับได้ 50,000 URL

const iso = (v) => (v ? new Date(v).toISOString() : null);

function shopCard(s) {
  return {
    slug: s.slug,
    name: s.name,
    description: s.description || "",
    category: s.category,
    ratingAvg: Number(s.ratingAvg) || 0,
    ratingCount: Number(s.ratingCount) || 0,
    createdAt: iso(s.createdAt),
  };
}

function productCard(p) {
  return {
    id: p.id,
    type: p.type,
    title: p.title,
    description: p.description || "",
    category: p.category,
    price: Number(p.price) || 0,
    images: Array.isArray(p.images) ? p.images.filter((x) => typeof x === "string").slice(0, 8) : [],
    // บอกแค่ว่ายังมีของไหม — จำนวนสต็อกจริงเป็นข้อมูลธุรกิจของร้าน
    inStock: p.stock === null || p.stock === undefined || Number(p.stock) > 0,
    hasVariants: !!p.hasVariants,
    soldCount: Number(p.soldCount) || 0,
    ratingAvg: Number(p.ratingAvg) || 0,
    ratingCount: Number(p.ratingCount) || 0,
    createdAt: iso(p.createdAt),
  };
}

const variantCard = (v) => ({
  id: v.id,
  name: v.name,
  price: Number(v.price) || 0,
  inStock: v.stock === null || v.stock === undefined || Number(v.stock) > 0,
});

// ชื่อผู้รีวิวถูกปิดบังแล้วใน reviews.js (เช่น "ส***ย") — ส่งต่อเฉพาะสิ่งที่จำเป็น
const reviewCard = (r) => ({
  id: r.id,
  rating: Number(r.rating) || 0,
  comment: r.comment || "",
  createdAt: iso(r.createdAt),
  buyer: r.buyer || "",
  photos: Array.isArray(r.photos) ? r.photos.filter((x) => typeof x === "string").slice(0, 3) : [],
  variant: r.variant || null,
  reply: r.reply ? { text: r.reply.text || "", at: iso(r.reply.at) } : null,
});

// service โยน 404 อยู่แล้วถ้าไม่ listed — ตรงนี้กันซ้ำอีกชั้นไม่ให้พลาดเพราะ viewer
const notFound = (code) => {
  throw new MarketError(code, 404);
};

export async function publicShopPage(slug) {
  const v = await getShopView(String(slug || "").slice(0, 120), null);
  if (!v?.shop || v.shop.status !== "approved") notFound("shop_not_found");
  return {
    shop: shopCard(v.shop),
    products: v.products.filter((p) => p.status === "active").slice(0, 120).map(productCard),
    reviews: v.reviews.slice(0, 12).map(reviewCard),
  };
}

// query: rsort / rpage — หน้ารีวิวของหน้าสาธารณะ (ลิงก์ธรรมดา ไม่ต้องใช้ JavaScript)
export async function publicProductPage(id, query = {}) {
  const v = await getProductView(String(id || "").slice(0, 80), null);
  if (!v?.product || v.product.status !== "active" || v.shop?.status !== "approved") notFound("product_not_found");
  const page = await listReviews({ productId: v.product.id }, { sort: query.rsort, page: query.rpage, limit: 10 });
  const s = await reviewSummary({ productId: v.product.id });
  return {
    product: { ...productCard(v.product), variants: (v.product.variants || []).filter((x) => x.status === "active").map(variantCard) },
    shop: shopCard(v.shop),
    reviews: page.reviews.map(reviewCard),
    reviewSummary: { average: s.average, count: s.count, histogram: s.histogram, withPhotos: s.withPhotos },
    reviewPaging: { sort: page.sort, page: page.page, pages: page.pages, total: page.total },
  };
}

// รายการ URL สำหรับ sitemap.xml — slug / id + เวลาแก้ไขล่าสุดเท่านั้น
export async function publicSitemap() {
  const shops = await db.q(`select slug, updated_at from shops where status = 'approved' order by updated_at desc limit ${SITEMAP_MAX}`);
  const products = await db.q(
    `select p.id, p.updated_at from products p join shops s on s.id = p.shop_id
      where p.status = 'active' and s.status = 'approved' order by p.updated_at desc limit ${SITEMAP_MAX}`
  );
  return {
    shops: shops.map((r) => ({ slug: r.slug, updatedAt: iso(r.updated_at) })),
    products: products.map((r) => ({ id: r.id, updatedAt: iso(r.updated_at) })),
  };
}
