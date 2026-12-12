// ตัวช่วยโหลดไฟล์ฝั่งหน้าเว็บ (../../lib/**) ใน node --test
// ไฟล์ใน lib/ เขียนแบบ ESM ที่ webpack อ่าน: import "./i18n" ไม่มีนามสกุล และ package.json ที่รากไม่ได้ตั้ง "type": "module"
// → เติม .js ให้ import แบบสัมพัทธ์ที่ไม่มีนามสกุล และบอก Node ว่าไฟล์ใน lib/ เป็น ES module
// ใช้: register("./lib-hooks.mjs", import.meta.url) แล้วค่อย await import(...) ไฟล์ใน lib
const LIB = /[\\/]lib[\\/].+\.js$/;

export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (err) {
    if (err?.code === "ERR_MODULE_NOT_FOUND" && /^\.\.?\//.test(specifier) && !/\.[cm]?js$/.test(specifier)) {
      return next(specifier + ".js", context);
    }
    throw err;
  }
}

export async function load(url, context, next) {
  if (url.startsWith("file:") && LIB.test(url) && !url.includes("node_modules")) {
    return next(url, { ...context, format: "module" });
  }
  return next(url, context);
}
