"use client";

/* หน้าสำรองชั้นนอกสุด — ใช้เมื่อ layout เองพัง (ต้องมี <html>/<body> ของตัวเอง) */

import { useEffect } from "react";
import { reportError } from "@/lib/errorReport";
import "./globals.css";

export default function GlobalError({ error, reset }) {
  useEffect(() => {
    console.error("[Selene] app crashed:", error);
    reportError(error, "global");
  }, [error]);

  return (
    <html lang="th">
      <body>
        <main className="flex min-h-screen items-center justify-center px-5 py-10">
          <div role="alert" className="w-full max-w-[420px] rounded-[26px] border border-cream-deep bg-surface px-7 py-9 text-center shadow-modal">
            <span aria-hidden="true" className="mx-auto mb-3 block text-[2.6rem] text-gold">
              ☾
            </span>
            <h1 className="text-[1.35rem] font-semibold text-ink">ขออภัย เกิดข้อผิดพลาด</h1>
            <p lang="en" className="text-[1rem] text-ink-soft">Sorry, something went wrong</p>
            <p className="mt-3 text-[.92rem] leading-relaxed text-ink-soft">
              ลองอีกครั้งหรือโหลดหน้าใหม่นะคะ
              <br />
              <span lang="en">Please try again or reload the page.</span>
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => reset()}
                className="min-h-[44px] rounded-full bg-accent-grad px-6 py-2.5 text-white shadow-accent"
              >
                ลองอีกครั้ง · Try again
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] rounded-full border border-cream-deep bg-card-bg px-6 py-2.5 text-ink"
              >
                โหลดหน้าใหม่ · Reload
              </button>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
