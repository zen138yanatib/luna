/** @type {import('next').NextConfig} */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildPacks } from "./scripts/i18n-packs.mjs";

/* =====================================================================
   Security headers ของหน้าเว็บ
   ---------------------------------------------------------------------
   • CSP: โหลดสคริปต์/สไตล์/ฟอนต์ได้เฉพาะจากเว็บตัวเอง, เรียก API ได้เฉพาะ backend ของเรา
     - 'unsafe-inline' ใน script-src ยังต้องมี: Next.js ใส่สคริปต์ inline เอง + สคริปต์กันจอกระพริบใน layout
       (ถ้าจะเข้มกว่านี้ต้องทำ nonce ผ่าน middleware)
     - ตอนพัฒนาต้องอนุญาต 'unsafe-eval' + websocket ให้ hot reload ทำงาน
   • frame-ancestors 'none' + X-Frame-Options: ห้ามเว็บอื่นเอาหน้าเราไปฝังใน iframe (กันหลอกคลิก)
   • ปิดสิทธิ์กล้อง/ไมค์/ตำแหน่ง ที่แอปไม่ได้ใช้
   ===================================================================== */

const isDev = process.env.NODE_ENV !== "production";
const apiOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8787").origin;
  } catch {
    return "";
  }
})();

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  // รูปสินค้าอยู่ที่ backend (/uploads) · QR พร้อมเพย์อาจมาจาก gateway (https) · การ์ดแชร์เป็น blob:
  `img-src 'self' data: blob: https: ${apiOrigin}`,
  `connect-src 'self' ${apiOrigin}${isDev ? " ws: wss:" : ""}`,
  "media-src 'self'",
  // PWA: service worker (public/sw.js) + manifest (app/manifest.js) มาจากเว็บตัวเองเท่านั้น
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // HSTS เฉพาะ production (บังคับ https ต่อไปอีก 1 ปี) — ตอนพัฒนาเป็น http จึงไม่ใส่
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
];

// เวอร์ชันแอป (แนบในรายงาน error ของหน้าเว็บ) — ตั้ง NEXT_PUBLIC_APP_VERSION ตอน build ได้ (เช่น git sha) ไม่งั้นใช้ package.json
const appVersion =
  process.env.NEXT_PUBLIC_APP_VERSION || JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;

// แพ็กภาษาจีน/ญี่ปุ่น (lib/langpacks/) สร้างใหม่ทุกครั้งที่ build/dev จากไฟล์ข้อความต้นฉบับ
await buildPacks(fileURLToPath(new URL(".", import.meta.url)));

const nextConfig = {
  // ปุ่มลอยของ Next ตอนพัฒนา (มุมซ้ายล่าง) บังแถบเมนูล่างบนมือถือ — ปิดไว้
  devIndicators: false,
  reactStrictMode: true,
  // build สำหรับ Docker: .next/standalone มี server.js + node_modules เท่าที่ใช้จริง (ดู Dockerfile)
  output: "standalone",
  outputFileTracingRoot: fileURLToPath(new URL(".", import.meta.url)), // โฟลเดอร์นี้คือรากของแอป (ไม่ให้ Next เดาไปโฟลเดอร์แม่)
  env: { NEXT_PUBLIC_APP_VERSION: appVersion },
  poweredByHeader: false, // ไม่บอกว่าใช้ Next.js (ลดข้อมูลให้ผู้โจมตี)
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // production ฝั่งเบราว์เซอร์: ตัดคำแปล zh/ja ออกจาก bundle หลัก แล้วโหลดเฉพาะตอนผู้ใช้เลือกภาษานั้น
  // (ฝั่ง server และตอนพัฒนาไม่ตัด — ไฟล์ข้อความครบทุกภาษาเหมือนเดิม) · ตรวจผลด้วย node scripts/i18n-packs-verify.mjs
  webpack(config, { dev, isServer }) {
    if (!dev && !isServer) {
      config.module.rules.push({
        test: /[\\/]lib[\\/][^\\/]+\.js$/,
        enforce: "pre",
        use: [{ loader: fileURLToPath(new URL("./scripts/i18n-strip-loader.cjs", import.meta.url)) }],
      });
    }
    return config;
  },
};

export default nextConfig;
