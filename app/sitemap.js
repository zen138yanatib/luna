/* sitemap.xml — หน้าแรก + ร้านที่อนุมัติ + สินค้าที่เปิดขาย (จาก /api/market/public/sitemap)
   สร้างใหม่ทุก 1 ชม. · backend ล่ม = มีแค่หน้าแรก (ไม่ทำให้ทั้ง sitemap พัง) */
import { fetchPublicSitemap, siteUrl } from "@/lib/publicMarket";

export const revalidate = 3600;

export default async function sitemap() {
  const base = siteUrl();
  const r = await fetchPublicSitemap();
  const shops = r.ok ? r.data.shops : [];
  const products = r.ok ? r.data.products : [];
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    ...shops.map((s) => ({ url: `${base}/shop/${encodeURIComponent(s.slug)}`, lastModified: s.updatedAt || undefined, changeFrequency: "weekly", priority: 0.7 })),
    ...products.map((p) => ({ url: `${base}/product/${encodeURIComponent(p.id)}`, lastModified: p.updatedAt || undefined, changeFrequency: "weekly", priority: 0.6 })),
  ];
}
