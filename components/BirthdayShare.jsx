"use client";

/* ปุ่ม "แชร์การ์ดดวง" + หน้าต่างพรีวิว
   สร้างรูปการ์ดจากผลวันเกิด (lib/shareCard.js) แล้วให้เลือก:
   - แชร์: ใช้เมนูแชร์ของเครื่อง (มือถือส่วนใหญ่ — ส่งเข้า IG/Line/FB ได้ตรง ๆ)
   - ดาวน์โหลด: บันทึกเป็นไฟล์ PNG */

import { useEffect, useMemo, useRef, useState } from "react";
import { renderBirthdayCard } from "@/lib/shareCard";
import Modal from "./ui/Modal";
import { track } from "@/lib/analytics";

const TEXT = {
  th: {
    button: "แชร์การ์ดดวงของฉัน",
    title: "การ์ดดวงวันเกิดของคุณ",
    making: "กำลังวาดการ์ด…",
    share: "แชร์",
    download: "ดาวน์โหลดรูป",
    close: "ปิด",
    error: "สร้างรูปไม่สำเร็จ ลองใหม่อีกครั้งนะคะ",
    hint: "บันทึกรูปแล้วโพสต์ลงสตอรี่หรือส่งให้เพื่อนได้เลย ✦",
    kicker: "ดวงวันเกิด",
    footer: "✦ ดูดวงใต้แสงจันทร์กับ Selene ✦",
    shareText: "เลขประจำวันเกิดของฉันคือ {code} ✦ ลองดูของคุณที่ Selene",
  },
  en: {
    button: "Share my reading card",
    title: "Your birth reading card",
    making: "Drawing your card…",
    share: "Share",
    download: "Download image",
    close: "Close",
    error: "Couldn't create the image — please try again.",
    hint: "Save it to your story or send it to a friend ✦",
    kicker: "Birth reading",
    footer: "✦ Moonlit fortunes by Selene ✦",
    shareText: "My birth number is {code} ✦ Find yours on Selene",
  },
  zh: {
    button: "分享我的运势卡",
    title: "你的生日运势卡",
    making: "正在绘制卡片…",
    share: "分享",
    download: "下载图片",
    close: "关闭",
    error: "图片生成失败，请重试。",
    hint: "保存后可以发到动态或分享给朋友 ✦",
    kicker: "生日运势",
    footer: "✦ Selene · 月光下的占卜 ✦",
    shareText: "我的生日数字是 {code} ✦ 来 Selene 看看你的吧",
  },
  ja: {
    button: "占いカードをシェア",
    title: "あなたの誕生日占いカード",
    making: "カードを作成中…",
    share: "シェア",
    download: "画像をダウンロード",
    close: "閉じる",
    error: "画像を作成できませんでした。もう一度お試しください。",
    hint: "保存してストーリーに投稿したり、友だちに送ったりできます ✦",
    kicker: "誕生日占い",
    footer: "✦ Selene · 月明かりの占い ✦",
    shareText: "私の誕生数は {code} ✦ あなたのも Selene で占ってみて",
  },
};

export default function BirthdayShare({ lang, buildData }) {
  const s = TEXT[lang] || TEXT.en;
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
      <button
        type="button"
        onClick={make}
        className="group mx-auto mt-1 inline-flex items-center gap-2 rounded-full border border-transparent px-5 py-2.5 font-display text-[.95rem] font-medium text-ink shadow-accent [background:linear-gradient(var(--sky-base),var(--sky-base))_padding-box,linear-gradient(120deg,#f472b6,#c084fc,#8b5cf6)_border-box] transition-transform hover:-translate-y-0.5"
      >
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-accent-deep transition-transform group-hover:-translate-y-0.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" />
          <path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
        </svg>
        {s.button}
      </button>

      {open && (
        <Modal
          onClose={() => setOpen(false)}
          title={s.title}
          titleClassName="mb-4 pr-12 text-left font-display text-[1.25rem] font-semibold text-ink"
          closeLabel={s.close}
          z="z-[70]"
          overlayClassName="bg-[rgba(12,8,36,.55)]"
          panelClassName="max-w-[440px] rounded-[26px] p-5 text-center"
        >
          {/* พรีวิว 4:5 */}
          <div className="relative mx-auto aspect-[4/5] w-full overflow-hidden rounded-[18px] shadow-card" aria-busy={!url && !error}>
            {url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt={s.title} className="h-full w-full animate-fade-in-lg object-cover" />
            ) : error ? (
              <div role="alert" className="flex h-full items-center justify-center bg-card-bg p-6 text-rev">
                {s.error}
              </div>
            ) : (
              <div role="status" className="skel flex h-full w-full items-center justify-center !rounded-[18px]">
                <span className="relative z-[1] animate-pulse-soft text-[.92rem] text-ink-soft">✦ {s.making}</span>
              </div>
            )}
          </div>

          <p className="mt-3 text-[.84rem] text-ink-soft">{s.hint}</p>

          <div className="mt-4 flex flex-wrap justify-center gap-2.5">
            {canShare && (
              <button
                type="button"
                onClick={share}
                className="min-h-[44px] rounded-full bg-accent-grad px-6 py-2.5 font-display font-medium text-white shadow-accent transition-transform hover:-translate-y-0.5"
              >
                {s.share}
              </button>
            )}
            {url && (
              <a
                href={url}
                download={fileName}
                onClick={() => track("share")}
                className={`inline-flex min-h-[44px] items-center rounded-full px-6 py-2.5 font-display font-medium transition-transform hover:-translate-y-0.5 ${
                  canShare ? "border border-cream-deep bg-card-bg text-ink" : "bg-accent-grad text-white shadow-accent"
                }`}
              >
                {s.download}
              </a>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
