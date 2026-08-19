// ที่อยู่ของ backend API — ตั้งค่าได้ผ่าน .env.local (NEXT_PUBLIC_API_BASE)
export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8787";

// คีย์ที่ใช้เก็บค่าใน localStorage / sessionStorage
// หมายเหตุ: คีย์ tarot_* คงชื่อเดิมไว้ตั้งแต่เวอร์ชันแรก ค่าที่ผู้ใช้ตั้งไว้จึงไม่หาย
export const STORE = {
  access: "selene_access",
  refresh: "selene_refresh",
  remember: "tarot_remember",
  lang: "tarot_lang",
  theme: "tarot_theme",
  model: "tarot_model",
  gender: "birth_gender",
};
