// webpack loader (เฉพาะ production ฝั่งเบราว์เซอร์): ตัดคำแปล zh / ja ออกจากไฟล์ข้อความใน lib/
// แล้วลงทะเบียน object ระดับบนสุดของไฟล์ไว้ — เมื่อผู้ใช้เลือกภาษาจีน/ญี่ปุ่น lib/i18nRuntime.js
// จะโหลดแพ็กภาษา (lib/langpacks/<lang>/<module>.js ที่ scripts/i18n-packs.mjs สร้าง) มาเติมกลับ
// ผู้ใช้ภาษาไทย/อังกฤษ (ส่วนใหญ่) จึงไม่ต้องโหลดคำแปลที่ไม่ได้ใช้
const { parse, langPropRanges, fillTargets, topLevelNames, isPackModule, moduleId } = require("./i18n-ast.cjs");

module.exports = function i18nStripLoader(source) {
  const file = this.resourcePath;
  if (!isPackModule(file, source)) return source;
  const ast = parse(source);
  const names = topLevelNames(ast);
  const ranges = langPropRanges(source, ast);
  // แก้ซอร์สจากท้ายไปหน้า: ตัด property zh/ja · ห่อ object ที่มี en ด้วย __selene_fill(...) ให้ zh/ja = en ไปก่อน
  const edits = [
    ...ranges.map(([s, e]) => ({ at: s, del: e - s, ins: "" })),
    ...fillTargets(source, ast, ranges).flatMap(([s, e]) => [
      { at: e, del: 0, ins: ")" },
      { at: s, del: 0, ins: "__selene_fill(" },
    ]),
  ].sort((a, b) => b.at - a.at || b.del - a.del);
  let out = source;
  for (const { at, del, ins } of edits) out = out.slice(0, at) + ins + out.slice(at + del);
  out +=
    `\nimport { __registerI18n as __selene_reg_i18n, __fillLangs as __selene_fill } from "./i18nRuntime";\n` +
    `__selene_reg_i18n(${JSON.stringify(moduleId(file))}, () => ({ ${names.join(", ")} }));\n`;
  return out;
};
