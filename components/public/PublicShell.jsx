/* =====================================================================
   PublicShell — โครงหน้าสาธารณะ (/shop, /product): หัวหน้า + ตัวเลือกภาษา + ท้ายหน้า
   server component ล้วน (ไม่มี JS ฝั่งเบราว์เซอร์) — สลับภาษาเป็นลิงก์ ?lang= ธรรมดา
   ใช้โทเคนสีชุดเดียวกับแอป (bg-surface / text-ink / shadow-card …) ธีมมืด-สว่างตาม THEME_SCRIPT ใน layout
   ===================================================================== */

import { LANGS, LANG_META } from "@/lib/i18n";
import { PUBLIC_TEXT } from "@/lib/publicText";

export function MoonMark({ size = "h-10 w-10", glyph = "text-[1.25rem]" }) {
  return (
    <span
      aria-hidden="true"
      className={`relative flex ${size} flex-none items-center justify-center rounded-full bg-[radial-gradient(circle_at_30%_25%,#3b2470,#120b2e)] ${glyph} text-[#ffe28a] shadow-[0_8px_24px_rgba(139,92,246,.45),inset_0_0_0_1px_rgba(255,255,255,.14)]`}
    >
      ☾
    </span>
  );
}

export function Stars({ value = 0, label }) {
  const full = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <span role="img" aria-label={label} className="inline-flex tracking-[.06em] text-gold">
      {"★".repeat(full)}
      <span className="text-cream-deep">{"★".repeat(5 - full)}</span>
    </span>
  );
}

export function Tokens({ n, className = "" }) {
  return (
    <span className={`whitespace-nowrap tabular-nums ${className}`}>
      <span aria-hidden="true" className="mr-1 text-gold">
        ✦
      </span>
      {Number(n || 0).toLocaleString("en-US")}
    </span>
  );
}

// ปุ่มหลัก "เปิดใน Selene" — ลิงก์ธรรมดา (โหลดแอปเต็มหน้า → หน้าล็อกอิน → หน้าสินค้า/ร้าน)
export function OpenInApp({ href, lang }) {
  const T = PUBLIC_TEXT[lang];
  return (
    <div className="flex flex-col gap-2">
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- โหลดเต็มหน้า: แอปต้องได้ <html lang> ของตัวเองใหม่ */}
      <a
        href={href}
        className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-accent-grad px-6 py-3 text-[1.02rem] font-semibold text-white shadow-accent-btn transition-all duration-150 hover:-translate-y-px hover:shadow-accent-btn-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-deep"
      >
        <span aria-hidden="true">☾</span>
        {T.openInApp}
      </a>
      <p className="text-[.84rem] leading-snug text-ink-soft">{T.openHint}</p>
    </div>
  );
}

export function Glass({ as: Tag = "section", className = "", ...props }) {
  return <Tag {...props} className={`rounded-card border border-cream-deep bg-surface shadow-card backdrop-blur-[18px] ${className}`} />;
}

function LangLinks({ lang, path }) {
  const T = PUBLIC_TEXT[lang];
  return (
    <nav aria-label={T.language} className="flex items-center justify-end gap-1">
      {LANGS.map((l) => (
        <a
          key={l}
          href={`${path}?lang=${l}`}
          hrefLang={LANG_META[l].html}
          lang={LANG_META[l].html}
          aria-current={l === lang ? "true" : undefined}
          className={`flex min-h-[36px] items-center whitespace-nowrap rounded-full px-2.5 text-[.8rem] transition-colors sm:px-3 sm:text-[.84rem] ${
            l === lang ? "bg-ink text-cream shadow-chip" : "bg-card-bg text-ink-soft shadow-chip hover:text-ink"
          }`}
        >
          {LANG_META[l].short}
        </a>
      ))}
    </nav>
  );
}

export default function PublicShell({ lang, path, children }) {
  const T = PUBLIC_TEXT[lang];
  return (
    <div className="relative z-[1] mx-auto flex min-h-screen w-full max-w-[1040px] flex-col px-4 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(14px,env(safe-area-inset-top))] text-left sm:px-6">
      <header className="flex items-center justify-between gap-3 py-2">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- โหลดเต็มหน้า: แอปต้องได้ <html lang> ของตัวเองใหม่ */}
        <a href="/" className="flex items-center gap-2.5 rounded-full pr-2 text-ink" aria-label="Selene">
          <MoonMark size="h-9 w-9 sm:h-10 sm:w-10" />
          <span className="flex flex-col leading-tight">
            <span className="font-display text-[1.15rem] font-semibold tracking-[-0.02em]">Selene</span>
            <span className="whitespace-nowrap text-[.78rem] text-ink-soft">{T.market}</span>
          </span>
        </a>
        <LangLinks lang={lang} path={path} />
      </header>

      <main className="flex flex-1 flex-col gap-5 pt-3">{children}</main>

      <footer className="pt-10 text-center text-[.8rem] tracking-wide text-ink-soft">
        <span aria-hidden="true" className="mx-auto mb-4 block h-px w-40 bg-gold-line opacity-70" />
        <p>{T.footer}</p>
      </footer>
    </div>
  );
}

export function PublicMessage({ lang, title, body }) {
  const T = PUBLIC_TEXT[lang];
  return (
    <Glass className="mx-auto mt-8 flex w-full max-w-[520px] flex-col items-center gap-3 px-6 py-10 text-center">
      <span aria-hidden="true" className="animate-pulse-soft text-[3rem] text-gold">
        ☾
      </span>
      <h1 className="font-display text-[1.5rem] font-semibold text-ink">{title}</h1>
      {body && <p className="max-w-[420px] text-[.98rem] leading-relaxed text-ink-soft">{body}</p>}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- โหลดเต็มหน้า: แอปต้องได้ <html lang> ของตัวเองใหม่ */}
      <a href="/" className="mt-2 rounded-full bg-accent-grad px-5 py-2.5 font-semibold text-white shadow-accent">
        {T.backHome}
      </a>
    </Glass>
  );
}
