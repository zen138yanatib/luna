// ตรวจว่าระบบแยกภาษาให้ผลเหมือนเดิมทุกตัวอักษร: node scripts/i18n-packs-verify.mjs
// A = ไฟล์ข้อความต้นฉบับ (ครบ 4 ภาษา) · B = ไฟล์ที่ถูกตัด zh/ja (แบบที่อยู่ใน bundle) + เติมกลับจากแพ็ก
// แล้วเทียบทุก export ทุกค่าทุกภาษา (ฟังก์ชันเทียบด้วยผลลัพธ์เมื่อเรียกด้วยอาร์กิวเมนต์ตัวอย่าง)
import { mkdtempSync, readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { buildPacks } from "./i18n-packs.mjs";

const require = createRequire(import.meta.url);
const AST = require("./i18n-ast.cjs");
const strip = require("./i18n-strip-loader.cjs");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const lib = join(root, "lib");
const mods = await buildPacks(root);

const fix = (s) => s.replace(/from\s+"(\.\/[\w-]+|@\/lib\/[\w-]+)"/g, (_, p) => `from "./${p.split("/").pop()}.mjs"`);
const A = mkdtempSync(join(tmpdir(), "i18nA-"));
const B = mkdtempSync(join(tmpdir(), "i18nB-"));
try {
  for (const f of readdirSync(lib).filter((f) => /\.jsx?$/.test(f))) {
    const src = readFileSync(join(lib, f), "utf8");
    const out = f.replace(/\.jsx?$/, ".mjs");
    writeFileSync(join(A, out), fix(src));
    let b = AST.isPackModule(f, src) ? strip.call({ resourcePath: join(lib, f) }, src) : src;
    if (f === "i18nRuntime.js") b = b.replace("./langpacks/${lang}/${mod}.js", "./langpacks/${lang}/${mod}.mjs");
    writeFileSync(join(B, out), fix(b));
  }
  for (const l of ["zh", "ja"]) {
    mkdirSync(join(B, "langpacks", l), { recursive: true });
    for (const m of mods) writeFileSync(join(B, "langpacks", l, m + ".mjs"), readFileSync(join(lib, "langpacks", l, m + ".js"), "utf8"));
  }

  const rtB = await import(pathToFileURL(join(B, "i18nRuntime.mjs")).href);
  const loadedA = {};
  const loadedB = {};
  for (const m of mods) {
    loadedA[m] = await import(pathToFileURL(join(A, m + ".mjs")).href);
    loadedB[m] = await import(pathToFileURL(join(B, m + ".mjs")).href);
  }
  const diffs = [];
  const preDiffs = [];
  const SAMPLES = [[3], ["3"], [{ dow: "x", day: 1, month: "m", year: 2000, n: 2 }], []];
  const cmp = (a, b, path, seen = new Set()) => {
    if (diffs.length > 30) return;
    if (typeof a === "function" || typeof b === "function") {
      if (typeof a !== typeof b) return diffs.push(`${path}: function vs ${typeof b}`);
      for (const args of SAMPLES) {
        let ra, rb;
        try { ra = JSON.stringify(a(...args)); } catch { ra = "throw"; }
        try { rb = JSON.stringify(b(...args)); } catch { rb = "throw"; }
        if (ra !== rb) return diffs.push(`${path}(${JSON.stringify(args)}): ${ra} ≠ ${rb}`);
      }
      return;
    }
    if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
      if (a !== b) diffs.push(`${path}: ${JSON.stringify(a)?.slice(0, 80)} ≠ ${JSON.stringify(b)?.slice(0, 80)}`);
      return;
    }
    if (seen.has(a)) return;
    seen.add(a);
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) cmp(a[k], b[k], `${path}.${k}`, seen);
  };
  // 1) ผู้ใช้ไทย/อังกฤษ (ยังไม่โหลดแพ็ก): ทุกค่าที่ไม่ใช่คำแปล zh/ja ต้องเหมือนต้นฉบับทุกตัวอักษร
  //    ข้ามเฉพาะคีย์ zh/ja ที่ไม่อยู่ใต้บล็อกภาษา (= ส่วนที่ถูกตัดโดยตั้งใจ)
  const skipPre = (path) => {
    const segs = path.split(".");
    const last = segs[segs.length - 1];
    return (last === "zh" || last === "ja") && !segs.slice(0, -1).some((x) => ["th", "en", "zh", "ja"].includes(x));
  };
  const cmpPre = (a, b, path, seen = new Set()) => {
    if (skipPre(path) || preDiffs.length > 30) return;
    if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
      if (typeof a === "function" && typeof b === "function") return;
      if (a !== b) preDiffs.push(`${path}: ${JSON.stringify(a)?.slice(0, 60)} ≠ ${JSON.stringify(b)?.slice(0, 60)}`);
      return;
    }
    if (seen.has(a)) return;
    seen.add(a);
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) cmpPre(a[k], b[k], `${path}.${k}`, seen);
  };
  for (const m of mods) for (const k of Object.keys(loadedA[m])) cmpPre(loadedA[m][k], loadedB[m][k], `${m}.${k}`);
  const before = JSON.stringify(loadedB.uiText.UI_TEXT.zh.subtitle);

  // 2) เติมแพ็กจีน/ญี่ปุ่นแล้ว: ทุกค่าทุกภาษาต้องเหมือนต้นฉบับ
  await rtB.ensureLang("zh");
  await rtB.ensureLang("ja");
  for (const m of mods) for (const k of Object.keys(loadedA[m])) cmp(loadedA[m][k], loadedB[m][k], `${m}.${k}`);

  const sizeA = mods.reduce((n, m) => n + readFileSync(join(A, m + ".mjs")).length, 0);
  const sizeB = mods.reduce((n, m) => n + readFileSync(join(B, m + ".mjs")).length, 0);
  console.log(`zh subtitle before packs: ${before.slice(0, 50)}… · after: ${JSON.stringify(loadedB.uiText.UI_TEXT.zh.subtitle).slice(0, 30)}…`);
  console.log(`text modules: ${(sizeA / 1024).toFixed(0)} kB → ${(sizeB / 1024).toFixed(0)} kB in the main bundle (before minify/gzip)`);
  if (preDiffs.length) {
    console.error(`✖ th/en users see ${preDiffs.length} changed values before packs:\n  ` + preDiffs.join("\n  "));
    process.exitCode = 1;
  }
  if (diffs.length) {
    console.error(`✖ ${diffs.length} differences:\n  ` + diffs.join("\n  "));
    process.exitCode = 1;
  } else console.log(`✔ ${mods.length} modules identical in th/en/zh/ja after loading packs`);
} finally {
  rmSync(A, { recursive: true, force: true });
  rmSync(B, { recursive: true, force: true });
}
