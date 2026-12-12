/* =====================================================================
   reviewApi.js — ตัวเรียก API รีวิวสินค้า (/api/market/...) · คืน { ok, status, data } แบบ api()
   ===================================================================== */

import { api, authFetch } from "./api";
import { API_BASE } from "./config";

const M = "/api/market";
const enc = encodeURIComponent;
const qs = (o) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o || {})) if (v !== "" && v !== null && v !== undefined) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
};
const call = (method, p, body, auth = true) => api(M + p, { method, auth, ...(body !== undefined && { body }) });

export const reviews = {
  // สาธารณะ: { reviews, summary, sort, page, pages, total }
  forProduct: (id, q) => call("GET", `/products/${enc(id)}/reviews${qs(q)}`, undefined, false),
  forShop: (slug, q) => call("GET", `/shops/${enc(slug)}/reviews${qs(q)}`, undefined, false),

  // ผู้ซื้อ (itemId = order item)
  create: (orderId, body) => call("POST", `/orders/${enc(orderId)}/review`, body),
  update: (id, body) => call("PUT", `/reviews/${enc(id)}`, body),
  remove: (id) => call("DELETE", `/reviews/${enc(id)}`),
  report: (id, body) => call("POST", `/reviews/${enc(id)}/report`, body),

  // ผู้ขาย
  mine: (q) => call("GET", `/seller/reviews${qs(q)}`),
  reply: (id, text) => call("PUT", `/reviews/${enc(id)}/reply`, { text }),
  removeReply: (id) => call("DELETE", `/reviews/${enc(id)}/reply`),

  // แอดมิน
  queue: (queue) => call("GET", `/admin/reviews${qs({ queue })}`),
  moderate: (id, action, reason) => call("POST", `/admin/reviews/${enc(id)}/${action}`, { reason }),
};

// รูปประกอบรีวิว: ส่งไฟล์ดิบ (เหมือนรูปสินค้า) — เซิร์ฟเวอร์ลบ EXIF/GPS ก่อนบันทึก
export async function uploadReviewPhoto(file) {
  let res;
  try {
    res = await authFetch(API_BASE + M + "/reviews/uploads", { method: "POST", headers: { "Content-Type": file.type }, body: file });
  } catch {
    return { ok: false, status: 0, data: null };
  }
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}
