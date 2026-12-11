"use client";

/* ชิ้นส่วนฟอร์ม v2 ที่ใช้ร่วมกัน (หน้าล็อกอิน / ตั้งค่า / 2FA / ลบบัญชี)
   • INPUT_CLS — ช่องกรอกพื้นเรียบ เส้นขอบบาง วงโฟกัสชัดทั้งสองธีม · aria-invalid = ขอบแดง
   • Label — ป้ายเหนือช่อง (มีที่ว่างด้านขวาสำหรับลิงก์ เช่น "ลืมรหัสผ่าน?")
   • FieldError — ข้อความผิดพลาดใต้ช่อง (role="alert")
   • Checkbox — checkbox จริงของเบราว์เซอร์ (appearance-none) + เครื่องหมายถูก lucide ทับด้านบน */

import { AlertCircle, Check } from "lucide-react";

export const INPUT_CLS =
  "w-full min-h-[48px] rounded-[14px] border border-line-strong bg-field px-4 py-2.5 font-body text-body text-ink outline-none transition-[border-color,box-shadow,background-color] duration-200 placeholder:text-ink-soft/80 hover:border-ink-soft/50 focus:border-accent-deep focus:bg-raised focus:shadow-[0_0_0_4px_rgb(var(--accent-deep-rgb)/.16)] aria-[invalid=true]:border-rev aria-[invalid=true]:shadow-[0_0_0_4px_rgb(229_72_111/.14)]";

export function Label({ htmlFor, children, aside, className = "" }) {
  return (
    <div className={`flex min-h-[22px] items-end justify-between gap-2 px-0.5 ${className}`}>
      <label htmlFor={htmlFor} className="text-sm2 font-medium text-ink">
        {children}
      </label>
      {aside}
    </div>
  );
}

export function FieldError({ id, children }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="flex items-start gap-1.5 px-0.5 text-caption font-medium text-rev">
      <AlertCircle aria-hidden="true" className="mt-[2px] h-3.5 w-3.5 flex-none" strokeWidth={2.2} />
      <span>{children}</span>
    </p>
  );
}

export function Checkbox({ className = "", ...props }) {
  return (
    <span className={`relative inline-flex h-5 w-5 flex-none ${className}`}>
      <input
        type="checkbox"
        className="peer h-5 w-5 cursor-pointer appearance-none rounded-[6px] border-[1.5px] border-line-strong bg-field transition-colors duration-150 checked:border-accent-fill checked:bg-accent-fill hover:border-ink-soft/60 aria-[invalid=true]:border-rev"
        {...props}
      />
      <Check
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 m-auto h-3.5 w-3.5 scale-50 text-white opacity-0 transition-[opacity,transform] duration-150 peer-checked:scale-100 peer-checked:opacity-100"
        strokeWidth={3}
      />
    </span>
  );
}
