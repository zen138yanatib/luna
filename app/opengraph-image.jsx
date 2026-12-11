/* รูปพรีวิวตอนแชร์ลิงก์หน้าแรก — ตัวอักษรละตินล้วน (ไม่ผูกกับภาษาใดภาษาหนึ่ง และไม่ต้องโหลดฟอนต์เพิ่มตอน build) */
import { OG_SIZE, renderOg } from "@/lib/ogImage";

export const alt = "Selene — moonlit fortunes";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return renderOg({ eyebrow: "moonlit fortunes", title: "Tarot · Birth-date · Prayers", subtitle: "AI readings and a market of lucky things" });
}
