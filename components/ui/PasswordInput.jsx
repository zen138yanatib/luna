"use client";

/* ช่องรหัสผ่านพร้อมปุ่มแสดง/ซ่อน + รายการเงื่อนไขรหัสผ่านแบบติ๊กถูกทันทีที่พิมพ์ */

import { forwardRef, useState } from "react";
import { Check, Circle, Eye, EyeOff } from "lucide-react";
import { AUTH_TEXT, pwChecks } from "@/lib/authText";

export const PasswordInput = forwardRef(function PasswordInput({ lang, className = "", ...props }, ref) {
  const [show, setShow] = useState(false);
  const tx = AUTH_TEXT[lang] || AUTH_TEXT.th;
  const Icon = show ? EyeOff : Eye;
  return (
    <div className="relative">
      <input ref={ref} {...props} type={show ? "text" : "password"} className={`w-full !pr-12 ${className}`} />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? tx.hidePw : tx.showPw}
        aria-pressed={show}
        aria-controls={props.id}
        className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-hover hover:text-ink"
      >
        <Icon aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.9} />
      </button>
    </div>
  );
});

// เงื่อนไขรหัสผ่าน — ติ๊กถูกทีละข้อทันทีที่พิมพ์
export function PasswordHints({ id, value, lang }) {
  const tx = AUTH_TEXT[lang] || AUTH_TEXT.th;
  const checks = pwChecks(value || "");
  return (
    <ul id={id} className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 pl-0.5 text-caption">
      {Object.keys(tx.pwRules).map((k) => {
        const ok = checks[k];
        const I = ok ? Check : Circle;
        return (
          <li key={k} className={`flex items-center gap-1.5 transition-colors duration-200 ${ok ? "text-ok" : "text-ink-soft"}`}>
            <I aria-hidden="true" className={ok ? "h-3.5 w-3.5 flex-none" : "h-3 w-3 flex-none opacity-70"} strokeWidth={ok ? 2.6 : 2} />
            {tx.pwRules[k]}
            <span className="sr-only-live">({ok ? tx.pwRuleMet : tx.pwRuleUnmet})</span>
          </li>
        );
      })}
    </ul>
  );
}
