// ที่อยู่ของ backend API — ตั้งค่าได้ผ่าน .env.local (NEXT_PUBLIC_API_BASE)
export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8787";

// คีย์ที่ใช้เก็บค่าใน localStorage / sessionStorage (คงชื่อเดิมไว้ ผู้ใช้เก่าจึงไม่หลุด session)
export const STORE = {
  access: "luna_access",
  refresh: "luna_refresh",
  remember: "tarot_remember",
  lang: "tarot_lang",
  theme: "tarot_theme",
  model: "tarot_model",
  gender: "birth_gender",
};
