// Lab 11: ชั้นฐานข้อมูล PostgreSQL — migration, transaction, constraint, นำเข้าจาก db.json
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, existsSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { memoryDb, makeUser, code } from "./helpers.js";

const db = await memoryDb();
const R = await import("../src/pg/repo.js");
const { MIGRATIONS } = await import("../src/pg/migrations.js");
const { importJsonIfNeeded } = await import("../src/pg/importJson.js");

test("migration: รันครบทุกอันและบันทึกไว้ (รันซ้ำไม่ซ้ำ)", async () => {
  const done = (await db.q(`select id from schema_migrations order by id`)).map((r) => r.id);
  assert.deepEqual(done, MIGRATIONS.map((m) => m.id));
  for (const t of ["users", "wallets", "ledger", "shops", "products", "orders", "order_items", "cart_items", "auth_tokens"]) {
    assert.ok(await db.one(`select 1 from information_schema.tables where table_name = $1`, [t]), t);
  }
});

test("transaction: throw กลางทาง → ROLLBACK ทุกคำสั่ง", async () => {
  await makeUser(db, "tx@x.com");
  await R.addToWallet(db, "tx@x.com", 100);
  await assert.rejects(
    db.tx(async (t) => {
      await R.addToWallet(t, "tx@x.com", -40);
      await t.q(`insert into audit (id, actor, action) values ('aud_rb', 'x', 'y')`);
      throw new Error("boom");
    })
  );
  assert.equal((await db.one(`select balance from wallets where email = 'tx@x.com'`)).balance, 100);
  assert.equal(await db.one(`select 1 from audit where id = 'aud_rb'`), null);
});

test("constraint: ยอดกระเป๋าติดลบไม่ได้ แม้โค้ดจะพลาด (ฐานข้อมูลกันอีกชั้น)", async () => {
  assert.equal(await code(() => R.addToWallet(db, "tx@x.com", -101)), "23514");
  assert.equal((await db.one(`select balance from wallets where email = 'tx@x.com'`)).balance, 100);
});

test("constraint: ราคาสินค้าต้องเป็นบวก / สต็อกติดลบไม่ได้ / role ต้องถูกต้อง", async () => {
  await makeUser(db, "c@x.com");
  await db.q(`insert into shops (id, owner_email, name, slug, category, status) values ('shp_c','c@x.com','C','c','other','approved')`);
  const ins = (price, stock) =>
    db.q(`insert into products (id, shop_id, type, title, category, price, stock, status) values ($1,'shp_c','product','t','other',$2,$3,'active')`, [
      "prd_" + Math.random(),
      price,
      stock,
    ]);
  assert.equal(await code(() => ins(0, 1)), "23514");
  assert.equal(await code(() => ins(10, -1)), "23514");
  assert.equal(await code(() => ins(10, null)), "no_error");
  assert.equal(await code(() => db.q(`update users set role = 'superuser' where email = 'c@x.com'`)), "23514");
});

test("constraint: idempotency key เดียวกันของผู้ซื้อคนเดียวกัน สร้างออเดอร์ได้ครั้งเดียว", async () => {
  const o = (id) =>
    R.insertOrder(db, {
      id,
      buyerEmail: "c@x.com",
      shopId: "shp_c",
      status: "paid",
      subtotal: 10,
      commissionRate: 0.1,
      fee: 1,
      sellerNet: 9,
      escrow: { status: "held", amount: 10 },
      needsShipping: false,
      idempotencyKey: "same-key-123",
      history: [],
    });
  await o("ord_1");
  assert.equal(await code(() => o("ord_2")), "23505");
  const back = await R.getOrder(db, "ord_1");
  assert.deepEqual(back.escrow, { status: "held", amount: 10 });
  assert.equal(back.commissionRate, 0.1);
});

test("repo: แปลงชนิดข้อมูลถูก (timestamptz→ISO, numeric→number, jsonb→object)", async () => {
  const s = await R.get(db, "shops", "shp_c");
  assert.match(s.createdAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(typeof s.ratingAvg, "number");
  const p = await R.insert(db, "products", { id: "prd_j", shopId: "shp_c", type: "product", title: "j", category: "other", price: 5, status: "draft", images: ["/uploads/a.png"] });
  assert.deepEqual(p.images, ["/uploads/a.png"]);
  await R.addLedger(db, { id: "txn_j", email: "c@x.com", type: "spend", status: "done", tokens: -1, action: "tarot1", ts: 1 });
  const [row] = await R.ledgerWhere(db, "id = 'txn_j'");
  assert.equal(row.action, "tarot1"); // ฟิลด์เสริมเก็บใน data แล้วกลับมาเป็นฟิลด์ปกติ
});

test("นำเข้า db.json: ข้อมูลครบ, ทำครั้งเดียว, เก็บไฟล์เดิมเป็นสำรอง", async () => {
  // ใช้ฐานข้อมูลแยก — ลบข้อมูลที่เทสต์ก่อนหน้าสร้างไว้
  await db.q(`truncate users, events, wallets, ledger, shops, products, orders, order_items, audit, cart_items restart identity cascade`);
  const dir = mkdtempSync(join(tmpdir(), "selene-import-"));
  writeFileSync(
    join(dir, "db.json"),
    JSON.stringify({
      users: [
        { name: "Old", email: "old@x.com", role: "admin", verified: true, passHash: "h", createdAt: "2026-01-01T00:00:00.000Z" },
        { name: "B", email: "b@x.com", role: "user", verified: true, createdAt: "2026-01-02T00:00:00.000Z" },
      ],
      events: [{ email: "old@x.com", name: "Old", type: "tarot", ts: 1700000000000 }],
      refresh: [{ token: "expired", email: "old@x.com", expires: 1 }],
      wallets: [{ email: "b@x.com", balance: 42 }, { email: "ghost@x.com", balance: 5 }],
      ledger: [{ id: "grn_old", email: "b@x.com", type: "grant", status: "done", tokens: 42, by: "old@x.com", ts: 1700000000001 }],
      shops: [{ id: "shp_old", ownerEmail: "old@x.com", name: "ร้านเก่า", slug: "old", description: "", category: "amulet", status: "approved", statusReason: "", balance: 0, payoutInfo: null, ratingAvg: 0, ratingCount: 0, createdAt: "2026-01-03T00:00:00.000Z", updatedAt: "2026-01-03T00:00:00.000Z", approvedAt: null, someOldField: 1 }],
      products: [{ id: "prd_old", shopId: "shp_old", type: "product", title: "ของเก่า", description: "", category: "amulet", price: 99, stock: 3, images: [], status: "active", soldCount: 0, ratingAvg: 0, ratingCount: 0, createdAt: "2026-01-03T00:00:00.000Z", updatedAt: "2026-01-03T00:00:00.000Z" }],
      orders: [],
      carts: [{ email: "b@x.com", items: [{ productId: "prd_old", qty: 2 }, { productId: "prd_gone", qty: 1 }] }],
    })
  );
  const res = await importJsonIfNeeded({ dataDir: dir });
  assert.equal(res.imported, true);
  assert.equal(res.counts.users, 2);
  assert.equal(res.counts.wallets, 1); // กระเป๋าของผู้ใช้ที่ไม่มีอยู่ถูกข้าม
  assert.equal(res.counts.refresh, undefined); // token หมดอายุไม่นำเข้า
  assert.equal(res.counts.cartItems, 1); // สินค้าที่ไม่มีแล้วถูกข้าม
  assert.equal((await db.one(`select balance from wallets where email = 'b@x.com'`)).balance, 42);
  assert.equal((await R.get(db, "users", "old@x.com")).role, "admin");
  assert.equal((await R.get(db, "products", "prd_old")).price, 99);
  assert.ok(!existsSync(join(dir, "db.json")));
  assert.ok(readdirSync(dir).some((f) => f.startsWith("db.json.imported-")));

  // ครั้งที่สองไม่นำเข้าซ้ำ
  writeFileSync(join(dir, "db.json"), JSON.stringify({ users: [{ name: "X", email: "x@x.com" }] }));
  assert.equal((await importJsonIfNeeded({ dataDir: dir })).reason, "db_not_empty");
  rmSync(dir, { recursive: true, force: true });
});
