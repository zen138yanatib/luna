"use client";

/* ที่อยู่ของหน้าต่างประวัติ — ฟัง openHistory() (lib/historyApi.js) จากที่ไหนก็ได้
   (เมนูบัญชี / ลิงก์ "ดูประวัติ" ใต้ผลดูดวง) · ล็อกเอาต์แล้วปิดเอง */

import { useEffect, useState } from "react";
import { Check, History } from "lucide-react";
import HistorySheet from "./HistorySheet";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { HISTORY_OPEN_EVENT, openHistory } from "@/lib/historyApi";
import { HISTORY_TEXT } from "@/lib/historyText";

export default function HistoryHost() {
  const { user } = useAuth();
  const [open, setOpen] = useState(null); // null | { id }

  useEffect(() => {
    const on = (e) => setOpen({ id: e.detail?.id || null });
    window.addEventListener(HISTORY_OPEN_EVENT, on);
    return () => window.removeEventListener(HISTORY_OPEN_EVENT, on);
  }, []);
  useEffect(() => {
    if (!user) setOpen(null);
  }, [user]);

  if (!open || !user) return null;
  return <HistorySheet key={open.id || "list"} initialId={open.id} onClose={() => setOpen(null)} />;
}

// บรรทัดเล็ก ๆ ใต้ผลดูดวง: "บันทึกลงประวัติแล้ว · ดูประวัติ" (แสดงเมื่อบันทึกสำเร็จ)
export function SavedToHistory({ id, className = "" }) {
  const { lang } = useApp();
  const h = HISTORY_TEXT[lang];
  if (!id) return null;
  return (
    <p className={`flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-caption text-ink-soft ${className}`} data-history-saved={id}>
      <Check aria-hidden="true" className="h-3.5 w-3.5 text-ok" strokeWidth={2.4} />
      {h.savedLink}
      <span aria-hidden="true">·</span>
      <button
        type="button"
        onClick={() => openHistory(id)}
        className="inline-flex min-h-[32px] items-center gap-1 rounded-full px-1.5 font-medium text-ink underline decoration-line-strong underline-offset-4 outline-none transition-colors hover:decoration-ink focus-visible:ring-2 focus-visible:ring-[#7c5ce0]/55"
        data-history-view=""
      >
        <History aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
        {h.viewLink}
      </button>
    </p>
  );
}
