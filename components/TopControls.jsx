"use client";

import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { AUTH_TEXT } from "@/lib/authText";
import { ADMIN_TEXT } from "@/lib/adminText";

export default function TopControls({ onOpenSettings, onOpenAdmin }) {
  const { lang, setLang } = useApp();
  const { user, isAdmin, logout } = useAuth();

  const initial = (user?.name || user?.email || "?").trim().charAt(0).toUpperCase();

  return (
    <div className="fixed right-[18px] top-[18px] z-[5] flex items-center gap-2">
      {user && (
        <div className="inline-flex items-center gap-2 rounded-full bg-card-bg py-1 pl-1 pr-1.5 shadow-chip">
          <span className="flex h-[30px] w-[30px] items-center justify-center overflow-hidden rounded-full bg-gold font-display text-[.95rem] text-white dark:text-[#2b2420]">
            {initial}
          </span>
          <span className="max-w-[120px] truncate text-[.9rem] text-ink">
            {user.name || user.email}
          </span>
          <button
            type="button"
            onClick={logout}
            className="rounded-full px-2 py-1 text-[.85rem] text-ink-soft transition-colors duration-200 hover:bg-cream hover:text-accent-deep"
          >
            {AUTH_TEXT[lang].logout}
          </button>
        </div>
      )}

      {isAdmin && (
        <button
          type="button"
          onClick={onOpenAdmin}
          className="rounded-full bg-card-bg px-4 py-2 font-display text-[.9rem] text-ink shadow-chip [transition:transform_.15s_ease,background_.2s_ease] hover:-translate-y-px hover:bg-hover"
        >
          {ADMIN_TEXT[lang].btn}
        </button>
      )}

      <button
        type="button"
        onClick={onOpenSettings}
        aria-label="Settings"
        className="h-10 w-10 rounded-full bg-card-bg text-[1.15rem] leading-none shadow-chip [transition:transform_.4s_ease,background_.2s_ease] hover:rotate-[60deg] hover:bg-[#fffdf7]"
      >
        ⚙️
      </button>

      <div
        role="group"
        aria-label="Language"
        className="inline-flex gap-1 rounded-full bg-card-bg p-[5px] shadow-chip"
      >
        {["en", "th"].map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => setLang(code)}
            className={`rounded-full px-[14px] py-1.5 text-[.9rem] transition-all duration-200 ${
              lang === code
                ? "bg-gold text-white shadow-gold"
                : "text-ink-soft"
            }`}
          >
            {code === "en" ? "EN" : "ไทย"}
          </button>
        ))}
      </div>
    </div>
  );
}
