/* =====================================================================
   marketApi.js — ตัวเรียก API ของ Marketplace (ห่อ lib/api.js อีกชั้น)
   ทุกฟังก์ชันคืน { ok, status, data } แบบเดียวกับ api()
   ===================================================================== */

import { api, authFetch } from "./api";
import { API_BASE } from "./config";

const M = "/api/market";
const qs = (o) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o || {})) if (v !== "" && v !== null && v !== undefined) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
};
const get = (p, auth = true) => api(M + p, { auth });
const post = (p, body) => api(M + p, { method: "POST", auth: true, body: body ?? {} });
const put = (p, body) => api(M + p, { method: "PUT", auth: true, body });
const del = (p) => api(M + p, { method: "DELETE", auth: true });

// URL เต็มของรูปที่อัปโหลด (backend เสิร์ฟที่ /uploads/...)
export const imageUrl = (path) => (path ? API_BASE + path : "");

export const market = {
  meta: () => get("/meta", false),
  me: () => get("/me"),

  // แคตตาล็อก
  products: (q) => get("/products" + qs(q)),
  product: (id) => get(`/products/${encodeURIComponent(id)}`),
  shop: (slug) => get(`/shops/${encodeURIComponent(slug)}`),
  report: (id, body) => post(`/products/${encodeURIComponent(id)}/report`, body),

  // ร้าน
  applyShop: (body) => post("/shops", body),
  updateShop: (body) => put("/shops/me", body),

  // ตะกร้า / ชำระเงิน
  cart: () => get("/cart"),
  addToCart: (productId, qty = 1, variantId = null) => post("/cart/items", { productId, qty, variantId }),
  setCart: (items) => put("/cart", { items }),
  removeFromCart: (productId, variantId = null) =>
    del(`/cart/items/${encodeURIComponent(productId)}${variantId ? `?variantId=${encodeURIComponent(variantId)}` : ""}`),

  // สมุดที่อยู่ (Lab 15)
  addresses: () => get("/addresses"),
  addAddress: (body) => post("/addresses", body),
  updateAddress: (id, body) => put(`/addresses/${encodeURIComponent(id)}`, body),
  defaultAddress: (id) => post(`/addresses/${encodeURIComponent(id)}/default`),
  deleteAddress: (id) => del(`/addresses/${encodeURIComponent(id)}`),

  // คืนสินค้า (Lab 16)
  requestReturn: (orderId, body) => post(`/orders/${encodeURIComponent(orderId)}/returns`, body),
  actReturn: (returnId, action, body) => post(`/returns/${encodeURIComponent(returnId)}/${action}`, body),
  checkout: (body, idempotencyKey) =>
    api(M + "/orders/checkout", {
      method: "POST",
      auth: true,
      body: { ...body, idempotencyKey },
    }),

  // ออเดอร์
  orders: () => get("/orders"),
  order: (id) => get(`/orders/${encodeURIComponent(id)}`),
  act: (id, action, body) => post(`/orders/${encodeURIComponent(id)}/${action}`, body),
  review: (id, body) => post(`/orders/${encodeURIComponent(id)}/review`, body),
  dispute: (id, body) => post(`/orders/${encodeURIComponent(id)}/dispute`, body),
  respond: (id, text) => post(`/orders/${encodeURIComponent(id)}/dispute/respond`, { text }),

  // ผู้ขาย
  sellerSummary: () => get("/seller/summary"),
  sellerOrders: (status) => get("/seller/orders" + qs({ status })),
  sellerProducts: () => get("/seller/products"),
  createProduct: (body) => post("/seller/products", body),
  updateProduct: (id, body) => put(`/seller/products/${encodeURIComponent(id)}`, body),
  deleteProduct: (id) => del(`/seller/products/${encodeURIComponent(id)}`),
  requestPayout: (amount) => post("/seller/payouts", { amount }),

  // AI
  aiRecommend: (body) => post("/ai/recommend", body),
  aiDescribe: (body) => post("/ai/describe", body),

  // แอดมิน
  admin: {
    stats: () => get("/admin/stats"),
    shops: (status) => get("/admin/shops" + qs({ status })),
    moderateShop: (id, action, reason) => post(`/admin/shops/${id}/${action}`, { reason }),
    disputes: (status) => get("/admin/disputes" + qs({ status })),
    resolveDispute: (id, outcome, note) => post(`/admin/disputes/${id}/resolve`, { outcome, note }),
    reports: (status) => get("/admin/reports" + qs({ status })),
    resolveReport: (id, action, note) => post(`/admin/reports/${id}/${action}`, { note }),
    payouts: (status) => get("/admin/payouts" + qs({ status })),
    processPayout: (id, action, note) => post(`/admin/payouts/${id}/${action}`, { note }),
    audit: () => get("/admin/audit"),
  },
};

// อัปโหลดรูป: ส่งไฟล์ดิบ (ไม่ใช่ JSON) — authFetch แนบ token และต่ออายุ + ลองใหม่เองเมื่อหมดอายุ
export async function uploadImage(file) {
  let res;
  try {
    res = await authFetch(API_BASE + M + "/seller/uploads", {
      method: "POST",
      headers: { "Content-Type": file.type },
      body: file,
    });
  } catch {
    return { ok: false, status: 0, data: null };
  }
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

// key สุ่มต่อ "ความตั้งใจจ่าย 1 ครั้ง" — กดซ้ำ/เน็ตหลุดแล้วยิงใหม่จะไม่ถูกตัดเงินซ้ำ
export function newIdempotencyKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
}
