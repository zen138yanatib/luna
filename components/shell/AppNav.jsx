"use client";

/* =====================================================================
   AppNav — เมนูหลักของแอป v2
   ---------------------------------------------------------------------
   • จอใหญ่ (≥1024px): แถบข้างซ้ายแบบเต็ม (โลโก้ + ไอคอน + ชื่อหมวด)
   • iPad / จอกลาง (768–1023px): แถบไอคอนแคบ (ไอคอน + ชื่อเล็กใต้ไอคอน)
   • มือถือ (<768px): แถบล่าง 5 ช่อง — วันนี้ · ไพ่ · แชท · ตลาด · เพิ่มเติม (แผ่นล่างรวมหมวดที่เหลือ)
   ทุกปุ่มมี data-nav="<id>" (ใช้ในเทสต์) และ aria-current="page" เมื่ออยู่หน้านั้น
   ===================================================================== */

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { SHELL_TEXT } from "@/lib/shellText";
import MoonPhase, { useMoon } from "../fx/MoonPhase";
import { NAV, TAB_IDS, MORE_IDS, MORE_ICON, colorOf, navOf } from "./navItems";

const cx = (...a) => a.filter(Boolean).join(" ");

// กดเมนู "ไพ่" → กลับไปสำรับที่ใช้ล่าสุด (ทาโรต์/ไพ่ป๊อก)
function useGo() {
  const { deck, setDeck } = useApp();
  const lastCards = useRef("tarot");
  useEffect(() => {
    if (deck === "tarot" || deck === "poker") lastCards.current = deck;
  }, [deck]);
  return (id) => {
    const item = NAV.find((n) => n.id === id);
    if (!item) return;
    if (item.decks.includes(deck)) return; // อยู่หน้านี้แล้ว
    setDeck(id === "cards" ? lastCards.current : item.decks[0]);
    // กลับขึ้นบนสุดของหน้าใหม่ (ไม่ค้างตำแหน่งเลื่อนของหน้าเดิม)
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  };
}

function Logo({ compact = false }) {
  const { lang, t } = useApp();
  const moon = useMoon(lang);
  return (
    <div role="img" aria-label={moon ? t.logoLabel.replace("{moon}", moon.label) : "Selene"} title={moon?.label} className="flex items-center gap-2.5">
      <span className="relative flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[radial-gradient(circle_at_30%_25%,#3b2470,#120b2e)] shadow-[0_8px_24px_rgba(139,92,246,.4),inset_0_0_0_1px_rgba(255,255,255,.14)]">
        <MoonPhase moon={moon} size={30} />
      </span>
      {!compact && <span className="font-display text-[1.2rem] font-semibold tracking-[-0.02em] text-ink">Selene</span>}
    </div>
  );
}

/* ---------------- แถบข้าง (จอกลาง/ใหญ่) ---------------- */
function SideNav() {
  const { lang, deck } = useApp();
  const tx = SHELL_TEXT[lang];
  const go = useGo();
  const current = navOf(deck).id;
  return (
    <nav
      aria-label={tx.navAria}
      className="side-nav fixed inset-y-0 left-0 z-[6] hidden w-rail flex-col items-center gap-1 border-r border-line bg-nav pb-6 pt-5 backdrop-blur-xl md:flex lg:w-sidebar lg:items-stretch lg:px-4"
    >
      <div className="mb-6 flex justify-center lg:justify-start lg:px-2">
        <span className="lg:hidden">
          <Logo compact />
        </span>
        <span className="hidden lg:block">
          <Logo />
        </span>
      </div>
      <ul className="flex w-full flex-col gap-1 px-2 lg:px-0">
        {NAV.map((n) => {
          const on = n.id === current;
          const c = colorOf(n.id === "cards" ? "cards" : n.id);
          return (
            <li key={n.id}>
              <button
                type="button"
                data-nav={n.id}
                aria-current={on ? "page" : undefined}
                onClick={() => go(n.id)}
                className={cx(
                  "group relative flex w-full flex-col items-center gap-1 rounded-[16px] px-1 py-2.5 text-[.7rem] font-medium outline-none transition-colors duration-200 lg:flex-row lg:gap-3 lg:px-3 lg:py-2.5 lg:text-sm2",
                  on ? "bg-raised text-ink shadow-e1" : "text-ink-soft hover:bg-hover hover:text-ink"
                )}
              >
                {/* แถบสีหมวดด้านซ้ายของรายการที่เลือก */}
                {on && <span aria-hidden="true" className="absolute left-0 top-1/2 hidden h-5 w-[3px] -translate-y-1/2 rounded-full lg:block" style={{ background: c.grad }} />}
                <span
                  aria-hidden="true"
                  className="nav-pill flex h-9 w-9 flex-none items-center justify-center rounded-[12px] transition-all duration-200 lg:h-8 lg:w-8"
                  style={on ? { background: c.grad, color: c.ink, boxShadow: `0 6px 16px -6px ${c.glow}` } : { color: c.tint }}
                >
                  <n.icon className="h-[19px] w-[19px]" strokeWidth={1.9} />
                </span>
                <span className="max-w-full truncate">{tx.nav[n.id]}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/* ---------------- แถบล่าง + แผ่น "เพิ่มเติม" (มือถือ) ---------------- */
function MoreSheet({ onClose, onPick }) {
  const { lang } = useApp();
  const tx = SHELL_TEXT[lang];
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    ref.current?.querySelector("button[data-nav]")?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[40] md:hidden" role="presentation">
      <button type="button" aria-label={tx.moreClose} tabIndex={-1} onClick={onClose} className="absolute inset-0 animate-fade-in bg-[rgba(10,6,30,.38)] backdrop-blur-[2px]" />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={tx.moreTitle}
        className="sheet-enter absolute inset-x-0 bottom-0 rounded-t-[28px] bg-raised px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3 shadow-e3"
      >
        <span aria-hidden="true" className="mx-auto mb-4 block h-1.5 w-10 rounded-full bg-line-strong" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-h2 text-ink">{tx.moreTitle}</h2>
          <button type="button" onClick={onClose} aria-label={tx.moreClose} className="flex h-10 w-10 items-center justify-center rounded-full text-ink-soft hover:bg-hover">
            <X className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
          </button>
        </div>
        <ul className="grid grid-cols-3 gap-3">
          {MORE_IDS.map((id) => {
            const n = NAV.find((x) => x.id === id);
            const c = colorOf(id);
            return (
              <li key={id}>
                <button
                  type="button"
                  data-nav={id}
                  onClick={() => onPick(id)}
                  className="flex w-full flex-col items-center gap-2 rounded-[20px] bg-card-bg px-2 py-4 text-sm2 font-medium text-ink shadow-e1 transition-transform active:scale-[.97]"
                >
                  <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-[16px]" style={{ background: c.grad, color: c.ink, boxShadow: `0 8px 20px -8px ${c.glow}` }}>
                    <n.icon className="h-6 w-6" strokeWidth={1.9} />
                  </span>
                  {tx.nav[id]}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function TabBar() {
  const { lang, deck } = useApp();
  const tx = SHELL_TEXT[lang];
  const go = useGo();
  const [more, setMore] = useState(false);
  const current = navOf(deck).id;
  const inMore = MORE_IDS.includes(current);
  const tabs = [...TAB_IDS.map((id) => NAV.find((n) => n.id === id)), { id: "more", icon: MORE_ICON }];
  return (
    <>
      <nav
        aria-label={tx.navAria}
        className="fixed inset-x-0 bottom-0 z-[30] border-t border-line bg-nav pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <ul className="mx-auto grid max-w-[520px] grid-cols-5">
          {tabs.map((n) => {
            const on = n.id === "more" ? inMore || more : n.id === current;
            const c = colorOf(n.id === "more" && inMore ? current : n.id);
            return (
              <li key={n.id}>
                <button
                  type="button"
                  data-nav={n.id === "more" ? "more" : n.id}
                  aria-current={on && n.id !== "more" ? "page" : undefined}
                  aria-expanded={n.id === "more" ? more : undefined}
                  aria-haspopup={n.id === "more" ? "dialog" : undefined}
                  onClick={() => (n.id === "more" ? setMore(true) : go(n.id))}
                  className={cx("flex h-[62px] w-full flex-col items-center justify-center gap-1 text-[.68rem] font-medium outline-none transition-colors", on ? "text-ink" : "text-ink-soft")}
                >
                  <span
                    aria-hidden="true"
                    className={cx("nav-pill flex h-8 w-12 items-center justify-center rounded-full transition-all duration-300", on ? "scale-100" : "scale-95")}
                    style={on ? { background: c.grad, color: c.ink, boxShadow: `0 6px 16px -6px ${c.glow}` } : undefined}
                  >
                    <n.icon className="h-[20px] w-[20px]" strokeWidth={on ? 2.1 : 1.8} />
                  </span>
                  <span className="max-w-full truncate px-0.5">{n.id === "more" && inMore ? tx.nav[current] : tx.nav[n.id]}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      {more && (
        <MoreSheet
          onClose={() => setMore(false)}
          onPick={(id) => {
            setMore(false);
            go(id);
          }}
        />
      )}
    </>
  );
}

export default function AppNav() {
  return (
    <>
      <SideNav />
      <TabBar />
    </>
  );
}

// โลโก้มุมซ้ายบนของมือถือ (จอกลาง/ใหญ่ โลโก้อยู่ในแถบข้าง)
export function MobileLogo() {
  return (
    <div className="absolute left-[max(14px,env(safe-area-inset-left))] top-[max(12px,env(safe-area-inset-top))] z-[5] md:hidden">
      <Logo />
    </div>
  );
}
