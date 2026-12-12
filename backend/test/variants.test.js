// Lab 14: ตัวเลือกสินค้า — ราคา/สต็อกต่อตัวเลือก, ตะกร้า, checkout, คืนสต็อก, snapshot ในออเดอร์
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { memoryDb, makeUser, grant, balance, code } from "./helpers.js";

process.env.UPLOAD_DIR = join(mkdtempSync(join(tmpdir(), "selene-var-")), "uploads");
// เทสต์ชุดนี้ไม่ได้ทดสอบค่าส่ง → ส่งธรรมดาฟรี ตัวเลขเงินจะได้ตรงไปตรงมา (ค่าส่งทดสอบใน shipping.test.js)
process.env.FREE_SHIPPING_MIN = "1";
const db = await memoryDb();
const R = await import("../src/pg/repo.js");
const svc = await import("../src/market/service.js");

let k = 0;
const key = () => `var-key-${++k}-xxxxxxxx`;
const admin = await makeUser(db, "admin@x.com", "admin");
const seller = await makeUser(db, "seller@x.com");
const buyer = await makeUser(db, "buyer@x.com");
const ship = { name: "ผู้ซื้อ", phone: "0812345678", address: "1 ถนนทดสอบ กรุงเทพฯ 10100" };
let shop, p, v;

const reload = async () => {
  const fresh = await R.get(db, "products", p.id);
  const vs = await svc.variantsOf([p.id]);
  v = Object.fromEntries(vs.map((x) => [x.name, x]));
  return fresh;
};

test("สร้างสินค้าพร้อมตัวเลือก → ราคาเริ่มต้น = ต่ำสุด, สต็อกรวม", async () => {
  shop = await svc.applyShop(seller, { name: "ร้านหิน", category: "crystal" });
  shop = await svc.moderateShop(admin, shop.id, "approve");
  p = await svc.createProductFor(shop, {
    type: "product",
    title: "สร้อยหิน",
    category: "crystal",
    price: 999, // ถูกแทนด้วยราคาของตัวเลือก
    status: "active",
    variants: [
      { name: "S", price: 300, stock: 2 },
      { name: "M", price: 350, stock: 5 },
      { name: "L", price: 400, stock: 0 },
    ],
  });
  assert.equal(p.hasVariants, true);
  assert.equal(p.price, 300);
  assert.equal(p.stock, 7);
  await reload();
  assert.deepEqual(Object.keys(v), ["S", "M", "L"]);

  const view = await svc.getProductView(p.id);
  assert.equal(view.product.variants.length, 3);
  assert.equal((await svc.searchProducts({ max: 320 })).total, 1); // กรองราคาจากราคาเริ่มต้น
});

test("ตรวจตัวเลือก: ชื่อซ้ำ / ราคาผิด / เกินจำนวน", async () => {
  const bad = (variants) => code(() => svc.updateProduct(p, { variants }));
  assert.equal(await bad([{ name: "A", price: 1 }, { name: "a", price: 2 }]), "variant_name_duplicate");
  assert.equal(await bad([{ name: "A", price: 0 }]), "bad_variant_price");
  assert.equal(await bad([{ name: "", price: 10 }]), "variant_name_length");
  assert.equal(await bad(Array.from({ length: 21 }, (_, i) => ({ name: "v" + i, price: 1 }))), "bad_variants");
  assert.equal(await bad([{ id: "var_0000000000000000", name: "X", price: 1 }]), "variant_not_found");
});

test("ตะกร้า: สินค้ามีตัวเลือกต้องเลือกก่อน, ราคา/สต็อกตามตัวเลือก, แยกบรรทัดตามตัวเลือก", async () => {
  await svc.setCart(buyer, [{ productId: p.id, qty: 1 }]);
  assert.equal((await svc.quoteCart(buyer)).groups[0].items[0].problem, "choose_variant");

  await svc.setCart(buyer, []);
  await svc.addToCart(buyer, p.id, 1, v.S.id);
  await svc.addToCart(buyer, p.id, 2, v.M.id);
  await svc.addToCart(buyer, p.id, 1, v.S.id); // รวมกับบรรทัด S เดิม
  const q = await svc.quoteCart(buyer);
  const lines = Object.fromEntries(q.groups[0].items.map((i) => [i.variantName, i]));
  assert.deepEqual([lines.S.qty, lines.S.unitPrice, lines.M.qty, lines.M.unitPrice], [2, 300, 2, 350]);
  assert.equal(q.total, 1300);

  await svc.addToCart(buyer, p.id, 1, v.L.id);
  assert.equal((await svc.quoteCart(buyer)).groups[0].items.find((i) => i.variantName === "L").problem, "out_of_stock");
  await svc.removeFromCart(buyer, p.id, v.L.id);
  assert.equal(await code(() => svc.addToCart(buyer, p.id, 1, "var_ffffffffffffffff")), "variant_not_found");
});

test("checkout: ตัดสต็อกรายตัวเลือก + เก็บชื่อ/ราคาตัวเลือกเป็น snapshot", async () => {
  await grant(db, buyer.email, 5000);
  const { order } = await svc.checkout(buyer, { shopId: shop.id, shipping: ship, idempotencyKey: key() });
  assert.equal(order.subtotal, 1300);
  const fresh = await reload();
  assert.deepEqual([v.S.stock, v.M.stock, fresh.stock], [0, 3, 3]);
  const items = await R.all(db, "order_items", "order_id = $1", [order.id], "order by unit_price");
  assert.deepEqual(items.map((i) => [i.variantName, i.unitPrice, i.qty]), [["S", 300, 2], ["M", 350, 2]]);
  assert.equal((await svc.quoteCart(buyer)).count, 0);

  // ยกเลิก → คืนสต็อกกลับไปที่ตัวเลือกเดิม
  await svc.actOnOrder(buyer, order.id, "cancel");
  const back = await reload();
  assert.deepEqual([v.S.stock, v.M.stock, back.stock], [2, 5, 7]);
  assert.equal(await balance(db, buyer.email), 5000);
});

test("checkout: ซื้อเกินสต็อกของตัวเลือก → ไม่ผ่าน และไม่มีอะไรเปลี่ยน", async () => {
  await svc.setCart(buyer, [{ productId: p.id, variantId: v.S.id, qty: 3 }]);
  assert.equal((await svc.quoteCart(buyer)).groups[0].items[0].problem, "insufficient_stock");
  assert.equal(await code(() => svc.checkout(buyer, { shopId: shop.id, shipping: ship, idempotencyKey: key() })), "cart_has_problems");
  assert.equal((await reload()).stock, 7);
});

test("แก้ตัวเลือก: เปลี่ยนชื่อสลับกันได้, ลบตัวเลือกแล้วออเดอร์เก่ายังเห็นชื่อเดิม", async () => {
  await svc.setCart(buyer, [{ productId: p.id, variantId: v.M.id, qty: 1 }]);
  const { order } = await svc.checkout(buyer, { shopId: shop.id, shipping: ship, idempotencyKey: key() });

  // สลับชื่อ S ↔ M ในครั้งเดียว (ต้องไม่ชน unique index) และลบ L
  await svc.updateProduct(await R.get(db, "products", p.id), {
    variants: [
      { id: v.S.id, name: "M", price: 300, stock: 2 },
      { id: v.M.id, name: "S", price: 360, stock: 4 },
    ],
  });
  const fresh = await reload();
  assert.deepEqual(Object.keys(v).sort(), ["M", "S"]);
  assert.equal(fresh.price, 300);
  assert.equal(fresh.stock, 6);

  // ลบตัวเลือกที่ถูกซื้อไปแล้ว → ประวัติออเดอร์ยังอยู่ครบ
  await svc.updateProduct(fresh, { variants: [{ id: v.M.id, name: "M", price: 300, stock: 2 }] });
  const view = await svc.getOrder(buyer, order.id);
  assert.equal(view.items[0].variantName, "M"); // ชื่อตอนซื้อ
  assert.equal(view.items[0].unitPrice, 350);
});

test("เลิกใช้ตัวเลือก (ส่ง []) → กลับไปใช้ราคา/สต็อกของสินค้าเอง", async () => {
  const fresh = await svc.updateProduct(await R.get(db, "products", p.id), { variants: [], price: 500, stock: 1 });
  assert.equal(fresh.hasVariants, false);
  assert.deepEqual([fresh.price, fresh.stock], [500, 1]);
  assert.equal((await svc.variantsOf([p.id])).length, 0);
  assert.ok((await svc.moneyCheck()).balanced);
});
