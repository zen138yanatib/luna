// ที่อยู่ของ backend API — ตั้งค่าได้ผ่าน .env.local (NEXT_PUBLIC_API_BASE)
export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8787";

// คีย์ที่ใช้เก็บค่าใน localStorage / sessionStorage
// หมายเหตุ: คีย์ tarot_* คงชื่อเดิมไว้ตั้งแต่เวอร์ชันแรก ค่าที่ผู้ใช้ตั้งไว้จึงไม่หาย
export const STORE = {
  session: "selene_session", // แค่บอกว่า "เคยล็อกอินไว้" — token จริงอยู่ในหน่วยความจำ + cookie HttpOnly
  legacyAccess: "selene_access", // คีย์เก่า (ก่อนย้ายไป cookie) — เก็บชื่อไว้เพื่อลบทิ้ง
  legacyRefresh: "selene_refresh",
  lang: "tarot_lang",
  theme: "tarot_theme",
  model: "tarot_model",
  gender: "birth_gender",
  astroSign: "selene_astro_sign", // ราศีที่เลือกไว้ในหน้า "ดวงดาว"
  astroBirth: "selene_astro_birth", // ข้อมูลเกิดล่าสุดของผังดาว (วัน เวลา สถานที่) — เก็บในเครื่องเท่านั้น
  astroPeople: "selene_astro_people", // คนที่บันทึกไว้สำหรับดูดวงคู่ — เก็บในเครื่องเท่านั้น
};
