/* หลังไพ่ของสำรับ (ใช้ทั้งพัดไพ่ ช่องวาง กองไพ่ และไพ่ใบใหญ่) — ทาโรต์: จันทร์เสี้ยว + ดาว · ไพ่ป๊อก: จันทร์ในวงแหวน + ดอกไพ่ทั้งสี่
   tone = "tarot" | "poker" (สีพื้นต่างกัน) · ตกแต่งล้วน ๆ จึงซ่อนจากโปรแกรมอ่านหน้าจอ */

export default function CardBack({ tone = "tarot", className = "", motif = true, style }) {
  return (
    <span aria-hidden="true" data-tone={tone} style={style} className={`card-back flex items-center justify-center ${className}`}>
      {motif && tone === "poker" && (
        // ไพ่ป๊อก: จันทร์เสี้ยวกลางวงแหวน ล้อมด้วยดอกไพ่ทั้งสี่ (เส้นทองบาง ๆ แบบมินิมอล)
        <svg viewBox="0 0 64 64" className="relative z-[1] w-[58%] max-w-[96px] drop-shadow-[0_0_8px_rgba(255,190,150,.35)]" fill="none">
          <circle cx="32" cy="32" r="21" stroke="currentColor" strokeOpacity=".7" strokeWidth=".8" />
          <circle cx="32" cy="32" r="27" stroke="currentColor" strokeOpacity=".3" strokeWidth=".6" strokeDasharray="1 2.6" />
          <path d="M35 22.5a10 10 0 1 0 0 19a8.2 8.2 0 0 1 0-19z" fill="currentColor" />
          <path d="M38.6 26.2l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9z" fill="currentColor" />
          <g fill="currentColor" fillOpacity=".9">
            {/* ♠ บน */}
            <path d="M32 1.6c1.3 2 4.4 3.4 4.4 5.6c0 1.4-1 2.2-2.2 2.2c-.8 0-1.4-.4-1.7-1c.1 1 .5 1.8 1.3 2.4h-3.6c.8-.6 1.2-1.4 1.3-2.4c-.3.6-.9 1-1.7 1c-1.2 0-2.2-.8-2.2-2.2c0-2.2 3.1-3.6 4.4-5.6z" />
            {/* ♥ ขวา */}
            <path d="M59.4 36.4c-2.7-2-4.4-3.6-4.4-5.5c0-1.4 1-2.4 2.3-2.4c.9 0 1.7.6 2.1 1.4c.4-.8 1.2-1.4 2.1-1.4c1.3 0 2.3 1 2.3 2.4c0 1.9-1.7 3.5-4.4 5.5z" />
            {/* ♦ ล่าง */}
            <path d="M32 52.6q1.3 2.6 3.6 4.4q-2.3 1.8-3.6 4.4q-1.3-2.6-3.6-4.4q2.3-1.8 3.6-4.4z" />
            {/* ♣ ซ้าย */}
            <circle cx="4.6" cy="29.4" r="1.9" />
            <circle cx="2.6" cy="32.3" r="1.9" />
            <circle cx="6.6" cy="32.3" r="1.9" />
            <path d="M4.2 31.5c0 2-.4 3.3-1.4 4.4h2.8c-1-1.1-1.4-2.4-1.4-4.4z" />
          </g>
        </svg>
      )}
      {motif && tone !== "poker" && (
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
