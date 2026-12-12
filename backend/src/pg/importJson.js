// =====================================================================
// pg/importJson.js — ย้ายข้อมูลจาก data/db.json (ระบบเก่า) เข้า PostgreSQL (Lab 11)
// ---------------------------------------------------------------------
// • เซิร์ฟเวอร์เรียกเองตอนเริ่ม: ถ้าตาราง users ยังว่าง และมี db.json → นำเข้าทั้งหมด
// • สั่งเองได้: npm run import:json  (ไม่นำเข้าซ้ำถ้ามีข้อมูลแล้ว)
// • ทำใน transaction เดียว — พังกลางทาง = ไม่มีอะไรถูกเขียน
// • นำเข้าแล้วเปลี่ยนชื่อไฟล์เป็น db.json.imported-<เวลา> (เก็บไว้เป็นสำรอง ไม่ลบ)
// =====================================================================

import { createHash } from "node:crypto";
import { existsSync, readFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import * as db from "./db.js";
import * as R from "./repo.js";

const snake = (s) => s.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase());

// เก็บเฉพาะฟิลด์ที่มีคอลัมน์จริง (ข้อมูลเก่าอาจมีฟิลด์เกิน)
async function columnsOf(t, table) {
  const rows = await t.q(`select column_name from information_schema.columns where table_name = $1`, [table]);
  return new Set(rows.map((r) => r.column_name));
}
const pick = (obj, cols) => Object.fromEntries(Object.entries(obj).filter(([k]) => cols.has(snake(k))));

// แปลงเวลาแบบตัวเลข (ms) / ISO ให้ Postgres เข้าใจ
const toIso = (v) => (v === null || v === undefined ? v : typeof v === "number" ? new Date(v).toISOString() : v);

export async function importJsonIfNeeded({ dataDir, force = false } = {}) {
  const file = join(dataDir, "db.json");
  if (!existsSync(file)) return { imported: false, reason: "no_file" };
  if (!force && (await db.one(`select 1 from users limit 1`))) return { imported: false, reason: "db_not_empty" };

  const src = JSON.parse(readFileSync(file, "utf8"));
  const counts = {};
  const count = (k, n = 1) => (counts[k] = (counts[k] || 0) + n);

  await db.tx(async (t) => {
    const cols = {};
    for (const tb of ["users", "shops", "products", "order_items", "reviews", "disputes", "payouts", "reports", "audit"]) cols[tb] = await columnsOf(t, tb);

    for (const u of src.users || []) {
      await R.insert(t, "users", pick({ ...u, role: u.role === "admin" ? "admin" : "user", verified: !!u.verified, createdAt: toIso(u.createdAt) || new Date().toISOString() }, cols.users));
      count("users");
    }
    const emails = new Set((src.users || []).map((u) => u.email));

    for (const x of src.refresh || []) {
      if (!emails.has(x.email) || x.expires <= Date.now()) continue;
      // ฐานข้อมูลเก็บแค่ hash ของ refresh token (ดู routes/auth.js)
      const hash = createHash("sha256").update(String(x.token)).digest("hex");
      await t.q(`insert into refresh_tokens (token, email, expires) values ($1,$2,$3) on conflict do nothing`, [hash, x.email, x.expires]);
      count("refresh");
    }
    for (const e of src.events || []) {
      await t.q(`insert into events (email, name, type, model, feature, ts) values ($1,$2,$3,$4,$5,$6)`, [e.email, e.name, e.type, e.model || null, e.feature || null, e.ts]);
      count("events");
    }
    for (const w of src.wallets || []) {
      if (!emails.has(w.email)) continue;
      await t.q(`insert into wallets (email, balance) values ($1,$2)`, [w.email, w.balance]);
      count("wallets");
    }
    for (const x of src.ledger || []) {
      await R.addLedger(t, { ...x, ts: typeof x.ts === "number" ? x.ts : Date.parse(x.ts) || Date.now() });
      count("ledger");
    }
    for (const s of src.shops || []) {
      await R.insert(t, "shops", pick(s, cols.shops));
      count("shops");
    }
    for (const p of src.products || []) {
      await R.insert(t, "products", pick(p, cols.products));
      count("products");
    }
    for (const o of src.orders || []) {
      await R.insertOrder(t, {
        id: o.id,
        buyerEmail: o.buyerEmail,
        shopId: o.shopId,
        status: o.status,
        subtotal: o.subtotal,
        commissionRate: o.commissionRate,
        fee: o.fee,
        sellerNet: o.sellerNet,
        escrow: o.escrow,
        needsShipping: !!o.needsShipping,
        shipping: o.shipping || null,
        trackingNo: o.trackingNo || null,
        note: o.note || "",
        idempotencyKey: o.idempotencyKey || null,
        history: o.history || [],
        autoCancelAt: toIso(o.autoCancelAt) || null,
        autoCompleteAt: toIso(o.autoCompleteAt) || null,
        createdAt: o.createdAt,
        updatedAt: o.updatedAt || o.createdAt,
      });
      count("orders");
    }
    for (const [table, key] of [["order_items", "orderItems"], ["reviews", "reviews"], ["disputes", "disputes"], ["payouts", "payouts"], ["reports", "reports"], ["audit", "audit"]]) {
      for (const row of src[key] || []) {
        await R.insert(t, table, pick(row, cols[table]));
        count(key);
      }
    }
    for (const c of src.carts || []) {
      if (!emails.has(c.email)) continue;
      for (const it of c.items || []) {
        const ins = await t.q(
          `insert into cart_items (email, product_id, qty) select $1,$2,$3 where exists (select 1 from products where id = $2) on conflict do nothing returning 1`,
          [c.email, it.productId, it.qty]
        );
        if (ins.length) count("cartItems"); // นับเฉพาะที่เข้าจริง (สินค้าที่ไม่มีแล้วถูกข้าม)
      }
    }
  });

  const backup = `${file}.imported-${Date.now()}`;
  renameSync(file, backup);
  return { imported: true, counts, backup };
}
