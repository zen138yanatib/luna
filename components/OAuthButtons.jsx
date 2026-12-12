"use client";

/* =====================================================================
   OAuthButtons — ปุ่ม "เข้าสู่ระบบด้วย Google / Facebook / LINE" + โลโก้ของแต่ละเจ้า
   ---------------------------------------------------------------------
   • แสดงเฉพาะผู้ให้บริการที่ backend ตั้งค่าไว้แล้ว (config.oauthProviders จาก GET /api/config)
   • กดแล้วพาทั้งหน้าไปที่ backend (/api/auth/oauth/<p>/start) → หน้าผู้ให้บริการ → กลับมาที่ #oauth=…
     (AuthContext อ่านผลจาก fragment) — ไม่มี token อายุยาวใน URL
   • ปุ่ม LINE ตามแบรนด์: พื้นเขียว #06C755 + โลโก้ LINE สีขาว (ตัวหนังสือสีเข้มเพื่อให้อ่านได้ตาม WCAG AA)
   ===================================================================== */

import { useState } from "react";
import { API_BASE } from "@/lib/config";
import { OAUTH_TEXT } from "@/lib/oauthText";
import { Spinner } from "./ui/kit";

export const OAUTH_ORDER = ["line", "google", "facebook"]; // LINE ขึ้นก่อน (ผู้ใช้ไทยใช้มากที่สุด)

// โลโก้ของแบรนด์ (ไม่ใช่ไอคอนตกแต่ง)
export function GoogleMark({ size = 18 }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" className="flex-none">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.28-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
export function FacebookMark({ size = 19 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="flex-none">
      <path fill="#1877F2" d="M24 12c0-6.627-5.373-12-12-12S0 5.373 0 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874V12h3.328l-.532 3.469h-2.796v8.385C19.612 22.954 24 17.99 24 12z" />
    </svg>
  );
}
// LINE: ฟองคำพูดพร้อมตัวอักษร LINE — onGreen = โลโก้ขาวบนปุ่มเขียว · ไม่งั้นเป็นไอคอนแอป (สี่เหลี่ยมเขียว + ฟองขาว)
const LINE_PATH =
  "M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314";
export function LineMark({ size = 20, onGreen = false }) {
  if (onGreen)
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="flex-none">
        <path fill="#fff" d={LINE_PATH} />
      </svg>
    );
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" className="flex-none">
      <rect width="32" height="32" rx="7" fill="#06C755" />
      <path fill="#fff" transform="translate(4 4.6)" d={LINE_PATH} />
    </svg>
  );
}
export const PROVIDER_MARKS = { google: GoogleMark, facebook: FacebookMark, line: LineMark };

// ที่อยู่เริ่มล็อกอินกับผู้ให้บริการ (ทั้งหน้าไปที่ backend)
export function oauthStartUrl(p, { remember = true, lang = "th" } = {}) {
  return `${API_BASE}/api/auth/oauth/${encodeURIComponent(p)}/start?${new URLSearchParams({ remember: remember ? "1" : "0", lang })}`;
}
export function goToOAuth(urlOrPath) {
  window.location.assign(urlOrPath.startsWith("/") ? API_BASE + urlOrPath : urlOrPath);
}

const BASE_BTN = "flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-full px-4 text-sm2 font-medium transition-colors duration-200 disabled:cursor-wait disabled:opacity-70";

export default function OAuthButtons({ providers, lang, remember = true, disabled = false }) {
  const t = OAUTH_TEXT[lang] || OAUTH_TEXT.en;
  const [going, setGoing] = useState("");
  const list = OAUTH_ORDER.filter((p) => providers.includes(p));
  if (!list.length) return null;

  const start = (p) => {
    if (going) return;
    setGoing(p);
    goToOAuth(oauthStartUrl(p, { remember, lang }));
    // กลับมาหน้าเดิมด้วยปุ่มย้อนกลับ (bfcache) → ปลดล็อกปุ่ม
    setTimeout(() => setGoing(""), 8000);
  };

  return (
    <div className="flex flex-col gap-2.5">
      {list.map((p) => {
        const Mark = PROVIDER_MARKS[p];
        const label = going === p ? t.redirecting.replace("{p}", t.providers[p]) : t.continueWith[p];
        if (p === "line")
          return (
            <button
              key={p}
              type="button"
              data-provider={p}
              onClick={() => start(p)}
              disabled={disabled || !!going}
              aria-busy={going === p}
              // สีปุ่มตามแบรนด์ LINE (#06C755 · hover เข้มขึ้น 10%) — ตัวหนังสือสีเข้มให้คอนทราสต์ผ่าน AA บนพื้นเขียว
              className={`${BASE_BTN} bg-[#06C755] font-semibold text-[#03200f] shadow-e1 hover:bg-[#05B34C] active:bg-[#048B3B]`}
            >
              {going === p ? <Spinner className="h-4 w-4" /> : <LineMark onGreen size={22} />}
              <span aria-hidden="true" className="h-5 w-px flex-none bg-black/[.12]" />
              <span className="min-w-0 truncate">{label}</span>
            </button>
          );
        return (
          <button
            key={p}
            type="button"
            data-provider={p}
            onClick={() => start(p)}
            disabled={disabled || !!going}
            aria-busy={going === p}
            className={`${BASE_BTN} bg-field text-ink shadow-e1 hover:bg-hover`}
          >
            {going === p ? <Spinner className="h-4 w-4" /> : <Mark />}
            <span className="min-w-0 truncate">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
