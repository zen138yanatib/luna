/* =====================================================================
   publicMarket.js — ตัวช่วยฝั่ง server ของหน้าสาธารณะ (ร้าน / สินค้า / sitemap)
   ---------------------------------------------------------------------
   • ดึงข้อมูลจาก /api/market/public/* (อ่านอย่างเดียว ไม่ส่ง token/cookie)
   • API_INTERNAL_BASE: ที่อยู่ backend ที่ server ของ Next เรียกถึง (เช่นในเครือข่ายภายใน)
     ไม่ตั้ง = ใช้ NEXT_PUBLIC_API_BASE ตัวเดียวกับเบราว์เซอร์
   • INTERNAL_API_KEY: คีย์เดียวกับ backend — ให้ backend นับ rate limit ของ server นี้แยกจาก IP ผู้ใช้
     (ไม่ใส่ prefix NEXT_PUBLIC_ → ไม่หลุดไปถึงเบราว์เซอร์)
   • NEXT_PUBLIC_SITE_URL: โดเมนจริงของหน้าเว็บ — ใช้ทำ canonical / OpenGraph / sitemap
   ===================================================================== */

import { API_BASE } from "./config";
import { LANGS, LANG_META, isLang } from "./i18n";

const SERVER_API = (process.env.API_INTERNAL_BASE || API_BASE).replace(/\/+$/, "");
const REVALIDATE = 60; // วินาที — ให้ Next แคชคำตอบสั้น ๆ (หน้า + metadata + รูป OG ใช้ผลเดียวกัน)

export function siteUrl() {
  const raw = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  try {
    return new URL(raw).origin;
  } catch {
    return "http://localhost:3000";
  }
}

// รูปที่อัปโหลด (/uploads/...) → URL เต็มที่เบราว์เซอร์/โซเชียลเปิดได้
export const publicImage = (path) => (typeof path === "string" && path.startsWith("/uploads/") ? API_BASE + path : "");

// { ok: true, data } | { ok: false, status } — 404 = ไม่มี/ไม่เปิดเผย · อื่น ๆ = backend มีปัญหา
async function getJson(path) {
  try {
    const res = await fetch(SERVER_API + "/api/market/public" + path, {
      headers: { Accept: "application/json", ...(process.env.INTERNAL_API_KEY ? { "X-Internal-Key": process.env.INTERNAL_API_KEY } : {}) },
      next: { revalidate: REVALIDATE },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: await res.json() };
  } catch {
    return { ok: false, status: 0 };
  }
}

export const fetchPublicShop = (slug) => getJson(`/shops/${encodeURIComponent(slug)}`);
// q: { rsort, rpage } — หน้ารีวิว (ค่าที่ไม่รู้จักถูกตัดทิ้ง — URL แคชได้ไม่กี่แบบ)
const RSORTS = ["newest", "highest", "lowest", "photos"];
function reviewQuery(q = {}) {
  const p = new URLSearchParams();
  if (RSORTS.includes(q.rsort) && q.rsort !== "newest") p.set("rsort", q.rsort);
  const page = parseInt(q.rpage, 10);
  if (Number.isFinite(page) && page > 1 && page <= 1000) p.set("rpage", String(page));
  const s = p.toString();
  return s ? `?${s}` : "";
}
export const fetchPublicProduct = (id, q) => getJson(`/products/${encodeURIComponent(id)}${reviewQuery(q)}`);
export const fetchPublicSitemap = () => getJson(`/sitemap`);

// ภาษาที่ middleware.js เลือกไว้ (?lang= → Accept-Language → ไทย)
export async function pageLang() {
  const { headers } = await import("next/headers");
  const l = (await headers()).get("x-selene-page-lang");
  return isLang(l) ? l : "th";
}

// canonical + hreflang ของหน้าที่มีทุกภาษา (?lang=xx) · x-default = URL ไม่มีพารามิเตอร์
export function alternatesFor(path, lang) {
  const base = siteUrl() + path;
  const languages = { "x-default": base };
  for (const l of LANGS) languages[LANG_META[l].html] = `${base}?lang=${l}`;
  return { canonical: `${base}?lang=${lang}`, languages };
}

// ตัดคำอธิบายยาว ๆ ให้พอดี meta description
export function clip(text, n = 160) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s;
}

// ลิงก์ "เปิดในแอป" — ผ่านหน้าล็อกอินก่อนแล้วเปิดหน้านั้นต่อ (ดู components/pwa/DeepLink.jsx)
export const appLink = (kind, id, lang) => `/?${kind}=${encodeURIComponent(id)}&lang=${lang}`;

// params ของ Next ยังเป็น %xx อยู่สำหรับอักขระที่ไม่ใช่ ASCII (เช่น slug ภาษาไทย) — ถอดก่อนใช้ (ถอดไม่ได้ = ใช้ตามเดิม)
export function decodeParam(v) {
  try {
    return decodeURIComponent(String(v || ""));
  } catch {
    return String(v || "");
  }
}
