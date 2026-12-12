// หมวด "ดวงดาว" (lib/astro/*): ความแม่นยำของ ephemeris เทียบ JPL Horizons · อายนางศะลาหิรี · ลัคนา/เรือน
// · ดวงรายวันไม่สุ่ม · ดวงคู่ให้ผลเดิมเสมอ
// ไฟล์ใน lib/ เป็นโค้ดฝั่งหน้าเว็บ (ESM แบบ webpack) → โหลดผ่าน lib-hooks.mjs · astronomy-engine มาจาก node_modules ที่ราก
// (CI ติดตั้ง frontend ก่อนรันเทสต์ backend อยู่แล้ว — รันเองให้ `npm ci` ที่รากก่อน)
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./lib-hooks.mjs", import.meta.url);
const E = await import("../../lib/astro/ephemeris.js");
const Ch = await import("../../lib/astro/chart.js");
const H = await import("../../lib/astro/horoscope.js");
const C = await import("../../lib/astro/compat.js");
const P = await import("../../lib/astro/places.js");

// JPL Horizons (ssd.jpl.nasa.gov): geocentric apparent ecliptic longitude of date (QUANTITIES=31), UT
// ลำดับ: Sun Moon Mercury Venus Mars Jupiter Saturn Uranus Neptune Pluto
const HORIZONS = {
  "1990-07-15T06:30:00Z": [112.5275355, 20.0463207, 126.3419924, 84.1364604, 31.7885404, 112.497935, 291.980572, 276.975527, 282.9272685, 225.0007961],
  "2000-01-01T12:00:00Z": [280.3689092, 223.323786, 271.8892699, 241.5657794, 327.9632921, 25.2530685, 40.3956366, 314.809168, 303.1930007, 251.4547644],
  "2026-12-12T00:00:00Z": [259.9594013, 292.0933788, 248.6080565, 215.4430722, 155.6297894, 147.0228272, 7.9319798, 63.0133908, 1.6131556, 303.8070141],
};

test("ephemeris: ดาว 10 ดวงคลาดจาก JPL Horizons ไม่เกิน 0.01° (เกณฑ์งาน 0.1°)", () => {
  let worst = 0;
  for (const [iso, ref] of Object.entries(HORIZONS)) {
    const ps = E.positions(new Date(iso), E.PLANETS);
    ps.forEach((p, i) => {
      const err = Math.abs(E.angDiff(p.lon, ref[i]));
      worst = Math.max(worst, err);
      assert.ok(err < 0.01, `${iso} ${p.id}: ${p.lon.toFixed(4)} vs ${ref[i]} (Δ ${err.toFixed(4)}°)`);
    });
  }
  console.log(`  max |Δ| vs Horizons = ${worst.toFixed(4)}°`);
});

test("ephemeris: ดาวพักร์ — ดาวพุธถอยหลัง 2 ม.ค. 2000? ไม่ · เสาร์ 1990-07-15 ถอยหลัง", () => {
  const ps = Object.fromEntries(E.positions(new Date("1990-07-15T06:30:00Z")).map((p) => [p.id, p]));
  assert.equal(ps.saturn.retro, true);
  assert.equal(ps.sun.retro, false);
  assert.ok(ps.moon.speed > 11 && ps.moon.speed < 16);
});

test("ราหู: mean node ตรงตัวอย่าง Meeus 47.a · true node ใกล้ mean node", () => {
  // 1992-04-12 0h TD (ΔT ≈ 59 s) → Ω = 274.400656°
  const t = new Date(Date.UTC(1992, 3, 12) - 59 * 1000);
  assert.ok(Math.abs(E.meanNode(t) - 274.400656) < 0.001, String(E.meanNode(t)));
  for (const iso of Object.keys(HORIZONS)) {
    const d = new Date(iso);
    assert.ok(Math.abs(E.angDiff(E.trueNode(d), E.meanNode(d))) < 2, iso);
  }
});

test("อายนางศะลาหิรี: 23.853° ที่ J2000 · ~24.19° ต้นปี 2024 · เพิ่ม ~50.3″/ปี", () => {
  const j2000 = E.lahiriAyanamsa(new Date("2000-01-01T12:00:00Z"), { mean: true });
  assert.ok(Math.abs(j2000 - 23.8568) < 0.002, String(j2000)); // 23°51′25″ (Swiss Ephemeris SE_SIDM_LAHIRI, mean)
  const y2024 = E.lahiriAyanamsa(new Date("2024-01-01T00:00:00Z"), { mean: true });
  assert.ok(Math.abs(y2024 - 24.1924) < 0.01, String(y2024));
  const rate = (y2024 - j2000) / 24 * 3600;
  assert.ok(rate > 50 && rate < 50.6, String(rate));
  // ดาวในจักรราศีนิรายนะ = สายนะ − อายนางศะ
  const d = new Date("2000-01-01T12:00:00Z");
  const trop = Ch.computeChart({ date: d, lat: 13.75, lon: 100.5, zodiac: "tropical" });
  const sid = Ch.computeChart({ date: d, lat: 13.75, lon: 100.5, zodiac: "sidereal" });
  const diff = E.angDiff(trop.bodies[0].lon, sid.bodies[0].lon);
  assert.ok(Math.abs(diff - E.lahiriAyanamsa(d)) < 1e-9);
  assert.equal(sid.bodies[0].sign, 8); // อาทิตย์ 1 ม.ค. = ราศีธนูแบบไทย (มังกรแบบสากล)
  assert.equal(trop.bodies[0].sign, 9);
});

test("ลัคนา/MC: ลัคนาอยู่ที่ขอบฟ้าตะวันออก · MC อยู่บนเส้นเมริเดียน · Placidus แบ่งครึ่งส่วนโค้งเป็น 3", () => {
  const d = new Date("1990-07-15T06:30:00Z");
  const lat = 13.7563;
  const lon = 100.5018;
  const a = E.angles(d, lat, lon);
  const eq = E.lonToEquatorial(a.asc, a.eps);
  // มุมชั่วโมงของลัคนา = −DSA (กำลังขึ้น)
  const ha = E.angDiff(a.ramc, eq.ra);
  const dsa = Math.acos(-Math.tan(lat * E.DEG) * Math.tan(eq.dec * E.DEG)) / E.DEG;
  assert.ok(Math.abs(ha + dsa) < 1e-6, `${ha} vs ${-dsa}`);
  assert.ok(Math.abs(E.angDiff(E.lonToEquatorial(a.mc, a.eps).ra, a.ramc)) < 1e-6);
  const cusps = E.placidusCusps(d, lat, lon);
  assert.equal(cusps.length, 12);
  for (const [i, f] of [[10, 1 / 3], [11, 2 / 3]]) {
    const q = E.lonToEquatorial(cusps[i], a.eps);
    const qdsa = Math.acos(-Math.tan(lat * E.DEG) * Math.tan(q.dec * E.DEG)) / E.DEG;
    assert.ok(Math.abs(E.angDiff(q.ra, a.ramc) - f * qdsa) < 1e-5, `cusp ${i + 1}`);
  }
  // เรือนเรียงตามลำดับรอบวง
  for (let i = 0; i < 12; i++) assert.ok(E.norm360(cusps[(i + 1) % 12] - cusps[i]) > 0 && E.norm360(cusps[(i + 1) % 12] - cusps[i]) < 90);
  // ใกล้ขั้วโลก → Placidus ใช้ไม่ได้ → Whole Sign
  const polar = Ch.computeChart({ date: d, lat: 70, lon: 20, houseSystem: "placidus" });
  assert.equal(polar.houseSystem, "whole");
  // ไม่รู้เวลาเกิด → ไม่มีลัคนา/เรือน
  const noTime = Ch.computeChart({ date: d, lat, lon, timeKnown: false });
  assert.equal(noTime.asc, null);
  assert.equal(noTime.cusps, null);
  assert.ok(noTime.bodies.every((b) => b.house === null));
});

test("เขตเวลา: เวลาไทย +7 · นิวยอร์กเวลาออมแสง · สถานที่ในตัวครบ 77 จังหวัด", () => {
  assert.equal(E.zonedToUtc({ y: 1990, m: 7, d: 15, hh: 13, mm: 30 }, "Asia/Bangkok").toISOString(), "1990-07-15T06:30:00.000Z");
  assert.equal(E.zonedToUtc({ y: 2021, m: 7, d: 1, hh: 12, mm: 0 }, "America/New_York").toISOString(), "2021-07-01T16:00:00.000Z");
  assert.equal(E.zonedToUtc({ y: 2021, m: 1, d: 1, hh: 12, mm: 0 }, "America/New_York").toISOString(), "2021-01-01T17:00:00.000Z");
  assert.equal(P.PLACES.filter((p) => p.country === "TH").length, 77);
  assert.equal(new Set(P.PLACES.map((p) => p.id)).size, P.PLACES.length);
  for (const p of P.PLACES) {
    assert.ok(Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180, p.id);
    assert.doesNotThrow(() => E.tzOffsetMinutes(Date.now(), p.tz), p.id);
  }
});

test("มุมสัมพันธ์: หาเจอตามระยะ orb และเรียงจากแม่นที่สุด", () => {
  const asp = Ch.findAspects([
    { id: "sun", lon: 10 },
    { id: "moon", lon: 130.5 }, // ตรีโกณ คลาด 0.5
    { id: "mars", lon: 100 }, // จตุโกณกับอาทิตย์ คลาด 0
    { id: "venus", lon: 205 }, // ไม่มีมุมหลักกับใครเลย
  ]);
  assert.deepEqual(asp.map((a) => `${a.a}-${a.b}:${a.type}`).slice(0, 2), ["sun-mars:square", "sun-moon:trine"]);
  assert.ok(!asp.some((a) => a.a === "venus" || a.b === "venus"));
});

test("ดวงตามราศี: ไม่มีการสุ่ม — วันเดียวกันได้ผลเดียวกัน, ราศีต่างกันได้ผลต่างกัน", () => {
  const day = { y: 2026, m: 12, d: 12 };
  const a = H.daily(4, day);
  const b = H.daily(4, day);
  assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
  assert.equal(a.moon.sign, 9); // ดวงจันทร์อยู่มังกร (Horizons 292.09° ที่ 00:00 UT)
  assert.equal(a.moon.house, 6); // มังกรนับจากสิงห์ = เรือน 6
  for (const v of Object.values(a.scores)) assert.ok(v >= 1 && v <= 5);
  const other = H.daily(10, day);
  assert.notDeepEqual(other.planets.map((p) => p.relation), a.planets.map((p) => p.relation));
  // รายสัปดาห์เริ่มวันจันทร์ · รายเดือนมีจันทร์ดับ/เพ็ญ และดวงอาทิตย์ย้ายเข้ามังกร (21 ธ.ค. 2026)
  assert.deepEqual(H.weekly(4, day).first, { y: 2026, m: 12, d: 7 });
  const m = H.monthly(4, day);
  assert.equal(m.days.length, 31);
  assert.ok(m.events.some((e) => e.type === "newMoon"));
  assert.ok(m.events.some((e) => e.type === "fullMoon"));
  const sunIngress = m.events.find((e) => e.type === "ingress" && e.planet === "sun");
  assert.equal(sunIngress.sign, 9);
  assert.equal(sunIngress.at.toISOString().slice(0, 10), "2026-12-21");
});

test("ราศีจากวันเกิด: ตารางช่วงวันที่ + ตำแหน่งอาทิตย์จริง", () => {
  assert.equal(H.sunSignByDate(1, 19), 9);
  assert.equal(H.sunSignByDate(1, 20), 10);
  assert.equal(H.sunSignByDate(3, 21), 0);
  assert.equal(H.sunSignByDate(7, 15), 3);
  assert.equal(H.sunSignByDate(12, 25), 9);
  assert.equal(H.sunSignAt(new Date("1990-07-15T06:30:00Z")), 3);
  assert.equal(H.relationOf(0, 4), "trine");
  assert.equal(H.relationOf(0, 6), "opposition");
  assert.equal(H.relationOf(0, 9), "square");
});

test("ดวงคู่: คะแนนคงที่ สลับคนแล้วได้คะแนนเท่าเดิม และอยู่ในช่วง 0–100", () => {
  const pa = { date: "1990-07-15", phone: "081-234-5678" };
  const pb = { date: "1992-03-04", time: "19:30", phone: "089-999-9999" };
  const r1 = C.compatibility(pa, pb);
  const r2 = C.compatibility(pa, pb);
  assert.deepEqual(r1, r2);
  const flip = C.compatibility(pb, pa);
  assert.equal(flip.score, r1.score);
  assert.ok(r1.score >= 0 && r1.score <= 100);
  assert.equal(r1.b.day, 8); // พุธหลัง 18:00 = ราหู
  assert.equal(r1.a.day, 1); // 15 ก.ค. 1990 = วันอาทิตย์
  assert.ok(r1.parts.phone);
  // ไม่มีเบอร์ → ไม่นับศาสตร์ตัวเลข
  assert.equal(C.compatibility({ date: "1990-07-15" }, { date: "1992-03-04" }).parts.phone, undefined);
  // ค่าที่คำนวณไว้ (กันสูตรเปลี่ยนโดยไม่ตั้งใจ)
  assert.equal(r1.score, 70);
});

test("ดวงคู่: ปีนักษัตร — ลิ่วเหอ / ซานเหอ / ชง / ไห่", () => {
  assert.equal(C.chineseAnimal(2020), 0); // ชวด
  assert.equal(C.chineseAnimal(2563), 0); // พ.ศ.
  assert.equal(C.chineseRelation(0, 1), "liuhe");
  assert.equal(C.chineseRelation(0, 4), "sanhe");
  assert.equal(C.chineseRelation(0, 6), "chong");
  assert.equal(C.chineseRelation(0, 7), "hai");
  assert.equal(C.chineseRelation(5, 5), "same");
  assert.equal(C.tierOf(90), "soulmates");
  assert.equal(C.tierOf(30), "challenging");
});
