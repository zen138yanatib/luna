"use client";

/* สวิตช์เปิด/ปิด (role="switch") — ใช้แทน checkbox สำหรับการตั้งค่าที่มีผลทันที */
export default function Switch({ checked, onChange, disabled, label, id, className = "" }) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={!!checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[28px] w-[48px] flex-none items-center rounded-full p-[3px] transition-colors duration-300 disabled:cursor-wait disabled:opacity-60 ${
        checked ? "bg-accent-grad shadow-accent" : "bg-cream-deep"
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`h-[22px] w-[22px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,.25)] transition-transform duration-300 ease-[cubic-bezier(.34,1.4,.5,1)] ${
          checked ? "translate-x-[20px]" : "translate-x-0"
        }`}
      />
    </button>
  );
}
