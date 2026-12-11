"use client";

/* ประกาศจากแอดมิน (GET /api/config → announcement) — แสดงใต้แถบเมนู ไม่ชนปุ่มมุมขวาบน
   ปิดได้ · จำการปิดไว้ใน sessionStorage ตามข้อความของประกาศ (ข้อความเปลี่ยน = โชว์ใหม่) */

import { useEffect, useState } from "react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { useConfig } from "@/context/ConfigContext";

const KEY = "selene_announce_dismissed";

const TONE = {
  info: { box: "border-violet/35 bg-[rgba(139,92,246,.10)]", icon: "✦", iconTone: "text-violet" },
  warn: { box: "border-gold/60 bg-gold/15", icon: "!", iconTone: "text-[#9a5b00] dark:text-gold" },
  success: { box: "border-ok/40 bg-ok-bg", icon: "✓", iconTone: "text-ok" },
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
    <div className="relative z-[2] mx-auto mt-3 flex w-full max-w-reading flex-col items-center gap-2 px-4">
      {showMaint && (
        <p role="status" className="inline-flex items-center gap-2 rounded-full border border-gold/60 bg-gold/20 px-3.5 py-1 text-[.8rem] font-medium text-ink">
          <span aria-hidden="true" className="h-2 w-2 animate-pulse-soft rounded-full bg-gold" />
          {t.maintenancePill}
        </p>
      )}
      {showAnnounce && (
        <div role="status" className={`flex w-full animate-fade-in-md items-start gap-2.5 rounded-[16px] border px-3.5 py-2.5 text-left shadow-chip ${tone.box}`}>
          <span aria-hidden="true" className={`mt-[1px] flex-none font-display text-[1rem] font-semibold ${tone.iconTone}`}>
            {tone.icon}
          </span>
          <p className="flex-1 whitespace-pre-line text-[.92rem] leading-snug text-ink">{text}</p>
          <button
            type="button"
            onClick={dismiss}
            aria-label={t.dismiss}
            title={t.dismiss}
            className="-my-1.5 -mr-1.5 flex h-10 w-10 flex-none items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-hover hover:text-ink"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>
      )}
    </div>
  );
}
