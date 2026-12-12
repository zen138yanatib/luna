"use client";

/* การแจ้งเตือน (Web Push) ในหน้าตั้งค่า
   • ซ่อนทั้งกลุ่มถ้า backend ยังไม่ตั้ง VAPID (/api/config → push = null)
   • ขอสิทธิ์จากเบราว์เซอร์เฉพาะตอนกดเปิดสวิตช์ · iOS ที่ยังไม่ได้เพิ่มลงหน้าจอโฮม → อธิบายวิธี แทนสวิตช์
   • เปิดแล้ว: เลือกชนิด (ไพ่ประจำวัน + เวลา / วันพระ / คืนก่อนวันพระ / ออเดอร์) · ปุ่มส่งทดสอบ */

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CalendarClock, Clock, Moon, MoonStar, Send, ShoppingBag } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useConfig } from "@/context/ConfigContext";
import { PUSH_TEXT } from "@/lib/pushText";
import { currentSubscription, disablePush, enablePush, isIos, isStandalone, pushStatus, pushSupport, savePushPrefs, sendTestPush } from "@/lib/pushApi";
import { INPUT_CLS } from "./ui/Field";
import { Button } from "./ui/kit";
import { Group, Row } from "./ui/SettingsList";
import { useToast } from "./ui/Toast";
import Switch from "./ui/Switch";

const DEFAULT_PREFS = { daily: true, dailyTime: "08:00", holy: true, holyEve: false, orders: true };

export default function PushSettings() {
  const { lang } = useApp();
  const { config } = useConfig();
  const t = PUSH_TEXT[lang];
  const toast = useToast();
  const publicKey = config.push?.publicKey || "";
  // "checking" | "unsupported" | "ios" | "blocked" | "off" | "on"
  const [state, setState] = useState("checking");
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [endpoint, setEndpoint] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [time, setTime] = useState(DEFAULT_PREFS.dailyTime); // แก้ในช่องได้อิสระ บันทึกตอนออกจากช่อง
  const langRef = useRef(lang);

  const refresh = useCallback(async () => {
    if (pushSupport() !== "ok") return setState(isIos() && !isStandalone() ? "ios" : "unsupported");
    if (Notification.permission === "denied") return setState("blocked");
    const sub = await currentSubscription();
    if (!sub) return setState("off");
    const r = await pushStatus(sub.endpoint);
    if (r.ok && r.data?.subscribed) {
      setEndpoint(sub.endpoint);
      setPrefs({ ...DEFAULT_PREFS, ...r.data.prefs });
      setTime(r.data.prefs?.dailyTime || DEFAULT_PREFS.dailyTime);
      setState("on");
    } else setState("off"); // เครื่องนี้สมัครไว้ด้วยบัญชีอื่น / ถูกลบฝั่ง server → เปิดใหม่ได้
  }, []);

  useEffect(() => {
    if (publicKey) refresh();
  }, [publicKey, refresh]);

  // เปลี่ยนภาษาของแอป → ข้อความแจ้งเตือนใช้ภาษาใหม่ด้วย
  useEffect(() => {
    if (langRef.current === lang) return;
    langRef.current = lang;
    if (state === "on" && endpoint) savePushPrefs(endpoint, {}, lang);
  }, [lang, state, endpoint]);

  if (!publicKey) return null;

  const toggleDevice = async (next) => {
    if (busy) return;
    setBusy("device");
    setNote("");
    try {
      if (next) {
        const r = await enablePush(publicKey, lang, prefs);
        if (r.ok) {
          setEndpoint(r.endpoint);
          setPrefs({ ...DEFAULT_PREFS, ...r.prefs });
          setTime(r.prefs?.dailyTime || DEFAULT_PREFS.dailyTime);
          setState("on");
        } else if (r.error === "denied") setState(Notification.permission === "denied" ? "blocked" : "off");
        else setNote(r.error === "no_worker" ? t.noWorker : t.failed);
      } else {
        await disablePush();
        setEndpoint("");
        setState("off");
      }
    } finally {
      setBusy("");
    }
  };

  const save = async (patch) => {
    const prev = prefs;
    setPrefs({ ...prefs, ...patch });
    const r = await savePushPrefs(endpoint, patch, lang);
    if (!r.ok) {
      setPrefs(prev);
      if (r.status === 404) {
        setState("off");
        toast({ tone: "error", message: t.expired });
      } else toast({ tone: "error", message: t.failed });
    }
  };

  const test = async () => {
    if (busy) return;
    setBusy("test");
    try {
      const r = await sendTestPush(endpoint);
      if (r.ok) toast({ tone: "ok", message: t.testSent });
      else if (r.status === 410 || r.status === 404) {
        setState("off");
        toast({ tone: "error", message: t.expired });
      } else toast({ tone: "error", message: t.failed });
    } finally {
      setBusy("");
    }
  };

  const on = state === "on";
  const hint =
    state === "ios" ? t.iosHint : state === "unsupported" ? t.unsupported : state === "blocked" ? t.blocked : on ? t.deviceOnHint : note || t.deviceHint;

  return (
    <Group title={t.group}>
      <Row icon={Bell} tint="amber" label={t.device} hint={hint} labelId="push-device-label">
        {(state === "on" || state === "off" || state === "checking") && (
          <span data-push-device>
            <Switch checked={on} onChange={toggleDevice} disabled={!!busy || state === "checking"} label={t.device} />
          </span>
        )}
      </Row>
      {on && (
        <>
          <Row icon={CalendarClock} tint="violet" label={t.daily} hint={t.dailyHint}>
            <Switch checked={prefs.daily} onChange={(v) => save({ daily: v })} label={t.daily} />
          </Row>
          <Row icon={Clock} tint="sky" label={t.time}>
            <input
              type="time"
              step={60}
              aria-label={t.time}
              value={time}
              onChange={(e) => setTime(e.target.value)}
              onBlur={() => {
                if (/^\d{2}:\d{2}$/.test(time) && time !== prefs.dailyTime) save({ dailyTime: time });
                else setTime(prefs.dailyTime);
              }}
              className={`${INPUT_CLS} !min-h-[40px] !w-[8.5rem] !px-3 !py-1.5 tabular-nums`}
              data-push-time
            />
          </Row>
          <Row icon={Moon} tint="amber" label={t.holy} hint={t.holyHint}>
            <Switch checked={prefs.holy} onChange={(v) => save({ holy: v })} label={t.holy} />
          </Row>
          <Row icon={MoonStar} tint="slate" label={t.holyEve} hint={t.holyEveHint}>
            <Switch checked={prefs.holyEve} onChange={(v) => save({ holyEve: v })} label={t.holyEve} />
          </Row>
          {config.marketEnabled !== false && (
            <Row icon={ShoppingBag} tint="green" label={t.orders} hint={t.ordersHint}>
              <Switch checked={prefs.orders} onChange={(v) => save({ orders: v })} label={t.orders} />
            </Row>
          )}
          <div className="px-4 py-3">
            <Button variant="secondary" size="sm" icon={Send} loading={busy === "test"} onClick={test} data-push-test>
              {t.test}
            </Button>
          </div>
        </>
      )}
    </Group>
  );
}
