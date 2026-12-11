"use client";

/* ปุ่ม "แชร์การ์ดดวง" + หน้าต่างพรีวิว
   สร้างรูปการ์ดจากผลวันเกิด (lib/shareCard.js) แล้วให้เลือก:
   - แชร์: ใช้เมนูแชร์ของเครื่อง (มือถือส่วนใหญ่ — ส่งเข้า IG/Line/FB ได้ตรง ๆ)
   - ดาวน์โหลด: บันทึกเป็นไฟล์ PNG */

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, ImageOff, RotateCcw, Share2 } from "lucide-react";
import { renderBirthdayCard } from "@/lib/shareCard";
import { SHARE_TEXT } from "@/lib/birthday";
import Modal from "./ui/Modal";
import { Button, Spinner } from "./ui/kit";
import { track } from "@/lib/analytics";

// ลิงก์ดาวน์โหลดหน้าตาเหมือนปุ่มใน kit (เป็น <a download> จึงใช้ Button ตรง ๆ ไม่ได้)
const LINK_BASE =
  "inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-body font-medium transition-[transform,background-color,box-shadow] duration-200 ease-out active:scale-[.98]";
const LINK_VARIANT = {
  primary: "bg-accent-grad text-white shadow-accent-btn hover:-translate-y-px hover:shadow-accent-btn-hover",
  secondary: "bg-raised text-ink shadow-e1 hover:bg-hover hover:shadow-e2",
};

export default function BirthdayShare({ lang, buildData }) {
  const s = SHARE_TEXT[lang] || SHARE_TEXT.en;
  const [open, setOpen] = useState(false);
  const [blob, setBlob] = useState(null);
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(false);
  const [code, setCode] = useState("");
  const making = useRef(false); // กันกดซ้ำระหว่างวาดรูป

  async function make() {
    if (making.current) return;
    making.current = true;
    setOpen(true);
    setError(false);
    setBlob(null);
    try {
      const data = { ...buildData(), kicker: s.kicker, footer: s.footer };
      setCode(data.code);
      const b = await renderBirthdayCard(data);
      setBlob(b);
    } catch {
      setError(true);
    } finally {
      making.current = false;
    }
  }

  // object URL ของรูป — คืนหน่วยความจำเมื่อเปลี่ยนรูป/ปิด
  useEffect(() => {
    if (!blob) return setUrl(null);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);

  const fileName = `selene-birthday-${code || "card"}.png`;
  const file = useMemo(() => (blob ? new File([blob], fileName, { type: "image/png" }) : null), [blob, fileName]);
  const canShare =
    !!file && typeof navigator !== "undefined" && !!navigator.canShare && navigator.canShare({ files: [file] });

  async function share() {
    try {
      await navigator.share({ files: [file], text: s.shareText.replace("{code}", code) });
      track("share");
    } catch {
      /* ผู้ใช้กดยกเลิก — ไม่เป็นไร */
    }
  }

  return (
    <>
      <Button variant="secondary" icon={Share2} onClick={make}>
        {s.button}
      </Button>

      {open && (
        <Modal
          onClose={() => setOpen(false)}
          title={s.title}
          titleClassName="mb-4 pr-12 text-left font-display text-h2 text-ink"
          closeLabel={s.close}
          z="z-[70]"
          overlayClassName="bg-[rgba(12,8,36,.55)]"
          panelClassName="max-w-[440px] rounded-[24px] p-5 text-center"
        >
          {/* พรีวิว 4:5 */}
          <div className="relative mx-auto aspect-[4/5] w-full overflow-hidden rounded-[18px] shadow-e2" aria-busy={!url && !error}>
            {url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt={s.title} className="h-full w-full object-cover motion-safe:animate-fade-in-lg" />
            ) : error ? (
              <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 bg-card-bg p-6 text-sm2 text-ink">
                <ImageOff aria-hidden="true" className="h-8 w-8 text-rev" strokeWidth={1.75} />
                {s.error}
                <Button size="sm" icon={RotateCcw} onClick={make}>
                  {s.retry}
                </Button>
              </div>
            ) : (
              <div role="status" className="skel flex h-full w-full items-center justify-center !rounded-[18px]">
                <span className="relative z-[1] inline-flex items-center gap-2 text-sm2 text-ink-soft">
                  <Spinner />
                  {s.making}
                </span>
              </div>
            )}
          </div>

          <p className="mt-3 text-caption text-ink-soft">{s.hint}</p>

          <div className="mt-4 flex flex-wrap justify-center gap-2.5">
            {canShare && (
              <Button variant="primary" icon={Share2} onClick={share}>
                {s.share}
              </Button>
            )}
            {url && (
              <a href={url} download={fileName} onClick={() => track("share")} className={`${LINK_BASE} ${LINK_VARIANT[canShare ? "secondary" : "primary"]}`}>
                <Download aria-hidden="true" className="h-[1.1em] w-[1.1em]" strokeWidth={1.9} />
                {s.download}
              </a>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
