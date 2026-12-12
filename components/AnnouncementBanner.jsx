"use client";

/* ประกาศจากแอดมิน (GET /api/config → announcement) — แสดงใต้แถบเมนู ไม่ชนปุ่มมุมขวาบน
   ปิดได้ · จำการปิดไว้ใน sessionStorage ตามข้อความของประกาศ (ข้อความเปลี่ยน = โชว์ใหม่) */

import { useEffect, useState } from "react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { useConfig } from "@/context/ConfigContext";
import { CheckCircle2, Info, TriangleAlert, Wrench, X } from "lucide-react";

const KEY = "selene_announce_dismissed";

const TONE = {
  info: { Icon: Info, tile: "bg-violet/15 text-[#6d3fd8] dark:text-[#c4b5fd]" },
  warn: { Icon: TriangleAlert, tile: "bg-gold/20 text-[#8a5200] dark:text-gold" },
  success: { Icon: CheckCircle2, tile: "bg-ok-bg text-[#0b7a5f] dark:text-ok" },
};

// ใช้ข้อความทั้งสองภาษาเป็นตัวระบุประกาศ
const sig = (a) => (a ? `${a.tone}|${a.th}|${a.en}` : "");

export default function AnnouncementBanner() {
  const { lang, t } = useApp();
  const { config } = useConfig();
  const { isAdmin } = useAuth();
  const a = config.announcement;
  const [dismissed, setDismissed] = useState(null); // null = ยังไม่ได้อ่าน sessionStorage

  useEffect(() => {
    try {
      setDismissed(sessionStorage.getItem(KEY) || "");
    } catch {
      setDismissed("");
    }
  }, []);

  const text = a && a.active !== false ? (a[lang] || a.en || a.th || "").trim() : "";
  const showAnnounce = !!text && dismissed !== null && dismissed !== sig(a);
  const showMaint = isAdmin && config.maintenance;
  if (!showAnnounce && !showMaint) return null;

  const tone = TONE[a?.tone] || TONE.info;

  function dismiss() {
    const s = sig(a);
    setDismissed(s);
    try {
      sessionStorage.setItem(KEY, s);
    } catch {
      /* โหมดส่วนตัว — ปิดได้แค่รอบนี้ */
    }
  }

  return (
    <div className="relative z-[2] mx-auto mt-2 flex w-full max-w-[1080px] flex-col items-start gap-2 px-5 sm:px-8">
      {showMaint && (
        <p role="status" className="inline-flex items-center gap-2 rounded-full bg-gold/20 px-3 py-1 text-caption font-medium text-ink shadow-[0_0_0_1px_rgb(245_177_61/.45)]">
          <Wrench aria-hidden="true" className="h-3.5 w-3.5 text-[#8a5200] dark:text-gold" strokeWidth={2.2} />
          {t.maintenancePill}
        </p>
      )}
      {showAnnounce && (
        <div role="status" className="flex w-full animate-fade-in-md items-center gap-3 rounded-[16px] bg-raised/85 py-1.5 pl-2 pr-1 text-left shadow-e1 backdrop-blur-xl">
          <span aria-hidden="true" className={`flex h-8 w-8 flex-none items-center justify-center rounded-full ${tone.tile}`}>
            <tone.Icon className="h-4 w-4" strokeWidth={2.1} />
          </span>
          <p className="min-w-0 flex-1 whitespace-pre-line py-1 text-sm2 leading-snug text-ink">{text}</p>
          <button
            type="button"
            onClick={dismiss}
            aria-label={t.dismiss}
            title={t.dismiss}
            className="flex h-10 w-10 flex-none items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/[0.06] hover:text-ink"
          >
            <X aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />
          </button>
        </div>
      )}
    </div>
  );
}
