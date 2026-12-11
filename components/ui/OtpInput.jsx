"use client";

/* ช่องกรอกรหัสใช้ครั้งเดียว 6 หลัก (2FA)
   • autoComplete="one-time-code" — iOS/Android เสนอรหัสให้กดเติมได้ · inputMode numeric = แป้นตัวเลขบนมือถือ
   • รับเฉพาะตัวเลข (วางรหัสที่มีเว้นวรรค/ขีดก็ตัดให้เอง) ไม่เกิน 6 ตัว
   • onComplete เรียกเมื่อครบ 6 หลัก (ใช้ส่งอัตโนมัติ) */

import { forwardRef } from "react";

export const OTP_LENGTH = 6;

const OtpInput = forwardRef(function OtpInput({ value, onChange, onComplete, className = "", ...rest }, ref) {
  function handle(e) {
    const digits = e.target.value.replace(/\D/g, "").slice(0, OTP_LENGTH);
    onChange(digits);
    if (digits.length === OTP_LENGTH && digits !== value) onComplete?.(digits);
  }
  return (
    <input
      ref={ref}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="one-time-code"
      autoCapitalize="none"
      spellCheck={false}
      maxLength={OTP_LENGTH + 4}
      placeholder="••••••"
      value={value}
      onChange={handle}
      className={`text-center font-mono text-[1.35rem] tracking-[.45em] tabular-nums placeholder:tracking-[.45em] ${className}`}
      {...rest}
    />
  );
});

export default OtpInput;
