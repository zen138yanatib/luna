"use client";

/* ประกอบหน้าเว็บทั้งหมดเข้าด้วยกัน */

import AutoReveal from "./fx/AutoReveal";
import Celebrate from "./fx/Celebrate";
import { DeckTheme } from "./fx/DeckTheme";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { api } from "@/lib/api";
import Background from "./Background";
import TopControls from "./TopControls";
import AnnouncementBanner from "./AnnouncementBanner";
import ErrorBoundary from "./ui/ErrorBoundary";
import AppNav, { MobileLogo } from "./shell/AppNav";
import DeckHeader from "./shell/DeckHeader";
import { SHELL_TEXT } from "@/lib/shellText";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { useConfig } from "@/context/ConfigContext";
import { useWallet } from "@/context/WalletContext";
import { track } from "@/lib/analytics";
import { Wrench } from "lucide-react";
import { captureRef, clearRef, pendingRef } from "./membership/refCode";
import MoonPhase, { useMoon } from "./fx/MoonPhase";

// คอนโซลแอดมินโหลดเมื่อเปิดเท่านั้น — สมาชิกทั่วไปไม่ต้องดาวน์โหลดโค้ดส่วนนี้
const AdminConsole = dynamic(() => import("./admin/AdminConsole"), { ssr: false });

// โหลดทีหลัง (ให้หน้าแรกเปิดเร็วบนมือถือ): หน้าอื่นนอกจาก "วันนี้" · หน้าต่างตั้งค่า/กระเป๋าเงิน · ลูกเล่นฉากหลัง
// หลังแอปเปิดเสร็จและเครื่องว่าง จะโหลดเตรียมไว้ล่วงหน้าทั้งหมด (preloadLazy) → ตอนกดเปลี่ยนหน้าไม่ต้องรอ
const LAZY = {
  today: () => import("./today/TodaySection"),
  reading: () => import("./ReadingSection"),
  chat: () => import("./ChatSection"),
  astro: () => import("./astro/AstroSection"),
  birthday: () => import("./BirthdaySection"),
  phone: () => import("./PhoneSection"),
  prayer: () => import("./PrayerSection"),
  market: () => import("./market/MarketSection"),
  settings: () => import("./SettingsModal"),
  wallet: () => import("./WalletModal"),
  deckFx: () => import("./fx/DeckFx"),
  cursor: () => import("./fx/CursorTrail"),
};
function SectionLoading() {
  return (
    <div role="status" aria-busy="true" className="mx-auto max-w-5xl px-5 pt-4">
      <div className="h-40 animate-pulse rounded-3xl bg-raised/60" />
      <div className="mt-4 h-24 animate-pulse rounded-3xl bg-raised/40" />
    </div>
  );
}
const lazySection = (load) => dynamic(load, { ssr: false, loading: SectionLoading });
const TodaySection = lazySection(LAZY.today);
// หน้าล็อกอิน: โหลดเมื่อรู้แล้วว่ายังไม่ได้ล็อกอิน (ระหว่างนั้นยังเห็นดวงจันทร์หน้าโหลด) — คนที่ล็อกอินค้างไว้จึงไม่ต้องโหลดโค้ดส่วนนี้
const loadAuthGate = () => import("./AuthGate");
const AuthGate = dynamic(loadAuthGate, { ssr: false, loading: () => <Splash label="Selene" /> });
const ReadingSection = lazySection(LAZY.reading);
const ChatSection = lazySection(LAZY.chat);
const AstroSection = lazySection(LAZY.astro);
const BirthdaySection = lazySection(LAZY.birthday);
const PhoneSection = lazySection(LAZY.phone);
const PrayerSection = lazySection(LAZY.prayer);
const MarketSection = lazySection(LAZY.market);
const SettingsModal = dynamic(LAZY.settings, { ssr: false });
const HistoryHost = dynamic(() => import("./history/HistoryHost"), { ssr: false });
const WalletModal = dynamic(LAZY.wallet, { ssr: false });
const DeckParticles = dynamic(() => LAZY.deckFx().then((m) => m.DeckParticles), { ssr: false });
const DeckWash = dynamic(() => LAZY.deckFx().then((m) => m.DeckWash), { ssr: false });
const FxLayer = dynamic(() => LAZY.deckFx().then((m) => m.FxLayer), { ssr: false });
const CursorTrail = dynamic(LAZY.cursor, { ssr: false });

let preloaded = false;
function preloadLazy() {
  if (preloaded) return;
  preloaded = true;
  const run = () => Object.values(LAZY).forEach((load) => load().catch(() => {}));
  if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 1500);
}

// ระหว่างเช็ค session ตอนเปิดหน้า: ดวงจันทร์ (ข้างขึ้นข้างแรมจริงของวันนี้) เรืองแสงกลางจอ
function Splash({ label }) {
  const { lang } = useApp();
  const moon = useMoon(lang);
  return (
    <div role="status" aria-label={label} className="fixed inset-0 z-50 flex animate-fade-in-md flex-col items-center justify-center gap-5 bg-auth-bg">
      <span aria-hidden="true" className="relative flex h-24 w-24 items-center justify-center">
        <span className="absolute -inset-6 animate-pulse-soft rounded-full bg-[radial-gradient(circle,rgba(236,79,128,.3),rgba(139,92,246,.14)_50%,transparent_72%)]" />
        <span className="relative flex h-[72px] w-[72px] items-center justify-center rounded-full bg-[radial-gradient(circle_at_30%_25%,#3b2470,#120b2e)] shadow-[0_10px_30px_rgba(139,92,246,.45),inset_0_0_0_1px_rgba(255,255,255,.14)]">
          <MoonPhase moon={moon} size={54} />
        </span>
      </span>
      <span aria-hidden="true" className="font-display text-h2 tracking-[-0.02em] text-ink">
        Selene
      </span>
    </div>
  );
}

// ปิดปรับปรุงระบบ (ผู้ใช้ทั่วไป) — แทนเนื้อหาทั้งหมดด้วยข้อความสงบ ๆ
function Maintenance({ t }) {
  return (
    <main className="relative z-[1] mx-auto flex min-h-[70vh] w-full max-w-[720px] flex-col items-center justify-center px-5 pt-8 text-center sm:px-8">
      <span aria-hidden="true" className="mb-5 flex h-16 w-16 items-center justify-center rounded-[20px] bg-inverse text-on-inverse shadow-e2">
        <Wrench className="h-7 w-7" strokeWidth={1.8} />
      </span>
      <h1 className="font-display text-title text-ink">{t.maintenanceTitle}</h1>
      <p className="mt-2 max-w-[44ch] text-body text-ink-soft">{t.maintenanceBody}</p>
    </main>
  );
}

export default function Selene() {
  const { t, deck, lang } = useApp();
  const { user, ready, isAdmin, oauthResult } = useAuth();
  const { config } = useConfig();
  const { walletOpen, openWallet, closeWallet } = useWallet();

  // ชวนเพื่อน: จำรหัสจาก ?ref= ไว้ก่อน (ส่งไปตอนสมัคร) · ล็อกอินอยู่แล้วแต่ยังมีรหัสค้าง (เช่น สมัครทางอื่น) → ผูกภายหลังครั้งเดียว
  useEffect(() => {
    captureRef();
  }, []);
  useEffect(() => {
    if (!user || !pendingRef()) return;
    const code = pendingRef();
    clearRef();
    api("/api/referral/claim", { method: "POST", auth: true, body: { code } });
  }, [user]);
  // ลิงก์จากอีเมลเตือนต่ออายุ (?wallet=plus) → เปิดกระเป๋าที่แท็บ Selene Plus
  useEffect(() => {
    if (!user) return;
    const url = new URL(window.location.href);
    const tab = url.searchParams.get("wallet");
    if (tab !== "plus" && tab !== "invite") return;
    url.searchParams.delete("wallet");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    openWallet(tab);
  }, [user, openWallet]);

  // จำภาษาที่ผู้ใช้เลือกไว้ที่บัญชีด้วย → อีเมล (ยืนยัน/ใบเสร็จ/แจ้งสถานะ) ส่งเป็นภาษานั้น
  const syncedLang = useRef(null);
  useEffect(() => {
    if (!user) return void (syncedLang.current = null);
    if (syncedLang.current === null) syncedLang.current = user.lang;
    if (syncedLang.current === lang) return;
    const tm = setTimeout(() => {
      api("/api/me/preferences", { method: "PUT", auth: true, body: { lang } }).then((r) => r.ok && (syncedLang.current = lang));
    }, 1500);
    return () => clearTimeout(tm);
  }, [lang, user]);
  // สถิติแบบรวมยอด: นับการเปิดแต่ละหมวด (ไม่ระบุตัวตน)
  const inApp = !!user && !(config.maintenance && !isAdmin);
  useEffect(() => {
    if (inApp) track(`open_${deck}`);
  }, [deck, inApp]);
  const [settingsOpen, setSettingsOpen] = useState(false); // false | true | "mfa" (เปิดตรงส่วนตั้งค่า 2FA)
  const [adminOpen, setAdminOpen] = useState(false);

  // ล็อกอินแล้ว → โหลดหน้าอื่น ๆ เตรียมไว้ตอนเครื่องว่าง
  useEffect(() => {
    if (user) preloadLazy();
  }, [user]);

  // กลับมาจากการเชื่อมบัญชี / ยืนยันตัวตนกับ LINE·Google·Facebook → เปิดหน้าตั้งค่าให้เห็นผล (LinkedAccounts)
  useEffect(() => {
    if (user && oauthResult) setSettingsOpen(true);
  }, [user, oauthResult]);

  // ล็อกเอาต์แล้วปิดหน้าต่างที่ค้างอยู่
  useEffect(() => {
    if (!user) {
      setSettingsOpen(false);
      setAdminOpen(false);
    }
  }, [user]);

  // ฉากหลังเต็มทุกหน้า: ออโรราสีของหน้า + ประกาย/ดาวตก + อนุภาคประจำหน้า + หางเมาส์ + ลูกเล่นตอนกด
  const fx = (
    <>
      <DeckTheme deck={inApp ? deck : null} />
      <Background />
      {inApp && <DeckParticles deck={deck} />}
      {inApp && <DeckWash deck={deck} />}
      <FxLayer />
      <CursorTrail />
      <Celebrate />
    </>
  );

  if (!ready) return (
    <>
      {fx}
      <Splash label={t.loading} />
    </>
  );

  // ยังไม่ล็อกอิน: โชว์แค่การ์ดล็อกอิน — ตัวแอปด้านหลังไม่ถูกเรนเดอร์ (กด Tab ไปโดนไม่ได้)
  if (!user) return (
    <>
      {fx}
      <AuthGate />
    </>
  );

  const maintenance = config.maintenance && !isAdmin;

  return (
    <>
      {fx}
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-raised focus:px-4 focus:py-2 focus:text-ink focus:shadow-e2">
        {SHELL_TEXT[lang].skipToContent}
      </a>

      {!maintenance && <AppNav />}
      <MobileLogo />
      <TopControls
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAdmin={() => setAdminOpen(true)}
        onOpenWallet={openWallet}
      />

      <AutoReveal />

      {/* เนื้อหา: เว้นที่ให้แถบข้าง (จอกลาง/ใหญ่) และแถบล่าง (มือถือ) */}
      <div className={`relative z-[1] min-h-screen pt-[68px] ${maintenance ? "" : "pb-tabbar md:pl-rail lg:pl-sidebar"}`}>
        <AnnouncementBanner />
        {maintenance ? (
          <Maintenance t={t} />
        ) : (
          <main id="main" tabIndex={-1} className="outline-none">
            <div key={deck} data-deck={deck} className="page-enter">
              <DeckHeader />
              <ErrorBoundary lang={lang}>
                {deck === "today" ? (
                  <TodaySection />
                ) : deck === "chat" ? (
                  <ChatSection />
                ) : deck === "astro" ? (
                  <AstroSection />
                ) : deck === "birthday" ? (
                  <BirthdaySection />
                ) : deck === "phone" ? (
                  <PhoneSection />
                ) : deck === "prayer" ? (
                  <PrayerSection />
                ) : deck === "market" ? (
                  <MarketSection />
                ) : (
                  <ReadingSection />
                )}
              </ErrorBoundary>
            </div>
          </main>
        )}
        <footer className="px-5 pb-8 pt-12 text-center text-caption text-ink-soft">
          <p>{t.footer}</p>
        </footer>
      </div>

      {settingsOpen && <SettingsModal focus={settingsOpen === "mfa" ? "mfa" : null} onClose={() => setSettingsOpen(false)} />}
      {walletOpen && <WalletModal onClose={closeWallet} />}
      {!maintenance && <HistoryHost />}
      {adminOpen && isAdmin && (
        <AdminConsole
          onClose={() => setAdminOpen(false)}
          // แอดมินยังไม่เปิด 2FA (เซิร์ฟเวอร์บังคับ) → ปิดคอนโซลแล้วเปิดหน้าตั้งค่าตรงส่วน 2FA
          onSetupMfa={() => {
            setAdminOpen(false);
            setSettingsOpen("mfa");
          }}
        />
      )}
    </>
  );
}
