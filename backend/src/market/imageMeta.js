// =====================================================================
// market/imageMeta.js — ลบข้อมูลแฝง (metadata) ออกจากรูปที่อัปโหลด
// ---------------------------------------------------------------------
// รูปจากมือถือมักมี EXIF ติดมา: พิกัด GPS ตอนถ่าย (= ที่อยู่บ้านผู้ขาย), รุ่นมือถือ, วันเวลา,
// ชื่อเจ้าของเครื่อง ฯลฯ — รูปสินค้าเปิดให้ทุกคนดาวน์โหลดได้ จึงต้องลบก่อนบันทึก
//
// ทำงานกับไบต์ของไฟล์โดยตรง (ไม่ถอดรหัสภาพ ไม่ต้องลงไลบรารีเพิ่ม):
//   JPEG  ลบ segment APP1 (EXIF/XMP), APP13 (IPTC/Photoshop), APP3–APP15 อื่น ๆ และ COM
//         เก็บ APP0 (JFIF) และ APP2 (โปรไฟล์สี ICC) ไว้ เพื่อให้สีเพี้ยนไม่ได้
//         ทิศทางภาพ (Orientation) ใน EXIF เก็บไว้เป็น EXIF เล็ก ๆ ที่มีแค่ค่านี้ค่าเดียว
//         — ไม่งั้นรูปแนวตั้งจากมือถือจะหมุนผิด
//   PNG   ลบ chunk eXIf, tEXt, zTXt, iTXt, tIME
//   WebP  ลบ chunk EXIF, XMP และปิดธงใน VP8X ให้ตรง
// ไฟล์ที่โครงสร้างแปลก/เสีย → โยน error (ไม่บันทึกไฟล์ที่ตรวจไม่ได้)
// =====================================================================

export class ImageMetaError extends Error {}
const bad = (msg) => {
  throw new ImageMetaError(msg);
};

// ---------------------------------------------------------------- JPEG
// อ่านค่า Orientation (tag 0x0112) จาก IFD0 ของ EXIF — ไม่มี/อ่านไม่ได้ → 1 (ปกติ)
function exifOrientation(seg) {
  try {
    if (seg.toString("latin1", 0, 6) !== "Exif\0\0") return 1;
    const t = seg.subarray(6);
    const le = t.toString("latin1", 0, 2) === "II";
    const u16 = (o) => (le ? t.readUInt16LE(o) : t.readUInt16BE(o));
    const u32 = (o) => (le ? t.readUInt32LE(o) : t.readUInt32BE(o));
    const ifd = u32(4);
    const n = u16(ifd);
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12;
      if (u16(e) === 0x0112) {
        const v = u16(e + 8);
        return v >= 1 && v <= 8 ? v : 1;
      }
    }
  } catch {
    /* EXIF เสีย — ถือว่าไม่มี */
  }
  return 1;
}

// EXIF ขนาดเล็กที่สุดที่มีแค่ Orientation (TIFF big-endian, IFD0 มี 1 รายการ)
function orientationSegment(orientation) {
  const tiff = Buffer.alloc(8 + 2 + 12 + 4);
  tiff.write("MM", 0, "latin1");
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4); // IFD0 อยู่ถัดจาก header
  tiff.writeUInt16BE(1, 8); // 1 รายการ
  tiff.writeUInt16BE(0x0112, 10); // Orientation
  tiff.writeUInt16BE(3, 12); // ชนิด SHORT
  tiff.writeUInt32BE(1, 14); // จำนวน 1 ค่า
  tiff.writeUInt16BE(orientation, 18);
  tiff.writeUInt32BE(0, 22); // ไม่มี IFD ถัดไป
  const payload = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  const head = Buffer.alloc(4);
  head.writeUInt16BE(0xffe1, 0);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

function stripJpeg(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) bad("not_jpeg");
  const out = [buf.subarray(0, 2)];
  let orientation = 1;
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) bad("jpeg_bad_marker");
    // ข้าม byte เติม 0xFF ที่อาจซ้ำกันได้
    while (buf[i + 1] === 0xff) i++;
    const marker = buf[i + 1];
    if (marker === undefined) bad("jpeg_truncated");
    // SOS = เริ่มข้อมูลภาพ → ที่เหลือคัดลอกทั้งหมด (metadata อยู่ก่อนหน้านี้เสมอ)
    if (marker === 0xda) {
      out.push(buf.subarray(i));
      break;
    }
    // marker ที่ไม่มีความยาวตามมา
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(buf.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (marker === 0xd9) {
      out.push(buf.subarray(i, i + 2));
      break;
    }
    if (i + 4 > buf.length) bad("jpeg_truncated");
    const len = buf.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > buf.length) bad("jpeg_bad_length");
    const seg = buf.subarray(i, i + 2 + len);
    const isApp = marker >= 0xe0 && marker <= 0xef;
    if (marker === 0xe1) orientation = Math.max(orientation, exifOrientation(seg.subarray(4)));
    // เก็บ: APP0 (JFIF), APP2 (ICC profile) และ segment ที่ไม่ใช่ APPn/COM (ตารางควอนไทซ์, SOF, DHT …)
    const keep = !isApp ? marker !== 0xfe : marker === 0xe0 || (marker === 0xe2 && seg.toString("latin1", 4, 15) === "ICC_PROFILE");
    if (keep) out.push(seg);
    i += 2 + len;
  }
  const result = Buffer.concat(out);
  if (orientation === 1) return result;
  // ใส่ EXIF ที่มีแค่ Orientation ไว้ถัดจาก SOI (หรือหลัง APP0 ถ้ามี)
  let at = 2;
  if (result[2] === 0xff && result[3] === 0xe0) at = 4 + result.readUInt16BE(4);
  return Buffer.concat([result.subarray(0, at), orientationSegment(orientation), result.subarray(at)]);
}

// ---------------------------------------------------------------- PNG
const PNG_DROP = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);
function stripPng(buf) {
  if (buf.length < 8 || buf.toString("latin1", 1, 4) !== "PNG") bad("not_png");
  const out = [buf.subarray(0, 8)];
  let i = 8;
  while (i < buf.length) {
    if (i + 12 > buf.length) bad("png_truncated");
    const len = buf.readUInt32BE(i);
    const type = buf.toString("latin1", i + 4, i + 8);
    const end = i + 12 + len;
    if (end > buf.length) bad("png_bad_length");
    if (!PNG_DROP.has(type)) out.push(buf.subarray(i, end));
    i = end;
    if (type === "IEND") break;
  }
  return Buffer.concat(out);
}

// ---------------------------------------------------------------- WebP
function stripWebp(buf) {
  if (buf.toString("latin1", 0, 4) !== "RIFF" || buf.toString("latin1", 8, 12) !== "WEBP") bad("not_webp");
  const chunks = [];
  let i = 12;
  while (i + 8 <= buf.length) {
    const id = buf.toString("latin1", i, i + 4);
    const size = buf.readUInt32LE(i + 4);
    const end = i + 8 + size + (size % 2); // chunk ขนาดคี่มี byte เติม 1 ตัว
    if (end > buf.length + 1) bad("webp_bad_length");
    if (id !== "EXIF" && id !== "XMP ") chunks.push(Buffer.from(buf.subarray(i, Math.min(end, buf.length))));
    i = end;
  }
  // VP8X มีธงบอกว่ามี EXIF (0x08) / XMP (0x04) — ลบออกให้ตรงกับที่ลบ chunk ไป
  const vp8x = chunks.find((c) => c.toString("latin1", 0, 4) === "VP8X");
  if (vp8x && vp8x.length > 8) vp8x[8] &= ~(0x08 | 0x04);
  const body = Buffer.concat(chunks);
  const head = Buffer.alloc(12);
  head.write("RIFF", 0, "latin1");
  head.writeUInt32LE(4 + body.length, 4);
  head.write("WEBP", 8, "latin1");
  return Buffer.concat([head, body]);
}

export function stripMetadata(buf, ext) {
  if (ext === "jpg") return stripJpeg(buf);
  if (ext === "png") return stripPng(buf);
  if (ext === "webp") return stripWebp(buf);
  return bad("unsupported");
}
