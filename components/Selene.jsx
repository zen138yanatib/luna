"use client";

/* ประกอบหน้าเว็บทั้งหมดเข้าด้วยกัน */

import AutoReveal from "./fx/AutoReveal";
import Celebrate from "./fx/Celebrate";
import MoonPhase, { useMoon } from "./fx/MoonPhase";
import CursorTrail from "./fx/CursorTrail";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { api } from "@/lib/api";
import AuthGate from "./AuthGate";
import Background from "./Background";
import BirthdaySection from "./BirthdaySection";
import ChatSection from "./ChatSection";
import DeckBar from "./DeckBar";
import Hero from "./Hero";
import PhoneSection from "./PhoneSection";
import PrayerSection from "./PrayerSection";
import MarketSection from "./market/MarketSection";
import ReadingSection from "./ReadingSection";
import SettingsModal from "./SettingsModal";
import TopControls from "./TopControls";
import WalletModal from "./WalletModal";
import AnnouncementBanner from "./AnnouncementBanner";
import ErrorBoundary from "./ui/ErrorBoundary";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { useConfig } from "@/context/ConfigContext";
import { useWallet } from "@/context/WalletContext";
import { track } from "@/lib/analytics";

// คอนโซลแอดมินโหลดเมื่อเปิดเท่านั้น — สมาชิกทั่วไปไม่ต้องดาวน์โหลดโค้ดส่วนนี้
const AdminConsole = dynamic(() => import("./admin/AdminConsole"), { ssr: false });

// ระหว่างเช็ค session ตอนเปิดหน้า: ดวงจันทร์เรือง ๆ กลางจอ (ไม่โชว์การ์ดล็อกอินแวบขึ้นมาก่อน)
function Splash({ label }) {
  return (
    <div role="status" aria-label={label} className="fixed inset-0 z-50 flex animate-fade-in-md items-center justify-center bg-auth-bg">
      <span aria-hidden="true" className="relative flex h-20 w-20 items-center justify-center">
        <span className="absolute inset-0 animate-pulse-soft rounded-full bg-[radial-gradient(circle,rgba(236,79,128,.35),transparent_70%)]" />
        <span className="relative flex h-14 w-14 animate-pulse-soft items-center justify-center rounded-full bg-[radial-gradient(circle_at_30%_25%,#3b2470,#120b2e)] text-[1.6rem] text-[#ffe28a] shadow-[0_8px_24px_rgba(139,92,246,.45)]">
          ☾
        </span>
      </span>
    </div>
  );
}

// ปิดปรับปรุงระบบ (ผู้ใช้ทั่วไป) — แทนเนื้อหาทั้งหมดด้วยข้อความสงบ ๆ
function Maintenance({ t }) {
  return (
    <main className="relative z-[1] mx-auto flex min-h-[70vh] max-w-reading flex-col items-center justify-center px-5 pt-8 text-center">
      <span aria-hidden="true" className="mb-4 block animate-pulse-soft text-[3.2rem] text-gold">
        ☾
      </span>
      <h1 className="font-display text-[1.7rem] font-semibold text-ink">{t.maintenanceTitle}</h1>
      <p className="mt-2 max-w-[440px] text-[1rem] leading-relaxed text-ink-soft">{t.maintenanceBody}</p>
    </main>
  );
}

export default function Selene() {
  const { t, deck, lang } = useApp();
  const moon = useMoon(lang);
  const { user, ready, isAdmin } = useAuth();
  const { config } = useConfig();
  const { walletOpen, openWallet, closeWallet } = useWallet();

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

  // ล็อกเอาต์แล้วปิดหน้าต่างที่ค้างอยู่
  useEffect(() => {
    if (!user) {
      setSettingsOpen(false);
      setAdminOpen(false);
    }
  }, [user]);

  const fx = (
    <>
      <Background />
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

      <TopControls
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAdmin={() => setAdminOpen(true)}
        onOpenWallet={openWallet}
      />

      <AutoReveal />

      {/* โลโก้มุมซ้ายบน (จอใหญ่) — ดวงจันทร์ตามข้างขึ้นข้างแรมจริงของวันนี้ (ชี้เมาส์ดูชื่อข้างขึ้นข้างแรม) */}
      <div
        role="img"
        aria-label={moon ? t.logoLabel.replace("{moon}", moon.label) : "Selene"}
        className="group absolute left-6 top-[18px] z-[5] hidden items-center gap-2.5 lg:flex"
      >
        <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-[radial-gradient(circle_at_30%_25%,#3b2470,#120b2e)] shadow-[0_8px_24px_rgba(139,92,246,.45),inset_0_0_0_1px_rgba(255,255,255,.14)]">
          <MoonPhase moon={moon} size={34} />
        </span>
        <span className="font-display text-[1.2rem] font-semibold tracking-[-0.02em] text-ink">Selene</span>
        {moon && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-[calc(100%+8px)] -translate-y-1 whitespace-nowrap rounded-full bg-card-bg px-3 py-1.5 text-[.8rem] text-ink-soft opacity-0 shadow-chip transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100"
          >
            {moon.label}
          </span>
        )}
      </div>

      {maintenance ? (
        <>
          {/* เว้นที่ให้ปุ่มมุมขวาบน แล้วโชว์ประกาศ (ถ้ามี) เหนือข้อความปิดปรับปรุง */}
          <div aria-hidden="true" className="h-[66px]" />
          <AnnouncementBanner />
          <Maintenance t={t} />
        </>
      ) : (
        <>
          <DeckBar />
          <AnnouncementBanner />
          <Hero />

          <main>
            <ErrorBoundary key={deck} lang={lang}>
              {deck === "chat" ? (
                <ChatSection />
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
          </main>
        </>
      )}

      <footer data-reveal="" className="relative z-[1] px-5 pb-10 pt-10 text-[.82rem] tracking-wide text-ink-soft">
        <span aria-hidden="true" className="mx-auto mb-4 block h-px w-40 bg-gold-line opacity-70" />
        <p>{t.footer}</p>
      </footer>

      {settingsOpen && <SettingsModal focus={settingsOpen === "mfa" ? "mfa" : null} onClose={() => setSettingsOpen(false)} />}
      {walletOpen && <WalletModal onClose={closeWallet} />}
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
