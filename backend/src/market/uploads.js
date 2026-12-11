// =====================================================================
// market/uploads.js — อัปโหลดรูปสินค้า (Lab 3)
// ---------------------------------------------------------------------
// • client ส่ง "ไฟล์ดิบ" มาตรง ๆ (Content-Type: image/png | image/jpeg | image/webp)
//   ไม่ใช้ multipart จึงไม่ต้องลงไลบรารีเพิ่ม
// • ไม่เชื่อ Content-Type ที่ส่งมา — ตรวจ magic bytes ของไฟล์จริงเสมอ
// • ตั้งชื่อไฟล์ใหม่แบบสุ่มทุกครั้ง (ไม่ใช้ชื่อจากผู้ใช้) กัน path traversal / ทับไฟล์
// • เสิร์ฟพร้อม nosniff + CSP ปิดทุกอย่าง — ต่อให้มีคนแอบยัด HTML มาก็รันไม่ได้
// • ทุกไฟล์มีเจ้าของ (ตาราง uploads: ชื่อไฟล์ → ร้าน) — ร้านอื่นเอารูปเราไปใส่สินค้า/สั่งลบไม่ได้
// • โควตาต่อร้าน + เก็บกวาดรูปที่อัปโหลดแล้วไม่ได้ใช้เกิน 1 วัน (กันดิสก์เต็ม)
// =====================================================================

import { mkdirSync, writeFileSync, unlinkSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import * as db from "../pg/db.js";
import { MarketError } from "./service.js";
import { stripMetadata } from "./imageMeta.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const UPLOAD_DIR = process.env.UPLOAD_DIR || join(__dirname, "..", "..", "uploads");
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
export const UPLOAD_TYPES = ["image/png", "image/jpeg", "image/webp"];

const SIGNATURES = [
  { ext: "png", ok: (b) => b.length > 8 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG" },
  { ext: "jpg", ok: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: "webp", ok: (b) => b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP" },
];

const NAME_RE = /^[0-9a-f]{24}\.(png|jpg|webp)$/;

export function saveImage(buf) {
  if (!Buffer.isBuffer(buf) || !buf.length) throw new MarketError("no_file", 400);
  if (buf.length > MAX_UPLOAD_BYTES) throw new MarketError("file_too_large", 413);
  const sig = SIGNATURES.find((s) => s.ok(buf));
  if (!sig) throw new MarketError("bad_image_type", 415);
  // ลบ EXIF/GPS และข้อมูลแฝงอื่นก่อนบันทึก (รูปสินค้าเปิดให้ทุกคนดาวน์โหลด) — ดู imageMeta.js
  let clean;
  try {
    clean = stripMetadata(buf, sig.ext);
  } catch {
    throw new MarketError("bad_image_type", 415); // โครงสร้างไฟล์ผิดปกติ — ไม่บันทึก
  }
  mkdirSync(UPLOAD_DIR, { recursive: true });
  const name = `${randomBytes(12).toString("hex")}.${sig.ext}`;
  writeFileSync(join(UPLOAD_DIR, name), clean, { flag: "wx" });
  return `/uploads/${name}`;
}

// path ที่ระบบออกให้จริง และไฟล์ยังอยู่
export function imageExists(path) {
  const name = String(path).replace(/^\/uploads\//, "");
  return NAME_RE.test(name) && existsSync(join(UPLOAD_DIR, name));
}

export function deleteImages(paths = []) {
  for (const p of paths) {
    const name = String(p).replace(/^\/uploads\//, "");
    if (!NAME_RE.test(name)) continue;
    try {
      unlinkSync(join(UPLOAD_DIR, name));
    } catch {
      /* หายไปแล้ว ไม่เป็นไร */
    }
  }
}

// ---------------------------------------------------------------------
// เจ้าของไฟล์ + โควตา
// ---------------------------------------------------------------------
export const UPLOAD_QUOTA = { unusedFiles: 60, bytesPerDay: 60 * 1024 * 1024 };
const UNUSED_TTL_MS = 24 * 60 * 60 * 1000;
const nameOf = (path) => String(path).replace(/^\/uploads\//, "");
// รูปนี้ยังถูกสินค้าตัวไหนใช้อยู่ไหม (images เป็น jsonb array ของ path)
const REFERENCED = `exists (select 1 from products p where p.images ? ('/uploads/' || u.name))`;

// ตรวจโควตาก่อนรับไฟล์ใหม่ของร้าน
export async function checkUploadQuota(shopId) {
  const r = await db.one(
    `select count(*) filter (where not ${REFERENCED})::int as unused,
            coalesce(sum(bytes) filter (where created_at > now() - interval '1 day'), 0)::bigint as bytes
       from uploads u where shop_id = $1`,
    [shopId]
  );
  if (r.unused >= UPLOAD_QUOTA.unusedFiles) throw new MarketError("too_many_unused_uploads", 429);
  if (Number(r.bytes) >= UPLOAD_QUOTA.bytesPerDay) throw new MarketError("upload_quota_exceeded", 429);
}

export async function recordUpload(shopId, path, bytes) {
  await db.q(`insert into uploads (name, shop_id, bytes) values ($1,$2,$3) on conflict (name) do nothing`, [nameOf(path), shopId, bytes]);
}

// ตัวตรวจแบบ sync สำหรับ service: path ต้องเป็นของร้านนี้ (หรือเป็นรูปเดิมของสินค้านี้อยู่แล้ว) และไฟล์ยังอยู่จริง
export async function ownImageChecker(shopId, keep = []) {
  const rows = await db.q(`select name from uploads where shop_id = $1`, [shopId]);
  const own = new Set(rows.map((r) => "/uploads/" + r.name));
  for (const k of keep) own.add(k);
  return (path) => own.has(path) && imageExists(path);
}

// ลบเฉพาะไฟล์ของร้านนี้ที่ไม่มีสินค้าตัวไหนใช้แล้ว
export async function deleteUnusedOwned(shopId, paths = []) {
  const names = paths.map(nameOf).filter((n) => NAME_RE.test(n));
  if (!names.length) return 0;
  const rows = await db.q(`delete from uploads u where shop_id = $1 and name = any($2) and not ${REFERENCED} returning name`, [shopId, names]);
  deleteImages(rows.map((r) => r.name));
  return rows.length;
}

// ไฟล์ที่อัปโหลดก่อนมีตาราง uploads → ผูกเจ้าของจากสินค้าที่ใช้อยู่ (รันตอนเริ่มเซิร์ฟเวอร์ ปลอดภัยที่จะรันซ้ำ)
export async function backfillUploads() {
  await db.q(
    `insert into uploads (name, shop_id)
     select distinct on (substr(img, 10)) substr(img, 10), p.shop_id
       from products p, jsonb_array_elements_text(p.images) img
      where img like '/uploads/%'
     on conflict (name) do nothing`
  );
}

// งานตามเวลา: รูปที่ไม่มีสินค้าใช้เกิน 1 วัน → ลบไฟล์และแถว
export async function sweepUploads(now = Date.now()) {
  const rows = await db.q(
    `delete from uploads u where created_at < $1 and not ${REFERENCED} returning name`,
    [new Date(now - UNUSED_TTL_MS).toISOString()]
  );
  deleteImages(rows.map((r) => r.name));
  return rows.length;
}

// body parser เฉพาะ route อัปโหลด (express.json ทั่วไปไม่แตะ body ชนิดนี้)
export const rawImageBody = express.raw({ type: UPLOAD_TYPES, limit: MAX_UPLOAD_BYTES });

export function serveUploads(app) {
  mkdirSync(UPLOAD_DIR, { recursive: true });
  app.use(
    "/uploads",
    express.static(UPLOAD_DIR, {
      index: false,
      dotfiles: "deny",
      fallthrough: false,
      setHeaders: (res) => {
        res.set("X-Content-Type-Options", "nosniff");
        res.set("Content-Security-Policy", "default-src 'none'");
        res.set("Cache-Control", "public, max-age=31536000, immutable");
      },
    })
  );
}
