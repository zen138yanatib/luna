/* รหัสชวนเพื่อนที่รอใช้ — จับจาก ?ref=CODE แล้วจำไว้ทั้ง localStorage และ cookie (อยู่รอดข้ามแท็บ/รีโหลด/ไปหน้า OAuth แล้วกลับมา)
   ส่งไปกับการสมัคร (POST /api/auth/register { ref }) หรือผูกภายหลังด้วย POST /api/referral/claim แล้วล้างทิ้ง */

const KEY = "selene_ref";
const RE = /^[A-Za-z0-9]{6,12}$/;
const MAX_AGE = 30 * 24 * 60 * 60; // วินาที

export function captureRef() {
  if (typeof window === "undefined") return null;
  try {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("ref");
    if (code && RE.test(code)) {
      const c = code.toUpperCase();
      localStorage.setItem(KEY, c);
      document.cookie = `${KEY}=${c}; Max-Age=${MAX_AGE}; Path=/; SameSite=Lax`;
      // ลบออกจากแถบที่อยู่ (แชร์ลิงก์ต่อจะได้ไม่ติดรหัสของคนอื่นไป)
      url.searchParams.delete("ref");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
  } catch {
    /* URL/Storage ใช้ไม่ได้ (โหมดส่วนตัวบางแบบ) — ข้าม */
  }
  return pendingRef();
}

export function pendingRef() {
  if (typeof window === "undefined") return null;
  try {
    const v = localStorage.getItem(KEY);
    if (v && RE.test(v)) return v;
  } catch {
    /* ไม่มี localStorage */
  }
  const m = /(?:^|;\s*)selene_ref=([A-Za-z0-9]{6,12})/.exec(document.cookie || "");
  return m ? m[1] : null;
}

export function clearRef() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ไม่มี localStorage */
  }
  document.cookie = `${KEY}=; Max-Age=0; Path=/; SameSite=Lax`;
}
