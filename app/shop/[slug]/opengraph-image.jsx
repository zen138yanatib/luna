/* รูปพรีวิวตอนแชร์ลิงก์ร้าน: ชื่อร้าน + คะแนน + รูปสินค้าชิ้นแรก */
import { OG_SIZE, loadImage, renderOg } from "@/lib/ogImage";
import { decodeParam, fetchPublicShop } from "@/lib/publicMarket";

export const alt = "Selene shop";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }) {
  const slug = decodeParam((await params).slug);
  const r = await fetchPublicShop(slug);
  if (!r.ok) return renderOg({ eyebrow: "Moonlit Market", title: "Selene" });
  const { shop, products } = r.data;
  const image = await loadImage(products.find((p) => p.images[0])?.images[0]);
  return renderOg({
    eyebrow: "Moonlit Market",
    title: shop.name,
    subtitle: shop.description,
    rating: { avg: shop.ratingAvg, count: shop.ratingCount },
    image,
  });
}
