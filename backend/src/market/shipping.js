// =====================================================================
// market/shipping.js — ค่าส่ง / ขนส่ง / สมุดที่อยู่ (Lab 15)
// ---------------------------------------------------------------------
// ค่าส่งคิดต่อออเดอร์ (1 ร้าน = 1 กล่อง) ตามน้ำหนักรวม และวิธีส่งที่ผู้ซื้อเลือก
// ปรับราคาได้ที่ RATES ไฟล์นี้ไฟล์เดียว (frontend ดึงไปแสดง ไม่ได้ก๊อปเก็บเอง)
//
// เงินค่าส่ง: ผู้ซื้อจ่าย → พักใน escrow พร้อมค่าสินค้า → ปล่อยให้ร้านเต็มจำนวน
// (ร้านเป็นคนจ่ายบริษัทขนส่ง) — ไม่หักค่าคอมจากค่าส่ง
// =====================================================================

import * as db from "../pg/db.js";
import * as R from "../pg/repo.js";
import { cleanText, newId } from "./models.js";

// น้ำหนักที่ใช้เมื่อผู้ขายไม่ได้ระบุ (กรัม)
export const DEFAULT_WEIGHT_G = 200;

// ขั้นราคาตามน้ำหนัก [ไม่เกินกี่กรัม, ราคา] + เกินขั้นสุดท้าย คิดเพิ่มต่อทุก 1 กก.ที่เกิน (ปัดขึ้น)
export const RATES = {
  standard: { steps: [[500, 35], [1000, 45], [2000, 60], [5000, 90]], perExtraKg: 15, days: "2–4" },
  express: { steps: [[500, 60], [1000, 75], [2000, 95], [5000, 140]], perExtraKg: 25, days: "1–2" },
};
export const SHIPPING_METHODS = Object.keys(RATES);

// ส่งฟรีเมื่อยอดสินค้าในออเดอร์ถึงเกณฑ์ (เฉพาะส่งธรรมดา) — 0 = ปิด
export const FREE_SHIPPING_MIN = Math.max(0, parseInt(process.env.FREE_SHIPPING_MIN || "0", 10) || 0);

export function shippingFee(method, weightG, subtotal = 0) {
  const r = RATES[method];
  if (!r) return null;
  if (method === "standard" && FREE_SHIPPING_MIN && subtotal >= FREE_SHIPPING_MIN) return 0;
  for (const [max, price] of r.steps) if (weightG <= max) return price;
  const [lastMax, lastPrice] = r.steps.at(-1);
  return lastPrice + Math.ceil((weightG - lastMax) / 1000) * r.perExtraKg;
}

export function shippingOptions(weightG, subtotal) {
  return SHIPPING_METHODS.map((m) => ({ method: m, fee: shippingFee(m, weightG, subtotal), days: RATES[m].days }));
}

// บริษัทขนส่ง — trackingPage คือหน้าค้นหาพัสดุ "ทางการ" ที่ตรวจแล้วว่ามีอยู่จริง
// (ยังยืนยันรูปแบบลิงก์ที่ใส่เลขพัสดุใน URL ไม่ได้ จึงพาไปหน้าค้นหา + ให้ผู้ซื้อคัดลอกเลขไปวาง)
export const CARRIERS = [
  { key: "thaipost", name: "ไปรษณีย์ไทย", trackingPage: "https://track.thailandpost.co.th/" },
  { key: "flash", name: "Flash Express", trackingPage: "https://www.flashexpress.co.th/fle/tracking" },
  { key: "kex", name: "KEX Express (Kerry)", trackingPage: "https://th.kex-express.com/" },
  { key: "jt", name: "J&T Express", trackingPage: "https://www.jtexpress.co.th/" },
  { key: "ninjavan", name: "Ninja Van", trackingPage: "https://www.ninjavan.co/th-th/tracking" },
  { key: "other", name: "อื่น ๆ", trackingPage: null },
];
export const CARRIER_KEYS = CARRIERS.map((c) => c.key);

export function trackingInfo(order) {
  if (!order.trackingNo) return null;
  const c = CARRIERS.find((x) => x.key === order.carrier);
  return { carrier: order.carrier || null, carrierName: c?.name || null, trackingNo: order.trackingNo, trackingPage: c?.trackingPage || null };
}

// เลขพัสดุ: ตัวอักษร/ตัวเลข 6–40 ตัว (ตัดช่องว่าง/ขีด)
export function validateTracking(input) {
  const carrier = input?.carrier;
  if (!CARRIER_KEYS.includes(carrier)) return { error: "bad_carrier" };
  const trackingNo = cleanText(String(input?.trackingNo ?? "")).replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z0-9]{6,40}$/.test(trackingNo)) return { error: "bad_tracking_no" };
  return { value: { carrier, trackingNo } };
}

// ---------------------------------------------------------------------
// สมุดที่อยู่
// ---------------------------------------------------------------------
export const MAX_ADDRESSES = 10;

export function validateAddress(input) {
  if (!input || typeof input !== "object") return { error: "shipping_required" };
  const name = cleanText(input.name);
  const phone = cleanText(input.phone).replace(/[\s-]/g, "");
  const address = cleanText(input.address, { multiline: true });
  const province = cleanText(input.province ?? "");
  const postcode = cleanText(input.postcode ?? "");
  const label = cleanText(input.label ?? "").slice(0, 30);
  if (name.length < 2 || name.length > 80) return { error: "shipping_name" };
  if (!/^\+?[0-9]{9,15}$/.test(phone)) return { error: "shipping_phone" };
  if (address.length < 10 || address.length > 300) return { error: "shipping_address" };
  if (province.length > 60) return { error: "shipping_province" };
  if (postcode && !/^[0-9]{5}$/.test(postcode)) return { error: "shipping_postcode" };
  return { value: { label, name, phone, address, province, postcode } };
}

const pub = (a) => ({
  id: a.id,
  label: a.label,
  name: a.name,
  phone: a.phone,
  address: a.address,
  province: a.province,
  postcode: a.postcode,
  isDefault: a.isDefault,
});

const fromRow = (r) => (r ? R.fromRow("addresses", r) : null);

export async function listAddresses(email, c = db) {
  return (await c.q(`select * from addresses where email = $1 order by is_default desc, created_at`, [email])).map(fromRow).map(pub);
}

export async function getAddress(email, id, c = db) {
  return fromRow(await c.one(`select * from addresses where email = $1 and id = $2`, [email, id]));
}

// ที่อยู่แรกเป็นค่าเริ่มต้นอัตโนมัติ · ตั้งค่าเริ่มต้นใหม่ = ยกเลิกอันเดิมใน tx เดียวกัน
export async function saveAddress(email, input, id = null) {
  const v = validateAddress(input);
  if (v.error) return v;
  return db.tx(async (t) => {
    const count = (await t.one(`select count(*)::int as n from addresses where email = $1`, [email])).n;
    const makeDefault = input.isDefault === true || count === 0;
    if (makeDefault) await t.q(`update addresses set is_default = false where email = $1 and is_default`, [email]);
    if (id) {
      const a = fromRow(await t.one(`select * from addresses where email = $1 and id = $2 for update`, [email, id]));
      if (!a) return { error: "address_not_found", status: 404 };
      const row = await t.one(
        `update addresses set label=$3, name=$4, phone=$5, address=$6, province=$7, postcode=$8, is_default = is_default or $9
          where email = $1 and id = $2 returning *`,
        [email, id, v.value.label, v.value.name, v.value.phone, v.value.address, v.value.province, v.value.postcode, makeDefault]
      );
      return { value: pub(fromRow(row)) };
    }
    if (count >= MAX_ADDRESSES) return { error: "too_many_addresses", status: 409 };
    const row = await t.one(
      `insert into addresses (id, email, label, name, phone, address, province, postcode, is_default)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
      [newId("adr"), email, v.value.label, v.value.name, v.value.phone, v.value.address, v.value.province, v.value.postcode, makeDefault]
    );
    return { value: pub(fromRow(row)) };
  });
}

export async function setDefaultAddress(email, id) {
  return db.tx(async (t) => {
    if (!(await t.one(`select 1 from addresses where email = $1 and id = $2`, [email, id]))) return false;
    await t.q(`update addresses set is_default = false where email = $1 and is_default`, [email]);
    await t.q(`update addresses set is_default = true where email = $1 and id = $2`, [email, id]);
    return true;
  });
}

// ลบค่าเริ่มต้น → ย้ายค่าเริ่มต้นไปที่อยู่ที่เก่าที่สุดที่เหลือ
export async function deleteAddress(email, id) {
  return db.tx(async (t) => {
    const gone = await t.one(`delete from addresses where email = $1 and id = $2 returning is_default`, [email, id]);
    if (!gone) return false;
    if (gone.is_default) {
      await t.q(
        `update addresses set is_default = true where id = (select id from addresses where email = $1 order by created_at limit 1)`,
        [email]
      );
    }
    return true;
  });
}

// snapshot ที่อยู่ลงออเดอร์ (แก้สมุดที่อยู่ทีหลัง ออเดอร์เดิมไม่เปลี่ยน)
export const snapshot = (a) => ({ name: a.name, phone: a.phone, address: a.address, province: a.province || "", postcode: a.postcode || "" });
