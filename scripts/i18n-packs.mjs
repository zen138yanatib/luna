// สร้างแพ็กภาษา zh / ja จากไฟล์ข้อความใน lib/ → lib/langpacks/<lang>/<module>.js
// ------------------------------------------------------------------------------------------
// next.config.mjs เรียกทุกครั้งที่ build/dev (หรือสั่งเอง: node scripts/i18n-packs.mjs)
// วิธี: รันไฟล์ข้อความจริงใน Node แล้วเดินทุก object ระดับบนสุด เก็บค่าของคีย์ zh / ja พร้อม "เส้นทาง"
// (ค่าที่โค้ดประกอบขึ้นตอนโหลดไฟล์ก็ได้ครบ เช่น ชื่อไพ่ที่ต่อจากชุด+แต้ม) → ฝั่งเบราว์เซอร์เติมกลับตามเส้นทางเดิม
// ฟังก์ชันในคำแปล (เช่น countLabel: (n) => ...) ถูกเขียนเป็นซอร์ส — ต้องไม่อ้างตัวแปรอื่นในไฟล์
// (ตรวจด้วย eslint-scope; ถ้าอ้าง build จะล้มพร้อมบอกตำแหน่ง)
import { mkdtempSync, readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const AST = require("./i18n-ast.cjs");
const espree = require("espree");
const eslintScope = require("eslint-scope");

const GLOBALS = new Set(["Math", "Number", "String", "Boolean", "Array", "Object", "JSON", "Date", "Intl", "parseInt", "parseFloat", "isNaN", "isFinite", "encodeURIComponent", "undefined", "Infinity", "NaN", "Symbol"]);
const isPlain = (v) => v !== null && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype;

function fnSource(fn, where) {
  let src = fn.toString();
  const tryParse = (s) => {
    try {
      return espree.parse(`(${s});`, { ecmaVersion: "latest", range: true });
    } catch {
      return null;
    }
  };
  let ast = tryParse(src);
  if (!ast) {
    // method shorthand: label(n) { ... } → function label(n) { ... }
    src = (/^async\s/.test(src) ? "async function " + src.replace(/^async\s+/, "") : "function " + src);
    ast = tryParse(src);
  }
  if (!ast) throw new Error(`${where}: ฟังก์ชันแปลงเป็นซอร์สไม่ได้`);
  const scope = eslintScope.analyze(ast, { ecmaVersion: 2022 });
  const free = scope.globalScope.through.map((r) => r.identifier.name).filter((n) => !GLOBALS.has(n));
  if (free.length) throw new Error(`${where}: ฟังก์ชันอ้างตัวแปรนอกฟังก์ชัน (${[...new Set(free)].join(", ")}) — ย้ายค่ามาไว้ในฟังก์ชัน`);
  return src;
}

function ser(v, where) {
  if (v === undefined) return "undefined";
  if (v === null || typeof v === "number" || typeof v === "boolean") return JSON.stringify(v);
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "function") return fnSource(v, where);
  if (Array.isArray(v)) return `[${v.map((x, i) => ser(x, `${where}[${i}]`)).join(",")}]`;
  if (isPlain(v)) return `{${Object.keys(v).map((k) => `${JSON.stringify(k)}:${ser(v[k], `${where}.${k}`)}`).join(",")}}`;
  throw new Error(`${where}: ชนิดข้อมูลที่แพ็กไม่ได้ (${Object.prototype.toString.call(v)})`);
}

export async function buildPacks(root = join(dirname(fileURLToPath(import.meta.url)), "..")) {
  const lib = join(root, "lib");
  const outDir = join(lib, "langpacks");
  const tmp = mkdtempSync(join(tmpdir(), "langpacks-"));
  const mods = [];
  try {
    for (const f of readdirSync(lib).filter((f) => /\.jsx?$/.test(f))) {
      const src = readFileSync(join(lib, f), "utf8");
      // import ภายใน lib ให้ชี้ไฟล์ .mjs ในโฟลเดอร์ชั่วคราว · withLangs ไม่ผสม (เก็บเฉพาะคำแปลจริง)
      let s = src.replace(/from\s+"(\.\/[\w-]+|@\/lib\/[\w-]+)"/g, (_, p) => `from "./${p.split("/").pop()}.mjs"`);
      if (f === "i18n.js") s = s.replace(/export function withLangs\(dict\) \{/, "export function withLangs(dict) {\n  return dict;");
      if (f.endsWith(".js") && AST.isPackModule(f, src)) {
        const names = AST.topLevelNames(AST.parse(src));
        s += `\nexport const __i18nAll = { ${names.join(", ")} };\n`;
        mods.push(AST.moduleId(f));
      }
      writeFileSync(join(tmp, f.replace(/\.jsx?$/, ".mjs")), s);
    }

    const packs = { zh: {}, ja: {} };
    const errors = [];
    for (const mod of mods) {
      const m = await import(pathToFileURL(join(tmp, mod + ".mjs")).href);
      for (const l of ["zh", "ja"]) packs[l][mod] = [];
      const seen = new Set();
      const walk = (v, path) => {
        if (!(isPlain(v) || Array.isArray(v)) || seen.has(v)) return;
        seen.add(v);
        for (const k of Object.keys(v)) {
          // กฎเดียวกับ loader: zh/ja ใต้บล็อกภาษา (มีคีย์ th/en/zh/ja อยู่ในเส้นทาง) = เนื้อหา ไม่ถูกตัด จึงไม่ต้องเก็บ
          if (!Array.isArray(v) && AST.LANG_KEYS.has(k) && !path.some((x) => x === "th" || x === "en" || x === "zh" || x === "ja")) {
            try {
              packs[k][mod].push(`[${JSON.stringify([...path, k])},${ser(v[k], `${mod}:${[...path, k].join(".")}`)}]`);
            } catch (e) {
              errors.push(e.message);
            }
          } else walk(v[k], [...path, Array.isArray(v) ? Number(k) : k]);
        }
      };
      for (const [name, val] of Object.entries(m.__i18nAll)) walk(val, [name]);
    }
    if (errors.length) throw new Error("i18n-packs:\n  " + errors.join("\n  "));

    rmSync(outDir, { recursive: true, force: true });
    for (const l of ["zh", "ja"]) {
      mkdirSync(join(outDir, l), { recursive: true });
      for (const mod of mods) {
        writeFileSync(join(outDir, l, mod + ".js"), `// สร้างอัตโนมัติโดย scripts/i18n-packs.mjs — อย่าแก้ไฟล์นี้\nconst pack = [\n${packs[l][mod].join(",\n")}\n];\nexport default pack;\n`);
      }
    }
    return mods;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const mods = await buildPacks();
  console.log(`langpacks: ${mods.length} modules → lib/langpacks/{zh,ja}/`);
}
