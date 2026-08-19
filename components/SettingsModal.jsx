"use client";

/* ตั้งค่า — ธีมมืด + เลือกโมเดล AI
   (ช่องกรอก Claude API key ถูกตัดออก เพราะ key อยู่ฝั่ง backend แล้ว) */

import { useApp } from "@/context/AppContext";
import { AI_MODELS } from "@/lib/uiText";

export default function SettingsModal({ onClose }) {
  const { t, theme, setTheme, aiModel, setAiModel } = useApp();
  const dark = theme === "dark";

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-20 flex animate-fade-in items-center justify-center bg-[rgba(107,91,77,.32)] p-5 backdrop-blur-[3px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-[420px] animate-pop-in rounded-[22px] border border-cream-deep bg-surface px-6 pb-[22px] pt-[26px] text-left shadow-modal"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3.5 top-3.5 text-base leading-none text-ink-soft hover:text-ink"
        >
          ✕
        </button>

        <h2 className="mb-[18px] pr-5 font-display text-[1.4rem] text-ink">{t.settingsHeading}</h2>

        {/* ธีมมืด */}
        <div className="flex items-center justify-between gap-3 border-t border-cream-deep py-3.5">
          <span className="block font-display text-[1.05rem] text-ink">{t.themeLabel}</span>
          <label className="inline-block cursor-pointer">
            <input
              type="checkbox"
              className="peer pointer-events-none absolute opacity-0"
              checked={dark}
              onChange={(e) => setTheme(e.target.checked ? "dark" : "light")}
            />
            <span className="relative block h-[27px] w-12 rounded-full bg-cream-deep transition-colors duration-[250ms] peer-checked:bg-accent-deep peer-checked:[&>span]:translate-x-[21px]">
              <span className="absolute left-[3px] top-[3px] h-[21px] w-[21px] rounded-full bg-white shadow-thumb transition-transform duration-[250ms]" />
            </span>
          </label>
        </div>

        {/* โมเดล AI */}
        <div className="border-t border-cream-deep py-3.5">
          <span className="mb-2.5 block font-display text-[1.05rem] text-ink">{t.modelLabel}</span>
          <div className="inline-flex gap-1 rounded-full bg-cream p-1">
            {AI_MODELS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setAiModel(m.id)}
                className={`rounded-full px-4 py-[7px] text-[.92rem] transition-all duration-200 ${
                  aiModel === m.id ? "bg-gold text-white shadow-gold-sm" : "text-ink-soft"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <span className="mt-2 block text-[.82rem] italic text-ink-soft">
            {t.modelHints[aiModel] || ""}
          </span>
        </div>
      </div>
    </div>
  );
}
