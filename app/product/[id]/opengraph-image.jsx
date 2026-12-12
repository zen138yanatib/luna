/* รูปพรีวิวตอนแชร์ลิงก์สินค้า: ชื่อ + ราคา (โทเคน) + คะแนน + รูปสินค้า */
import { OG_SIZE, loadImage, renderOg } from "@/lib/ogImage";
import { decodeParam, fetchPublicProduct } from "@/lib/publicMarket";

export const alt = "Selene market item";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }) {
  const id = decodeParam((await params).id);
  const r = await fetchPublicProduct(id);
  if (!r.ok) return renderOg({ eyebrow: "Moonlit Market", title: "Selene" });
  const { product, shop } = r.data;
  return renderOg({
    eyebrow: shop.name,
    title: product.title,
    price: product.price,
    rating: { avg: product.ratingAvg, count: product.ratingCount },
    image: await loadImage(product.images[0]),
  });
}
