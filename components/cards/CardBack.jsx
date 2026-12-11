/* หลังไพ่ของสำรับ (ใช้ทั้งพัดไพ่ ช่องวาง กองไพ่ และไพ่ใบใหญ่) — ลายจันทร์เสี้ยว + ดาวสีทอง
   tone = "tarot" | "poker" (สีพื้นต่างกัน) · ตกแต่งล้วน ๆ จึงซ่อนจากโปรแกรมอ่านหน้าจอ */

export default function CardBack({ tone = "tarot", className = "", motif = true, style }) {
  return (
    <span aria-hidden="true" data-tone={tone} style={style} className={`card-back flex items-center justify-center ${className}`}>
      {motif && (
        <svg viewBox="0 0 48 48" className="relative z-[1] w-[46%] max-w-[72px] drop-shadow-[0_0_6px_rgba(255,214,140,.45)]" fill="none">
          <circle cx="24" cy="24" r="19" stroke="currentColor" strokeOpacity=".55" strokeWidth="1" />
          <path d="M27 13.5A11 11 0 1 0 27 34.5A13 13 0 0 1 27 13.5Z" fill="currentColor" fillOpacity=".92" />
          <path d="M31.5 17.5l1.2 3.1 3.1 1.2-3.1 1.2-1.2 3.1-1.2-3.1-3.1-1.2 3.1-1.2z" fill="currentColor" />
          <circle cx="24" cy="4.5" r="1" fill="currentColor" />
          <circle cx="24" cy="43.5" r="1" fill="currentColor" />
        </svg>
      )}
    </span>
  );
}
