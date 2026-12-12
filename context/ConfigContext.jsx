"use client";

/* =====================================================================
   ConfigContext — ค่าตั้งค่าสาธารณะจาก GET /api/config (แอดมินเปลี่ยนได้ทันที)
   ---------------------------------------------------------------------
   { billingEnabled, aiEnabled, aiModels, signupsOpen, marketEnabled, maintenance, announcement }
   • โหลดตอนเปิดหน้า แล้วโหลดใหม่ทุก 60 วินาทีเฉพาะตอนแท็บเปิดอยู่ (กลับมาที่แท็บ = โหลดทันที)
   • โหลดไม่สำเร็จ → ใช้ค่าเดิม/ค่าเริ่มต้น (เปิดทุกอย่าง) ไม่ล็อกผู้ใช้ออกจากแอป
   ===================================================================== */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { MAINTENANCE_EVENT, api } from "@/lib/api";
import { AI_MODELS } from "@/lib/uiText";
import { useApp } from "./AppContext";
import { setAnalyticsEnabled } from "@/lib/analytics";

const ConfigContext = createContext(null);

const DEFAULTS = {
  billingEnabled: false,
  aiEnabled: true,
  aiModels: null, // null = ทุกรุ่นใน AI_MODELS
  signupsOpen: true,
  marketEnabled: true,
  maintenance: false,
  announcement: null,
};
const POLL_MS = 60 * 1000;

export function ConfigProvider({ children }) {
  const [config, setConfig] = useState(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const seq = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++seq.current;
    const r = await api("/api/config");
    if (mine !== seq.current) return; // มีคำขอใหม่กว่าแล้ว
    if (r.ok && r.data && typeof r.data === "object") {
      setConfig({ ...DEFAULTS, ...r.data });
      setAnalyticsEnabled(r.data.analyticsEnabled); // แอดมินปิดสถิติ → หยุดส่งทันที
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    reload();
    let id = null;
    const start = () => {
      if (id === null) id = setInterval(reload, POLL_MS);
    };
    const stop = () => {
      clearInterval(id);
      id = null;
    };
    const onVis = () => {
      if (document.hidden) stop();
      else {
        reload();
        start();
      }
    };
    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVis);
    // API ตอบ 503 maintenance ที่ไหนก็ตาม → โหลดค่าใหม่ทันที (ไม่ต้องรอรอบ 60 วิ)
    window.addEventListener(MAINTENANCE_EVENT, reload);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener(MAINTENANCE_EVENT, reload);
    };
  }, [reload]);

  const value = useMemo(() => ({ config, loaded, reload }), [config, loaded, reload]);
  return <ConfigContext.Provider value={value}>{children}</ConfigContext.Provider>;
}

export function useConfig() {
  const ctx = useContext(ConfigContext);
  if (!ctx) throw new Error("useConfig must be used inside <ConfigProvider>");
  return ctx;
}

/* รุ่น AI ที่แอดมินเปิดให้ใช้ + รุ่นที่ใช้จริง
   ถ้ารุ่นที่ผู้ใช้เลือกไว้ถูกปิด → ใช้รุ่นแรกที่เปิดอยู่แทน (ไม่ลบค่าที่ผู้ใช้เลือกไว้ เผื่อเปิดกลับมา) */
export function useAiModel() {
  const { aiModel } = useApp();
  const { config } = useConfig();
  return useMemo(() => {
    const ids = Array.isArray(config.aiModels) && config.aiModels.length ? config.aiModels : null;
    const models = ids ? ids.map((id) => AI_MODELS.find((m) => m.id === id) || { id, label: id }) : AI_MODELS;
    const model = models.some((m) => m.id === aiModel) ? aiModel : models[0]?.id || aiModel;
    const label = models.find((m) => m.id === model)?.label || "Claude";
    return { models, model, label };
  }, [aiModel, config.aiModels]);
}
