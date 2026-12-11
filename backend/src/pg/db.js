// =====================================================================
// pg/db.js — การเชื่อมต่อ PostgreSQL (Lab 11)
// ---------------------------------------------------------------------
// • ตั้ง DATABASE_URL  → ใช้ PostgreSQL จริงผ่าน `pg` (production)
// • ไม่ตั้ง            → ใช้ PGlite (PostgreSQL ตัวจริงที่คอมไพล์เป็น WASM รันในโปรเซส Node)
//                        เก็บไฟล์ที่ DATA_DIR/pg — ไม่ต้องติดตั้งอะไรเพิ่ม เหมาะกับตอนพัฒนา/เทสต์
//                        DATA_DIR=memory → ฐานข้อมูลในหน่วยความจำ (ใช้ในเทสต์)
// SQL ชุดเดียวกันใช้ได้ทั้งสองแบบ
//
// API ที่ใช้ทั้งระบบ:
//   q(sql, params)   → rows[]
//   one(sql, params) → แถวแรก หรือ null
//   tx(async (t) => …) → ทำทั้งหมดใน transaction เดียว (t มี q/one เหมือนกัน)
//                        throw = ROLLBACK ทั้งหมด
// =====================================================================

import { mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { MIGRATIONS } from "./migrations.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

let driver = null; // { query(text, params) → rows, transaction(fn), close(), kind }

function wrap(queryFn) {
  const q = async (text, params = []) => queryFn(text, params);
  return { q, one: async (text, params) => (await q(text, params))[0] || null };
}

async function openPg(url) {
  const pg = (await import("pg")).default;
  // BIGINT (เช่น ts เป็นมิลลิวินาที) → number ให้ตรงกับ PGlite (ค่าเราไม่เกิน 2^53)
  pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
  const pool = new pg.Pool({ connectionString: url, max: parseInt(process.env.PG_POOL_MAX || "10", 10) });
  return {
    kind: "postgres",
    query: async (text, params) => (await pool.query(text, params)).rows,
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const out = await fn(wrap(async (t, p) => (await client.query(t, p)).rows));
        await client.query("COMMIT");
        return out;
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

async function openPglite(dataDir) {
  const { PGlite } = await import("@electric-sql/pglite");
  let target = "memory://";
  if (dataDir !== "memory") {
    target = join(dataDir, "pg");
    mkdirSync(target, { recursive: true });
  }
  const db = await PGlite.create(target);
  return {
    kind: target === "memory://" ? "pglite-memory" : "pglite",
    query: async (text, params) => (await db.query(text, params)).rows,
    // PGlite มีการเชื่อมต่อเดียว — transaction ถูกต่อคิวทีละอัน จึงไม่มีการแย่งแถวกัน
    transaction: (fn) => db.transaction(async (t) => fn(wrap(async (text, params) => (await t.query(text, params)).rows))),
    close: () => db.close(),
  };
}

async function migrate() {
  await driver.query(`create table if not exists schema_migrations (id text primary key, applied_at timestamptz not null default now())`, []);
  const done = new Set((await driver.query(`select id from schema_migrations`, [])).map((r) => r.id));
  for (const m of MIGRATIONS) {
    if (done.has(m.id)) continue;
    await driver.transaction(async (t) => {
      for (const stmt of m.sql.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) await t.q(stmt);
      await t.q(`insert into schema_migrations (id) values ($1)`, [m.id]);
    });
    console.log(`  ✦ migration ${m.id} applied`);
  }
}

// เปิดฐานข้อมูล + รัน migration ที่ยังไม่ได้รัน — เรียกครั้งเดียวตอนเริ่มเซิร์ฟเวอร์
export async function initDb() {
  if (driver) return driver;
  const url = process.env.DATABASE_URL;
  const dataDir = process.env.DATA_DIR || join(__dirname, "..", "..", "data");
  driver = url ? await openPg(url) : await openPglite(dataDir);
  await migrate();
  return driver;
}

export async function closeDb() {
  if (driver) await driver.close();
  driver = null;
}

export const dbKind = () => driver?.kind || "closed";

const need = () => {
  if (!driver) throw new Error("database not initialised — call initDb() first");
  return driver;
};

export const q = (text, params = []) => need().query(text, params);
export const one = async (text, params = []) => (await q(text, params))[0] || null;
export const tx = (fn) => need().transaction(fn);

// รหัส error ของ PostgreSQL ที่โค้ดเราจัดการเอง
export const PG = { UNIQUE: "23505", CHECK: "23514", FK: "23503" };
