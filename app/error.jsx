"use client";

/* หน้าสำรองเมื่อทั้งหน้าพัง (อยู่นอก provider ของแอป จึงแสดงทั้งสองภาษาพร้อมกัน) */

import { useEffect } from "react";
import { reportError } from "@/lib/errorReport";

export default function Error({ error, reset }) {
  useEffect(() => {
    console.error("[Selene] page crashed:", error);
    reportError(error, "page"); // รายงานสั้น ๆ ไม่มีข้อมูลผู้ใช้ → แอดมินเห็นในหน้าสถานะระบบ
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-10">
      <div role="alert" className="w-full max-w-[420px] rounded-[26px] border border-cream-deep bg-surface px-7 py-9 text-center shadow-modal">
        <span aria-hidden="true" className="mx-auto mb-3 block animate-pulse-soft text-[2.6rem] text-gold">
          ☾
        </span>
        <h1 className="font-display text-[1.35rem] font-semibold text-ink">ขออภัย เกิดข้อผิดพลาด</h1>
        <p lang="en" className="font-display text-[1rem] text-ink-soft">Sorry, something went wrong</p>
        <p className="mt-3 text-[.92rem] leading-relaxed text-ink-soft">
          บัญชีและโทเคนของคุณปลอดภัยดี ลองอีกครั้งหรือโหลดหน้าใหม่นะคะ
          <br />
          <span lang="en">Your account and tokens are safe. Please try again or reload the page.</span>
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={() => reset()}
            className="min-h-[44px] rounded-full bg-accent-grad px-6 py-2.5 font-display text-white shadow-accent transition-transform hover:-translate-y-0.5"
          >
            ลองอีกครั้ง · Try again
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[44px] rounded-full border border-cream-deep bg-card-bg px-6 py-2.5 font-display text-ink transition-colors hover:bg-hover"
          >
            โหลดหน้าใหม่ · Reload
          </button>
        </div>
      </div>
    </main>
  );
}
