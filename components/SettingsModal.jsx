"use client";

/* ตั้งค่า v2 — รายการแบบกลุ่ม: การแสดงผล (ธีม) · โมเดล AI · การแจ้งเตือน · ความปลอดภัย · ความเป็นส่วนตัว · พื้นที่อันตราย
   (ช่องกรอก Claude API key ถูกตัดออก เพราะ key อยู่ฝั่ง backend แล้ว) */

import { useRef } from "react";
import { Cpu, Monitor, Moon, Palette, Sun } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useAiModel, useConfig } from "@/context/ConfigContext";
import { CHROME_TEXT } from "@/lib/chromeText";
import { originOf, THEME_PREFS } from "@/lib/theme";
import PrivacySettings from "./PrivacySettings";
import PushSettings from "./PushSettings";
import SecuritySettings from "./SecuritySettings";
import { Segmented } from "./ui/kit";
import Modal from "./ui/Modal";
import { Group, Row } from "./ui/SettingsList";

const THEME_ICONS = { light: Sun, auto: Monitor, dark: Moon };

export default function SettingsModal({ onClose, focus = null }) {
  const { t, lang, themePref, setTheme, setAiModel } = useApp();
  const { config } = useConfig();
  const { models, model } = useAiModel();
  const ct = CHROME_TEXT[lang];
  const origin = useRef(null);

  return (
    <Modal onClose={onClose} title={t.settingsHeading} closeLabel={t.close} size="md">
      <Group title={ct.appearance}>
        <Row icon={Palette} tint="violet" label={t.themeLabel} hint={themePref === "auto" ? t.themeAutoHint : null} stacked>
          {/* จำตำแหน่งปุ่มที่กด → วงแสงเปลี่ยนธีมขยายออกจากปุ่มนั้น */}
          <div onClickCapture={(e) => (origin.current = originOf({ currentTarget: e.target.closest("button") }))}>
            <Segmented
              label={t.themeLabel}
              value={themePref}
              onChange={(p) => setTheme(p, origin.current)}
              className="flex w-full [&>button]:flex-1 [&>button]:justify-center"
              options={THEME_PREFS.map((p) => ({ id: p, label: t.themeOptions[p], icon: THEME_ICONS[p] }))}
            />
          </div>
        </Row>
        {/* โมเดล AI — แสดงเฉพาะรุ่นที่แอดมินเปิดให้ใช้ */}
        <Row icon={Cpu} tint="sky" label={t.modelLabel} hint={config.aiEnabled === false ? t.aiUnavailable : t.modelHints[model] || null} stacked={config.aiEnabled !== false}>
          {config.aiEnabled !== false && (
            <Segmented
              label={t.modelLabel}
              value={model}
              onChange={setAiModel}
              className="flex w-full flex-wrap [&>button]:flex-1 [&>button]:justify-center"
              options={models.map((m) => ({ id: m.id, label: m.label }))}
            />
          )}
        </Row>
      </Group>

      <PushSettings />
      <SecuritySettings focus={focus} />
      <PrivacySettings />
    </Modal>
  );
}
