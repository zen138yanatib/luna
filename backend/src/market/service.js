// =====================================================================
// market/service.js — กฎทางธุรกิจทั้งหมดของ Marketplace (PostgreSQL, Lab 2–11)
// ---------------------------------------------------------------------
// routes.js เป็นแค่ชั้นแปลง HTTP ↔ ฟังก์ชันในไฟล์นี้ — ตรรกะทุกอย่างอยู่ที่นี่
// ผิดพลาด → throw MarketError(code, status) ให้ routes แปลงเป็น JSON
//
// กฎเรื่องเงิน (ห้ามละเมิด):
//   1. ทุกการเคลื่อนไหวของโทเคนอยู่ใน tx() และมีแถว ledger คู่กันเสมอ
//   2. แถวที่ถูกแก้ยอด/สต็อกต้อง lock ก่อน (FOR UPDATE) — กันสองคำขอแย่งกันตัดยอด
//   3. ยอดรวมต้องคงที่ (ดู moneyCheck) · ฐานข้อมูลมี CHECK กันยอดติดลบอีกชั้น
//   4. ราคาคิดฝั่งเซิร์ฟเวอร์เท่านั้น ไม่เชื่อตัวเลขจาก client
// =====================================================================

import * as db from "../pg/db.js";
import * as R from "../pg/repo.js";
import * as M from "./models.js";
import { MARKET_COMMISSION_RATE, calcMarketFee } from "../billing.js";
import * as SHIP from "./shipping.js";
import * as RET from "./returns.js";

const {
  SHOP_STATUS: SHOP,
  PRODUCT_STATUS: PST,
  ORDER_STATUS: OS,
  ESCROW_STATUS: ESC,
  DISPUTE_STATUS: DST,
  PAYOUT_STATUS: PAY,
  REPORT_STATUS: RPT,
  LEDGER_TYPE: LT,
} = M;

// ---------------------------------------------------------------------
// พื้นฐาน
// ---------------------------------------------------------------------

export class MarketError extends Error {
  constructor(code, status = 400, extra = undefined) {
    super(code);
    this.code = code;
    this.status = status;
    this.extra = extra;
  }
}
const fail = (code, status = 400, extra) => {
  throw new MarketError(code, status, extra);
};
const unwrap = (r) => (r.error ? fail(r.error) : r.value);
const isInt = Number.isInteger;

export const PLATFORM_ACCOUNT = "platform";
const HOUR = 60 * 60 * 1000;
export const AUTO_CANCEL_MS = 48 * HOUR; // ผู้ขายไม่รับใน 48 ชม. → ยกเลิก คืนเงิน
export const AUTO_COMPLETE_MS = 7 * 24 * HOUR; // ส่งมอบแล้วผู้ซื้อเงียบ 7 วัน → จบเอง
const MAX_PRODUCTS_PER_SHOP = 500;
const MAX_CART_LINES = 50;

const iso = (ms) => new Date(ms).toISOString();

const ledger = (c, entry) => R.addLedger(c, { id: M.newId("txn"), status: "done", ts: Date.now(), ...entry });
export const audit = (c, actor, action, target, detail = {}) => R.audit(c, actor, action, target, detail, M.newId("aud"));

// ชื่อที่แสดงต่อสาธารณะแบบปิดบางส่วน เช่น "ส***"
const mask = (name, email) => (name || email || "?").trim().charAt(0) + "***";

async function nameMap(c, emails) {
  const list = [...new Set(emails.filter(Boolean))];
  if (!list.length) return new Map();
  const rows = await c.q(`select email, name from users where email = any($1)`, [list]);
  return new Map(rows.map((r) => [r.email, r.name]));
}

// escape % _ \ สำหรับ ILIKE
const likeEsc = (s) => s.replace(/[\\%_]/g, (m) => "\\" + m);

// =====================================================================
// Lab 2 — สมัครเป็นผู้ขาย / เปิดร้าน / แอดมินอนุมัติ
// =====================================================================

export const shopByOwner = async (email, c = db) => R.fromRow("shops", await c.one(`select * from shops where owner_email = $1`, [email]));
export const shopBySlug = async (slug, c = db) => R.fromRow("shops", await c.one(`select * from shops where slug = $1`, [slug]));
export const shopById = (id, c = db) => R.get(c, "shops", id);

async function shopNameTaken(c, name, exceptId = null) {
  return !!(await c.one(`select 1 from shops where lower(name) = lower($1) and id is distinct from $2`, [name, exceptId]));
}

async function uniqueSlug(c, name) {
  const taken = new Set((await c.q(`select slug from shops`)).map((r) => r.slug));
  return M.makeSlug(name, (s) => taken.has(s));
}

export async function applyShop(user, input) {
  const v = unwrap(M.validateShopInput(input));
  return db.tx(async (t) => {
    const existing = R.fromRow("shops", await t.one(`select * from shops where owner_email = $1 for update`, [user.email]));
    if (existing && existing.status !== SHOP.REJECTED) fail("shop_exists", 409);
    if (await shopNameTaken(t, v.name, existing?.id)) fail("shop_name_taken", 409);

    // เคยโดนปฏิเสธ → แก้แล้วยื่นใหม่ในร้านเดิม (slug เดิม)
    if (existing) {
      const shop = await R.update(t, "shops", existing.id, { ...v, status: SHOP.PENDING, statusReason: "" });
      await audit(t, user.email, "shop.resubmit", shop.id);
      return shop;
    }
    const shop = await R.insert(t, "shops", M.createShop({ ownerEmail: user.email, ...v, slug: await uniqueSlug(t, v.name) }));
    await audit(t, user.email, "shop.apply", shop.id);
    return shop;
  });
}

// แก้ข้อมูลร้านตัวเอง (ชื่อ/คำอธิบาย/หมวด/บัญชีรับเงิน) — slug คงเดิมเพื่อไม่ให้ลิงก์เก่าเสีย
export async function updateOwnShop(shop, input) {
  if (!shop) fail("no_shop", 404);
  const v = unwrap(M.validateShopInput(input || {}, { partial: true }));
  if (input && "payoutInfo" in input) {
    v.payoutInfo = input.payoutInfo === null ? null : unwrap(M.validatePayoutInfo(input.payoutInfo));
  }
  if (!Object.keys(v).length) fail("nothing_to_update");
  if (v.name && (await shopNameTaken(db, v.name, shop.id))) fail("shop_name_taken", 409);
  return R.update(db, "shops", shop.id, v);
}

const SHOP_ACTIONS = {
  approve: { from: [SHOP.PENDING], to: SHOP.APPROVED },
  reject: { from: [SHOP.PENDING], to: SHOP.REJECTED, needReason: true },
  suspend: { from: [SHOP.APPROVED], to: SHOP.SUSPENDED, needReason: true },
  reinstate: { from: [SHOP.SUSPENDED], to: SHOP.APPROVED },
};

// แอดมินห้ามตัดสินเรื่องที่ตัวเองมีส่วนได้เสีย (ร้านของตัวเอง / ออเดอร์ที่ตัวเองเป็นผู้ซื้อ)
// — ต้องให้แอดมินคนอื่นทำ (หลักแบ่งแยกหน้าที่: กันอนุมัติถอนเงิน/ตัดสินข้อพิพาทให้ตัวเอง)
// ระบบที่มีแอดมินคนเดียว (เจ้าของทำเองทั้งหมด) ไม่มีใครทำแทนได้ → อนุญาต แต่ยังบันทึก audit ตามปกติ
export async function assertNoConflict(t, admin, { shopId, buyerEmail } = {}) {
  let conflict = !!buyerEmail && buyerEmail === admin.email;
  if (!conflict && shopId) {
    const s = await t.one(`select owner_email from shops where id = $1`, [shopId]);
    conflict = s?.owner_email === admin.email;
  }
  if (conflict && (await otherActiveAdmins(t, admin.email)) > 0) fail("conflict_of_interest", 403);
}
export async function otherActiveAdmins(c, email) {
  return (await c.one(`select count(*)::int as n from users where role = 'admin' and status = 'active' and deleted_at is null and email <> $1`, [email])).n;
}

export async function moderateShop(admin, shopId, action, reason = "") {
  const a = SHOP_ACTIONS[action] || fail("bad_action");
  const r = M.cleanText(reason).slice(0, 300);
  if (a.needReason && !r) fail("reason_required");
  return db.tx(async (t) => {
    const shop = (await R.get(t, "shops", shopId, { lock: true })) || fail("shop_not_found", 404);
    await assertNoConflict(t, admin, { shopId: shop.id });
    if (!a.from.includes(shop.status)) fail("bad_shop_status", 409, { status: shop.status });
    const patch = { status: a.to, statusReason: a.to === SHOP.APPROVED ? "" : r };
    if (action === "approve" && !shop.approvedAt) patch.approvedAt = M.nowISO();
    const out = await R.update(t, "shops", shop.id, patch);
    await audit(t, admin.email, `shop.${action}`, shop.id, { reason: r });
    return out;
  });
}

export async function listShops({ status } = {}) {
  const rows = await db.q(
    `select s.*, (select count(*) from products p where p.shop_id = s.id) as product_count
       from shops s ${status ? "where s.status = $1" : ""} order by s.created_at desc`,
    status ? [status] : []
  );
  return rows.map((row) => {
    const s = R.fromRow("shops", row);
    return { ...M.publicShop(s, { owner: true }), ownerEmail: s.ownerEmail, productCount: s.productCount };
  });
}

// =====================================================================
// Lab 3 — สินค้าของผู้ขาย
// =====================================================================

export const productById = (id, c = db) => R.get(c, "products", id);

// ---------------------------------------------------------------- ตัวเลือกสินค้า (Lab 14)
export const variantsOf = (productIds, c = db, { activeOnly = false } = {}) =>
  R.all(c, "product_variants", `product_id = any($1)${activeOnly ? " and status = 'active'" : ""}`, [productIds], "order by sort, created_at");

const publicVariant = (v) => ({ id: v.id, name: v.name, price: v.price, stock: v.stock, weightG: v.weightG ?? null, status: v.status });

// สินค้าที่มีตัวเลือก: ราคาบนการ์ด = ราคาต่ำสุด, สต็อก = รวมทุกตัวเลือก (null ถ้ามีตัวไหนไม่จำกัด)
// เก็บไว้ในแถวสินค้าด้วย เพื่อให้ค้นหา/เรียง/กรองราคาในแคตตาล็อกทำได้ในคำสั่งเดียว
async function syncProductFromVariants(t, productIds) {
  if (!productIds.length) return;
  await t.q(
    `update products p set
        has_variants = exists (select 1 from product_variants v where v.product_id = p.id and v.status = 'active'),
        price = coalesce((select min(v.price) from product_variants v where v.product_id = p.id and v.status = 'active'), p.price),
        stock = case
          when not exists (select 1 from product_variants v where v.product_id = p.id and v.status = 'active') then p.stock
          when exists (select 1 from product_variants v where v.product_id = p.id and v.status = 'active' and v.stock is null) then null
          else (select sum(v.stock) from product_variants v where v.product_id = p.id and v.status = 'active') end,
        updated_at = now()
      where p.id = any($1) and (p.has_variants or exists (select 1 from product_variants v where v.product_id = p.id))`,
    [productIds]
  );
}

// แทนที่ตัวเลือกทั้งชุดตามที่ผู้ขายส่งมา: มี id = แก้ / ไม่มี id = เพิ่ม / ไม่อยู่ในรายการ = ลบ
// (order_items เก็บชื่อ/ราคาเป็น snapshot ไว้แล้ว ลบตัวเลือกได้โดยประวัติไม่เสีย)
async function replaceVariants(t, productId, list) {
  const existing = new Map((await variantsOf([productId], t)).map((v) => [v.id, v]));
  for (const v of list) if (v.id && !existing.has(v.id)) fail("variant_not_found", 404);
  const keep = new Set(list.filter((v) => v.id).map((v) => v.id));
  for (const id of existing.keys()) if (!keep.has(id)) await t.q(`delete from product_variants where id = $1`, [id]);
  // ตั้งชื่อชั่วคราวก่อน กันชน unique index เวลาสลับชื่อกันระหว่างตัวเลือก
  for (const id of keep) await t.q(`update product_variants set name = id where id = $1`, [id]);
  for (const [i, v] of list.entries()) {
    if (v.id) {
      await t.q(`update product_variants set name = $2, price = $3, stock = $4, sort = $5, weight_g = $6, status = 'active' where id = $1`, [
        v.id,
        v.name,
        v.price,
        v.stock,
        i,
        v.weightG,
      ]);
    } else {
      await R.insert(t, "product_variants", { id: M.newId("var"), productId, name: v.name, price: v.price, stock: v.stock, weightG: v.weightG, sort: i, status: "active" });
    }
  }
  if (!list.length) await t.q(`update products set has_variants = false where id = $1`, [productId]);
  await syncProductFromVariants(t, [productId]);
}

// imageExists: ฟังก์ชันจาก uploads.js — กันการอ้างไฟล์ที่ไม่ได้อัปโหลดจริง
export async function createProductFor(shop, input, { imageExists = () => true } = {}) {
  const { variants, ...v } = unwrap(M.validateProductInput(input));
  if (!v.images.every(imageExists)) fail("image_not_found");
  const n = (await db.one(`select count(*)::int as n from products where shop_id = $1`, [shop.id])).n;
  if (n >= MAX_PRODUCTS_PER_SHOP) fail("too_many_products", 409);
  return db.tx(async (t) => {
    const p = await R.insert(t, "products", M.createProduct({ shopId: shop.id, ...v }));
    if (variants?.length) await replaceVariants(t, p.id, variants);
    return R.get(t, "products", p.id);
  });
}

export async function updateProduct(product, input, { imageExists = () => true } = {}) {
  if (product.status === PST.REMOVED) fail("product_removed", 403);
  const { variants, ...v } = unwrap(M.validateProductInput(input || {}, { partial: true }));
  if (!Object.keys(v).length && variants === undefined) fail("nothing_to_update");
  if (v.images && !v.images.every(imageExists)) fail("image_not_found");
  return db.tx(async (t) => {
    if (Object.keys(v).length) await R.update(t, "products", product.id, v);
    if (variants !== undefined) await replaceVariants(t, product.id, variants);
    else if (product.hasVariants && ("price" in v || "stock" in v)) await syncProductFromVariants(t, [product.id]);
    return R.get(t, "products", product.id);
  });
}

// สินค้า + ตัวเลือก ในรูปแบบที่ส่งให้ client
export async function productWithVariants(p, c = db, { activeOnly = true } = {}) {
  if (!p) return null;
  const vs = p.hasVariants || !activeOnly ? await variantsOf([p.id], c, { activeOnly }) : [];
  return { ...M.publicProduct(p), variants: vs.map(publicVariant) };
}

// ลบได้เฉพาะสินค้าที่ยังไม่เคยมีคนซื้อ — ถ้าเคยขายแล้วให้ "ซ่อน" แทน (ออเดอร์เก่ายังอ้างถึง)
export async function deleteProduct(product) {
  if (await db.one(`select 1 from order_items where product_id = $1 limit 1`, [product.id])) fail("product_has_orders", 409);
  await R.remove(db, "products", product.id);
  return { images: product.images };
}

export async function listOwnProducts(shop) {
  const ps = await R.all(db, "products", "shop_id = $1", [shop.id], "order by created_at desc");
  const vs = await variantsOf(ps.map((p) => p.id));
  return ps.map((p) => ({ ...M.publicProduct(p), variants: vs.filter((v) => v.productId === p.id).map(publicVariant) }));
}

// =====================================================================
// Lab 4 — แคตตาล็อก / ค้นหา / หน้าสินค้า / หน้าร้าน
// =====================================================================

const isListed = (p, shop) => !!p && p.status === PST.ACTIVE && shop?.status === SHOP.APPROVED;
const toInt = (v, def) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : def;
};

const SORT_SQL = {
  new: "p.created_at desc, p.id",
  price_asc: "p.price asc, p.created_at desc",
  price_desc: "p.price desc, p.created_at desc",
  popular: "p.sold_count desc, p.created_at desc",
  rating: "p.rating_avg desc, p.rating_count desc, p.created_at desc",
};

export async function searchProducts(query = {}) {
  const text = M.cleanText(String(query.q || "")).toLowerCase().slice(0, 100);
  const terms = text ? text.split(" ").slice(0, 8) : [];
  const sort = SORT_SQL[query.sort] ? query.sort : "new";
  const limit = Math.min(48, Math.max(1, toInt(query.limit, 24)));
  const page = Math.max(1, toInt(query.page, 1));

  const where = [`p.status = 'active'`, `s.status = 'approved'`];
  const params = [];
  const add = (sql, v) => {
    params.push(v);
    where.push(sql.replace("?", `$${params.length}`));
  };
  if (M.CATEGORY_KEYS.includes(query.category)) add("p.category = ?", query.category);
  if (Object.values(M.PRODUCT_TYPE).includes(query.type)) add("p.type = ?", query.type);
  if (toInt(query.min, null) !== null) add("p.price >= ?", toInt(query.min, 0));
  if (toInt(query.max, null) !== null) add("p.price <= ?", toInt(query.max, 0));
  if (query.shop) add("s.slug = ?", String(query.shop));
  for (const term of terms) {
    params.push(`%${likeEsc(term)}%`);
    const n = `$${params.length}`;
    where.push(`(p.title ilike ${n} or p.description ilike ${n} or s.name ilike ${n})`);
  }
  params.push(limit, (page - 1) * limit);
  const rows = await db.q(
    `select p.*, s.name as shop_name, s.slug as shop_slug, count(*) over() as total_count
       from products p join shops s on s.id = p.shop_id
      where ${where.join(" and ")}
      order by ${SORT_SQL[sort]}
      limit $${params.length - 1} offset $${params.length}`,
    params
  );
  const total = rows[0]?.total_count ?? 0;
  const items = rows.map((row) => {
    const p = R.fromRow("products", row);
    return { ...M.publicProduct(p), shop: { id: p.shopId, name: row.shop_name, slug: row.shop_slug } };
  });
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)), limit, sort };
}

function publicReview(r, names) {
  return { id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt, buyer: mask(names.get(r.buyerEmail), r.buyerEmail) };
}
async function publicReviews(c, reviews) {
  const names = await nameMap(c, reviews.map((r) => r.buyerEmail));
  return reviews.map((r) => publicReview(r, names));
}

// สิทธิ์แอดมินในตลาด — ต้องผ่าน 2FA แล้วถ้าระบบบังคับ (adminMfaPending ตั้งโดย market/routes.js)
const isActiveAdmin = (u) => u?.role === "admin" && !u.adminMfaPending;
const viewerCanSeeHidden = (viewer, shop) => !!viewer && (isActiveAdmin(viewer) || shop?.ownerEmail === viewer.email);

export async function getProductView(productId, viewer = null) {
  const p = await productById(productId);
  const shop = p && (await shopById(p.shopId));
  if (!p || (!isListed(p, shop) && !viewerCanSeeHidden(viewer, shop))) fail("product_not_found", 404);
  const reviews = await R.all(db, "reviews", "shop_id = $1 and product_ids @> jsonb_build_array($2::text)", [shop.id, p.id], "order by created_at desc limit 20");
  return {
    product: await productWithVariants(p),
    shop: M.publicShop(shop),
    reviews: await publicReviews(db, reviews),
    isOwner: !!viewer && shop.ownerEmail === viewer.email,
  };
}

export async function getShopView(slug, viewer = null) {
  const shop = await shopBySlug(String(slug));
  if (!shop || (shop.status !== SHOP.APPROVED && !viewerCanSeeHidden(viewer, shop))) fail("shop_not_found", 404);
  const products = shop.status === SHOP.APPROVED ? await R.all(db, "products", "shop_id = $1 and status = 'active'", [shop.id], "order by created_at desc") : [];
  const reviews = await R.all(db, "reviews", "shop_id = $1", [shop.id], "order by created_at desc limit 20");
  return { shop: M.publicShop(shop), products: products.map(M.publicProduct), reviews: await publicReviews(db, reviews) };
}

// =====================================================================
// Lab 5 — ตะกร้า (เก็บฝั่งเซิร์ฟเวอร์ ราคาคำนวณใหม่ทุกครั้ง)
// =====================================================================

export async function getCartItems(email, c = db) {
  return (await c.q(`select product_id, variant_id, qty from cart_items where email = $1 order by added_at, line_key`, [email])).map((r) => ({
    productId: r.product_id,
    variantId: r.variant_id,
    qty: r.qty,
  }));
}

const lineKey = (productId, variantId) => `${productId}:${variantId || ""}`;

async function normalizeCartItems(c, items) {
  if (!Array.isArray(items) || items.length > MAX_CART_LINES) fail("bad_cart");
  const [lo, hi] = M.LIMITS.qtyPerItem;
  for (const it of items) {
    if (typeof it?.productId !== "string" || !isInt(it.qty)) fail("bad_cart_item");
    if (it.variantId != null && typeof it.variantId !== "string") fail("bad_cart_item");
    if (it.qty < lo || it.qty > hi) fail("bad_qty");
  }
  const exists = new Set((await c.q(`select id from products where id = any($1)`, [items.map((i) => i.productId)])).map((r) => r.id));
  const variantOwner = new Map(
    (await c.q(`select id, product_id from product_variants where id = any($1)`, [items.map((i) => i.variantId).filter(Boolean)])).map((r) => [r.id, r.product_id])
  );
  const merged = new Map();
  for (const it of items) {
    if (!exists.has(it.productId)) continue; // สินค้าไม่มีอยู่จริง → ทิ้งเงียบ ๆ
    if (it.variantId && variantOwner.get(it.variantId) !== it.productId) continue; // ตัวเลือกไม่ใช่ของสินค้านี้
    const k = lineKey(it.productId, it.variantId);
    const prev = merged.get(k);
    merged.set(k, { productId: it.productId, variantId: it.variantId || null, qty: Math.min(hi, (prev?.qty || 0) + it.qty) });
  }
  return [...merged.values()];
}

export async function setCart(user, items) {
  await db.tx(async (t) => {
    const clean = await normalizeCartItems(t, items);
    await t.q(`delete from cart_items where email = $1`, [user.email]);
    for (const it of clean) {
      await t.q(`insert into cart_items (email, product_id, variant_id, qty) values ($1,$2,$3,$4)`, [user.email, it.productId, it.variantId, it.qty]);
    }
  });
  return quoteCart(user);
}

export async function addToCart(user, productId, qty = 1, variantId = null) {
  const p = await productById(productId);
  if (!p) return quoteCart(user); // ไม่มีสินค้า → ไม่ทำอะไร
  if (variantId && !(await db.one(`select 1 from product_variants where id = $1 and product_id = $2`, [variantId, productId]))) {
    fail("variant_not_found", 404);
  }
  await db.q(
    `insert into cart_items (email, product_id, variant_id, qty) values ($1,$2,$3,$4)
     on conflict (email, line_key) do update set qty = least($5, cart_items.qty + excluded.qty)`,
    [user.email, productId, variantId || null, Math.min(qty, M.LIMITS.qtyPerItem[1]), M.LIMITS.qtyPerItem[1]]
  );
  return quoteCart(user);
}

export async function removeFromCart(user, productId, variantId = null) {
  await db.q(`delete from cart_items where email = $1 and line_key = $2`, [user.email, lineKey(productId, variantId)]);
  return quoteCart(user);
}

// แจกแจงตะกร้าเป็นกลุ่มตามร้าน (1 ร้าน = 1 ออเดอร์) พร้อมบอกปัญหาของแต่ละรายการ
export async function quoteCart(user, c = db) {
  const rows = await c.q(
    `select ci.product_id, ci.variant_id, ci.qty, to_jsonb(p) as p, to_jsonb(s) as s, to_jsonb(v) as v
       from cart_items ci
       left join products p on p.id = ci.product_id
       left join shops s on s.id = p.shop_id
       left join product_variants v on v.id = ci.variant_id
      where ci.email = $1 order by ci.added_at, ci.line_key`,
    [user.email]
  );
  const groups = new Map();
  let problems = 0;
  let count = 0;
  for (const row of rows) {
    // to_jsonb ให้ timestamp เป็น string อยู่แล้ว — แปลงชื่อคอลัมน์เป็น camelCase ด้วย fromRow
    const p = row.p ? R.fromRow("products", row.p) : null;
    const shop = row.s ? R.fromRow("shops", row.s) : null;
    const variant = row.v ? R.fromRow("product_variants", row.v) : null;
    const qty = row.qty;
    count += qty;
    // สินค้ามีตัวเลือก → สต็อกและราคาดูที่ตัวเลือกที่เลือก
    const stock = variant ? variant.stock : p?.stock;
    let problem = null;
    if (!isListed(p, shop)) problem = "unavailable";
    else if (shop.ownerEmail === user.email) problem = "own_product";
    else if (p.hasVariants && !variant) problem = "choose_variant";
    else if (variant && variant.status !== "active") problem = "unavailable";
    else if (stock === 0) problem = "out_of_stock";
    else if (stock !== null && stock !== undefined && qty > stock) problem = "insufficient_stock";
    if (problem) problems++;

    const key = shop?.id || "_unavailable";
    if (!groups.has(key)) groups.set(key, { shop: shop ? M.publicShop(shop) : null, items: [], subtotal: 0, needsShipping: false, weightG: 0 });
    const g = groups.get(key);
    const unitPrice = variant ? variant.price : p?.price ?? 0;
    g.items.push({
      productId: row.product_id,
      variantId: row.variant_id,
      variantName: variant?.name ?? null,
      qty,
      product: p ? M.publicProduct(p) : null,
      unitPrice,
      lineTotal: unitPrice * qty,
      available: stock ?? null,
      problem,
    });
    if (!problem) {
      g.subtotal += unitPrice * qty;
      if (p.type === M.PRODUCT_TYPE.PRODUCT) {
        g.needsShipping = true;
        g.weightG += (variant?.weightG ?? p.weightG ?? SHIP.DEFAULT_WEIGHT_G) * qty;
      }
    }
  }
  const list = [...groups.values()].map((g) => ({
    ...g,
    ok: g.items.every((i) => !i.problem),
    shippingOptions: g.needsShipping ? SHIP.shippingOptions(g.weightG, g.subtotal) : [],
  }));
  return { groups: list, total: list.reduce((s, g) => s + g.subtotal, 0), count, problems };
}

// =====================================================================
// Lab 6 — Checkout ด้วยกระเป๋าโทเคน (พักเงินใน escrow)
// =====================================================================

async function findByIdempotency(c, email, key) {
  return R.orderFromRow(await c.one(`select * from orders where buyer_email = $1 and idempotency_key = $2`, [email, key]));
}

export async function checkout(user, { shopId, shipping, addressId, shippingMethod, saveAddress, note, idempotencyKey } = {}) {
  const key = typeof idempotencyKey === "string" ? idempotencyKey.trim() : "";
  if (key.length < 8 || key.length > 100) fail("idempotency_key_required");

  // กดซ้ำ / เน็ตหลุดแล้วยิงใหม่ด้วย key เดิม → คืนออเดอร์เดิม ไม่ตัดเงินซ้ำ
  const prev = await findByIdempotency(db, user.email, key);
  if (prev) return { order: prev, replay: true };

  let saveAfter = null;
  try {
    const out = await db.tx(async (t) => {
      const wallet = await R.lockWallet(t, user.email); // lock กระเป๋าก่อน — คำขอซ้อนของคนเดียวกันต้องรอคิว
      // ตรวจ key ซ้ำอีกรอบ "หลัง" ได้ lock: คำขอที่มาพร้อมกันผ่านการตรวจด้านบนได้หมด
      // ตัวที่รอคิวอยู่ต้องเห็นออเดอร์ที่ตัวแรกเพิ่งสร้าง แทนที่จะไปเจอตะกร้าว่าง
      const raced = await findByIdempotency(t, user.email, key);
      if (raced) return { order: raced, replay: true };

      const quote = await quoteCart(user, t);
      const group = quote.groups.find((g) => g.shop?.id === shopId);
      if (!group) fail("cart_empty_for_shop");
      const bad = group.items.filter((i) => i.problem);
      if (bad.length) {
        fail("cart_has_problems", 409, { items: bad.map(({ productId, variantId, problem, available }) => ({ productId, variantId, problem, available })) });
      }

      // ที่อยู่: เลือกจากสมุดที่อยู่ (addressId) หรือกรอกใหม่ (shipping) — เก็บเป็น snapshot ในออเดอร์
      let ship = null;
      let method = null;
      let shipFee = 0;
      if (group.needsShipping) {
        if (addressId) {
          const a = (await SHIP.getAddress(user.email, String(addressId), t)) || fail("address_not_found", 404);
          ship = SHIP.snapshot(a);
        } else {
          ship = SHIP.snapshot(unwrap(SHIP.validateAddress(shipping)));
        }
        method = shippingMethod || "standard";
        if (!SHIP.SHIPPING_METHODS.includes(method)) fail("bad_shipping_method");
        shipFee = SHIP.shippingFee(method, group.weightG, group.subtotal);
      }
      const cleanNote = M.cleanText(note ?? "", { multiline: true }).slice(0, 500);

      // lock สินค้าและตัวเลือกตามลำดับ id (กัน deadlock) แล้วตรวจสต็อกซ้ำหลัง lock
      const ids = [...new Set(group.items.map((i) => i.productId))].sort();
      const variantIds = group.items.map((i) => i.variantId).filter(Boolean).sort();
      const locked = new Map(
        (await t.q(`select * from products where id = any($1) order by id for update`, [ids])).map((r) => [r.id, R.fromRow("products", r)])
      );
      const lockedV = new Map(
        (await t.q(`select * from product_variants where id = any($1) order by id for update`, [variantIds])).map((r) => [r.id, R.fromRow("product_variants", r)])
      );
      const lines = group.items.map((i) => {
        const product = locked.get(i.productId);
        const variant = i.variantId ? lockedV.get(i.variantId) : null;
        if (!product || product.status !== PST.ACTIVE) fail("cart_has_problems", 409);
        if (product.hasVariants && (!variant || variant.status !== "active")) fail("cart_has_problems", 409);
        const stock = variant ? variant.stock : product.stock;
        if (stock !== null && stock < i.qty) fail("insufficient_stock", 409, { productId: product.id, variantId: i.variantId });
        return { product, variant, qty: i.qty };
      });

      const { order, items } = M.createOrder({
        buyerEmail: user.email,
        shopId,
        items: lines,
        commissionRate: MARKET_COMMISSION_RATE,
        calcFee: (s) => calcMarketFee(s, MARKET_COMMISSION_RATE),
        shipping: ship,
        shippingMethod: method,
        shippingFee: shipFee,
        note: cleanNote,
        idempotencyKey: key,
        defaultWeightG: SHIP.DEFAULT_WEIGHT_G,
      });
      const pay = order.escrow.amount; // ค่าสินค้า + ค่าส่ง
      if (wallet.balance < pay) fail("insufficient_tokens", 402, { need: pay, balance: wallet.balance });

      // ทุกอย่างด้านล่างเกิดพร้อมกัน — ถ้าบรรทัดไหน throw จะ ROLLBACK ทั้งหมด
      await R.addToWallet(t, user.email, -pay);
      for (const { product, variant, qty } of lines) {
        if (variant) {
          if (variant.stock !== null) await t.q(`update product_variants set stock = stock - $2 where id = $1`, [variant.id, qty]);
        } else if (product.stock !== null) {
          await t.q(`update products set stock = stock - $2, updated_at = now() where id = $1`, [product.id, qty]);
        }
      }
      await syncProductFromVariants(t, lines.filter((l) => l.variant).map((l) => l.product.id));
      order.autoCancelAt = iso(Date.now() + AUTO_CANCEL_MS);
      const saved = await R.insertOrder(t, order);
      for (const it of items) await R.insert(t, "order_items", it);
      await ledger(t, { email: user.email, type: LT.HOLD, tokens: -pay, orderId: order.id });
      await t.q(`delete from cart_items where email = $1 and line_key = any($2)`, [user.email, group.items.map((i) => lineKey(i.productId, i.variantId))]);
      await audit(t, user.email, "order.checkout", order.id, { amount: pay, shipping: shipFee, shopId });
      // ติ๊ก "บันทึกที่อยู่นี้" ตอนกรอกใหม่ → เพิ่มเข้าสมุดที่อยู่ (หลังจ่ายสำเร็จเท่านั้น)
      if (ship && !addressId && saveAddress === true) saveAfter = shipping;
      return { order: saved, replay: false };
    });
    if (saveAfter) await SHIP.saveAddress(user.email, saveAfter).catch(() => {}); // สมุดเต็ม/ซ้ำ ไม่กระทบออเดอร์
    return out;
  } catch (err) {
    // สองคำขอ key เดียวกันมาพร้อมกัน: ตัวที่สองชน UNIQUE → คืนออเดอร์ของตัวแรก
    if (err?.code === db.PG.UNIQUE) {
      const o = await findByIdempotency(db, user.email, key);
      if (o) return { order: o, replay: true };
    }
    throw err;
  }
}

// =====================================================================
// Lab 7 — วงจรชีวิตออเดอร์
// =====================================================================

function rolesFor(order, user, shop) {
  const roles = new Set();
  if (!user) return roles;
  if (order.buyerEmail === user.email) roles.add("buyer");
  if (shop?.ownerEmail === user.email) roles.add("seller");
  if (isActiveAdmin(user)) roles.add("admin");
  return roles;
}

// ปล่อยเงินให้ผู้ขาย: escrow → ยอดร้าน (หลังหักค่าคอม) + ค่าคอมเข้าแพลตฟอร์ม
export async function releaseEscrow(t, order) {
  if (![ESC.HELD, ESC.FROZEN].includes(order.escrow.status)) fail("escrow_not_held", 409);
  await R.addToShop(t, order.shopId, order.sellerNet);
  await ledger(t, { shopId: order.shopId, type: LT.RELEASE, tokens: order.sellerNet, orderId: order.id });
  if (order.fee > 0) await ledger(t, { account: PLATFORM_ACCOUNT, type: LT.FEE, tokens: order.fee, orderId: order.id });
  await t.q(`update products p set sold_count = p.sold_count + i.qty from order_items i where i.order_id = $1 and p.id = i.product_id`, [order.id]);
  return { status: ESC.RELEASED, amount: order.escrow.amount };
}

// คืนเงินผู้ซื้อ: escrow → กระเป๋าผู้ซื้อ และคืนสต็อก
export async function refundEscrow(t, order) {
  if (![ESC.HELD, ESC.FROZEN].includes(order.escrow.status)) fail("escrow_not_held", 409);
  await R.addToWallet(t, order.buyerEmail, order.escrow.amount);
  await ledger(t, { email: order.buyerEmail, type: LT.REFUND, tokens: order.escrow.amount, orderId: order.id });
  await restockOrder(t, order.id);
  return { status: ESC.REFUNDED, amount: order.escrow.amount };
}

// คืนสต็อกของทุกรายการในออเดอร์ (ทั้งแบบมีตัวเลือกและไม่มี) — itemQty: Map(orderItemId → qty) ถ้าคืนบางส่วน
export async function restockOrder(t, orderId, itemQty = null) {
  const items = await R.all(t, "order_items", "order_id = $1", [orderId]);
  const touched = new Set();
  for (const it of items) {
    const qty = itemQty ? itemQty.get(it.id) || 0 : it.qty;
    if (!qty) continue;
    if (it.variantId) {
      const v = await t.one(`update product_variants set stock = stock + $2 where id = $1 and stock is not null returning product_id`, [it.variantId, qty]);
      if (v) touched.add(v.product_id);
    } else {
      await t.q(`update products set stock = stock + $2, updated_at = now() where id = $1 and stock is not null and not has_variants`, [it.productId, qty]);
    }
  }
  await syncProductFromVariants(t, [...touched]);
}

// เปลี่ยนสถานะ + ผลข้างเคียง — ต้องเรียกภายใน tx กับออเดอร์ที่ lock แล้ว
// extra = ข้อมูลที่บันทึกใน history (เช่น note) · orderPatch = ฟิลด์ออเดอร์ที่แก้พร้อมกัน (เช่น trackingNo)
async function applyTransition(t, order, to, actor, extra = {}, orderPatch = {}) {
  if (!M.canTransition(order.status, to)) fail("bad_transition", 409, { from: order.status, to });
  const now = Date.now();
  const patch = {
    status: to,
    history: [...order.history, { status: to, at: iso(now), by: actor, ...extra }],
    autoCancelAt: to === OS.PAID ? order.autoCancelAt : null,
    autoCompleteAt: to === OS.DELIVERED ? iso(now + AUTO_COMPLETE_MS) : null,
  };
  if (to === OS.COMPLETED) patch.escrow = await releaseEscrow(t, order);
  if (to === OS.CANCELLED) patch.escrow = await refundEscrow(t, order);
  if (to === OS.DISPUTED) patch.escrow = { status: ESC.FROZEN, amount: order.escrow.amount };
  return R.updateOrder(t, order.id, { ...patch, ...orderPatch });
}

// การกระทำที่ผู้ใช้ทำได้ผ่าน POST /orders/:id/:action
const ORDER_ACTIONS = {
  accept: { by: ["seller"], to: OS.ACCEPTED },
  ship: { by: ["seller"], to: OS.SHIPPED, check: (o) => o.needsShipping || fail("not_shippable", 409) },
  start: { by: ["seller"], to: OS.IN_SERVICE, check: (o) => !o.needsShipping || fail("needs_shipping", 409) },
  deliver: { by: ["seller"], to: OS.DELIVERED },
  complete: { by: ["buyer"], to: OS.COMPLETED },
  // ผู้ซื้อยกเลิกได้เฉพาะก่อนผู้ขายรับ / ผู้ขายยกเลิกได้ก่อนส่งของ (state machine กันไว้)
  cancel: {
    by: ["buyer", "seller"],
    to: OS.CANCELLED,
    check: (o, roles) => roles.has("seller") || o.status === OS.PAID || fail("buyer_cannot_cancel", 409),
  },
};
export const ORDER_ACTION_NAMES = Object.keys(ORDER_ACTIONS);

export async function actOnOrder(user, orderId, action, body = {}) {
  const def = ORDER_ACTIONS[action] || fail("bad_action", 404);
  return db.tx(async (t) => {
    const order = await R.getOrder(t, orderId, { lock: true });
    const shop = order && (await shopById(order.shopId, t));
    const roles = order ? rolesFor(order, user, shop) : new Set();
    if (!order || !(roles.has("buyer") || roles.has("seller"))) fail("order_not_found", 404);
    if (!def.by.some((r) => roles.has(r))) fail("forbidden", 403);
    def.check?.(order, roles);
    if (def.to === OS.COMPLETED && (await RET.activeReturnFor(order.id, t))) fail("return_in_progress", 409);

    const extra = {};
    const orderPatch = {};
    const note = M.cleanText(body.note ?? "").slice(0, 300);
    if (note) extra.note = note;
    if (action === "ship") {
      // ต้องมีบริษัทขนส่ง + เลขพัสดุเสมอ — เป็นหลักฐานคุ้มครองผู้ซื้อ และใช้ตัดสินข้อพิพาท
      const tr = unwrap(SHIP.validateTracking(body));
      orderPatch.carrier = tr.carrier;
      orderPatch.trackingNo = tr.trackingNo;
    }
    return applyTransition(t, order, def.to, user.email, extra, orderPatch);
  });
}

// ปุ่มที่ควรแสดงให้ผู้ใช้คนนี้ (frontend ไม่ต้องเดากฎเอง)
function availableActions(order, roles, { hasDispute, hasReview, ret }) {
  const out = ORDER_ACTION_NAMES.filter((name) => {
    const d = ORDER_ACTIONS[name];
    if (!d.by.some((r) => roles.has(r)) || !M.canTransition(order.status, d.to)) return false;
    try {
      d.check?.(order, roles);
      return true;
    } catch {
      return false;
    }
  });
  const activeReturn = ret && RET.ACTIVE.includes(ret.status);
  if (activeReturn) {
    const i = out.indexOf("complete");
    if (i >= 0) out.splice(i, 1);
  }
  if (roles.has("buyer") && M.canTransition(order.status, OS.DISPUTED) && !hasDispute && !activeReturn) out.push("dispute");
  if (roles.has("buyer") && order.status === OS.DELIVERED && (!ret || ret.status === "cancelled")) out.push("return");
  if (roles.has("buyer") && order.status === OS.COMPLETED && !hasReview) out.push("review");
  return out;
}

// โหลดข้อมูลประกอบของหลายออเดอร์ทีเดียว (กัน N+1 query)
// rolesOf(order, shop) → Set ของบทบาทผู้ดู
async function orderViews(c, orders, rolesOf) {
  if (!orders.length) return [];
  const ids = orders.map((o) => o.id);
  const items = await R.all(c, "order_items", "order_id = any($1)", [ids], "order by id");
  const shops = new Map((await R.all(c, "shops", "id = any($1)", [[...new Set(orders.map((o) => o.shopId))]])).map((s) => [s.id, s]));
  const reviews = new Map((await R.all(c, "reviews", "order_id = any($1)", [ids])).map((r) => [r.orderId, r]));
  const disputes = new Map((await R.all(c, "disputes", "order_id = any($1)", [ids])).map((d) => [d.orderId, d]));
  const names = await nameMap(c, [...orders.map((o) => o.buyerEmail), ...[...reviews.values()].map((r) => r.buyerEmail)]);
  const returns = await RET.returnsForOrders(ids, c);

  return orders.map((order) => {
    const shop = shops.get(order.shopId);
    const roles = rolesOf(order, shop);
    const { idempotencyKey, buyerEmail, ...rest } = order;
    const review = reviews.get(order.id);
    const dispute = disputes.get(order.id) || null;
    const ret = returns.get(order.id) || null;
    const view = {
      ...rest,
      total: order.subtotal + (order.shippingFee || 0),
      tracking: SHIP.trackingInfo(order),
      items: items.filter((i) => i.orderId === order.id),
      shop: shop ? { id: shop.id, name: shop.name, slug: shop.slug } : null,
      buyer: mask(names.get(buyerEmail), buyerEmail),
      review: review ? publicReview(review, names) : null,
      dispute,
      return: ret ? { ...ret, buyerEmail: undefined, actions: RET.returnActions(ret, roles), tracking: ret.returnTrackingNo ? SHIP.trackingInfo({ carrier: ret.returnCarrier, trackingNo: ret.returnTrackingNo }) : null } : null,
      roles: [...roles],
      actions: availableActions(order, roles, { hasDispute: !!dispute, hasReview: !!review, ret }),
    };
    if (roles.has("admin")) view.buyerEmail = buyerEmail;
    return view;
  });
}

const ADMIN = new Set(["admin"]);
export async function orderView(order, roles = new Set(), c = db) {
  return (await orderViews(c, [order], () => roles))[0];
}

export async function getOrder(user, orderId) {
  const order = await R.getOrder(db, orderId);
  const shop = order && (await shopById(order.shopId));
  const roles = order ? rolesFor(order, user, shop) : new Set();
  if (!order || !roles.size) fail("order_not_found", 404);
  return (await orderViews(db, [order], () => roles))[0];
}

export async function listBuyerOrders(user) {
  const orders = await R.ordersWhere(db, "buyer_email = $1", [user.email]);
  return orderViews(db, orders, () => new Set(["buyer"]));
}

export async function listShopOrders(shop, user, { status } = {}) {
  const orders = await R.ordersWhere(db, status ? "shop_id = $1 and status = $2" : "shop_id = $1", status ? [shop.id, status] : [shop.id]);
  return orderViews(db, orders, (o, s) => rolesFor(o, user, s));
}

// งานตามเวลา — เรียกทุกนาทีจาก server.js (ส่ง now เข้ามาได้เพื่อเทสต์)
export async function sweepOrders(now = Date.now()) {
  const due = await db.q(
    `select id from orders
      where (status = 'paid' and auto_cancel_at <= $1) or (status = 'delivered' and auto_complete_at <= $1)`,
    [new Date(now).toISOString()]
  );
  let done = 0;
  for (const { id } of due) {
    try {
      await db.tx(async (t) => {
        const o = await R.getOrder(t, id, { lock: true });
        if (o.status === OS.PAID) await applyTransition(t, o, OS.CANCELLED, "system", { note: "auto_cancel_unaccepted" });
        else if (o.status === OS.DELIVERED) await applyTransition(t, o, OS.COMPLETED, "system", { note: "auto_complete" });
      });
      done++;
    } catch (err) {
      console.error("sweepOrders", id, err.message);
    }
  }
  return done;
}

// =====================================================================
// Lab 8 — ค่าคอม / ยอดร้าน / คำขอถอนเงิน
// =====================================================================

export async function requestPayout(shop, user, amount) {
  const [lo, hi] = M.LIMITS.payout;
  if (!isInt(amount) || amount < lo || amount > hi) fail("bad_amount", 400, { min: lo });
  if (!shop.payoutInfo) fail("payout_info_required", 409);
  return db.tx(async (t) => {
    const s = await R.get(t, "shops", shop.id, { lock: true });
    if (await t.one(`select 1 from payouts where shop_id = $1 and status = 'requested'`, [s.id])) fail("payout_pending", 409);
    if (s.balance < amount) fail("insufficient_balance", 402, { balance: s.balance });
    await R.addToShop(t, s.id, -amount); // กันไว้ก่อน ถ้าแอดมินปฏิเสธจะคืนให้
    const payout = await R.insert(t, "payouts", { ...M.createPayout({ shopId: s.id, amount, requestedBy: user.email }), payoutInfo: s.payoutInfo });
    await ledger(t, { shopId: s.id, type: LT.PAYOUT, tokens: -amount, payoutId: payout.id, status: "pending" });
    await audit(t, user.email, "payout.request", payout.id, { amount });
    return payout;
  });
}

export async function processPayout(admin, payoutId, action, note = "") {
  if (!["paid", "reject"].includes(action)) fail("bad_action", 404);
  const n = M.cleanText(note).slice(0, 300);
  if (action === "reject" && !n) fail("reason_required");
  return db.tx(async (t) => {
    const p = (await R.get(t, "payouts", payoutId, { lock: true })) || fail("payout_not_found", 404);
    await assertNoConflict(t, admin, { shopId: p.shopId });
    if (p.status !== PAY.REQUESTED) fail("payout_not_pending", 409);
    if (action === "paid") {
      await R.setLedgerStatus(t, "payout_id = $1 and type = $2 and tokens < 0", [p.id, LT.PAYOUT], "done");
    } else {
      await R.addToShop(t, p.shopId, p.amount);
      await R.setLedgerStatus(t, "payout_id = $1 and type = $2 and tokens < 0", [p.id, LT.PAYOUT], "reversed");
      await ledger(t, { shopId: p.shopId, type: LT.PAYOUT, tokens: p.amount, payoutId: p.id, note: "reversed" });
    }
    const out = await R.update(t, "payouts", p.id, {
      status: action === "paid" ? PAY.PAID : PAY.REJECTED,
      note: n,
      processedBy: admin.email,
      processedAt: M.nowISO(),
    });
    await audit(t, admin.email, `payout.${action}`, p.id, { amount: p.amount, note: n });
    return out;
  });
}

export async function sellerSummary(shop) {
  const counts = new Map((await db.q(`select status, count(*)::int as n from orders where shop_id = $1 group by status`, [shop.id])).map((r) => [r.status, r.n]));
  const n = (st) => counts.get(st) || 0;
  const pc = await db.one(
    `select count(*)::int as products, count(*) filter (where status = 'active')::int as active from products where shop_id = $1`,
    [shop.id]
  );
  const money = await db.one(
    `select coalesce(sum(seller_net) filter (where escrow_status in ('held','frozen')), 0)::int as pending,
            coalesce(sum(seller_net) filter (where status = 'completed'), 0)::int as earned
       from orders where shop_id = $1`,
    [shop.id]
  );
  return {
    shop: M.publicShop(shop, { owner: true }),
    commissionRate: MARKET_COMMISSION_RATE,
    counts: {
      products: pc.products,
      activeProducts: pc.active,
      toAccept: n(OS.PAID),
      inProgress: n(OS.ACCEPTED) + n(OS.SHIPPED) + n(OS.IN_SERVICE),
      awaitingBuyer: n(OS.DELIVERED),
      disputed: n(OS.DISPUTED),
      completed: n(OS.COMPLETED),
    },
    pendingEscrow: money.pending,
    totalEarned: money.earned,
    ledger: await R.ledgerWhere(db, "shop_id = $1", [shop.id], "order by ts desc, id desc limit 50"),
    payouts: await R.all(db, "payouts", "shop_id = $1", [shop.id], "order by created_at desc"),
  };
}

// =====================================================================
// Lab 9 — รีวิว / ข้อพิพาท / รายงานสินค้า
// =====================================================================

async function recomputeRatings(t, shopId) {
  await t.q(
    `update shops set rating_avg = coalesce((select round(avg(rating)::numeric, 2) from reviews where shop_id = $1), 0),
                      rating_count = (select count(*) from reviews where shop_id = $1)
      where id = $1`,
    [shopId]
  );
  await t.q(
    `update products p set
        rating_avg = coalesce((select round(avg(r.rating)::numeric, 2) from reviews r where r.product_ids @> jsonb_build_array(p.id)), 0),
        rating_count = (select count(*) from reviews r where r.product_ids @> jsonb_build_array(p.id))
      where p.shop_id = $1`,
    [shopId]
  );
}

export async function reviewOrder(user, orderId, input) {
  const v = unwrap(M.validateReviewInput(input));
  return db.tx(async (t) => {
    const order = await R.getOrder(t, orderId, { lock: true });
    if (!order || order.buyerEmail !== user.email) fail("order_not_found", 404);
    if (order.status !== OS.COMPLETED) fail("order_not_completed", 409);
    if (await t.one(`select 1 from reviews where order_id = $1`, [order.id])) fail("already_reviewed", 409);
    const review = M.createReview({ order, ...v });
    review.productIds = [...new Set((await t.q(`select product_id from order_items where order_id = $1`, [order.id])).map((r) => r.product_id))];
    await R.insert(t, "reviews", review);
    await recomputeRatings(t, order.shopId);
    return publicReview(review, await nameMap(t, [user.email]));
  });
}

export async function openDispute(user, orderId, input) {
  const v = unwrap(M.validateDisputeInput(input));
  return db.tx(async (t) => {
    const order = await R.getOrder(t, orderId, { lock: true });
    if (!order || order.buyerEmail !== user.email) fail("order_not_found", 404);
    if (await t.one(`select 1 from disputes where order_id = $1`, [order.id])) fail("dispute_exists", 409);
    // มีคำขอคืนค้างอยู่ → ให้ร้านตอบก่อน (ถูกปฏิเสธแล้วค่อยเปิดข้อพิพาท)
    if (await RET.activeReturnFor(order.id, t)) fail("return_in_progress", 409);
    if (!M.canTransition(order.status, OS.DISPUTED)) fail("cannot_dispute", 409, { status: order.status });
    const d = await R.insert(t, "disputes", { ...M.createDispute({ order, openedBy: user.email, ...v }), sellerResponse: "" });
    await applyTransition(t, order, OS.DISPUTED, user.email, { note: v.reason });
    await audit(t, user.email, "dispute.open", d.id, { orderId: order.id });
    return d;
  });
}

// ผู้ขายชี้แจงในข้อพิพาท (ตอบได้ครั้งเดียว ให้แอดมินใช้ประกอบการตัดสิน)
export async function respondDispute(user, orderId, text) {
  const order = await R.getOrder(db, orderId);
  const shop = order && (await shopById(order.shopId));
  if (!order || !rolesFor(order, user, shop).has("seller")) fail("order_not_found", 404);
  const d = R.fromRow("disputes", await db.one(`select * from disputes where order_id = $1`, [order.id]));
  if (!d || d.status !== DST.OPEN) fail("no_open_dispute", 409);
  if (d.sellerResponse) fail("already_responded", 409);
  const tx = M.cleanText(text ?? "", { multiline: true });
  if (tx.length < 5 || tx.length > 2000) fail("response_length");
  return R.update(db, "disputes", d.id, { sellerResponse: tx });
}

export async function resolveDispute(admin, disputeId, outcome, note = "") {
  if (!["refund", "release"].includes(outcome)) fail("bad_outcome");
  const n = M.cleanText(note).slice(0, 500);
  if (!n) fail("reason_required");
  return db.tx(async (t) => {
    const d = (await R.get(t, "disputes", disputeId, { lock: true })) || fail("dispute_not_found", 404);
    if (d.status !== DST.OPEN) fail("dispute_closed", 409);
    const order = await R.getOrder(t, d.orderId, { lock: true });
    await assertNoConflict(t, admin, { shopId: order.shopId, buyerEmail: order.buyerEmail });
    await applyTransition(t, order, outcome === "refund" ? OS.CANCELLED : OS.COMPLETED, admin.email, { note: `dispute_${outcome}` });
    const out = await R.update(t, "disputes", d.id, {
      status: outcome === "refund" ? DST.REFUNDED : DST.RELEASED,
      resolution: n,
      resolvedBy: admin.email,
      resolvedAt: M.nowISO(),
    });
    await audit(t, admin.email, `dispute.${outcome}`, d.id, { orderId: order.id, note: n });
    return out;
  });
}

export async function reportProduct(user, productId, input) {
  const v = unwrap(M.validateReportInput(input));
  const p = await productById(productId);
  const shop = p && (await shopById(p.shopId));
  if (!isListed(p, shop)) fail("product_not_found", 404);
  if (shop.ownerEmail === user.email) fail("own_product", 409);
  if (await db.one(`select 1 from reports where product_id = $1 and reporter_email = $2 and status = 'open'`, [p.id, user.email])) {
    fail("already_reported", 409);
  }
  return R.insert(db, "reports", M.createReport({ productId: p.id, shopId: shop.id, reporterEmail: user.email, ...v }));
}

// remove = ถอดสินค้า (ผู้ขายเปิดเองไม่ได้) และปิดทุกรายงานของสินค้านั้น / dismiss = ไม่ผิด
export async function resolveReport(admin, reportId, action, note = "") {
  if (!["remove", "dismiss"].includes(action)) fail("bad_action", 404);
  const n = M.cleanText(note).slice(0, 300);
  return db.tx(async (t) => {
    const r = (await R.get(t, "reports", reportId, { lock: true })) || fail("report_not_found", 404);
    await assertNoConflict(t, admin, { shopId: r.shopId });
    if (r.status !== RPT.OPEN) fail("report_closed", 409);
    if (action === "remove") {
      await t.q(`update products set status = 'removed', updated_at = now() where id = $1`, [r.productId]);
      await t.q(
        `update reports set status = 'actioned', resolved_by = $2, note = $3, updated_at = now() where product_id = $1 and status = 'open'`,
        [r.productId, admin.email, n]
      );
    } else {
      await R.update(t, "reports", r.id, { status: RPT.DISMISSED, resolvedBy: admin.email, note: n });
    }
    await audit(t, admin.email, `report.${action}`, r.id, { productId: r.productId, note: n });
    return R.get(t, "reports", r.id);
  });
}

// =====================================================================
// Lab 10 — มุมมองแอดมิน / สถิติ / ตรวจสอบยอดเงิน
// =====================================================================

export async function listDisputes({ status } = {}) {
  const ds = await R.all(db, "disputes", status ? "status = $1" : "", status ? [status] : [], "order by created_at desc");
  const orders = await R.ordersWhere(db, "id = any($1)", [ds.map((d) => d.orderId)]);
  const views = new Map((await orderViews(db, orders, () => ADMIN)).map((v) => [v.id, v]));
  return ds.map((d) => ({ ...d, order: views.get(d.orderId) || null }));
}

export async function listReports({ status } = {}) {
  const rs = await R.all(db, "reports", status ? "status = $1" : "", status ? [status] : [], "order by created_at desc");
  const products = new Map((await R.all(db, "products", "id = any($1)", [rs.map((r) => r.productId)])).map((p) => [p.id, p]));
  const shops = new Map((await R.all(db, "shops", "id = any($1)", [rs.map((r) => r.shopId)])).map((s) => [s.id, s]));
  return rs.map((r) => ({ ...r, product: M.publicProduct(products.get(r.productId)), shop: M.publicShop(shops.get(r.shopId)) }));
}

export async function listPayouts({ status } = {}) {
  const ps = await R.all(db, "payouts", status ? "status = $1" : "", status ? [status] : [], "order by created_at desc");
  const shops = new Map((await R.all(db, "shops", "id = any($1)", [ps.map((p) => p.shopId)])).map((s) => [s.id, s]));
  return ps.map((p) => ({ ...p, shop: M.publicShop(shops.get(p.shopId)) }));
}

export async function listAllOrders({ status, limit = 100 } = {}) {
  const lim = Math.min(500, toInt(limit, 100));
  const orders = await R.ordersWhere(db, status ? "status = $1" : "", status ? [status] : [], `order by created_at desc limit ${lim}`);
  return orderViews(db, orders, () => ADMIN);
}

export async function listAudit(limit = 200) {
  return R.all(db, "audit", "", [], `order by at desc limit ${Math.min(1000, toInt(limit, 200))}`);
}

// ตรวจว่าเงินในตลาด "ไม่หาย ไม่งอก" — แอดมินเรียกดูได้ และใช้ในเทสต์
export async function moneyCheck(c = db) {
  const r = await c.one(`
    select
      (select coalesce(sum(escrow_amount), 0) from orders where escrow_status in ('held','frozen'))::int as escrow_held,
      (select coalesce(sum(balance), 0) from shops)::int as shop_balances,
      (select coalesce(sum(amount), 0) from payouts where status = 'requested')::int as payouts_pending,
      (select coalesce(sum(amount), 0) from payouts where status = 'paid')::int as payouts_paid,
      (select coalesce(sum(tokens), 0) from ledger where type = 'market_fee')::int as fees,
      (select coalesce(-sum(tokens), 0) from ledger where type = 'market_hold')::int as held,
      (select coalesce(sum(tokens), 0) from ledger where type = 'market_refund')::int as refunded`);
  const out = {
    escrowHeld: r.escrow_held,
    shopBalances: r.shop_balances,
    payoutsPending: r.payouts_pending,
    payoutsPaid: r.payouts_paid,
    fees: r.fees,
    held: r.held,
    refunded: r.refunded,
  };
  const inMarket = out.escrowHeld + out.shopBalances + out.payoutsPending + out.payoutsPaid + out.fees;
  return { ...out, balanced: out.held - out.refunded === inMarket };
}

const localDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export async function marketStats() {
  const countBy = async (sql) => Object.fromEntries((await db.q(sql)).map((r) => [r.k, r.n]));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = today.getTime() - 13 * 24 * HOUR;
  const recent = await db.q(`select created_at, subtotal from orders where created_at >= $1 and status <> 'cancelled'`, [iso(start)]);
  const daily = [];
  for (let i = 0; i < 14; i++) {
    const s = start + i * 24 * HOUR;
    const inDay = recent.filter((o) => {
      const t = new Date(o.created_at).getTime();
      return t >= s && t < s + 24 * HOUR;
    });
    daily.push({ date: localDate(new Date(s)), orders: inDay.length, gmv: inDay.reduce((sum, o) => sum + o.subtotal, 0) });
  }
  const sums = await db.one(
    `select coalesce(sum(subtotal), 0)::int as gmv, coalesce(sum(fee), 0)::int as fees from orders where status = 'completed'`
  );
  const open = await db.one(`
    select (select count(*) from disputes where status = 'open')::int as disputes,
           (select count(*) from reports where status = 'open')::int as reports,
           (select count(*) from payouts where status = 'requested')::int as payouts`);
  return {
    shops: await countBy(`select status as k, count(*)::int as n from shops group by status`),
    products: await countBy(`select status as k, count(*)::int as n from products group by status`),
    orders: await countBy(`select status as k, count(*)::int as n from orders group by status`),
    gmv: sums.gmv,
    fees: sums.fees,
    openDisputes: open.disputes,
    openReports: open.reports,
    pendingPayouts: open.payouts,
    daily,
    money: await moneyCheck(),
  };
}
