// Lab 15: ค่าส่ง, สมุดที่อยู่, ขนส่ง/เลขพัสดุ
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { memoryDb, makeUser, grant, balance, code } from "./helpers.js";

process.env.UPLOAD_DIR = join(mkdtempSync(join(tmpdir(), "selene-ship-")), "uploads");
process.env.MARKET_COMMISSION_RATE = "0.10";
delete process.env.FREE_SHIPPING_MIN; // ชุดนี้ทดสอบค่าส่งจริง
const db = await memoryDb();
const R = await import("../src/pg/repo.js");
const svc = await import("../src/market/service.js");
const SHIP = await import("../src/market/shipping.js");

let k = 0;
const key = () => `ship-key-${++k}-xxxxxxxx`;
const admin = await makeUser(db, "admin@x.com", "admin");
const seller = await makeUser(db, "seller@x.com");
const buyer = await makeUser(db, "buyer@x.com");
const other = await makeUser(db, "other@x.com");
const addr = { name: "นก ผู้ซื้อ", phone: "081-234-5678", address: "99/9 ถนนสุขุมวิท แขวงคลองเตย", province: "กรุงเทพฯ", postcode: "10110" };
let shop, heavy, light, service;

test("อัตราค่าส่ง: ตามขั้นน้ำหนัก + ส่วนเกินคิดต่อ กก. (ปัดขึ้น)", () => {
  assert.equal(SHIP.shippingFee("standard", 1), 35);
  assert.equal(SHIP.shippingFee("standard", 500), 35);
  assert.equal(SHIP.shippingFee("standard", 501), 45);
  assert.equal(SHIP.shippingFee("standard", 5000), 90);
  assert.equal(SHIP.shippingFee("standard", 5001), 105); // +1 กก.
  assert.equal(SHIP.shippingFee("standard", 7200), 90 + 3 * 15); // เกิน 2.2 กก. → ปัดเป็น 3
  assert.equal(SHIP.shippingFee("express", 400), 60);
  assert.equal(SHIP.shippingFee("teleport", 400), null);
});

test("สมุดที่อยู่: ตรวจข้อมูล, ที่อยู่แรกเป็นค่าเริ่มต้น, ค่าเริ่มต้นมีได้อันเดียว", async () => {
  assert.equal((await SHIP.saveAddress(buyer.email, { ...addr, postcode: "123" })).error, "shipping_postcode");
  assert.equal((await SHIP.saveAddress(buyer.email, { ...addr, phone: "12" })).error, "shipping_phone");
  const a1 = (await SHIP.saveAddress(buyer.email, addr)).value;
  assert.equal(a1.isDefault, true);
  assert.equal(a1.phone, "0812345678");
  const a2 = (await SHIP.saveAddress(buyer.email, { ...addr, label: "ที่ทำงาน", address: "1 อาคารสาทร ชั้น 20 สาทร" })).value;
  assert.equal(a2.isDefault, false);
  await SHIP.setDefaultAddress(buyer.email, a2.id);
  const list = await SHIP.listAddresses(buyer.email);
  assert.deepEqual(list.map((a) => [a.label, a.isDefault]), [["ที่ทำงาน", true], ["", false]]);
  // ลบค่าเริ่มต้น → อันที่เหลือกลายเป็นค่าเริ่มต้น
  await SHIP.deleteAddress(buyer.email, a2.id);
  assert.equal((await SHIP.listAddresses(buyer.email))[0].isDefault, true);
  // ที่อยู่ของคนอื่นแก้/ลบไม่ได้
  assert.equal(await SHIP.deleteAddress(other.email, a1.id), false);
  assert.equal((await SHIP.saveAddress(other.email, addr, a1.id)).error, "address_not_found");
});

test("สมุดที่อยู่: เก็บได้สูงสุด 10 ที่", async () => {
  for (let i = 0; i < 10; i++) await SHIP.saveAddress(other.email, { ...addr, label: "ที่ " + i });
  assert.equal((await SHIP.saveAddress(other.email, addr)).error, "too_many_addresses");
});

test("ใบเสนอราคา: คำนวณน้ำหนักรวม (ใช้ค่าเริ่มต้นถ้าไม่ระบุ) + ตัวเลือกค่าส่ง", async () => {
  shop = await svc.applyShop(seller, { name: "ร้านส่งของ", category: "worship" });
  shop = await svc.moderateShop(admin, shop.id, "approve");
  heavy = await svc.createProductFor(shop, { type: "product", title: "ชุดไหว้ใหญ่", category: "worship", price: 500, stock: 10, weightG: 1200, status: "active" });
  light = await svc.createProductFor(shop, { type: "product", title: "ธูป", category: "worship", price: 20, stock: 50, status: "active" }); // ไม่ระบุน้ำหนัก → 200 ก.
  service = await svc.createProductFor(shop, { type: "service", title: "สวดให้ทางออนไลน์", category: "ritual", price: 100, status: "active" });

  await svc.setCart(buyer, [{ productId: heavy.id, qty: 1 }, { productId: light.id, qty: 2 }, { productId: service.id, qty: 1 }]);
  const g = (await svc.quoteCart(buyer)).groups[0];
  assert.equal(g.weightG, 1200 + 400); // บริการไม่มีน้ำหนัก
  assert.deepEqual(g.shippingOptions.map((o) => [o.method, o.fee]), [["standard", 60], ["express", 95]]);
});

test("checkout: เลือกที่อยู่จากสมุด + ส่งด่วน → ค่าส่งเข้า escrow, ร้านได้ค่าส่งเต็ม ไม่หักค่าคอม", async () => {
  await grant(db, buyer.email, 5000);
  const [a] = await SHIP.listAddresses(buyer.email);
  const { order } = await svc.checkout(buyer, { shopId: shop.id, addressId: a.id, shippingMethod: "express", idempotencyKey: key() });
  assert.deepEqual([order.subtotal, order.shippingFee, order.shippingMethod], [640, 95, "express"]);
  assert.equal(order.escrow.amount, 735);
  assert.equal(order.fee, 64); // 10% ของค่าสินค้าเท่านั้น
  assert.equal(order.sellerNet, 640 - 64 + 95);
  assert.equal(await balance(db, buyer.email), 5000 - 735);
  assert.equal(order.shipping.postcode, "10110");

  // ที่อยู่ในออเดอร์เป็น snapshot — แก้สมุดที่อยู่ทีหลังไม่กระทบ
  await SHIP.saveAddress(buyer.email, { ...addr, address: "ย้ายบ้านไปที่ใหม่แล้ว ซอย 99" }, a.id);
  assert.equal((await R.getOrder(db, order.id)).shipping.address, addr.address);

  // ส่งของต้องมีขนส่ง + เลขพัสดุ
  await svc.actOnOrder(seller, order.id, "accept");
  assert.equal(await code(() => svc.actOnOrder(seller, order.id, "ship")), "bad_carrier");
  assert.equal(await code(() => svc.actOnOrder(seller, order.id, "ship", { carrier: "flash", trackingNo: "12" })), "bad_tracking_no");
  await svc.actOnOrder(seller, order.id, "ship", { carrier: "flash", trackingNo: "th 1234-5678" });
  const view = await svc.getOrder(buyer, order.id);
  assert.deepEqual(view.tracking, { carrier: "flash", carrierName: "Flash Express", trackingNo: "TH12345678", trackingPage: "https://www.flashexpress.co.th/fle/tracking" });
  assert.equal(view.total, 735);

  await svc.actOnOrder(seller, order.id, "deliver");
  await svc.actOnOrder(buyer, order.id, "complete");
  assert.equal((await R.get(db, "shops", shop.id)).balance, 671);
  assert.ok((await svc.moneyCheck()).balanced);
});

test("checkout: กรอกที่อยู่ใหม่ + ติ๊กบันทึก → เพิ่มเข้าสมุด / ยกเลิก → คืนค่าส่งด้วย", async () => {
  const n0 = (await SHIP.listAddresses(buyer.email)).length;
  await svc.setCart(buyer, [{ productId: light.id, qty: 1 }]);
  const before = await balance(db, buyer.email);
  const { order } = await svc.checkout(buyer, {
    shopId: shop.id,
    shipping: { ...addr, address: "88 หมู่ 2 ตำบลบ้านใหม่ อำเภอเมือง", province: "เชียงใหม่", postcode: "50000" },
    saveAddress: true,
    idempotencyKey: key(),
  });
  assert.equal(order.shippingFee, 35);
  assert.equal(order.shippingMethod, "standard");
  assert.equal((await SHIP.listAddresses(buyer.email)).length, n0 + 1);

  await svc.actOnOrder(buyer, order.id, "cancel");
  assert.equal(await balance(db, buyer.email), before); // คืนทั้งค่าสินค้าและค่าส่ง
  assert.ok((await svc.moneyCheck()).balanced);
});

test("checkout: ที่อยู่ของคนอื่น / วิธีส่งที่ไม่มี → ไม่ผ่าน", async () => {
  const [theirs] = await SHIP.listAddresses(other.email);
  await svc.setCart(buyer, [{ productId: light.id, qty: 1 }]);
  assert.equal(await code(() => svc.checkout(buyer, { shopId: shop.id, addressId: theirs.id, idempotencyKey: key() })), "address_not_found");
  const [mine] = await SHIP.listAddresses(buyer.email);
  assert.equal(await code(() => svc.checkout(buyer, { shopId: shop.id, addressId: mine.id, shippingMethod: "drone", idempotencyKey: key() })), "bad_shipping_method");
});

test("บริการล้วน: ไม่ต้องมีที่อยู่ ไม่มีค่าส่ง", async () => {
  await svc.setCart(buyer, [{ productId: service.id, qty: 1 }]);
  const g = (await svc.quoteCart(buyer)).groups[0];
  assert.deepEqual([g.needsShipping, g.shippingOptions.length], [false, 0]);
  const { order } = await svc.checkout(buyer, { shopId: shop.id, idempotencyKey: key() });
  assert.deepEqual([order.shippingFee, order.shippingMethod, order.shipping], [0, null, null]);
});
