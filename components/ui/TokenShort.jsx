"use client";

/* ข้อความ "โทเคนไม่พอ" + ปุ่มเปิดหน้าเติมโทเคน — ใช้ซ้ำทุกจุดที่หักโทเคน */

import { useApp } from "@/context/AppContext";
import { useWallet } from "@/context/WalletContext";
import { BILLING_TEXT } from "@/lib/billing";

export default function TokenShort({ className = "" }) {
  const { lang, t } = useApp();
  const { openWallet } = useWallet();
  return (
    <div role="alert" className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-[.92rem] text-accent-deep ${className}`}>
      <span>{BILLING_TEXT[lang].notEnough}</span>
      <button
        type="button"
        onClick={openWallet}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-accent-deep/40 bg-card-bg px-4 py-1.5 font-medium text-accent-deep transition-colors hover:bg-hover"
      >
        <span aria-hidden="true">✦</span>
        {t.openWallet}
      </button>
    </div>
  );
}
