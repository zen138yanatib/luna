// ตรวจคำแปล: node scripts/i18n-check.mjs [ไฟล์ใน lib ...]
// - พจนานุกรม { en, th, zh, ja }: zh / ja ต้องมีทุกคีย์ของ en ชนิดเดียวกัน (ฟังก์ชัน/อาร์เรย์ยาวเท่ากัน)
// - ข้อมูลรายชิ้น { th, en }: ต้องมี zh และ ja ด้วย
// - ข้อความ zh / ja ห้ามมีอักษรไทยหลงเหลือ (ยกเว้นคาถาที่ตั้งใจคงไว้ — key ชื่อ text ใน verses)
// โหลดไฟล์ด้วย withLangs แบบไม่ผสม เพื่อให้เห็นคีย์ที่ขาดจริง
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const lib = join(root, "lib");
const tmp = mkdtempSync(join(tmpdir(), "i18n-"));
for (const f of readdirSync(lib).filter((f) => f.endsWith(".js"))) {
  let s = readFileSync(join(lib, f), "utf8").replace(/from\s+"(\.\/[\w-]+|@\/lib\/[\w-]+)"/g, (_, p) => `from "./${p.split("/").pop()}.mjs"`);
  if (f === "i18n.js") s = s.replace(/export function withLangs\(dict\) \{/, "export function withLangs(dict) {\n  return dict;");
  writeFileSync(join(tmp, f.replace(/\.js$/, ".mjs")), s);
}

const only = process.argv.slice(2).map((a) => a.replace(/^.*[\\/]/, ""));
const files = (only.length ? only : readdirSync(lib)).filter((f) => f.endsWith(".js") && !/Api|^api|config|theme|i18n|moon/.test(f));
const THAI = /[\u0E00-\u0E3E\u0E40-\u0E7F]/; // อักษรไทย — ไม่นับ ฿ (U+0E3F)
const errors = [];
const warns = [];
const typeOf = (v) => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);

function compare(en, other, path, lang) {
  if (typeOf(en) !== typeOf(other)) return errors.push(`${path} [${lang}] ${other === undefined ? "missing" : `type ${typeOf(other)} ≠ ${typeOf(en)}`}`);
  if (typeOf(en) === "object") for (const k of Object.keys(en)) compare(en[k], other[k], `${path}.${k}`, lang);
  else if (typeOf(en) === "array") {
    if (en.length !== other.length) errors.push(`${path} [${lang}] array length ${other.length} ≠ ${en.length}`);
    en.forEach((v, i) => compare(v, other[i], `${path}[${i}]`, lang));
  } else if (typeof other === "string") {
    if (THAI.test(other)) errors.push(`${path} [${lang}] still contains Thai: ${other.slice(0, 40)}`);
    if (!other.trim() && en.trim()) errors.push(`${path} [${lang}] empty`);
    if (other === en && /[a-z]{4,}\s+[a-z]{3,}/i.test(en)) warns.push(`${path} [${lang}] identical to English: ${en.slice(0, 40)}`);
  } else if (typeof other === "function") {
    try {
      const out = other(1, 1, 1, 1);
      if (typeof out === "string" && THAI.test(out)) errors.push(`${path}() [${lang}] returns Thai`);
    } catch {
      /* ฟังก์ชันที่ต้องการอาร์กิวเมนต์รูปแบบอื่น — ข้าม */
    }
  }
}

const isDict = (v) => v && typeof v === "object" && !Array.isArray(v) && "en" in v && "th" in v && typeof v.en === "object" && !Array.isArray(v.en);
const isItem = (v) => v && typeof v === "object" && !Array.isArray(v) && "en" in v && "th" in v && !isDict(v);

function walk(v, path, seen = new Set()) {
  if (!v || typeof v !== "object" || seen.has(v)) return;
  seen.add(v);
  if (isDict(v)) {
    for (const lang of ["zh", "ja"]) compare(v.en, v[lang], path, lang);
    return;
  }
  if (isItem(v)) {
    for (const lang of ["zh", "ja"]) {
      if (!(lang in v)) errors.push(`${path} missing ${lang} (item: ${JSON.stringify(v.en).slice(0, 40)})`);
      else if (typeOf(v[lang]) !== typeOf(v.en)) errors.push(`${path}.${lang} type ${typeOf(v[lang])} ≠ ${typeOf(v.en)}`);
      else if (typeof v[lang] === "string" && THAI.test(v[lang])) errors.push(`${path}.${lang} still contains Thai`);
      else if (Array.isArray(v[lang]) && v[lang].length !== v.en.length) errors.push(`${path}.${lang} array length ${v[lang].length} ≠ ${v.en.length}`);
    }
  }
  for (const [k, c] of Object.entries(v)) {
    if (["th", "en", "zh", "ja"].includes(k) && isItem(v)) continue;
    if (k === "text" && path.includes("verses")) continue; // คาถาบาลี คงไว้เป็นอักษรไทย
    walk(c, `${path}.${k}`, seen);
  }
}

for (const f of files) {
  const mod = await import(pathToFileURL(join(tmp, f.replace(/\.js$/, ".mjs"))).href);
  for (const [name, v] of Object.entries(mod)) walk(v, `${f}:${name}`);
}
for (const w of warns) console.log("warn ", w);
for (const e of errors) console.log("ERROR", e);
console.log(`${files.length} files · ${errors.length} errors · ${warns.length} warnings`);
process.exit(errors.length ? 1 : 0);
