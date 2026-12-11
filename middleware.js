/* =====================================================================
   middleware.js — เลือกภาษาของหน้าสาธารณะ (/shop/*, /product/*) ก่อนเรนเดอร์
   ---------------------------------------------------------------------
   ?lang=th|en|zh|ja → ไม่งั้นดู Accept-Language → ไม่ตรงเลย = ไทย
   ส่งต่อให้ server component ผ่าน request header "x-selene-page-lang"
   (app/layout.jsx ใช้ตั้ง <html lang> ให้ถูกตั้งแต่ HTML ที่ส่งออกไป — ดีต่อ SEO/โปรแกรมอ่านหน้าจอ)
   ===================================================================== */

import { NextResponse } from "next/server";
import { isLang, langFromAcceptLanguage } from "./lib/i18n";

export function middleware(req) {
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
