/* robots.txt — หน้าสาธารณะ (หน้าแรก / ร้าน / สินค้า) ให้เก็บได้ · ไม่มีอะไรลับฝั่งหน้าเว็บ
   (API อยู่คนละ origin และตอบ no-store อยู่แล้ว) */
import { siteUrl } from "@/lib/publicMarket";

export default function robots() {
  const base = siteUrl();
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/offline.html", "/sw.js"] }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
