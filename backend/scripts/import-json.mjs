// npm run import:json — ย้ายข้อมูลจาก data/db.json เข้า PostgreSQL ด้วยมือ (ปกติเซิร์ฟเวอร์ทำเองตอนเริ่ม)
// ⚠ ปิดเซิร์ฟเวอร์ก่อนถ้าใช้ PGlite (ฐานข้อมูลในโฟลเดอร์ data/pg เปิดได้ทีละโปรเซส)
import "dotenv/config";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { initDb, closeDb } from "../src/pg/db.js";
import { importJsonIfNeeded } from "../src/pg/importJson.js";

const dataDir = process.env.DATA_DIR || join(dirname(fileURLToPath(import.meta.url)), "..", "data");
await initDb();
console.log(await importJsonIfNeeded({ dataDir }));
await closeDb();
