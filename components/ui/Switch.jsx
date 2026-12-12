"use client";

/* สวิตช์เปิด/ปิด (role="switch") แบบ iOS — ใช้แทน checkbox สำหรับการตั้งค่าที่มีผลทันที */
export default function Switch({ checked, onChange, disabled, label, id, className = "" }) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={!!checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        navigator.vibrate?.(8);
        onChange(!checked);
      }}
      className={`relative inline-flex h-[30px] w-[50px] flex-none items-center rounded-full p-[3px] transition-colors duration-200 disabled:cursor-wait disabled:opacity-60 ${
        checked ? "bg-accent-fill" : "bg-line-strong dark:bg-white/20"
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`h-6 w-6 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,.25)] transition-transform duration-200 ease-out ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}
