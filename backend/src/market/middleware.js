// =====================================================================
// market/middleware.js — ตรวจสิทธิ์ฝั่ง marketplace
// ---------------------------------------------------------------------
// "ผู้ขาย" ไม่ได้เป็น role แยก แต่คือ user ที่มีร้านสถานะ approved
// (role ยังเป็น user | admin เหมือนเดิม — แอดมินเปิดร้านเองได้ด้วย)
// ต้องวางต่อจาก middleware `auth` เสมอ เพราะใช้ req.user
// =====================================================================

import { shopByOwner, productById } from "./service.js";
import { SHOP_STATUS } from "./models.js";

const safe = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// แนบร้านของผู้ใช้ไว้ที่ req.shop (อาจเป็น null) — ใช้กับ route ที่ยังไม่ต้องอนุมัติ
export const loadOwnShop = safe(async (req, res, next) => {
  req.shop = await shopByOwner(req.user.email);
  next();
});

// ต้องมีร้านที่อนุมัติแล้ว — แยก error ให้ frontend บอกผู้ใช้ได้ถูกว่าติดอะไร
export const requireSeller = safe(async (req, res, next) => {
  const shop = await shopByOwner(req.user.email);
  if (!shop) return res.status(403).json({ error: "not_seller" });
  if (shop.status === SHOP_STATUS.PENDING) return res.status(403).json({ error: "shop_pending" });
  if (shop.status === SHOP_STATUS.SUSPENDED) return res.status(403).json({ error: "shop_suspended" });
  if (shop.status !== SHOP_STATUS.APPROVED) return res.status(403).json({ error: "shop_not_approved" });
  req.shop = shop;
  next();
});

// เจ้าของร้านที่เคยได้รับอนุมัติ (approved หรือถูกระงับ) — ร้านที่ถูกระงับยังต้อง
// ดูออเดอร์ค้าง จัดส่งของ และถอนเงินที่หาได้แล้ว แต่สร้าง/แก้สินค้าไม่ได้
export const requireShopOwner = safe(async (req, res, next) => {
  const shop = await shopByOwner(req.user.email);
  if (!shop) return res.status(403).json({ error: "not_seller" });
  if (![SHOP_STATUS.APPROVED, SHOP_STATUS.SUSPENDED].includes(shop.status)) {
    return res.status(403).json({ error: shop.status === SHOP_STATUS.PENDING ? "shop_pending" : "shop_not_approved" });
  }
  req.shop = shop;
  next();
});

// สำหรับ route ที่มี :productId — ต้องเป็นสินค้าของร้านตัวเองเท่านั้น (กัน IDOR)
// ตอบ 404 แทน 403 เพื่อไม่บอกว่า id นั้นมีอยู่จริงในร้านอื่น · ใช้ต่อจาก requireSeller
export const requireOwnProduct = safe(async (req, res, next) => {
  const p = await productById(req.params.productId);
  if (!p || p.shopId !== req.shop?.id) return res.status(404).json({ error: "product_not_found" });
  req.product = p;
  next();
});
