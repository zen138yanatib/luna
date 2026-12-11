"use client";

import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { AUTH_TEXT } from "@/lib/authText";
import { BILLING_TEXT } from "@/lib/billing";
import { useWallet } from "@/context/WalletContext";
import { originOf } from "@/lib/theme";
import { useEffect, useId, useRef, useState } from "react";
import CountUp from "./fx/CountUp";
import { celebrate } from "./fx/Celebrate";
import LangSwitch from "./LangSwitch";

const chip = "bg-raised/80 shadow-e1 backdrop-blur-md";
const lift = "[transition:transform_.15s_ease,background_.2s_ease] hover:-translate-y-px hover:bg-hover";

// ไอคอนเส้นบาง ๆ ชุดเดียวกันทั้งเมนู
const ICONS = {
  wallet: "M3 7.5A2.5 2.5 0 0 1 5.5 5h12A1.5 1.5 0 0 1 19 6.5V8M3 7.5v10A2.5 2.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-9A1.5 1.5 0 0 0 18.5 8H5.5A2.5 2.5 0 0 1 3 5.5M16 14h.01",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  admin: "M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3zM9 12l2 2 4-4",
  logout: "M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11",
};
function Icon({ d, className = "h-[18px] w-[18px]" }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function Avatar({ initial, size = "h-[30px] w-[30px] text-[.9rem]" }) {
  return (
    <span aria-hidden="true" className={`flex flex-none items-center justify-center rounded-full bg-accent-grad font-display font-semibold text-white shadow-accent ${size}`}>
      {initial}
    </span>
  );
}

/* เมนูบัญชี — ปุ่มรูปโปรไฟล์ → แผงรายการ (เมนูแบบ WAI-ARIA: ลูกศรขึ้น/ลง, Home/End, Esc ปิดแล้วคืนโฟกัส) */
function AccountMenu({ user, isAdmin, wallet, onOpenWallet, onOpenSettings, onOpenAdmin, onLogout }) {
  const { lang } = useApp();
  const tx = AUTH_TEXT[lang];
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const menuId = useId();
  const initial = (user.name || user.email || "?").trim().charAt(0).toUpperCase();

  const items = () => Array.from(menuRef.current?.querySelectorAll('[role="menuitem"]') || []);
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) btnRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => items()[0]?.focus());
    const onDown = (e) => !wrapRef.current?.contains(e.target) && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const onMenuKey = (e) => {
    const list = items();
    const i = list.indexOf(document.activeElement);
    const go = (n) => {
      e.preventDefault();
      list[(n + list.length) % list.length]?.focus();
    };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(list.length - 1);
    else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") setOpen(false);
  };

  // ปิดเมนูแล้วคืนโฟกัสให้ปุ่มเมนูก่อน แล้วค่อยเปิดหน้าต่าง → พอปิดหน้าต่าง โฟกัสกลับมาที่ปุ่มนี้ (ไม่หลุดหายไปกับเมนูที่ถูกถอดออก)
  const pick = (fn) => () => {
    close(true);
    fn();
  };

  const row =
    "flex min-h-[44px] w-full items-center gap-3 rounded-[12px] px-3 text-left text-[.94rem] text-ink outline-none transition-colors duration-150 hover:bg-hover focus-visible:bg-hover";

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={`inline-flex min-h-[40px] items-center gap-2 rounded-full py-[5px] pl-[5px] pr-[5px] sm:pr-3 ${chip} ${lift} ${open ? "bg-hover" : ""}`}
      >
        <Avatar initial={initial} />
        {/* ชื่อที่โปรแกรมอ่านหน้าจออ่าน = "เมนูบัญชี: ชื่อ" และต้องมีข้อความที่ตาเห็นอยู่ในนั้น (WCAG 2.5.3) */}
        <span className="sr-only">{tx.accountMenu}: </span>
        <span className="max-w-[120px] truncate text-[.9rem] text-ink max-sm:sr-only">{user.name || user.email}</span>
        <svg
          className={`hidden h-3.5 w-3.5 text-ink-soft transition-transform duration-300 sm:block ${open ? "rotate-180" : ""}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={tx.accountMenu}
          onKeyDown={onMenuKey}
          className="absolute right-0 top-[calc(100%+10px)] z-[70] w-[min(292px,calc(100vw-24px))] origin-top-right animate-menu-in rounded-[20px] border border-cream-deep bg-popover p-2 text-left shadow-popover backdrop-blur-xl motion-reduce:animate-none"
        >
          {/* หัวเมนู: ชื่อ / อีเมล / ยอดโทเคน (อ่านอย่างเดียว ไม่ใช่รายการเมนู) */}
          <div className="flex items-center gap-3 px-3 pb-3 pt-2">
            <Avatar initial={initial} size="h-11 w-11 text-[1.15rem]" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate font-display text-[1rem] font-semibold text-ink">
                <span className="truncate">{user.name || user.email.split("@")[0]}</span>
                {isAdmin && (
                  <span className="flex-none rounded-full bg-violet/15 px-2 py-px text-[.68rem] font-medium text-violet dark:text-[#c4b5fd]">{tx.roleAdmin}</span>
                )}
              </p>
              <p className="truncate text-[.82rem] text-ink-soft">{user.email}</p>
            </div>
          </div>
          {wallet && (
            <div className="mx-1 mb-2 flex items-center justify-between rounded-[14px] bg-cream px-3 py-2.5">
              <span className="text-[.82rem] text-ink-soft">{BILLING_TEXT[lang].balanceLabel}</span>
              <span className="inline-flex items-center gap-1.5 font-display text-[1.02rem] font-semibold text-ink">
                <span aria-hidden="true" className="text-gold">✦</span>
                {wallet.balance.toLocaleString("en-US")}
              </span>
            </div>
          )}
          <div role="none" className="flex flex-col gap-0.5">
            <button type="button" role="menuitem" tabIndex={-1} onClick={pick(onOpenWallet)} className={row}>
              <Icon d={ICONS.wallet} />
              {tx.menuWallet}
            </button>
            <button type="button" role="menuitem" tabIndex={-1} onClick={pick(onOpenSettings)} className={row}>
              <Icon d={ICONS.settings} />
              {tx.menuSettings}
            </button>
            {isAdmin && (
              <button type="button" role="menuitem" tabIndex={-1} onClick={pick(onOpenAdmin)} className={row}>
                <Icon d={ICONS.admin} />
                {tx.menuAdmin}
              </button>
            )}
            <span role="separator" className="mx-2 my-1 h-px bg-cream-deep" />
            <button type="button" role="menuitem" tabIndex={-1} onClick={pick(onLogout)} className={`${row} !text-rev`}>
              <Icon d={ICONS.logout} />
              {tx.logout}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TopControls({ onOpenSettings, onOpenAdmin, onOpenWallet }) {
  const { lang, t, theme, setTheme } = useApp();
  const dark = theme === "dark";
  const { user, isAdmin, logout } = useAuth();
  const { wallet } = useWallet();

  // ยอดเหรียญเพิ่มขึ้น (เช่น เติมเงินสำเร็จ) → ยิงพลุจากปุ่มยอดเหรียญ + ป้าย "+N" ลอยขึ้น
  const chipRef = useRef(null);
  const prevBalance = useRef(null);
  const [gain, setGain] = useState(null); // { n, id }
  const balance = wallet?.balance;
  useEffect(() => {
    if (balance == null) {
      prevBalance.current = null;
      return;
    }
    const prev = prevBalance.current;
    prevBalance.current = balance;
    if (prev == null || balance <= prev) return;
    setGain({ n: balance - prev, id: Date.now() });
    const r = chipRef.current?.getBoundingClientRect();
    if (r) celebrate(r.left + r.width / 2, r.top + r.height / 2);
    const tm = setTimeout(() => setGain(null), 1900);
    return () => clearTimeout(tm);
  }, [balance]);

  return (
    // มือถือ: เลื่อนหายไปกับหน้า (absolute) ไม่ให้บังเนื้อหาตอนเลื่อน · จอกลาง/ใหญ่: ลอยติดมุมขวาบน (fixed)
    <div className="absolute right-[max(12px,env(safe-area-inset-right))] top-[max(12px,env(safe-area-inset-top))] z-[7] flex max-w-[calc(100vw-140px)] items-center justify-end gap-1.5 md:fixed md:right-[18px] md:top-[14px] md:max-w-none md:gap-2">
      {/* ยอดโทเคน — กดเพื่อเปิดหน้าเติมเงิน (ซ่อนไว้จนกว่ากระเป๋าจะโหลดเสร็จ) */}
      {user && wallet && (
        <button
          ref={chipRef}
          type="button"
          onClick={onOpenWallet}
          aria-label={`${BILLING_TEXT[lang].heading} · ${BILLING_TEXT[lang].balanceLabel} ${wallet.balance}`}
          className={`relative inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 ${chip} ${lift}`}
        >
          <span
            className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[linear-gradient(135deg,#ffd166,#f5b13d_50%,#ff7a59)] text-[.62rem] leading-none text-[#4a2a00] shadow-gold-sm"
            aria-hidden="true"
          >
            ✦
          </span>
          <CountUp value={wallet.balance} className="font-display text-[.9rem] font-semibold tabular-nums leading-none text-ink" />
          <span aria-hidden="true" className="-mr-1 ml-0.5 hidden h-5 w-5 items-center justify-center rounded-full bg-accent-grad text-[.8rem] leading-none text-white sm:flex">
            +
          </span>
          {gain && (
            <span
              key={gain.id}
              aria-hidden="true"
              className="gain-float mt-1 rounded-full bg-accent-grad px-2.5 py-0.5 font-display text-[.8rem] font-semibold text-white shadow-accent"
            >
              +{gain.n.toLocaleString("en-US")} ✦
            </span>
          )}
        </button>
      )}

      {/* สลับธีม — วงแสงขยายออกจากปุ่มนี้ */}
      <button
        type="button"
        onClick={(e) => setTheme(dark ? "light" : "dark", originOf(e))}
        aria-label={t.themeToggle}
        title={t.themeToggle}
        className={`group relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-full text-ink ${chip} ${lift}`}
      >
        {/* พระอาทิตย์ (โชว์ตอนธีมมืด = กดแล้วจะสว่าง) */}
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={`absolute h-[19px] w-[19px] text-gold transition-all duration-500 ease-[cubic-bezier(.34,1.5,.5,1)] ${
            dark ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-50 opacity-0"
          }`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
        >
          <circle cx="12" cy="12" r="4.2" fill="currentColor" fillOpacity=".25" />
          <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
        </svg>
        {/* พระจันทร์ (โชว์ตอนธีมสว่าง = กดแล้วจะมืด) */}
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={`absolute h-[18px] w-[18px] text-violet transition-all duration-500 ease-[cubic-bezier(.34,1.5,.5,1)] ${
            dark ? "rotate-90 scale-50 opacity-0" : "rotate-0 scale-100 opacity-100"
          }`}
          fill="currentColor"
        >
          <path d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1z" />
        </svg>
      </button>

      {/* ภาษา — ไทย / English / 中文 / 日本語 (มือถือเหลือแค่ไอคอนลูกโลก) */}
      <LangSwitch compact />

      {user && (
        <AccountMenu
          user={user}
          isAdmin={isAdmin}
          wallet={wallet}
          onOpenWallet={onOpenWallet}
          onOpenSettings={onOpenSettings}
          onOpenAdmin={onOpenAdmin}
          onLogout={logout}
        />
      )}
    </div>
  );
}
