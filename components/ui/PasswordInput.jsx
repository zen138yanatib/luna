"use client";

/* ช่องรหัสผ่านพร้อมปุ่มแสดง/ซ่อน + รายการเงื่อนไขรหัสผ่านแบบติ๊กถูกทันทีที่พิมพ์ */

import { forwardRef, useState } from "react";
import { AUTH_TEXT, pwChecks } from "@/lib/authText";

export const PasswordInput = forwardRef(function PasswordInput({ lang, className = "", ...props }, ref) {
  const [show, setShow] = useState(false);
  const tx = AUTH_TEXT[lang] || AUTH_TEXT.th;
  return (
    <div className="relative">
      <input ref={ref} {...props} type={show ? "text" : "password"} className={`w-full pr-12 ${className}`} />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? tx.hidePw : tx.showPw}
        aria-pressed={show}
        aria-controls={props.id}
        className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-ink-soft transition-colors hover:text-ink"
      >
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {show && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </div>
  );
});

// เงื่อนไขรหัสผ่าน — โชว์เมื่อเริ่มพิมพ์แล้ว (ไม่ขึ้นแดงใส่ตั้งแต่ยังไม่ได้พิมพ์)
export function PasswordHints({ id, value, lang }) {
  const tx = AUTH_TEXT[lang] || AUTH_TEXT.th;
  const checks = pwChecks(value || "");
  return (
    <ul id={id} className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 pl-1 text-[.78rem]">
      {Object.keys(tx.pwRules).map((k) => {
        const ok = checks[k];
        return (
          <li key={k} className={`flex items-center gap-1.5 transition-colors ${ok ? "text-ok" : "text-ink-soft"}`}>
            <span aria-hidden="true" className="inline-block w-3 text-center">
              {ok ? "✓" : "○"}
            </span>
            {tx.pwRules[k]}
            <span className="sr-only-live">({ok ? tx.pwRuleMet : tx.pwRuleUnmet})</span>
          </li>
        );
      })}
    </ul>
  );
}
