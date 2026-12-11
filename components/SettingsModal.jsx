"use client";

/* ตั้งค่า — ธีม (สว่าง/อัตโนมัติ/มืด) + เลือกโมเดล AI + ความปลอดภัย + ความเป็นส่วนตัว
   (ช่องกรอก Claude API key ถูกตัดออก เพราะ key อยู่ฝั่ง backend แล้ว) */

import { useApp } from "@/context/AppContext";
import { useAiModel, useConfig } from "@/context/ConfigContext";
import { originOf, THEME_PREFS } from "@/lib/theme";
import PrivacySettings from "./PrivacySettings";
import SecuritySettings from "./SecuritySettings";
import Modal from "./ui/Modal";

export default function SettingsModal({ onClose, focus = null }) {
  const { t, themePref, setTheme, setAiModel } = useApp();
  const { config } = useConfig();
  const { models, model } = useAiModel();

  return (
    <Modal onClose={onClose} title={t.settingsHeading} closeLabel={t.close} panelClassName="max-w-[440px] px-6 pb-[22px] pt-[26px]">
      {/* ธีม: สว่าง / อัตโนมัติ / มืด */}
      <div className="border-t border-cream-deep py-3.5">
        <span id="settings-theme" className="mb-2.5 block font-display text-[1.05rem] text-ink">
          {t.themeLabel}
        </span>
        <div role="radiogroup" aria-labelledby="settings-theme" className="inline-flex flex-wrap gap-1 rounded-full border border-cream-deep bg-cream p-1">
          {THEME_PREFS.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={themePref === p}
              onClick={(e) => setTheme(p, originOf(e))}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-[7px] text-[.92rem] transition-all duration-200 ${
                themePref === p ? "bg-accent-grad text-white shadow-accent" : "text-ink-soft hover:text-ink"
              }`}
            >
              <span aria-hidden="true">{p === "light" ? "☀" : p === "dark" ? "☾" : "◐"}</span>
              {t.themeOptions[p]}
            </button>
          ))}
        </div>
        {themePref === "auto" && <span className="mt-2 block text-[.82rem] italic text-ink-soft">{t.themeAutoHint}</span>}
      </div>

      {/* โมเดล AI — แสดงเฉพาะรุ่นที่แอดมินเปิดให้ใช้ */}
      <div className="border-t border-cream-deep py-3.5">
        <span id="settings-model" className="mb-2.5 block font-display text-[1.05rem] text-ink">
          {t.modelLabel}
        </span>
        {config.aiEnabled === false ? (
          <p className="text-[.86rem] text-ink-soft">{t.aiUnavailable}</p>
        ) : (
          <>
            <div role="group" aria-labelledby="settings-model" className="inline-flex flex-wrap gap-1 rounded-full border border-cream-deep bg-cream p-1">
              {models.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={model === m.id}
                  onClick={() => setAiModel(m.id)}
                  className={`min-h-[40px] rounded-full px-4 py-[7px] text-[.92rem] transition-all duration-200 ${
                    model === m.id ? "bg-accent-grad font-medium text-white shadow-accent" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <span className="mt-2 block text-[.82rem] italic text-ink-soft">{t.modelHints[model] || ""}</span>
          </>
        )}
      </div>

      <SecuritySettings focus={focus} />
      <PrivacySettings />
    </Modal>
  );
}
