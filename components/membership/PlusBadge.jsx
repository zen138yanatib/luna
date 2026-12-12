"use client";

/* ป้ายสมาชิก Selene Plus — ใช้ในเมนูบัญชี / กระเป๋า · สีทองบนพื้นเข้มอ่านชัดทั้งสองธีม */

import { Crown } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { PLUS_TEXT } from "@/lib/plusText";

export default function PlusBadge({ className = "" }) {
  const { lang } = useApp();
  const p = PLUS_TEXT[lang];
  return (
    <span
      data-plus-badge
      title={p.badgeAria}
      className={`inline-flex flex-none items-center gap-1 rounded-full bg-[linear-gradient(135deg,#2d1b69,#4a2a8a)] px-2 py-px text-[.68rem] font-semibold tracking-wide text-[#ffd98a] shadow-[0_0_0_1px_rgba(245,177,61,.55)] ${className}`}
    >
      <Crown aria-hidden="true" className="h-3 w-3" strokeWidth={2.2} />
      <span aria-hidden="true">{p.badge}</span>
      <span className="sr-only">{p.badgeAria}</span>
    </span>
  );
}
