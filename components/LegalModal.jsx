"use client";

/* แสดงนโยบายความเป็นส่วนตัว / ข้อกำหนดการใช้งาน (เปิดได้จากหน้าสมัครและหน้าตั้งค่า)
   ใช้ Modal กลาง (portal ไป <body>) — ซ้อนบนการ์ดล็อกอิน/หน้าตั้งค่าได้ จึงตั้ง z สูงกว่า */

import { useApp } from "@/context/AppContext";
import { LEGAL_TEXT, LEGAL_VERSION } from "@/lib/legalText";
import Modal from "./ui/Modal";

export default function LegalModal({ doc = "privacy", onClose }) {
  const { lang } = useApp();
  const L = LEGAL_TEXT[lang] || LEGAL_TEXT.th;
  const d = L[doc];

  return (
    <Modal
      onClose={onClose}
      title={d.title}
      titleClassName="pr-12 font-display text-[1.35rem] text-ink"
      closeLabel={L.close}
      z="z-[70]"
      panelClassName="max-w-[560px] p-6"
    >
      <p className="mt-0.5 text-[.78rem] text-ink-soft">
        {L.version} {LEGAL_VERSION} · <span className="text-accent-deep">{L.draftNote}</span>
      </p>
      <div className="mt-4 flex flex-col gap-3">
        {d.sections.map(([h, body]) => (
          <section key={h}>
            <h3 className="font-display text-[1rem] text-accent-deep">{h}</h3>
            <p className="text-[.92rem] leading-relaxed text-ink">{body}</p>
          </section>
        ))}
      </div>
      <button type="button" onClick={onClose} className="mt-5 min-h-[44px] w-full rounded-full bg-accent-grad py-2.5 text-white shadow-accent">
        {L.close}
      </button>
    </Modal>
  );
}
