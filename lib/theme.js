/* =====================================================================
   ธีมกับเวลาของวัน
   ---------------------------------------------------------------------
   ค่าที่ผู้ใช้เลือก (เก็บใน localStorage): "light" | "dark" | "auto"
   - auto (ค่าเริ่มต้น) = กลางคืนเป็นธีมมืด นอกนั้นเป็นธีมสว่าง
   ช่วงเวลาของวันตั้งไว้ที่ <html data-tod="..."> ใช้เปลี่ยนโทนสีฉากหลัง:
     dawn  05:00–10:00  พีช/ทอง
     day   10:00–16:00  ชมพู/ม่วง/ฟ้า
     dusk  16:00–19:00  ชมพูเข้ม/ส้ม/ม่วง
     night 19:00–05:00  (โหมด auto จะเป็นธีมมืด)
   หมายเหตุ: ต้องตรงกับสคริปต์กันหน้าจอกระพริบใน app/layout.jsx
   ===================================================================== */

export const THEME_PREFS = ["light", "auto", "dark"];

export function timeOfDay(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 5 && h < 10) return "dawn";
  if (h >= 10 && h < 16) return "day";
  if (h >= 16 && h < 19) return "dusk";
  return "night";
}

export function resolveTheme(pref, d = new Date()) {
  if (pref === "dark" || pref === "light") return pref;
  return timeOfDay(d) === "night" ? "dark" : "light";
}

// ใส่ธีมลง <html> ทันที (ไม่ผ่าน React)
export function paintTheme(theme, tod = timeOfDay()) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.dataset.tod = tod;
}

/* เปลี่ยนธีมแบบ "วงแสงขยาย" จากจุดที่กด (View Transitions API)
   เบราว์เซอร์ที่ไม่รองรับ หรือผู้ใช้ตั้งค่าลดการเคลื่อนไหว → เปลี่ยนทันที */
export function transitionTheme(apply, origin) {
  const reduce =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || reduce || !origin) {
    apply();
    return;
  }
  const { x, y } = origin;
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const vt = document.startViewTransition(apply);
  vt.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`],
          filter: ["brightness(1.6) saturate(1.4)", "brightness(1) saturate(1)"],
        },
        { duration: 750, easing: "cubic-bezier(.65,0,.35,1)", pseudoElement: "::view-transition-new(root)" }
      );
    })
    .catch(() => {});
}

// จุดกึ่งกลางของปุ่ม/องค์ประกอบที่ถูกกด ใช้เป็นจุดเริ่มวงแสง
export function originOf(e) {
  const el = e?.currentTarget;
  if (el?.getBoundingClientRect) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  if (e && typeof e.clientX === "number") return { x: e.clientX, y: e.clientY };
  return null;
}
