"use client";

/* แสดงนโยบายความเป็นส่วนตัว / ข้อกำหนดการใช้งาน (เปิดได้จากหน้าสมัครและหน้าตั้งค่า)
   ใช้ Modal กลาง (portal ไป <body>) — ซ้อนบนการ์ดล็อกอิน/หน้าตั้งค่าได้ จึงตั้ง z สูงกว่า */

import { useApp } from "@/context/AppContext";
import { LEGAL_TEXT, LEGAL_VERSION } from "@/lib/legalText";
import { Button } from "./ui/kit";
import Modal from "./ui/Modal";

export default function LegalModal({ doc = "privacy", onClose }) {
  const { lang } = useApp();
  const L = LEGAL_TEXT[lang] || LEGAL_TEXT.th;
  const d = L[doc];

  return (
    <Modal onClose={onClose} title={d.title} closeLabel={L.close} z="z-[70]" size="lg">
      <p className="inline-flex flex-wrap items-center gap-x-1.5 rounded-full bg-ink/[0.05] px-3 py-1 text-caption text-ink-soft">
        {L.version} {LEGAL_VERSION} <span aria-hidden="true">·</span> <span className="font-medium text-ink">{L.draftNote}</span>
      </p>
      <div className="mt-5 flex max-w-[65ch] flex-col gap-5">
        {d.sections.map(([h, body]) => (
          <section key={h}>
            <h3 className="font-display text-h3 text-ink">{h}</h3>
            <p className="mt-1 text-sm2 text-ink-soft">{body}</p>
          </section>
        ))}
      </div>
      <Button variant="secondary" block onClick={onClose} className="mt-7">
        {L.close}
      </Button>
    </Modal>
  );
}
