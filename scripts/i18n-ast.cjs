// ตัวช่วยร่วมของระบบแยกภาษา (ใช้ทั้งตัวสร้างแพ็กภาษาและ webpack loader — ต้องตัดสินแบบเดียวกันเสมอ)
// - หา property ชื่อ zh / ja ในทุก object literal ของไฟล์ (ตำแหน่งในซอร์ส)
// - หาชื่อตัวแปรระดับบนสุดของไฟล์ (ใช้ลงทะเบียน object ที่ต้องเติมคำแปลกลับ)
const acorn = require("acorn");
const path = require("node:path");

const LANG_KEYS = new Set(["zh", "ja"]);
// ไฟล์ที่ห้ามตัด: นิยามภาษาเอง (LANG_META มีคีย์ zh/ja) · ตัวโหลดแพ็ก · ข้อความหน้าสาธารณะ (เรนเดอร์ฝั่ง server, ไม่มี AppContext)
const EXCLUDE = new Set(["i18n.js", "i18nRuntime.js", "publicText.js"]);

const parse = (src) => acorn.parse(src, { ecmaVersion: "latest", sourceType: "module" });

function keyName(prop) {
  if (prop.type !== "Property" || prop.computed) return null;
  if (prop.key.type === "Identifier") return prop.key.name;
  if (prop.key.type === "Literal") return String(prop.key.value);
  return null;
}

function visit(node, fn) {
  if (!node || typeof node.type !== "string") return;
  fn(node);
  for (const k of Object.keys(node)) {
    if (k === "loc" || k === "start" || k === "end") continue;
    const v = node[k];
    if (Array.isArray(v)) v.forEach((c) => c && typeof c.type === "string" && visit(c, fn));
    else if (v && typeof v.type === "string") visit(v, fn);
  }
}

// ช่วง [start, end) ของ property zh/ja (รวม comma ตามหลัง) — เรียงจากท้ายไปหน้า พร้อมตัดได้ทันที
// ยกเว้น zh/ja ที่อยู่ "ข้างใน" บล็อกภาษา (มีบรรพบุรุษเป็นคีย์ th/en/zh/ja) — นั่นคือเนื้อหา ไม่ใช่คำแปล
// เช่น langNames: { th: "ไทย", zh: "จีน" } ในบล็อก th = ชื่อภาษาที่ผู้ใช้ไทยต้องเห็นเสมอ
const BLOCK_KEYS = new Set(["th", "en", "zh", "ja"]);
function langPropRanges(src, ast = parse(src)) {
  const out = [];
  const nested = new Set(); // ObjectExpression ที่อยู่ใต้บล็อกภาษา
  const mark = (n, inBlock) => {
    if (!n || typeof n.type !== "string") return;
    if (n.type === "ObjectExpression" && inBlock) nested.add(n);
    if (n.type === "Property" && !n.computed) {
      mark(n.value, inBlock || BLOCK_KEYS.has(keyName(n)));
      return;
    }
    for (const k of Object.keys(n)) {
      const v = n[k];
      if (Array.isArray(v)) v.forEach((c) => mark(c, inBlock));
      else if (v && typeof v.type === "string") mark(v, inBlock);
    }
  };
  mark(ast, false);
  visit(ast, (n) => {
    if (n.type !== "ObjectExpression" || nested.has(n)) return;
    for (const p of n.properties) {
      if (!LANG_KEYS.has(keyName(p))) continue;
      let end = p.end;
      let i = end;
      while (i < src.length && /\s/.test(src[i])) i++;
      if (src[i] === ",") end = i + 1;
      out.push([p.start, end]);
    }
  });
  return out.sort((a, b) => b[0] - a[0]);
}

// object ที่มีคีย์ en และมีคีย์ zh/ja ถูกตัด → ต้องเติม zh/ja = en ทันทีตอนโหลดไฟล์
// (โค้ดบางที่อ่าน X[lang] ตั้งแต่ตอนโหลดไฟล์ เช่น วนลูปทุกภาษา — ห้ามได้ undefined)
// ข้าม object ที่อยู่ "ข้างใน" ค่าที่ถูกตัดทิ้งไปแล้ว
function fillTargets(src, ast = parse(src), ranges = langPropRanges(src, ast)) {
  const inside = (n) => ranges.some(([s, e]) => n.start >= s && n.end <= e);
  const out = [];
  visit(ast, (n) => {
    if (n.type !== "ObjectExpression" || inside(n)) return;
    const keys = n.properties.map(keyName);
    if (keys.includes("en") && keys.some((k) => LANG_KEYS.has(k))) out.push([n.start, n.end]);
  });
  return out;
}

function topLevelNames(ast) {
  const names = [];
  for (const st of ast.body) {
    const decl = st.type === "ExportNamedDeclaration" ? st.declaration : st;
    if (decl && decl.type === "VariableDeclaration") {
      for (const d of decl.declarations) if (d.id.type === "Identifier") names.push(d.id.name);
    }
  }
  return names;
}

// ไฟล์นี้อยู่ในระบบแยกภาษาไหม: อยู่ใน lib/ (ชั้นบนสุด) · ไม่อยู่ในรายการยกเว้น · มีคีย์ zh/ja จริง
function isPackModule(file, src) {
  const base = path.basename(file);
  if (!/\.js$/.test(base) || EXCLUDE.has(base)) return false;
  if (!/\b(zh|ja)\s*:/.test(src)) return false;
  return langPropRanges(src).length > 0;
}

const moduleId = (file) => path.basename(file).replace(/\.js$/, "");

module.exports = { parse, langPropRanges, fillTargets, topLevelNames, isPackModule, moduleId, LANG_KEYS };
