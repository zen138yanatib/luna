"use client";

/* =====================================================================
   PwaManager — ระบบแอปที่ติดตั้งได้ (ทำงานเบื้องหลัง + การ์ดชวนติดตั้ง)
   ---------------------------------------------------------------------
   • ลงทะเบียน service worker (public/sw.js) เฉพาะ production build — ตอน dev ไม่ยุ่งกับ hot reload
   • มีเวอร์ชันใหม่ (sw ตัวใหม่ติดตั้งเสร็จ รออยู่) → toast "มีเวอร์ชันใหม่ — โหลดใหม่"
     กดแล้วสั่ง SKIP_WAITING → controllerchange → reload หน้าเดียว (ไม่รีโหลดเองโดยผู้ใช้ไม่ได้กด)
   • ชวนติดตั้ง: Chromium ใช้ beforeinstallprompt · iOS Safari โชว์วิธี แชร์ → เพิ่มไปยังหน้าจอโฮม
     โชว์หลังล็อกอินแล้วเท่านั้น · ปิดแล้วจำไว้ใน localStorage · ไม่โชว์ในแอปที่ติดตั้งแล้ว
   ===================================================================== */

import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/components/ui/Toast";
import { PWA_TEXT } from "@/lib/pwaText";
import { Button, IconButton } from "@/components/ui/kit";
import { Share, X } from "lucide-react";

const DISMISS_KEY = "selene_install_dismissed";
const SHOW_DELAY = 4000;
const UPDATE_EVERY = 60 * 60 * 1000;

const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || window.matchMedia?.("(display-mode: minimal-ui)").matches || navigator.standalone === true;

// iPhone / iPad (iPadOS รายงานตัวเป็น Mac แต่มีจอสัมผัส) บน Safari — เบราว์เซอร์อื่นบน iOS ไม่มีเมนูนี้ทุกตัว
function isIosSafari() {
  const ua = navigator.userAgent || "";
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua);
}

const dismissed = () => {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return true;
  }
};
const remember = () => {
  try {
    localStorage.setItem(DISMISS_KEY, "1");
  } catch {
    /* ignore */
  }
};

// ไอคอนปุ่มแชร์ของ iOS (กล่องมีลูกศรชี้ขึ้น)
function ShareIcon() {
  return <Share aria-hidden="true" className="inline h-[1.05em] w-[1.05em] -translate-y-px align-middle" strokeWidth={1.9} />;
}

// รหัส build = hash ในชื่อไฟล์ webpack runtime (เปลี่ยนทุกครั้งที่โค้ดชิ้นไหนเปลี่ยน)
const BUILD_RE = /\/_next\/static\/chunks\/webpack-([0-9a-f]+)\.js/;
const pageBuild = () => BUILD_RE.exec(document.querySelector('script[src*="/_next/static/chunks/webpack-"]')?.src || "")?.[1] || "0";
const swUrl = (v) => `/sw.js?v=${v}`;
const buildOf = (scriptURL) => {
  try {
    return new URL(scriptURL).searchParams.get("v");
  } catch {
    return null;
  }
};

function useServiceWorker() {
  const { lang } = useApp();
  const toast = useToast();
  const textRef = useRef(PWA_TEXT[lang]);
  textRef.current = PWA_TEXT[lang];

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const sw = navigator.serviceWorker;
    let reloading = false;
    let shownFor = null;
    let timer = null;

    const current = pageBuild();
    const promptUpdate = (worker) => {
      if (!worker || shownFor === worker) return;
      // sw ตัวใหม่ตรงกับหน้าที่เปิดอยู่แล้ว (เพิ่งโหลดหน้าเวอร์ชันใหม่มา) → สลับเงียบ ๆ ไม่ต้องถาม ไม่ต้องรีโหลด
      if (buildOf(worker.scriptURL) === current) return void worker.postMessage({ type: "SKIP_WAITING" });
      shownFor = worker;
      const T = textRef.current;
      toast({
        message: T.updateReady,
        tone: "info",
        duration: 24 * 60 * 60 * 1000,
        action: {
          label: T.reload,
          onClick: () => {
            reloading = true;
            worker.postMessage({ type: "SKIP_WAITING" });
          },
        },
      });
    };

    // controllerchange เกิดตอนติดตั้งครั้งแรกด้วย (clients.claim) — รีโหลดเฉพาะตอนผู้ใช้กด "โหลดใหม่"
    const onControllerChange = () => {
      if (!reloading) return;
      reloading = false;
      location.reload();
    };
    sw.addEventListener("controllerchange", onControllerChange);

    // แอปที่เปิดค้างไว้ (โดยเฉพาะตัวที่ติดตั้งแล้ว): ถามหน้าแรกจาก server ว่า build ล่าสุดคืออะไร
    // ต่างจากที่เปิดอยู่ → ลงทะเบียน sw ของ build ใหม่ → ติดตั้งรอไว้ → toast ให้กดโหลดใหม่
    let lastCheck = Date.now();
    const checkForUpdate = async () => {
      if (Date.now() - lastCheck < 5 * 60 * 1000) return; // สลับแท็บไปมาบ่อย ๆ ไม่ต้องถามทุกครั้ง
      lastCheck = Date.now();
      try {
        const html = await (await fetch("/", { cache: "no-store" })).text();
        const latest = BUILD_RE.exec(html)?.[1];
        if (latest && latest !== current) await sw.register(swUrl(latest), { scope: "/" });
      } catch {
        /* ออฟไลน์ — ไว้เช็ครอบหน้า */
      }
    };
    const onVisible = () => document.visibilityState === "visible" && checkForUpdate();

    sw.register(swUrl(current), { scope: "/" })
      .then((reg) => {
        if (reg.waiting && sw.controller) promptUpdate(reg.waiting);
        reg.addEventListener("updatefound", () => {
          const w = reg.installing;
          w?.addEventListener("statechange", () => {
            if (w.state === "installed" && sw.controller) promptUpdate(w);
          });
        });
        // แอปที่เปิดค้างไว้นาน ๆ (โดยเฉพาะตัวที่ติดตั้งแล้ว) — เช็คเวอร์ชันใหม่เป็นระยะ + ตอนกลับมาที่แอป
        timer = setInterval(checkForUpdate, UPDATE_EVERY);
        document.addEventListener("visibilitychange", onVisible);
        return sw.ready;
      })
      .then((reg) => {
        // ไฟล์ที่หน้านี้โหลดไปแล้วก่อน sw จะคุมหน้า (ครั้งแรก) → ส่งให้ sw เก็บลงแคช ใช้ออฟไลน์ได้ทันที
        const urls = performance
          .getEntriesByType("resource")
          .map((e) => e.name)
          .filter((u) => u.startsWith(location.origin + "/_next/static/"));
        reg?.active?.postMessage({ type: "CACHE_URLS", urls });
      })
      .catch(() => {
        /* เบราว์เซอร์ไม่อนุญาต (โหมดส่วนตัวบางตัว) — แอปยังใช้ได้ตามปกติ */
      });

    return () => {
      sw.removeEventListener("controllerchange", onControllerChange);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [toast]);
}

function InstallCard({ mode, onInstall, onClose }) {
  const { lang } = useApp();
  const T = PWA_TEXT[lang];
  return (
    <div
      role="dialog"
      aria-labelledby="pwa-install-title"
      className="toast-in fixed inset-x-3 bottom-[calc(92px+env(safe-area-inset-bottom))] z-[70] mx-auto flex max-w-[420px] items-start gap-3.5 rounded-[24px] bg-raised p-4 text-left shadow-e3 backdrop-blur-xl md:inset-x-auto md:bottom-5 md:right-5"
    >
      <img src="/icons/icon-192.png" alt="" width={48} height={48} className="h-12 w-12 flex-none rounded-[14px] shadow-e1" />
      <div className="min-w-0 flex-1">
        <h2 id="pwa-install-title" className="font-display text-h3 text-ink">
          {mode === "ios" ? T.iosTitle : T.installTitle}
        </h2>
        {mode === "ios" ? (
          <ol className="mt-1 list-decimal pl-5 text-sm2 text-ink-soft">
            <li>
              {T.iosStep1} <ShareIcon />
            </li>
            <li>{T.iosStep2}</li>
          </ol>
        ) : (
          <p className="mt-0.5 text-sm2 text-ink-soft">{T.installBody}</p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {mode === "prompt" && (
            <Button variant="primary" size="sm" onClick={onInstall}>
              {T.install}
            </Button>
          )}
          <Button variant={mode === "prompt" ? "ghost" : "secondary"} size="sm" onClick={onClose}>
            {mode === "ios" ? T.gotIt : T.notNow}
          </Button>
        </div>
      </div>
      <IconButton icon={X} label={T.close} onClick={onClose} className="-mr-1.5 -mt-1.5" />
    </div>
  );
}

function useInstallPrompt(enabled) {
  const [mode, setMode] = useState(null); // null | "prompt" | "ios"
  const deferred = useRef(null);

  useEffect(() => {
    if (isStandalone() || dismissed()) return;
    const onPrompt = (e) => {
      e.preventDefault(); // เก็บไว้กดเองจากการ์ด แทนแถบของเบราว์เซอร์
      deferred.current = e;
      setMode("prompt");
    };
    const onInstalled = () => {
      remember();
      deferred.current = null;
      setMode(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    if (isIosSafari()) setMode("ios");
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // โชว์หลังเข้าแอปได้ครู่หนึ่ง (ไม่แย่งความสนใจตอนเพิ่งเปิด)
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!enabled || !mode) return void setVisible(false);
    const t = setTimeout(() => {
      setVisible(true);
      if (mode === "ios") remember(); // คำแนะนำของ iOS โชว์ครั้งเดียว
    }, SHOW_DELAY);
    return () => clearTimeout(t);
  }, [enabled, mode]);

  const close = useCallback(() => {
    remember();
    setVisible(false);
    setMode(null);
  }, []);

  const install = useCallback(async () => {
    const e = deferred.current;
    deferred.current = null;
    setVisible(false);
    setMode(null);
    if (!e) return;
    try {
      await e.prompt();
      const choice = await e.userChoice;
      if (choice?.outcome === "dismissed") remember();
    } catch {
      /* ignore */
    }
  }, []);

  return { mode: visible ? mode : null, close, install };
}

export default function PwaManager() {
  const { user } = useAuth();
  useServiceWorker();
  const { mode, close, install } = useInstallPrompt(!!user);
  if (!mode) return null;
  return <InstallCard mode={mode} onInstall={install} onClose={close} />;
}
