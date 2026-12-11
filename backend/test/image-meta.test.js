// ลบข้อมูลแฝง (EXIF/GPS) ออกจากรูปที่อัปโหลด — ใช้รูปจริงขนาดเล็กที่เบราว์เซอร์สร้าง แล้วฝังข้อมูลแฝงเข้าไปเอง
import { test } from "node:test";
import assert from "node:assert/strict";
import { crc32 } from "node:zlib";
import { stripMetadata } from "../src/market/imageMeta.js";

// รูปจริง 8×6 px จาก canvas (Edge)
const JPG = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAGAAgDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABcQAQADAAAAAAAAAAAAAAAAAAAEQoH/xAAVAQEBAAAAAAAAAAAAAAAAAAAHCP/EABoRAAAHAAAAAAAAAAAAAAAAAAACAwY1grL/2gAMAwEAAhEDEQA/AE+mgKJaMKhbZgkOmYWrko//2Q==", "base64");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAYAAAD+Bd/7AAAAKUlEQVR4AczKoQ0AAAgDQdIFWYBh8KyKxhZbh+WTc4/2pKoYKtjRh2EBAAD//6VB+skAAAAGSURBVAMA1XUWZdSSqH4AAAAASUVORK5CYII=", "base64");
const WEBP = Buffer.from("UklGRjQCAABXRUJQVlA4WAoAAAAgAAAABwAABQAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZWUDggRgAAAPACAJ0BKggABgAAwBIlqAJ0ugFAA/ACu/9wABVXe/gQAMhDHL/65xX5Zn/6fV/5zivyzP/p9X/3a+bx/tGf/bXzeP9eAAA=", "base64");

const SECRET = ["GPSLatitude 13.7563 N", "Canon EOS R6", "Somchai Home"];
const has = (buf, s) => buf.includes(Buffer.from(s, "latin1"));

// EXIF (big-endian) ที่มี Orientation + ข้อความลับ (ใส่ไว้ท้าย payload ให้ค้นเจอได้)
function exifSegment(orientation) {
  const tiff = Buffer.alloc(26);
  tiff.write("MM", 0, "latin1");
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4);
  tiff.writeUInt16BE(1, 8);
  tiff.writeUInt16BE(0x0112, 10);
  tiff.writeUInt16BE(3, 12);
  tiff.writeUInt32BE(1, 14);
  tiff.writeUInt16BE(orientation, 18);
  tiff.writeUInt32BE(0, 22);
  const payload = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff, Buffer.from(SECRET.join("|"), "latin1")]);
  const head = Buffer.alloc(4);
  head.writeUInt16BE(0xffe1, 0);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}
function jpegSegment(marker, text) {
  const body = Buffer.from(text, "latin1");
  const head = Buffer.alloc(4);
  head.writeUInt16BE(marker, 0);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
}
function jpegOrientation(buf) {
  for (let i = 2; i < buf.length - 4; ) {
    const m = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (m === 0xe1 && buf.toString("latin1", i + 4, i + 10) === "Exif\0\0") return buf.readUInt16BE(i + 10 + 18);
    if (m === 0xda) break;
    i += 2 + len;
  }
  return 1;
}
function pngChunk(type, data) {
  const t = Buffer.from(type, "latin1");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])) >>> 0);
  return Buffer.concat([len, t, data, crc]);
}
const pngTypes = (buf) => {
  const out = [];
  for (let i = 8; i < buf.length; i += 12 + buf.readUInt32BE(i)) out.push(buf.toString("latin1", i + 4, i + 8));
  return out;
};
function webpChunk(id, data) {
  const head = Buffer.alloc(8);
  head.write(id, 0, "latin1");
  head.writeUInt32LE(data.length, 4);
  return Buffer.concat([head, data, data.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
}

test("JPEG: ลบ EXIF/GPS, IPTC, comment · เก็บ Orientation ไว้ · ข้อมูลภาพเหมือนเดิม", () => {
  const dirty = Buffer.concat([
    JPG.subarray(0, 2),
    exifSegment(6),
    jpegSegment(0xffed, "Photoshop 3.0\0" + SECRET[2]), // APP13 / IPTC
    jpegSegment(0xfffe, "comment: " + SECRET[0]), // COM
    JPG.subarray(2),
  ]);
  for (const s of SECRET) assert.ok(has(dirty, s));
  const clean = stripMetadata(dirty, "jpg");
  for (const s of SECRET) assert.ok(!has(clean, s), `ยังมี "${s}"`);
  assert.equal(jpegOrientation(clean), 6, "รูปแนวตั้งจากมือถือต้องไม่หมุนผิด");
  assert.ok(has(clean, "JFIF"), "เก็บ APP0/JFIF ไว้");
  const sos = (b) => b.subarray(b.indexOf(Buffer.from([0xff, 0xda])));
  assert.deepEqual(sos(clean), sos(JPG), "ข้อมูลภาพหลัง SOS ต้องเหมือนเดิมทุกไบต์");
});

test("JPEG: ไม่มี Orientation (หรือ = 1) → ไม่ใส่ EXIF กลับเลย", () => {
  const clean = stripMetadata(Buffer.concat([JPG.subarray(0, 2), exifSegment(1), JPG.subarray(2)]), "jpg");
  assert.ok(!has(clean, "Exif"));
  assert.equal(clean.length, JPG.length, "ได้ไฟล์เท่าต้นฉบับ (ที่ไม่มีข้อมูลแฝง)");
});

test("PNG: ลบ eXIf / tEXt / iTXt / tIME · chunk ภาพยังครบ", () => {
  const iend = PNG.length - 12;
  const dirty = Buffer.concat([
    PNG.subarray(0, iend),
    pngChunk("tEXt", Buffer.from("Comment\0" + SECRET[0], "latin1")),
    pngChunk("iTXt", Buffer.from("Author\0\0\0\0\0" + SECRET[2], "latin1")),
    pngChunk("eXIf", Buffer.from("MM\0*" + SECRET[1], "latin1")),
    pngChunk("tIME", Buffer.from([7, 234, 11, 13, 1, 2, 3])),
    PNG.subarray(iend),
  ]);
  const clean = stripMetadata(dirty, "png");
  for (const s of SECRET) assert.ok(!has(clean, s));
  assert.deepEqual(pngTypes(clean), pngTypes(PNG));
  assert.deepEqual(clean, PNG, "กลับมาเป็นไฟล์เดิมเป๊ะ");
});

test("WebP: ลบ chunk EXIF / XMP · ปิดธงใน VP8X · ขนาด RIFF ถูกต้อง", () => {
  assert.equal(WEBP.toString("latin1", 12, 16), "VP8X");
  const body = Buffer.from(WEBP.subarray(12));
  body[8] |= 0x08 | 0x04; // ธง EXIF + XMP ใน VP8X
  const extra = Buffer.concat([webpChunk("EXIF", Buffer.from("MM\0*" + SECRET[0], "latin1")), webpChunk("XMP ", Buffer.from("<x>" + SECRET[2] + "</x>", "latin1"))]);
  const riff = Buffer.alloc(12);
  riff.write("RIFF", 0, "latin1");
  riff.writeUInt32LE(4 + body.length + extra.length, 4);
  riff.write("WEBP", 8, "latin1");
  const dirty = Buffer.concat([riff, body, extra]);
  const clean = stripMetadata(dirty, "webp");
  for (const s of SECRET) assert.ok(!has(clean, s));
  assert.equal(clean.readUInt32LE(4), clean.length - 8, "ขนาดใน RIFF header ตรงกับไฟล์");
  assert.equal(clean[20] & 0x0c, 0, "ปิดธง EXIF/XMP แล้ว");
  assert.equal(clean.length, WEBP.length);
});

test("ไฟล์โครงสร้างเสีย → โยน error (ไม่บันทึก)", () => {
  assert.throws(() => stripMetadata(Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 1, 2]), "jpg"));
  assert.throws(() => stripMetadata(Buffer.concat([PNG.subarray(0, 8), Buffer.from([0, 0, 1, 0, 73, 72, 68, 82])]), "png"));
});
