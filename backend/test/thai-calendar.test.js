// ปฏิทินจันทรคติไทย (lib/thaiCalendar.js — backend ใช้สำเนา src/push/thaiCalendar.js ซึ่งต้องเหมือนกันทุกไบต์)
// เทียบกับวันพระ/วันสำคัญที่เผยแพร่จริง:
//   • 2569 (2026, ปีอธิกมาส) ครบทั้งปีพร้อมวันขึ้น/แรม — Thai PBS "ปฏิทินวันพระ 2569 วันธรรมสวนะ ครบทั้ง 12 เดือน"
//     https://www.thaipbs.or.th/now/content/3498 (เผยแพร่ 24 ธ.ค. 2568)
//   • 2568 (2025, ปีอธิกวาร) และ 2570 (2027, ปกติมาส) ครบทั้งปี — ปฏิทินวันพระของกระปุก
//     https://calendar.kapook.com/2568/buddhistholyday · https://calendar.kapook.com/2570/buddhistholyday
//     (รายการของกระปุกรวมวันเข้าพรรษา — แรม 1 ค่ำ เดือน 8 — ไว้ด้วย: 11 ก.ค. 2568, 19 ก.ค. 2570)
//   • วันหยุดราชการทางพุทธศาสนา 2565–2571 ตามประกาศวันหยุดของคณะรัฐมนตรี
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as T from "../src/push/thaiCalendar.js";

const HERE = dirname(fileURLToPath(import.meta.url));

test("สำเนาใน backend ตรงกับ lib/thaiCalendar.js ทุกไบต์", () => {
  const norm = (p) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
  assert.equal(norm(join(HERE, "../src/push/thaiCalendar.js")), norm(join(HERE, "../../lib/thaiCalendar.js")), "แก้ lib/thaiCalendar.js แล้วคัดลอกไป backend/src/push/thaiCalendar.js ด้วย");
});

const MONTHS_TH = { อ้าย: 1, ยี่: 2 };
// [วันที่, "ขึ้น|แรม", ค่ำ, เดือน, เดือน 8 หลัง?] — Thai PBS 2569 ทั้ง 50 วัน (ไม่รวมวันเข้าพรรษา)
const TPBS_2026 = [
  ["2026-01-03", "ขึ้น", 15, "ยี่"], ["2026-01-11", "แรม", 8, "ยี่"], ["2026-01-18", "แรม", 15, "ยี่"], ["2026-01-26", "ขึ้น", 8, 3],
  ["2026-02-02", "ขึ้น", 15, 3], ["2026-02-10", "แรม", 8, 3], ["2026-02-16", "แรม", 14, 3], ["2026-02-24", "ขึ้น", 8, 4],
  ["2026-03-03", "ขึ้น", 15, 4], ["2026-03-11", "แรม", 8, 4], ["2026-03-18", "แรม", 15, 4], ["2026-03-26", "ขึ้น", 8, 5],
  ["2026-04-02", "ขึ้น", 15, 5], ["2026-04-10", "แรม", 8, 5], ["2026-04-16", "แรม", 14, 5], ["2026-04-24", "ขึ้น", 8, 6],
  ["2026-05-01", "ขึ้น", 15, 6], ["2026-05-09", "แรม", 8, 6], ["2026-05-16", "แรม", 15, 6], ["2026-05-24", "ขึ้น", 8, 7], ["2026-05-31", "ขึ้น", 15, 7],
  ["2026-06-08", "แรม", 8, 7], ["2026-06-14", "แรม", 14, 7], ["2026-06-22", "ขึ้น", 8, 8], ["2026-06-29", "ขึ้น", 15, 8],
  ["2026-07-07", "แรม", 8, 8], ["2026-07-14", "แรม", 15, 8], ["2026-07-22", "ขึ้น", 8, 8, true], ["2026-07-29", "ขึ้น", 15, 8, true],
  ["2026-08-06", "แรม", 8, 8, true], ["2026-08-13", "แรม", 15, 8, true], ["2026-08-21", "ขึ้น", 8, 9], ["2026-08-28", "ขึ้น", 15, 9],
  ["2026-09-05", "แรม", 8, 9], ["2026-09-11", "แรม", 14, 9], ["2026-09-19", "ขึ้น", 8, 10], ["2026-09-26", "ขึ้น", 15, 10],
  ["2026-10-04", "แรม", 8, 10], ["2026-10-11", "แรม", 15, 10], ["2026-10-19", "ขึ้น", 8, 11], ["2026-10-26", "ขึ้น", 15, 11],
  ["2026-11-03", "แรม", 8, 11], ["2026-11-09", "แรม", 14, 11], ["2026-11-17", "ขึ้น", 8, 12], ["2026-11-24", "ขึ้น", 15, 12],
  ["2026-12-02", "แรม", 8, 12], ["2026-12-09", "แรม", 15, 12], ["2026-12-17", "ขึ้น", 8, "อ้าย"], ["2026-12-24", "ขึ้น", 15, "อ้าย"],
];

// วันพระทั้งปีตามปฏิทินกระปุก (ตัดวันเข้าพรรษาออก — ไม่ใช่วันพระตามขึ้น/แรม)
const KAPOOK = {
  2025: {
    1: [6, 13, 21, 28], 2: [5, 12, 20, 26], 3: [6, 13, 21, 28], 4: [5, 12, 20, 26], 5: [4, 11, 19, 26], 6: [3, 10, 18, 25],
    7: [3, 10, 18, 25], 8: [2, 9, 17, 23, 31], 9: [7, 15, 22, 30], 10: [7, 15, 21, 29], 11: [5, 13, 20, 28], 12: [5, 13, 19, 27],
  },
  2027: {
    1: [1, 7, 15, 22, 30], 2: [6, 14, 21], 3: [1, 7, 15, 22, 30], 4: [6, 14, 21, 29], 5: [5, 13, 20, 28], 6: [4, 12, 19, 27],
    7: [3, 11, 18, 26], 8: [2, 10, 17, 25, 31], 9: [8, 15, 23, 30], 10: [8, 15, 23, 29], 11: [6, 13, 21, 28], 12: [6, 13, 21, 27],
  },
};

const ymd = (s) => s.split("-").map(Number);

test("วันพระ 2569 ทั้ง 49 วันตรงกับ Thai PBS พร้อมวันขึ้น/แรม เดือน และเดือน 8 หลัง", () => {
  for (const [date, side, day, month, second = false] of TPBS_2026) {
    const l = T.lunarDate(...ymd(date));
    const m = MONTHS_TH[month] ?? month;
    assert.ok(l?.holy, `${date} ต้องเป็นวันพระ`);
    assert.equal(l.waxing, side === "ขึ้น", `${date} ขึ้น/แรม`);
    assert.equal(l.day, day, `${date} ค่ำ`);
    assert.equal(l.month, m, `${date} เดือน`);
    assert.equal(l.second, second, `${date} เดือน 8 หลัง`);
  }
  // ไม่มีวันพระเกินจากรายการ
  const all = [];
  for (let m = 1; m <= 12; m++) for (const h of T.holyDaysInMonth(2026, m)) all.push(`2026-${String(m).padStart(2, "0")}-${String(h.d).padStart(2, "0")}`);
  assert.deepEqual(all, TPBS_2026.map((r) => r[0]));
});

test("วันพระทั้งปี 2568 และ 2570 ตรงกับปฏิทินกระปุก", () => {
  for (const [y, months] of Object.entries(KAPOOK)) {
    for (const [m, days] of Object.entries(months)) {
      assert.deepEqual(T.holyDaysInMonth(Number(y), Number(m)).map((h) => h.d), days, `${y}-${m}`);
    }
  }
});

test("ประเภทปี: 2568 อธิกวาร (เดือน 7 มี 30 วัน) · 2569 อธิกมาส (เดือน 8 สองหน) · 2570 ปกติ", () => {
  assert.equal(T.yearType(2025), "athikawan");
  assert.equal(T.yearType(2026), "athikamat");
  assert.equal(T.yearType(2027), "normal");
  assert.equal(T.yearType(2023), "athikamat");
  const m25 = T.monthsOfYear(2025);
  assert.equal(m25.find((x) => x.month === 7).len, 30);
  assert.equal(m25.reduce((s, x) => s + x.len, 0), 355);
  const m26 = T.monthsOfYear(2026);
  assert.equal(m26.length, 13);
  assert.equal(m26.filter((x) => x.month === 8).length, 2);
  assert.equal(m26.reduce((s, x) => s + x.len, 0), 384);
  assert.equal(T.monthsOfYear(2027).reduce((s, x) => s + x.len, 0), 354);
  // แรม 15 ค่ำ เดือน 7 มีเฉพาะปีอธิกวาร (25 มิ.ย. 2568)
  const l = T.lunarDate(2025, 6, 25);
  assert.deepEqual([l.month, l.waxing, l.day, l.holy], [7, false, 15, "new"]);
});

// วันหยุดทางพุทธศาสนาที่ประกาศจริง (ปฏิทินวันหยุดราชการ)
const HOLIDAYS = {
  2022: { makha: "02-16", visakha: "05-15", asalha: "07-13", khaoPhansa: "07-14", okPhansa: "10-10", loyKrathong: "11-08" },
  2023: { makha: "03-06", visakha: "06-03", asalha: "08-01", khaoPhansa: "08-02", okPhansa: "10-29", loyKrathong: "11-27" },
  2024: { makha: "02-24", visakha: "05-22", asalha: "07-20", khaoPhansa: "07-21", okPhansa: "10-17", loyKrathong: "11-15" },
  2025: { makha: "02-12", visakha: "05-11", asalha: "07-10", khaoPhansa: "07-11", okPhansa: "10-07", loyKrathong: "11-05" },
  2026: { makha: "03-03", visakha: "05-31", atthami: "06-08", asalha: "07-29", khaoPhansa: "07-30", okPhansa: "10-26", loyKrathong: "11-24" },
  2027: { makha: "02-21", visakha: "05-20", asalha: "07-18", khaoPhansa: "07-19" },
};

test("วันมาฆบูชา/วิสาขบูชา/อาสาฬหบูชา/เข้าพรรษา/ออกพรรษา/ลอยกระทง 2565–2570", () => {
  for (const [y, list] of Object.entries(HOLIDAYS)) {
    const got = Object.fromEntries(T.buddhistHolidays(Number(y)).map((h) => [h.key, `${String(h.m).padStart(2, "0")}-${String(h.d).padStart(2, "0")}`]));
    for (const [k, v] of Object.entries(list)) assert.equal(got[k], v, `${y} ${k}`);
  }
  assert.deepEqual(T.holidaysOn(2026, 3, 3), ["makha"]);
  assert.deepEqual(T.holidaysOn(2026, 7, 30), ["khaoPhansa"]);
});

test("ความต่อเนื่องตลอดช่วงตาราง 1914–2157: ทุกวันมีวันจันทรคติ ขึ้น 1 ค่ำต่อจากวันสุดท้ายของเดือนก่อน", () => {
  const start = T.dayNumber(1913, 11, 28);
  const end = T.dayNumber(2157, 10, 1);
  let prev = null;
  let holy = 0;
  let months = 0;
  for (let n = start; n < end; n++) {
    const { y, m, d } = T.fromDayNumber(n);
    const l = T.lunarDate(y, m, d);
    assert.ok(l, `${y}-${m}-${d}`);
    if (prev) {
      if (prev.dayOfMonth === prev.monthLen) {
        assert.equal(l.dayOfMonth, 1);
        assert.equal(holy, 4, `เดือนละ 4 วันพระพอดี (${y}-${m}-${d})`);
        holy = 0;
        months++;
      } else assert.equal(l.dayOfMonth, prev.dayOfMonth + 1);
    }
    if (l.holy) holy++;
    prev = l;
  }
  assert.ok(months > 3000);
  assert.equal(T.lunarDate(1913, 11, 27), null);
  assert.equal(T.lunarDate(2200, 1, 1), null);
});

test("ปีนักษัตรเปลี่ยนที่ขึ้น 1 ค่ำ เดือน 5", () => {
  // 24 มี.ค. 2568 = แรม 15 เดือน 4 ปีมะโรง · 5 เม.ย. 2568 = ขึ้น 8 เดือน 5 ปีมะเส็ง
  assert.equal(T.lunarDate(2025, 3, 28).animal, 4); // มะโรง
  assert.equal(T.lunarDate(2025, 4, 5).animal, 5); // มะเส็ง
  assert.equal(T.lunarDate(2026, 12, 12).animal, 6); // มะเมีย (เดือนอ้าย ปลายปี 2569)
});

test("กาลโยค จ.ศ. 1388: ธงชัย จันทร์ · อธิบดี เสาร์ · อุบาทว์ อาทิตย์ · โลกาวินาศ จันทร์ · ตัวอย่าง จ.ศ. 1369 ตามตำรา", () => {
  assert.equal(T.chulaSakarat(2026, 4, 16), 1388);
  assert.equal(T.chulaSakarat(2026, 4, 15), 1387);
  assert.deepEqual(T.kalayoga(1388), { thongchai: 2, athibodi: 7, ubat: 1, lokawinat: 2 });
  assert.deepEqual(T.kalayoga(1369), { thongchai: 1, athibodi: 2, ubat: 7, lokawinat: 4 });
  const mon = T.dayInfo(2026, 12, 14); // วันจันทร์
  assert.equal(mon.flags.thongchai, true);
  assert.equal(mon.flags.lokawinat, true);
  const sun = T.dayInfo(2026, 12, 13);
  assert.equal(sun.flags.ubat, true);
});

test("สีมงคลตามทักษา · คะแนนฤกษ์ 1–5 · ข้อมูลรวมของวัน", () => {
  // วันจันทร์: การงานเขียว(พุธ 4) การเงินส้ม(พฤหัส 5) โชคม่วง(เสาร์ 7) เมตตาฟ้า(ศุกร์ 6) กาลกิณีแดง(อาทิตย์ 1)
  assert.deepEqual(T.luckyColors(2), { work: 4, money: 5, luck: 7, charm: 6, avoid: 1 });
  // วันอาทิตย์ กาลกิณี = ศุกร์ · วันเสาร์ กาลกิณี = พุธ
  assert.equal(T.luckyColors(1).avoid, 6);
  assert.equal(T.luckyColors(7).avoid, 4);
  for (let d = 1; d <= 31; d++) {
    const info = T.dayInfo(2026, 12, d);
    assert.ok(info.rating >= 1 && info.rating <= 5);
  }
  const holy = T.dayInfo(2026, 12, 17);
  assert.equal(holy.holy, true);
  assert.equal(T.dayInfo(2026, 12, 16).holyEve, true);
  assert.deepEqual(T.nextHolyDay(2026, 12, 12), { y: 2026, m: 12, d: 17, lunar: holy.lunar, inDays: 5 });
});
