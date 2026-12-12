// =====================================================================
// market/reviews.js — รีวิวสินค้าจากผู้ซื้อจริง (verified purchase)
// ---------------------------------------------------------------------
// กติกา:
//   • รีวิวได้เฉพาะ "รายการในออเดอร์" (order item) ของตัวเอง 1 รายการ = 1 รีวิว (unique index)
//     และเฉพาะออเดอร์ที่จบแล้ว (completed) ไม่ได้ถูกคืนเงิน และรายการนั้นไม่ได้ถูกคืนครบทุกชิ้น
//   • คะแนน 1–5 · ข้อความธรรมดา ≤ 1000 ตัวอักษร (ตัดแท็ก HTML / อักขระควบคุม / ตัวกลับทิศ)
//     · รูปไม่เกิน 3 รูป (อัปโหลดผ่านท่อเดียวกับรูปสินค้า → ลบ EXIF/GPS แล้ว)
//   • แก้ได้ภายใน 30 วันหลังเขียน · ลบได้ตลอด (ลบแล้วเขียนใหม่ไม่ได้ — กันลบ-โพสต์ซ้ำปั่นคะแนน)
//   • ผู้ขายตอบได้ 1 คำตอบต่อรีวิว (แก้/ลบคำตอบตัวเองได้) — เฉพาะเจ้าของร้านของสินค้านั้น
//   • ใครก็รายงานรีวิวได้ (ยกเว้นคนเขียน) → คิวแอดมิน ซ่อน/คืน พร้อมเหตุผล (audit log)
//   • คะแนนเฉลี่ย/จำนวนบนสินค้าและร้าน นับเฉพาะรีวิวที่แสดงอยู่ (visible)
//
// ความถูกต้องของคะแนนรวมเมื่อมีคนเขียนพร้อมกัน:
//   ทุก transaction ที่เปลี่ยนรีวิวของร้านไหน จะถือ advisory lock ของร้านนั้นก่อน แล้วคำนวณ
//   avg/count ใหม่จากตาราง reviews (มี index ตาม product_id/shop_id) แทนการบวกลบทีละตัว
//   → ต่อให้ส่งพร้อมกันหลายคำขอ ผลสุดท้ายตรงกับข้อมูลจริงเสมอ
//   ฮิสโตแกรมดาวคำนวณสด (group by rating บน index) ไม่เก็บซ้ำ จึงไม่มีทางเพี้ยน
//
// ความเป็นส่วนตัว: ชื่อผู้รีวิวถูกปิดบัง (เช่น "ส***ย") · ไม่ส่งอีเมล/เลขออเดอร์ให้คนนอกเห็น
// =====================================================================

import * as db from "../pg/db.js";
import * as R from "../pg/repo.js";
import * as M from "./models.js";
import { MarketError, audit, assertNoConflict } from "./service.js";
import { saveImage, imageExists, deleteImages } from "./uploads.js";

const fail = (code, status = 400, extra) => {
  throw new MarketError(code, status, extra);
};

const DAY = 24 * 60 * 60 * 1000;
export const REVIEW_LIMITS = Object.freeze({
  comment: 1000,
  reply: 1000,
  photos: 3,
  editDays: 30,
  reportDetail: 500,
  pageSize: 10,
  maxPageSize: 30,
});
export const REVIEW_SORTS = ["newest", "highest", "lowest", "photos"];
export const REVIEW_REPORT_REASONS = ["spam", "offensive", "fake", "personal_info", "other"];
export const REVIEW_STATUS = Object.freeze({ VISIBLE: "visible", HIDDEN: "hidden", DELETED: "deleted" });
// รูปรีวิว: โควตาต่อผู้ใช้ (กันใช้เป็นที่ฝากไฟล์) — ไฟล์ที่ไม่ได้ผูกกับรีวิวเกิน 1 วันถูกลบทิ้ง
export const REVIEW_UPLOAD_QUOTA = Object.freeze({ unusedFiles: 12, bytesPerDay: 20 * 1024 * 1024 });
const UNUSED_TTL_MS = DAY;

const isInt = Number.isInteger;
const PHOTO_RE = /^\/uploads\/[0-9a-f]{24}\.(png|jpg|webp)$/;

// ---------------------------------------------------------------------
// ข้อความ / ชื่อ
// ---------------------------------------------------------------------

// ข้อความธรรมดาเท่านั้น: ตัดแท็ก HTML, อักขระควบคุม, ตัวกลับทิศ/ซ่อนตัว (กันข้อความหลอกตา)
// (หน้าเว็บแสดงเป็น text อยู่แล้ว — ตรงนี้กันอีกชั้นเผื่อข้อความถูกนำไปใช้ที่อื่น เช่น อีเมล/JSON-LD)
export function cleanReviewText(v) {
  if (typeof v !== "string") return "";
  const s = v
    .replace(/<\/?[a-z!?][^<>]*>/gi, " ")
    .replace(/[​-‏‪-‮⁠-⁩﻿]/g, "");
  return M.cleanText(s, { multiline: true });
}

const seg = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("th", { granularity: "grapheme" }) : null;
const graphemes = (s) => (seg ? [...seg.segment(s)].map((x) => x.segment) : Array.from(s));

// "สมใจ" → "ส***จ" · "Ann" → "A***n" · ชื่อตัวเดียว → "A***" — ห้ามใช้อีเมลเป็นชื่อที่แสดง
export function maskName(name) {
  let s = String(name || "").trim();
  if (s.includes("@")) s = s.split("@")[0];
  const g = graphemes(s.replace(/\s+/g, ""));
  if (!g.length) return "***";
  return g.length === 1 ? `${g[0]}***` : `${g[0]}***${g[g.length - 1]}`;
}

// ---------------------------------------------------------------------
// ตรวจ input
// ---------------------------------------------------------------------

export function validateReview(input, { partial = false } = {}) {
  const out = {};
  if (!partial || input?.rating !== undefined) {
    const rating = input?.rating;
    if (!isInt(rating) || rating < 1 || rating > 5) return { error: "bad_rating" };
    out.rating = rating;
  }
  if (!partial || input?.comment !== undefined) {
    if (input?.comment !== undefined && input?.comment !== null && typeof input.comment !== "string") return { error: "comment_length" };
    const comment = cleanReviewText(input?.comment ?? "");
    if (comment.length > REVIEW_LIMITS.comment) return { error: "comment_length" };
    out.comment = comment;
  }
  if (!partial || input?.photos !== undefined) {
    const photos = input?.photos ?? [];
    if (!Array.isArray(photos)) return { error: "bad_photos" };
    if (photos.length > REVIEW_LIMITS.photos) return { error: "too_many_photos", max: REVIEW_LIMITS.photos };
    if (!photos.every((p) => typeof p === "string" && PHOTO_RE.test(p))) return { error: "bad_photos" };
    if (new Set(photos).size !== photos.length) return { error: "bad_photos" };
    out.photos = photos;
  }
  return { value: out };
}

const unwrap = (r) => (r.error ? fail(r.error, 400, r.max ? { max: r.max } : undefined) : r.value);

// ---------------------------------------------------------------------
// คะแนนรวม (ต้องเรียกภายใน transaction ที่ถือ lockShop แล้ว)
// ---------------------------------------------------------------------

// คิวเขียนรีวิวต่อร้าน — คำขอที่เปลี่ยนรีวิวของร้านเดียวกันทำทีละอัน (ร้านอื่นไม่ต้องรอ)
export const lockShop = (t, shopId) => t.q(`select pg_advisory_xact_lock(hashtext($1))`, [`reviews:${shopId}`]);

export async function refreshAggregates(t, shopId, productIds = []) {
  for (const pid of [...new Set(productIds.filter(Boolean))]) {
    await t.q(
      `update products set
          rating_avg = coalesce((select round(avg(rating)::numeric, 2) from reviews where product_id = $1 and status = 'visible'), 0),
          rating_count = (select count(*) from reviews where product_id = $1 and status = 'visible')
        where id = $1`,
      [pid]
    );
  }
  await t.q(
    `update shops set
        rating_avg = coalesce((select round(avg(rating)::numeric, 2) from reviews where shop_id = $1 and status = 'visible'), 0),
        rating_count = (select count(*) from reviews where shop_id = $1 and status = 'visible')
      where id = $1`,
    [shopId]
  );
}

// ---------------------------------------------------------------------
// มุมมองที่ส่งให้ client
// ---------------------------------------------------------------------

const iso = (v) => (v ? new Date(v).toISOString() : null);
const editableUntil = (r) => new Date(Date.parse(r.createdAt) + REVIEW_LIMITS.editDays * DAY).toISOString();
const canEdit = (r, now = Date.now()) => r.status === REVIEW_STATUS.VISIBLE && now < Date.parse(r.createdAt) + REVIEW_LIMITS.editDays * DAY;

// ฟิลด์ที่ทุกคนเห็นได้ (whitelist — ไม่มีอีเมล / เลขออเดอร์)
export function publicReview(r) {
  return {
    id: r.id,
    rating: r.rating,
    comment: r.comment || "",
    photos: Array.isArray(r.photos) ? r.photos : [],
    buyer: maskName(r.buyerName),
    variant: r.variantName || null,
    productId: r.productId || null,
    productTitle: r.productTitle || null,
    createdAt: iso(r.createdAt),
    editedAt: iso(r.editedAt),
    reply: r.sellerReply ? { text: r.sellerReply, at: iso(r.sellerReplyAt) } : null,
  };
}

// คนเขียนเห็นเพิ่ม: สถานะ (ถูกซ่อนไหม) และแก้ได้ถึงเมื่อไร
function ownReview(r) {
  return {
    ...publicReview(r),
    orderItemId: r.orderItemId,
    status: r.status,
    canEdit: canEdit(r),
    editableUntil: editableUntil(r),
  };
}

// แถวรีวิว + ชื่อผู้เขียน/ชื่อสินค้า/ตัวเลือก (join ครั้งเดียว)
const COLS = `r.*, u.name as buyer_name, oi.variant_name, p.title as product_title`;
const FROM = `from reviews r
                left join users u on u.email = r.buyer_email
                left join order_items oi on oi.id = r.order_item_id
                left join products p on p.id = r.product_id`;
const SELECT = `select ${COLS} ${FROM}`;
const SELECT_COUNTED = `select ${COLS}, count(*) over() as total_count ${FROM}`;
const row = (x) => R.fromRow("reviews", x);

async function reviewById(c, id, { lock = false } = {}) {
  if (lock) await c.q(`select 1 from reviews where id = $1 for update`, [id]);
  return row(await c.one(`${SELECT} where r.id = $1`, [String(id)]));
}

// ---------------------------------------------------------------------
// อ่าน: สรุปคะแนน + รายการ (หน้าสินค้า / หน้าร้าน / หน้าสาธารณะ)
// ---------------------------------------------------------------------

export async function reviewSummary(scope, c = db) {
  const [col, id] = scope.productId ? ["product_id", scope.productId] : ["shop_id", scope.shopId];
  const rows = await c.q(
    `select rating, count(*)::int as n, count(*) filter (where jsonb_array_length(photos) > 0)::int as photos
       from reviews where ${col} = $1 and status = 'visible' group by rating`,
    [id]
  );
  const histogram = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let count = 0;
  let sum = 0;
  let withPhotos = 0;
  for (const r of rows) {
    histogram[r.rating] = r.n;
    count += r.n;
    sum += r.rating * r.n;
    withPhotos += r.photos;
  }
  return { average: count ? Math.round((sum / count) * 100) / 100 : 0, count, histogram, withPhotos };
}

const ORDER_BY = {
  newest: "r.created_at desc, r.id desc",
  highest: "r.rating desc, r.created_at desc, r.id desc",
  lowest: "r.rating asc, r.created_at desc, r.id desc",
  photos: "r.created_at desc, r.id desc",
};
const toInt = (v, def) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : def;
};

// scope: { productId } | { shopId } · query: { sort, page, limit }
export async function listReviews(scope, query = {}, c = db) {
  const sort = REVIEW_SORTS.includes(query.sort) ? query.sort : "newest";
  const limit = Math.min(REVIEW_LIMITS.maxPageSize, Math.max(1, toInt(query.limit, REVIEW_LIMITS.pageSize)));
  const page = Math.min(1000, Math.max(1, toInt(query.page, 1)));
  const [col, id] = scope.productId ? ["product_id", scope.productId] : ["shop_id", scope.shopId];
  const where = [`r.${col} = $1`, `r.status = 'visible'`];
  if (sort === "photos") where.push(`jsonb_array_length(r.photos) > 0`);
  const rows = await c.q(
    `${SELECT_COUNTED} where ${where.join(" and ")} order by ${ORDER_BY[sort]} limit $2 offset $3`,
    [id, limit, (page - 1) * limit]
  );
  let total = Number(rows[0]?.total_count ?? 0);
  // หน้าเกินจำนวนจริง → ยังต้องรู้ยอดรวมเพื่อทำปุ่มเลขหน้า
  if (!rows.length && page > 1) total = (await c.one(`select count(*)::int as n from reviews r where ${where.join(" and ")}`, [id])).n;
  return {
    reviews: rows.map((x) => publicReview(row(x))),
    sort,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    total,
    limit,
  };
}

// สินค้าที่วางขายอยู่จริง (active + ร้านอนุมัติแล้ว) — รีวิวของสินค้าอื่นไม่เปิดให้คนนอกดู
export async function isListedProduct(id, c = db) {
  return !!(await c.one(`select 1 from products p join shops s on s.id = p.shop_id where p.id = $1 and p.status = 'active' and s.status = 'approved'`, [id]));
}

// ---------------------------------------------------------------------
// ออเดอร์: รีวิวของแต่ละรายการ + รายการที่ยังรีวิวได้ (ใช้โดย service.orderViews)
// ---------------------------------------------------------------------

// จำนวนชิ้นที่ถูกคืนเงินไปแล้วของแต่ละรายการ (เฉพาะคำขอคืนที่คืนเงินจริง)
async function refundedQty(c, orderIds) {
  const out = new Map();
  if (!orderIds.length) return out;
  const rows = await c.q(
    `select (x->>'orderItemId') as item_id, sum((x->>'qty')::int)::int as qty
       from returns, jsonb_array_elements(items) x
      where order_id = any($1) and status = 'refunded' group by 1`,
    [orderIds]
  );
  for (const r of rows) out.set(r.item_id, r.qty);
  return out;
}

const orderReviewable = (order) => order.status === M.ORDER_STATUS.COMPLETED && order.escrow?.status !== M.ESCROW_STATUS.REFUNDED;

// → Map(orderId → { reviews: [...มุมมองของผู้ซื้อ], reviewable: [itemId...] })
// service.orderViews เป็นคนตัดสินว่าผู้ดูเห็นอะไร (ผู้ซื้อ = ทั้งหมด · คนอื่น = เฉพาะที่แสดงอยู่ ผ่าน viewForRole)
export async function reviewStateForOrders(c, orders, items) {
  const ids = orders.map((o) => o.id);
  const state = new Map(ids.map((id) => [id, { reviews: [], reviewable: [] }]));
  if (!ids.length) return state;
  const rows = (await c.q(`${SELECT} where r.order_id = any($1) order by r.created_at`, [ids])).map(row);
  const reviewedItems = new Set(rows.map((r) => r.orderItemId));
  for (const r of rows) if (r.status !== REVIEW_STATUS.DELETED) state.get(r.orderId)?.reviews.push(ownReview(r));
  const refunded = await refundedQty(c, ids);
  const byId = new Map(orders.map((o) => [o.id, o]));
  for (const it of items) {
    const o = byId.get(it.orderId);
    if (!o || !orderReviewable(o) || reviewedItems.has(it.id)) continue;
    if ((refunded.get(it.id) || 0) >= it.qty) continue;
    state.get(o.id).reviewable.push(it.id);
  }
  return state;
}

// ผู้ขาย/แอดมินดูออเดอร์: เห็นเฉพาะรีวิวที่แสดงอยู่ ไม่เห็นข้อมูลการแก้ไขของผู้ซื้อ
export function viewForRole(st, isBuyer) {
  if (isBuyer) return st;
  return {
    reviews: st.reviews.filter((r) => r.status === REVIEW_STATUS.VISIBLE).map(({ canEdit: _c, editableUntil: _e, status: _s, ...rest }) => rest),
    reviewable: [],
  };
}

// ---------------------------------------------------------------------
// รูปประกอบรีวิว
// ---------------------------------------------------------------------

const nameOf = (path) => String(path).replace(/^\/uploads\//, "");
const REFERENCED = `exists (select 1 from reviews r where r.photos ? ('/uploads/' || u.name))`;

// อัปโหลดได้เฉพาะผู้ที่มีออเดอร์สำเร็จแล้ว (= มีสิทธิ์รีวิว) · ภายในโควตา
export async function saveReviewPhoto(user, buf) {
  if (!(await db.one(`select 1 from orders where buyer_email = $1 and status = 'completed' limit 1`, [user.email]))) fail("no_reviewable_orders", 403);
  const q = await db.one(
    `select count(*) filter (where not ${REFERENCED})::int as unused,
            coalesce(sum(bytes) filter (where created_at > now() - interval '1 day'), 0)::bigint as bytes
       from review_uploads u where email = $1`,
    [user.email]
  );
  if (q.unused >= REVIEW_UPLOAD_QUOTA.unusedFiles) fail("too_many_unused_uploads", 429);
  if (Number(q.bytes) >= REVIEW_UPLOAD_QUOTA.bytesPerDay) fail("upload_quota_exceeded", 429);
  const path = saveImage(buf); // ตรวจ magic bytes + ลบ EXIF/GPS (uploads.js / imageMeta.js)
  await db.q(`insert into review_uploads (name, email, bytes) values ($1,$2,$3) on conflict (name) do nothing`, [nameOf(path), user.email, buf.length]);
  return path;
}

// รูปต้องเป็นของผู้ใช้นี้ ไฟล์ยังอยู่ และไม่ได้ผูกกับรีวิวอื่นอยู่แล้ว
async function checkPhotos(t, email, photos, reviewId = null) {
  if (!photos.length) return;
  const own = new Set(
    (await t.q(`select name from review_uploads where email = $1 and name = any($2)`, [email, photos.map(nameOf)])).map((r) => "/uploads/" + r.name)
  );
  for (const p of photos) if (!own.has(p) || !imageExists(p)) fail("image_not_found");
  const used = await t.one(`select 1 from reviews where id is distinct from $1 and photos ?| $2 limit 1`, [reviewId, photos]);
  if (used) fail("image_not_found");
}

// ลบไฟล์ที่ไม่ได้ใช้แล้ว (หลัง commit) — ไม่ลบไฟล์ที่ยังมีรีวิวอื่นอ้างถึง
async function dropPhotos(paths) {
  const names = paths.map(nameOf);
  if (!names.length) return;
  const rows = await db.q(`delete from review_uploads u where name = any($1) and not ${REFERENCED} returning name`, [names]);
  deleteImages(rows.map((r) => r.name));
}

// งานตามเวลา: รูปที่อัปโหลดแล้วไม่ได้ใช้เกิน 1 วัน → ลบ
export async function sweepReviewUploads(now = Date.now()) {
  const rows = await db.q(`delete from review_uploads u where created_at < $1 and not ${REFERENCED} returning name`, [new Date(now - UNUSED_TTL_MS).toISOString()]);
  deleteImages(rows.map((r) => r.name));
  return rows.length;
}

// ---------------------------------------------------------------------
// เขียน / แก้ / ลบ (ผู้ซื้อ)
// ---------------------------------------------------------------------

const isUnique = (err) => err?.code === db.PG.UNIQUE;

export async function createReview(user, orderId, input = {}) {
  const v = unwrap(validateReview(input));
  try {
    const id = await db.tx(async (t) => {
      const order = await R.getOrder(t, String(orderId), { lock: true });
      if (!order || order.buyerEmail !== user.email) fail("order_not_found", 404);
      if (order.status !== M.ORDER_STATUS.COMPLETED) fail("order_not_completed", 409);
      if (!orderReviewable(order)) fail("order_refunded", 409);
      const items = await R.all(t, "order_items", "order_id = $1", [order.id], "order by id");
      let item;
      if (input.itemId !== undefined && input.itemId !== null) {
        item = items.find((i) => i.id === String(input.itemId));
        if (!item) fail("item_not_found", 404);
      } else {
        // ไม่ระบุรายการ: ได้เฉพาะออเดอร์ที่ยังเหลือรายการให้รีวิวรายการเดียว (API เดิมแบบ 1 ออเดอร์ 1 รีวิว)
        const done = new Set((await t.q(`select order_item_id from reviews where order_id = $1`, [order.id])).map((r) => r.order_item_id));
        const open = items.filter((i) => !done.has(i.id));
        if (!open.length) fail("already_reviewed", 409);
        if (open.length > 1) fail("item_required");
        item = open[0];
      }
      if (await t.one(`select 1 from reviews where order_item_id = $1`, [item.id])) fail("already_reviewed", 409);
      if (((await refundedQty(t, [order.id])).get(item.id) || 0) >= item.qty) fail("item_refunded", 409);
      await checkPhotos(t, user.email, v.photos);

      await lockShop(t, order.shopId);
      const rev = await R.insert(t, "reviews", {
        id: M.newId("rev"),
        orderId: order.id,
        orderItemId: item.id,
        productId: item.productId,
        productIds: [item.productId],
        shopId: order.shopId,
        buyerEmail: user.email,
        rating: v.rating,
        comment: v.comment,
        photos: v.photos,
        status: REVIEW_STATUS.VISIBLE,
      });
      await refreshAggregates(t, order.shopId, [item.productId]);
      return rev.id;
    });
    return ownReview(await reviewById(db, id));
  } catch (err) {
    if (isUnique(err)) fail("already_reviewed", 409); // สองคำขอพร้อมกันสำหรับรายการเดียว
    throw err;
  }
}

export async function updateReview(user, reviewId, input = {}) {
  const v = unwrap(validateReview(input || {}, { partial: true }));
  if (!Object.keys(v).length) fail("nothing_to_update");
  let removed = [];
  await db.tx(async (t) => {
    const r = await reviewById(t, reviewId, { lock: true });
    if (!r || r.buyerEmail !== user.email || r.status === REVIEW_STATUS.DELETED) fail("review_not_found", 404);
    if (r.status === REVIEW_STATUS.HIDDEN) fail("review_hidden", 409);
    if (!canEdit(r)) fail("edit_window_closed", 409);
    if (v.photos) {
      await checkPhotos(t, user.email, v.photos.filter((p) => !r.photos.includes(p)), r.id);
      removed = r.photos.filter((p) => !v.photos.includes(p));
    }
    await lockShop(t, r.shopId);
    await R.update(t, "reviews", r.id, { ...v, editedAt: M.nowISO(), updatedAt: M.nowISO() });
    if (v.rating !== undefined && v.rating !== r.rating) await refreshAggregates(t, r.shopId, [r.productId]);
  });
  await dropPhotos(removed);
  return ownReview(await reviewById(db, reviewId));
}

// ลบ = เก็บแถวไว้เป็น "ลบแล้ว" (ข้อความ/รูป/คำตอบถูกล้าง) → รายการนี้รีวิวซ้ำไม่ได้
export async function deleteReview(user, reviewId) {
  let photos = [];
  await db.tx(async (t) => {
    const r = await reviewById(t, reviewId, { lock: true });
    if (!r || r.buyerEmail !== user.email || r.status === REVIEW_STATUS.DELETED) fail("review_not_found", 404);
    photos = r.photos;
    await lockShop(t, r.shopId);
    await R.update(t, "reviews", r.id, { status: REVIEW_STATUS.DELETED, comment: "", photos: [], sellerReply: null, sellerReplyAt: null, updatedAt: M.nowISO() });
    await t.q(`update review_reports set status = 'dismissed', resolved_by = 'system', updated_at = now() where review_id = $1 and status = 'open'`, [r.id]);
    await refreshAggregates(t, r.shopId, [r.productId]);
  });
  await dropPhotos(photos);
  return { ok: true };
}

// ---------------------------------------------------------------------
// ผู้ขายตอบกลับ (1 คำตอบต่อรีวิว — แก้ทับ/ลบได้)
// ---------------------------------------------------------------------

async function ownedByShopOf(t, user, reviewId) {
  const r = await reviewById(t, reviewId, { lock: true });
  if (!r || r.status === REVIEW_STATUS.DELETED) fail("review_not_found", 404);
  const shop = await t.one(`select owner_email, status from shops where id = $1`, [r.shopId]);
  // ไม่ใช่ร้านของตัวเอง → 404 (ไม่บอกว่ารีวิวนี้มีอยู่) · ร้านที่ไม่เคยได้รับอนุมัติตอบไม่ได้
  if (!shop || shop.owner_email !== user.email || !["approved", "suspended"].includes(shop.status)) fail("review_not_found", 404);
  return r;
}

export async function replyToReview(user, reviewId, text) {
  const reply = cleanReviewText(typeof text === "string" ? text : "");
  if (!reply || reply.length > REVIEW_LIMITS.reply) fail("reply_length");
  await db.tx(async (t) => {
    const r = await ownedByShopOf(t, user, reviewId);
    await R.update(t, "reviews", r.id, { sellerReply: reply, sellerReplyAt: M.nowISO(), updatedAt: M.nowISO() });
  });
  return publicReview(await reviewById(db, reviewId));
}

export async function deleteReply(user, reviewId) {
  await db.tx(async (t) => {
    const r = await ownedByShopOf(t, user, reviewId);
    if (!r.sellerReply) fail("no_reply", 404);
    await R.update(t, "reviews", r.id, { sellerReply: null, sellerReplyAt: null, updatedAt: M.nowISO() });
  });
  return publicReview(await reviewById(db, reviewId));
}

// แดชบอร์ดผู้ขาย: รีวิวของร้าน (รวมที่ถูกซ่อน เพื่อให้รู้ว่าเกิดอะไรขึ้น) · filter=unreplied เฉพาะที่ยังไม่ตอบ
export async function listShopReviews(shop, query = {}) {
  const limit = Math.min(REVIEW_LIMITS.maxPageSize, Math.max(1, toInt(query.limit, 20)));
  const page = Math.min(1000, Math.max(1, toInt(query.page, 1)));
  const where = [`r.shop_id = $1`, `r.status in ('visible','hidden')`];
  if (query.filter === "unreplied") where.push(`r.seller_reply is null and r.status = 'visible'`);
  const rows = await db.q(
    `${SELECT_COUNTED} where ${where.join(" and ")} order by r.created_at desc, r.id desc limit $2 offset $3`,
    [shop.id, limit, (page - 1) * limit]
  );
  const total = Number(rows[0]?.total_count ?? 0);
  return {
    reviews: rows.map((x) => {
      const r = row(x);
      return { ...publicReview(r), hidden: r.status === REVIEW_STATUS.HIDDEN };
    }),
    summary: await reviewSummary({ shopId: shop.id }),
    unreplied: (await db.one(`select count(*)::int as n from reviews where shop_id = $1 and status = 'visible' and seller_reply is null`, [shop.id])).n,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    total,
  };
}

// ---------------------------------------------------------------------
// รายงานรีวิว → คิวแอดมิน
// ---------------------------------------------------------------------

export async function reportReview(user, reviewId, input = {}) {
  if (!REVIEW_REPORT_REASONS.includes(input?.reason)) fail("bad_reason");
  const detail = cleanReviewText(typeof input.detail === "string" ? input.detail : "");
  if (detail.length > REVIEW_LIMITS.reportDetail) fail("detail_length");
  try {
    await db.tx(async (t) => {
      const r = await reviewById(t, reviewId, { lock: true });
      if (!r || r.status !== REVIEW_STATUS.VISIBLE) fail("review_not_found", 404);
      if (r.buyerEmail === user.email) fail("own_review", 409);
      if (await t.one(`select 1 from review_reports where review_id = $1 and reporter_email = $2`, [r.id, user.email])) fail("already_reported", 409);
      await R.insert(t, "review_reports", { id: M.newId("rrp"), reviewId: r.id, reporterEmail: user.email, reason: input.reason, detail, status: "open" });
      await t.q(`update reviews set report_count = report_count + 1 where id = $1`, [r.id]);
    });
  } catch (err) {
    if (isUnique(err)) fail("already_reported", 409);
    throw err;
  }
  return { ok: true };
}

// คิวแอดมิน: queue=open (มีรายงานค้าง) | hidden (ถูกซ่อนอยู่) · id = ดูรีวิวเดียว (ใช้หลังกดตัดสิน)
export async function adminListReviews({ queue = "open", limit, id } = {}) {
  const n = Math.min(200, Math.max(1, toInt(limit, 100)));
  const where = id
    ? `r.id = $2`
    : queue === "hidden"
      ? `r.status = 'hidden'`
      : `r.status <> 'deleted' and exists (select 1 from review_reports x where x.review_id = r.id and x.status = 'open')`;
  const rows = (
    await db.q(
      `select r.*, u.name as buyer_name, oi.variant_name, p.title as product_title, s.name as shop_name
         from reviews r
         left join users u on u.email = r.buyer_email
         left join order_items oi on oi.id = r.order_item_id
         left join products p on p.id = r.product_id
         left join shops s on s.id = r.shop_id
        where ${where} order by r.updated_at desc limit $1`,
      id ? [n, String(id)] : [n]
    )
  ).map((x) => ({ ...row(x), shopName: x.shop_name }));
  const ids = rows.map((r) => r.id);
  const reports = ids.length ? (await db.q(`select * from review_reports where review_id = any($1) order by created_at`, [ids])).map((x) => R.fromRow("review_reports", x)) : [];
  return rows.map((r) => ({
    ...publicReview(r),
    status: r.status,
    buyerEmail: r.buyerEmail, // แอดมินเท่านั้น
    shopId: r.shopId,
    shopName: r.shopName || null,
    orderId: r.orderId,
    reportCount: r.reportCount,
    hiddenReason: r.hiddenReason || "",
    hiddenBy: r.hiddenBy || null,
    hiddenAt: iso(r.hiddenAt),
    reports: reports
      .filter((x) => x.reviewId === r.id)
      .map((x) => ({ id: x.id, reason: x.reason, detail: x.detail, status: x.status, reporterEmail: x.reporterEmail, createdAt: x.createdAt })),
  }));
}

const ADMIN_ACTIONS = ["hide", "restore", "dismiss"];
export async function moderateReview(admin, reviewId, action, reason = "") {
  if (!ADMIN_ACTIONS.includes(action)) fail("bad_action", 404);
  const why = M.cleanText(typeof reason === "string" ? reason : "").slice(0, 300);
  if (action !== "dismiss" && !why) fail("reason_required");
  await db.tx(async (t) => {
    const r = await reviewById(t, reviewId, { lock: true });
    if (!r || r.status === REVIEW_STATUS.DELETED) fail("review_not_found", 404);
    await assertNoConflict(t, admin, { shopId: r.shopId, buyerEmail: r.buyerEmail });
    if (action === "hide") {
      if (r.status !== REVIEW_STATUS.VISIBLE) fail("bad_review_status", 409, { status: r.status });
      await lockShop(t, r.shopId);
      await R.update(t, "reviews", r.id, { status: REVIEW_STATUS.HIDDEN, hiddenReason: why, hiddenBy: admin.email, hiddenAt: M.nowISO(), updatedAt: M.nowISO() });
      await t.q(`update review_reports set status = 'actioned', resolved_by = $2, updated_at = now() where review_id = $1 and status = 'open'`, [r.id, admin.email]);
      await refreshAggregates(t, r.shopId, [r.productId]);
    } else if (action === "restore") {
      if (r.status !== REVIEW_STATUS.HIDDEN) fail("bad_review_status", 409, { status: r.status });
      await lockShop(t, r.shopId);
      await R.update(t, "reviews", r.id, { status: REVIEW_STATUS.VISIBLE, hiddenReason: "", hiddenBy: null, hiddenAt: null, updatedAt: M.nowISO() });
      await t.q(`update review_reports set status = 'dismissed', resolved_by = $2, updated_at = now() where review_id = $1 and status = 'open'`, [r.id, admin.email]);
      await refreshAggregates(t, r.shopId, [r.productId]);
    } else {
      const n = await t.q(`update review_reports set status = 'dismissed', resolved_by = $2, updated_at = now() where review_id = $1 and status = 'open' returning id`, [r.id, admin.email]);
      if (!n.length) fail("no_open_reports", 409);
    }
    await audit(t, admin.email, `review.${action}`, r.id, { reason: why, shopId: r.shopId, productId: r.productId, rating: r.rating });
  });
  return (await adminListReviews({ id: reviewId }))[0];
}

// จำนวนรีวิวที่มีรายงานค้าง (ตัวเลขงานค้างของคอนโซลแอดมิน)
export async function openReviewReports(c = db) {
  return (await c.one(`select count(distinct review_id)::int as n from review_reports x join reviews r on r.id = x.review_id where x.status = 'open' and r.status <> 'deleted'`)).n;
}

