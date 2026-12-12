"use client";

/* หน้าต่างแชร์รูปผลดูดวง (ใช้กับทุกผล: ไพ่ทาโรต์/ไพ่ป๊อก/ไพ่ประจำวัน/วันเกิด/เบอร์โทร และรายการในประวัติ)
   - เลือกขนาด: โพสต์ 4:5 (1080×1350) / สตอรี่ 9:16 (1080×1920) → วาดใหม่ทันที
   - แชร์: Web Share API ระดับ 2 (ส่งไฟล์รูป) เมื่อเครื่องรองรับ (iOS/Android ส่วนใหญ่)
   - ทางสำรอง: ดาวน์โหลด PNG · คัดลอกลิงก์แอป · แชร์ลิงก์เข้า LINE
   - เบอร์โทร: ซ่อนกลางเบอร์เป็นค่าเริ่มต้น ผู้ใช้เลือกแสดงเต็มเองได้ · ไม่มีอีเมล/ชื่อบัญชีบนรูป */

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, ImageOff, Link2, RotateCcw, Share2 } from "lucide-react";
import Modal from "../ui/Modal";
import Switch from "../ui/Switch";
import { Button, Segmented, Spinner } from "../ui/kit";
import { useToast } from "../ui/Toast";
import { useApp } from "@/context/AppContext";
import { track } from "@/lib/analytics";
import { SHARE_UI_TEXT } from "@/lib/historyText";
import { renderShareCard, SHARE_FORMATS } from "@/lib/shareCard";
import { loadCardArt } from "./cardArt";
import { buildShareSpec } from "./shareSpec";

// ลิงก์หน้าตาเหมือนปุ่มใน kit (เป็น <a> จึงใช้ Button ตรง ๆ ไม่ได้)
const LINK =
  "inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-body font-medium outline-none transition-[transform,background-color,box-shadow] duration-200 ease-out active:scale-[.98]";
const LINK_VARIANT = {
  primary: "bg-accent-grad text-white shadow-accent-btn hover:-translate-y-px hover:shadow-accent-btn-hover",
  secondary: "bg-raised text-ink shadow-e1 hover:bg-hover hover:shadow-e2",
};

// โลโก้ LINE แบบย่อ (ฟองคำพูด) — lucide ไม่มีไอคอนแบรนด์
function LineIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[1.15em] w-[1.15em]" fill="currentColor">
      <path d="M12 3C6.5 3 2 6.6 2 11c0 3.9 3.5 7.2 8.3 7.9.3.1.8.2.9.5.1.3.1.7 0 1l-.1.9c0 .3-.2 1 .9.5s5.9-3.5 8-6c1.4-1.6 2-3.2 2-4.9C22 6.6 17.5 3 12 3Zm-3.8 10.6H6.3a.5.5 0 0 1-.5-.5V9.2a.5.5 0 0 1 1 0v3.4h1.4a.5.5 0 0 1 0 1Zm1.9-.5a.5.5 0 0 1-1 0V9.2a.5.5 0 0 1 1 0v3.9Zm4.6 0a.5.5 0 0 1-.9.3l-2-2.7v2.4a.5.5 0 0 1-1 0V9.2a.5.5 0 0 1 .9-.3l2 2.7V9.2a.5.5 0 0 1 1 0v3.9Zm3.2-2.5a.5.5 0 0 1 0 1h-1.4v.9h1.4a.5.5 0 0 1 0 1h-1.9a.5.5 0 0 1-.5-.5V9.2c0-.3.2-.5.5-.5h1.9a.5.5 0 0 1 0 1h-1.4v.9h1.4Z" />
    </svg>
  );
}

export default function ShareSheet({ entry, onClose }) {
  const { lang } = useApp();
  const s = SHARE_UI_TEXT[lang];
  const toast = useToast();
  const [format, setFormat] = useState("post");
  const [showNumber, setShowNumber] = useState(false);
  const [blob, setBlob] = useState(null);
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const seq = useRef(0);

  const built = useMemo(() => buildShareSpec(entry, lang, { showNumber }), [entry, lang, showNumber]);

  // วาดรูปใหม่เมื่อเปลี่ยนขนาด/ภาษา/การแสดงเบอร์ (รอบเก่าที่ยังไม่เสร็จถูกทิ้ง)
  useEffect(() => {
    const my = ++seq.current;
    setBlob(null);
    setError(false);
    (async () => {
      try {
        const art = built.cards.length ? await loadCardArt(built.cards) : [];
        const b = await renderShareCard(built.spec, { format, art });
        if (seq.current === my) setBlob(b);
      } catch {
        if (seq.current === my) setError(true);
      }
    })();
  }, [built, format, attempt]);

  // object URL ของรูป — คืนหน่วยความจำเมื่อเปลี่ยนรูป/ปิด
  useEffect(() => {
    if (!blob) return setUrl(null);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);

  const fileName = `selene-${entry.type}-${format}.png`;
  const file = useMemo(() => (blob ? new File([blob], fileName, { type: "image/png" }) : null), [blob, fileName]);
  const canShare = !!file && typeof navigator !== "undefined" && !!navigator.canShare && navigator.canShare({ files: [file] });
  const appUrl = typeof location !== "undefined" ? location.origin + "/" : "";
  const lineHref = `https://line.me/R/share?text=${encodeURIComponent(`${built.shareText} ${appUrl}`)}`;

  async function share() {
    try {
      await navigator.share({ files: [file], title: "Selene", text: `${built.shareText} ${appUrl}` });
      track("share");
    } catch {
      /* ผู้ใช้กดยกเลิก — ไม่เป็นไร */
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(appUrl);
      toast({ tone: "ok", message: s.copied });
    } catch {
      toast({ tone: "error", message: s.copyFailed });
    }
  }

  const dims = SHARE_FORMATS[format];
  return (
    <Modal onClose={onClose} title={s.title} closeLabel={s.close} z="z-[75]" size="md" bodyClassName="text-center">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Segmented
          label={s.formatAria}
          size="sm"
          value={format}
          onChange={setFormat}
          options={[
            { id: "post", label: s.post },
            { id: "story", label: s.story },
          ]}
        />
      </div>
      {entry.type === "phone" && (
        <label className="mx-auto mt-3 flex max-w-[340px] items-center justify-between gap-3 rounded-[16px] bg-ink/[0.04] px-3.5 py-2 text-left text-sm2 text-ink">
          <span>{s.showNumber}</span>
          <Switch checked={showNumber} onChange={setShowNumber} label={s.showNumber} />
        </label>
      )}

      {/* พรีวิว — สัดส่วนตามขนาดที่เลือก */}
      <div
        className={`relative mx-auto mt-4 overflow-hidden rounded-[18px] bg-[#0a0822] shadow-e2 ${format === "story" ? "w-[min(100%,236px)]" : "w-[min(100%,330px)]"}`}
        style={{ aspectRatio: `${dims.w} / ${dims.h}` }}
        aria-busy={!url && !error}
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={s.previewAlt} data-share-preview={format} className="h-full w-full object-cover motion-safe:animate-fade-in-lg" />
        ) : error ? (
          <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 bg-card-bg p-6 text-sm2 text-ink">
            <ImageOff aria-hidden="true" className="h-8 w-8 text-rev" strokeWidth={1.75} />
            {s.error}
            <Button size="sm" icon={RotateCcw} onClick={() => setAttempt((n) => n + 1)}>
              {s.retry}
            </Button>
          </div>
        ) : (
          <div role="status" className="flex h-full w-full items-center justify-center">
            <span className="inline-flex items-center gap-2 text-sm2 text-[#e2dbff]">
              <Spinner />
              {s.making}
            </span>
          </div>
        )}
      </div>

      <p className="mx-auto mt-3 max-w-[40ch] text-caption text-ink-soft">{s.hint}</p>

      <div className="mt-4 flex flex-wrap justify-center gap-2.5">
        {canShare && (
          <Button variant="primary" icon={Share2} onClick={share} data-share-native="">
            {s.share}
          </Button>
        )}
        {url ? (
          <a href={url} download={fileName} onClick={() => track("share")} data-share-download="" className={`${LINK} ${LINK_VARIANT[canShare ? "secondary" : "primary"]}`}>
            <Download aria-hidden="true" className="h-[1.1em] w-[1.1em]" strokeWidth={1.9} />
            {s.download}
          </a>
        ) : (
          <Button variant={canShare ? "secondary" : "primary"} icon={Download} disabled>
            {s.download}
          </Button>
        )}
      </div>
      <div className="mt-2.5 flex flex-wrap justify-center gap-2">
        <Button variant="ghost" size="sm" icon={Link2} onClick={copyLink}>
          {s.copyLink}
        </Button>
        <a
          href={lineHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track("share")}
          className="inline-flex min-h-[36px] items-center gap-2 rounded-full px-3.5 text-sm2 font-medium text-ink-soft outline-none transition-colors hover:bg-hover hover:text-ink"
        >
          <span className="text-[#06c755]">
            <LineIcon />
          </span>
          {s.line}
        </a>
      </div>
    </Modal>
  );
}

// ปุ่มแชร์ — getEntry() คืนผลดูดวงรูปเดียวกับแถวในประวัติ { type, data, aiText }
export function ShareButton({ getEntry, variant = "secondary", size = "md", className = "", label }) {
  const { lang } = useApp();
  const [entry, setEntry] = useState(null);
  return (
    <>
      <Button variant={variant} size={size} icon={Share2} onClick={() => setEntry(getEntry())} className={className} data-share-open="">
        {label || SHARE_UI_TEXT[lang].button}
      </Button>
      {entry && <ShareSheet entry={entry} onClose={() => setEntry(null)} />}
    </>
  );
}
