/* =====================================================================
   middleware.js — เลือกภาษาของหน้าสาธารณะ (/shop/*, /product/*) ก่อนเรนเดอร์
   ---------------------------------------------------------------------
   ?lang=th|en|zh|ja → ไม่งั้นดู Accept-Language → ไม่ตรงเลย = ไทย
   ส่งต่อให้ server component ผ่าน request header "x-selene-page-lang"
   (app/layout.jsx ใช้ตั้ง <html lang> ให้ถูกตั้งแต่ HTML ที่ส่งออกไป — ดีต่อ SEO/โปรแกรมอ่านหน้าจอ)
   ===================================================================== */

import { NextResponse } from "next/server";
import { isLang, langFromAcceptLanguage } from "./lib/i18n";

// ---------- จำกัดความถี่ต่อผู้เยี่ยมชม (หน้าสาธารณะ) ----------
// หน้าเหล่านี้เรียก backend จาก server ของ Next — กันคนเดียวยิง /product/<สุ่ม> รัว ๆ จนเปลืองทั้งสองฝั่ง
// IP จาก X-Forwarded-For ตัวแรก (Caddy ตั้งให้ใหม่ทุกคำขอ ไม่เชื่อค่าที่ผู้ใช้ส่งมา) · ต่อเครื่อง frontend หนึ่งตัว
const WINDOW_MS = 60 * 1000;
const MAX_PER_WINDOW = Math.max(1, Number(process.env.PUBLIC_PAGE_RATE_MAX) || 120);
const hits = new Map(); // ip → { n, reset }
function limited(req) {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
  const t = Date.now();
  let h = hits.get(ip);
  if (!h || h.reset <= t) {
    if (hits.size > 20000) for (const [k, v] of hits) if (v.reset <= t) hits.delete(k);
    h = { n: 0, reset: t + WINDOW_MS };
    hits.set(ip, h);
  }
  return ++h.n > MAX_PER_WINDOW ? Math.ceil((h.reset - t) / 1000) : 0;
}

export function middleware(req) {
  const wait = limited(req);
  if (wait) return new NextResponse("Too many requests", { status: 429, headers: { "Retry-After": String(wait), "Content-Type": "text/plain" } });
  const q = req.nextUrl.searchParams.get("lang");
  const lang = isLang(q) ? q : langFromAcceptLanguage(req.headers.get("accept-language"));
  const headers = new Headers(req.headers);
  headers.set("x-selene-page-lang", lang);
  // (หน้าเหล่านี้ตอบ Cache-Control: no-store อยู่แล้ว — ไม่มีแคชระหว่างทางที่ต้องแยกตามภาษา)
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/shop/:path*", "/product/:path*"],
};
