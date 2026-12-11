// ตรวจว่าควรเปิดลูกเล่นที่ตามเมาส์ไหม: ต้องเป็นเมาส์จริง (ไม่ใช่จอสัมผัส)
// และผู้ใช้ไม่ได้ตั้งค่า "ลดการเคลื่อนไหว" ไว้ในเครื่อง
export function canHoverFx() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return (
    window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function reducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
