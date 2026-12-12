"use client";

/* ปุ่มมุมขวาบน v2: ยอดโทเคน (กดเพื่อเติม) · สลับธีม · ภาษา · เมนูบัญชี
   ชิปทุกตัวเป็นพื้นผิว raised + เงา e1 · ไอคอน lucide */

import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { AUTH_TEXT } from "@/lib/authText";
import { BILLING_TEXT } from "@/lib/billing";
import { useWallet } from "@/context/WalletContext";
import { originOf } from "@/lib/theme";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Coins, History, LogOut, Moon, Plus, Settings, ShieldCheck, Sun, Wallet } from "lucide-react";
import { openHistory } from "@/lib/historyApi";
import { HISTORY_TEXT } from "@/lib/historyText";
import CountUp from "./fx/CountUp";
import { celebrate } from "./fx/Celebrate";
import LangSwitch from "./LangSwitch";
import PlusBadge from "./membership/PlusBadge";

const CHIP = "bg-raised/85 shadow-e1 backdrop-blur-xl transition-[background-color,box-shadow,transform] duration-200 hover:bg-hover hover:shadow-e2 active:scale-[.97]";

function Avatar({ initial, size = "h-8 w-8 text-[.9rem]" }) {
  return (
    <span aria-hidden="true" className={`flex flex-none items-center justify-center rounded-full bg-inverse font-display font-semibold text-on-inverse ${size}`}>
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

  // ปิดเมนูแล้วคืนโฟกัสให้ปุ่มเมนูก่อน แล้วค่อยเปิดหน้าต่าง → พอปิดหน้าต่าง โฟกัสกลับมาที่ปุ่มนี้
  const pick = (fn) => () => {
    close(true);
    fn();
  };

  const row =
    "group flex min-h-[46px] w-full items-center gap-3 rounded-[14px] px-2.5 text-left text-sm2 font-medium text-ink outline-offset-[-2px] transition-colors duration-150 hover:bg-ink/[0.06] focus-visible:bg-ink/[0.06]";
  const tile = "flex h-8 w-8 flex-none items-center justify-center rounded-[10px] bg-ink/[0.06] text-ink-soft transition-colors group-hover:text-ink";
  const name = user.name || user.email.split("@")[0];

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
        className={`inline-flex h-10 items-center gap-2 rounded-full p-1 sm:pr-2.5 ${CHIP} ${open ? "bg-hover shadow-e2" : ""}`}
      >
        <Avatar initial={initial} />
        {/* ชื่อที่โปรแกรมอ่านหน้าจออ่าน = "เมนูบัญชี: ชื่อ" และต้องมีข้อความที่ตาเห็นอยู่ในนั้น (WCAG 2.5.3) */}
        <span className="sr-only">{tx.accountMenu}: </span>
        <span className="max-w-[120px] truncate text-sm2 font-medium text-ink max-sm:sr-only">{user.name || user.email}</span>
        <ChevronDown
          aria-hidden="true"
          className={`hidden h-3.5 w-3.5 text-ink-soft transition-transform duration-200 sm:block ${open ? "rotate-180" : ""}`}
          strokeWidth={2.2}
        />
      </button>

      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={tx.accountMenu}
          onKeyDown={onMenuKey}
          className="absolute right-0 top-[calc(100%+8px)] z-[70] w-[min(300px,calc(100vw-24px))] origin-top-right animate-menu-in rounded-[24px] bg-raised p-2 text-left shadow-e3 backdrop-blur-xl motion-reduce:animate-none"
        >
          {/* หัวเมนู: ชื่อ / อีเมล / ยอดโทเคน (อ่านอย่างเดียว ไม่ใช่รายการเมนู) */}
          <div className="flex items-center gap-3 px-2.5 pb-3 pt-2">
            <Avatar initial={initial} size="h-11 w-11 text-[1.1rem]" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 font-display text-h3 text-ink">
                <span className="truncate">{name}</span>
                {isAdmin && (
                  <span className="flex-none rounded-full bg-violet/15 px-2 py-px text-[.68rem] font-semibold text-[#6d3fd8] dark:text-[#c4b5fd]">{tx.roleAdmin}</span>
                )}
                {wallet?.membership?.active && <PlusBadge />}
              </p>
              <p className="truncate text-caption text-ink-soft">{user.email}</p>
            </div>
          </div>
          {wallet && (
            <div className="mb-1.5 flex items-center justify-between rounded-[16px] bg-ink/[0.05] px-3 py-2.5">
              <span className="text-caption text-ink-soft">{BILLING_TEXT[lang].balanceLabel}</span>
              <span className="inline-flex items-center gap-1.5 font-display text-h3 tabular-nums text-ink">
                <Coins aria-hidden="true" className="h-4 w-4 text-[#c2850f] dark:text-gold" strokeWidth={2} />
                {wallet.balance.toLocaleString("en-US")}
              </span>
            </div>
          )}
          <div role="none" className="flex flex-col gap-0.5">
            <button type="button" role="menuitem" tabIndex={-1} onClick={pick(onOpenWallet)} className={row}>
              <span aria-hidden="true" className={tile}>
                <Wallet className="h-[17px] w-[17px]" strokeWidth={1.9} />
              </span>
              {tx.menuWallet}
            </button>
            <button type="button" role="menuitem" tabIndex={-1} onClick={pick(() => openHistory())} className={row} data-menu-history="">
              <span aria-hidden="true" className={tile}>
                <History className="h-[17px] w-[17px]" strokeWidth={1.9} />
              </span>
              {HISTORY_TEXT[lang].menu}
            </button>
            <button type="button" role="menuitem" tabIndex={-1} onClick={pick(onOpenSettings)} className={row}>
              <span aria-hidden="true" className={tile}>
                <Settings className="h-[17px] w-[17px]" strokeWidth={1.9} />
              </span>
              {tx.menuSettings}
            </button>
            {isAdmin && (
              <button type="button" role="menuitem" tabIndex={-1} onClick={pick(onOpenAdmin)} className={row}>
                <span aria-hidden="true" className={tile}>
                  <ShieldCheck className="h-[17px] w-[17px]" strokeWidth={1.9} />
                </span>
                {tx.menuAdmin}
              </button>
            )}
            <span role="separator" className="mx-2.5 my-1 h-px bg-line" />
            <button type="button" role="menuitem" tabIndex={-1} onClick={pick(onLogout)} className={`${row} !text-[#b8284a] dark:!text-rev`}>
              <span aria-hidden="true" className={`${tile} !bg-rev-bg !text-[#b8284a] dark:!text-rev`}>
                <LogOut className="h-[17px] w-[17px]" strokeWidth={1.9} />
              </span>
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
          className={`relative inline-flex h-10 items-center gap-1.5 rounded-full pl-1.5 pr-3 sm:pr-1.5 ${CHIP}`}
        >
          <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-full bg-[linear-gradient(135deg,#ffd166,#f5b13d)] text-[#4a2a00] shadow-gold-sm">
            <Coins className="h-4 w-4" strokeWidth={2} />
          </span>
          <CountUp value={wallet.balance} className="font-display text-sm2 font-semibold tabular-nums leading-none text-ink" />
          <span aria-hidden="true" className="ml-0.5 hidden h-7 w-7 items-center justify-center rounded-full bg-inverse text-on-inverse sm:flex">
            <Plus className="h-3.5 w-3.5" strokeWidth={2.6} />
          </span>
          {gain && (
            <span
              key={gain.id}
              aria-hidden="true"
              className="gain-float mt-1 rounded-full bg-inverse px-2.5 py-0.5 font-display text-caption font-semibold text-on-inverse shadow-e2"
            >
              +{gain.n.toLocaleString("en-US")}
            </span>
          )}
        </button>
      )}

      {/* สลับธีม — วงแสงขยายออกจากปุ่มนี้ · พระอาทิตย์/พระจันทร์หมุนสลับกัน */}
      <button
        type="button"
        onClick={(e) => setTheme(dark ? "light" : "dark", originOf(e))}
        aria-label={t.themeToggle}
        title={t.themeToggle}
        className={`relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-full text-ink ${CHIP}`}
      >
        <Sun
          aria-hidden="true"
          strokeWidth={1.9}
          className={`absolute h-[19px] w-[19px] text-[#b97a0a] transition-[transform,opacity] duration-500 ease-[cubic-bezier(.34,1.4,.5,1)] dark:text-gold ${
            dark ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-50 opacity-0"
          }`}
        />
        <Moon
          aria-hidden="true"
          strokeWidth={1.9}
          className={`absolute h-[18px] w-[18px] text-violet transition-[transform,opacity] duration-500 ease-[cubic-bezier(.34,1.4,.5,1)] ${
            dark ? "rotate-90 scale-50 opacity-0" : "rotate-0 scale-100 opacity-100"
          }`}
        />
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
