/* adminApi.js — เรียก API ฝั่งแอดมิน (ภาพรวม / ผู้ใช้ / ธุรกรรม / การชำระเงิน / AI / audit / ความปลอดภัย / ค่าตั้งระบบ / สถานะระบบ) */

import { api, authFetch } from "./api";
import { API_BASE } from "./config";

const qs = (o) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o || {})) if (v !== "" && v !== null && v !== undefined) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
};

export const adminApi = {
  transactions: (q) => api("/api/admin/transactions" + qs(q), { auth: true }),
  users: (q) => api("/api/admin/users" + qs({ q }), { auth: true }),
  user: (email) => api(`/api/admin/users/${encodeURIComponent(email)}`, { auth: true }),
  walletCheck: () => api("/api/admin/wallet-check", { auth: true }),
  marketStats: () => api("/api/market/admin/stats", { auth: true }),
  orders: (status) => api("/api/market/admin/orders" + qs({ status, limit: 300 }), { auth: true }),
  grant: (email, tokens, note) => api("/api/admin/wallet/grant", { method: "POST", auth: true, body: { email, tokens, note } }),

  overview: () => api("/api/admin/overview", { auth: true }),
  // ค้นหาแบบแบ่งหน้า + ตัวกรอง (role / status / verified / seller / sort)
  searchUsers: (q) => api("/api/admin/users" + qs({ page: 1, ...q }), { auth: true }),
  // การจัดการบัญชี: suspend · unsuspend · role · revoke-sessions · verify · send-verify · send-reset · unlock · mfa-reset
  userAction: (email, action, body = {}) =>
    api(`/api/admin/users/${encodeURIComponent(email)}/${action}`, { method: "POST", auth: true, body }),
  payments: (q) => api("/api/admin/payments" + qs(q), { auth: true }),
  recheckPayment: (id) => api(`/api/admin/payments/${encodeURIComponent(id)}/recheck`, { method: "POST", auth: true }),
  aiUsage: (days) => api("/api/admin/ai-usage" + qs({ days }), { auth: true }),
  audit: (q) => api("/api/admin/audit" + qs(q), { auth: true }),
  logins: (q) => api("/api/admin/logins" + qs(q), { auth: true }),
  settings: () => api("/api/admin/settings", { auth: true }),
  saveSettings: (settings) => api("/api/admin/settings", { method: "PUT", auth: true, body: { settings } }),
  system: () => api("/api/admin/system", { auth: true }),

  // จัดการออเดอร์โดยตรง (ต้องมีเหตุผล · requestId กันกดซ้ำ)
  order: (id) => api(`/api/admin/orders/${encodeURIComponent(id)}`, { auth: true }),
  cancelOrder: (id, body) => api(`/api/admin/orders/${encodeURIComponent(id)}/cancel`, { method: "POST", auth: true, body }),
  releaseOrder: (id, body) => api(`/api/admin/orders/${encodeURIComponent(id)}/release`, { method: "POST", auth: true, body }),
  orderNote: (id, body) => api(`/api/admin/orders/${encodeURIComponent(id)}/notes`, { method: "POST", auth: true, body }),
  decideReturn: (id, action, body) => api(`/api/admin/returns/${encodeURIComponent(id)}/${action}`, { method: "POST", auth: true, body }),
  // รายงานการเงินรายเดือน / สถิติการใช้งานแบบรวมยอด
  finance: (month) => api("/api/admin/finance" + qs({ month }), { auth: true }),
  analytics: (days) => api("/api/admin/analytics" + qs({ days }), { auth: true }),
  // สมาชิก Selene Plus + ชวนเพื่อน (ให้/เพิกถอนต้องมีเหตุผล — เซิร์ฟเวอร์บันทึก audit)
  memberships: (q) => api("/api/admin/memberships" + qs(q), { auth: true }),
  grantMembership: (email, planId, reason) => api(`/api/admin/memberships/${encodeURIComponent(email)}/grant`, { method: "POST", auth: true, body: { planId, reason } }),
  revokeMembership: (email, reason) => api(`/api/admin/memberships/${encodeURIComponent(email)}/revoke`, { method: "POST", auth: true, body: { reason } }),
  referrals: (q) => api("/api/admin/referrals" + qs(q), { auth: true }),
  revokeReferral: (id, reason) => api(`/api/admin/referrals/${encodeURIComponent(id)}/revoke`, { method: "POST", auth: true, body: { reason } }),
};

// requestId สำหรับการกระทำของแอดมิน — ส่งซ้ำด้วยค่าเดิม เซิร์ฟเวอร์จะไม่ทำซ้ำ
export const newRequestId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `req-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;

// ดาวน์โหลด CSV: ต้องแนบ token จึงใช้ fetch แล้วสร้างลิงก์ดาวน์โหลดเอง (ลิงก์ <a href> ธรรมดาแนบ header ไม่ได้)
export const downloadTransactionsCsv = (q) => downloadCsv("/api/admin/transactions.csv", q, "transactions.csv");
export const downloadAuditCsv = (q) => downloadCsv("/api/admin/audit.csv", q, "audit.csv");
export const downloadFinanceCsv = (q) => downloadCsv("/api/admin/finance.csv", q, "finance.csv");

async function downloadCsv(path, q, fallbackName) {
  // authFetch แนบ token + ต่ออายุแล้วลองใหม่เองเมื่อหมดอายุ
  const res = await authFetch(API_BASE + path + qs(q)).catch(() => null);
  if (!res || !res.ok) return false;
  const blob = await res.blob();
  const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") || "")?.[1] || fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
