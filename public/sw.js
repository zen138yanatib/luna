/* =====================================================================
   sw.js — service worker ของ Selene (เขียนเอง ไม่ใช้ไลบรารี)
   ---------------------------------------------------------------------
   ลงทะเบียนโดย components/pwa/PwaManager.jsx (เฉพาะ production) เป็น /sw.js?v=<รหัส build>
   → build ใหม่ = URL ใหม่ = sw ตัวใหม่ติดตั้งรอไว้ → หน้าเว็บโชว์ toast "มีเวอร์ชันใหม่ — โหลดใหม่"

   กลยุทธ์ต่อชนิดคำขอ (เฉพาะ GET ของ origin ตัวเองเท่านั้น):
   • หน้าเว็บ (navigate)          → เน็ตก่อน · ออฟไลน์ = โครงแอป "/" ที่เก็บไว้ หรือ /offline.html
   • /_next/static/*  (ชื่อไฟล์มี hash ไม่เปลี่ยน) → แคชก่อน
   • ไอคอน / รูปไพ่ / ฟอนต์      → ใช้ของในแคชทันที แล้วอัปเดตเบื้องหลัง (stale-while-revalidate)
   • /api/*, คำขอที่มี Authorization, คนละ origin (backend อยู่อีกโดเมน), อย่างอื่นทั้งหมด
     → ไม่แตะเลย ปล่อยให้เบราว์เซอร์ทำเอง (ไม่มีวันลงแคช)
   หน้าเว็บที่เก็บลงแคชมีแค่ "/" — เป็นโครงแอปล้วน ข้อมูลผู้ใช้โหลดทีหลังผ่าน API (ไม่อยู่ใน HTML)
   ===================================================================== */

const SW_VERSION = "1"; // เปลี่ยนเมื่อแก้ตรรกะในไฟล์นี้ (แคชเก่าทั้งหมดจะถูกล้าง)
const BUILD = new URL(self.location.href).searchParams.get("v") || "0";
const PREFIX = "selene-";
const SHELL = `${PREFIX}shell-${SW_VERSION}-${BUILD}`;
const STATIC = `${PREFIX}static-${SW_VERSION}-${BUILD}`;
const ASSETS = `${PREFIX}assets-${SW_VERSION}`;
const KEEP = [SHELL, STATIC, ASSETS];

const OFFLINE_URL = "/offline.html";
const SHELL_URLS = ["/", OFFLINE_URL, "/manifest.webmanifest", "/icon.svg", "/icons/icon-192.png", "/icons/icon-512.png"];
const ASSET_RE = /^\/(icons\/|assets\/|icon\.svg|apple-icon|apple-touch-icon|favicon|manifest\.webmanifest)|\.(woff2?|ttf|otf)$/;
const STATIC_RE = /\/_next\/static\/[^"'\s)\\]+/g;

const sameOrigin = (url) => url.origin === self.location.origin;
const cacheable = (res) => res && res.ok && res.type === "basic";

// ไฟล์ /_next/static ที่หน้าโครงแอปอ้างถึง (สคริปต์ + CSS + ฟอนต์) → เก็บไว้ใช้ออฟไลน์
async function cacheStatic(urls) {
  const cache = await caches.open(STATIC);
  await Promise.all(
    [...new Set(urls)].map(async (u) => {
      try {
        const url = new URL(u, self.location.origin);
        if (!sameOrigin(url) || !url.pathname.startsWith("/_next/static/")) return;
        if (await cache.match(url.href)) return;
        const res = await fetch(url.href);
        if (cacheable(res)) await cache.put(url.href, res);
      } catch {
        /* ไฟล์เดียวพลาด ไม่ทำให้ทั้งชุดล้ม */
      }
    })
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL);
      await shell.addAll(SHELL_URLS.map((u) => new Request(u, { cache: "reload" })));
      // อ่าน HTML ของโครงแอป แล้วเก็บไฟล์ที่มันใช้ทั้งหมด (ใช้ออฟไลน์ได้ตั้งแต่ติดตั้งเสร็จ)
      const html = await (await shell.match("/")).text();
      const css = [];
      await cacheStatic(html.match(STATIC_RE) || []);
      // ฟอนต์ที่ CSS อ้างถึง (/_next/static/media/*.woff2)
      const staticCache = await caches.open(STATIC);
      for (const req of await staticCache.keys()) {
        if (!req.url.endsWith(".css")) continue;
        const text = await (await staticCache.match(req)).text();
        css.push(...(text.match(STATIC_RE) || []));
      }
      await cacheStatic(css);
    })()
  );
  // ไม่ skipWaiting เอง — ถ้ามีตัวเก่าคุมหน้าอยู่ ให้ผู้ใช้กด "โหลดใหม่" จาก toast
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(PREFIX) && !KEEP.includes(name)) await caches.delete(name);
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  const msg = event.data || {};
  if (msg.type === "SKIP_WAITING") self.skipWaiting();
  else if (msg.type === "CACHE_URLS" && Array.isArray(msg.urls)) event.waitUntil(cacheStatic(msg.urls.slice(0, 300)));
});

async function networkFirstPage(event, url) {
  const isShell = url.pathname === "/";
  try {
    const res = await fetch(event.request);
    if (isShell && cacheable(res)) {
      const copy = res.clone();
      event.waitUntil(caches.open(SHELL).then((c) => c.put("/", copy)));
    }
    return res;
  } catch {
    const cache = await caches.open(SHELL);
    // /?section=prayer ฯลฯ ใช้โครงแอปเดียวกัน
    return (isShell && (await cache.match("/"))) || (await cache.match(OFFLINE_URL)) || Response.error();
  }
}

async function cacheFirst(event, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(event.request);
  if (hit) return hit;
  const res = await fetch(event.request);
  if (cacheable(res)) {
    const copy = res.clone();
    event.waitUntil(cache.put(event.request, copy));
  }
  return res;
}

async function staleWhileRevalidate(event, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(event.request);
  const refresh = fetch(event.request)
    .then((res) => {
      if (cacheable(res)) return cache.put(event.request, res.clone()).then(() => res);
      return res;
    })
    .catch(() => null);
  if (hit) {
    event.waitUntil(refresh);
    return hit;
  }
  return (await refresh) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // ไม่แตะ: คนละ origin (API / Google ฯลฯ), /api/*, คำขอที่มีสิทธิ์เข้าถึงแนบมา, คำขอแบบช่วงไบต์
  if (!sameOrigin(url) || url.pathname.startsWith("/api/")) return;
  if (req.headers.has("authorization") || req.headers.has("range")) return;

  if (req.mode === "navigate") return event.respondWith(networkFirstPage(event, url));
  if (url.pathname.startsWith("/_next/static/")) return event.respondWith(cacheFirst(event, STATIC));
  if (ASSET_RE.test(url.pathname)) return event.respondWith(staleWhileRevalidate(event, ASSETS));
  // อย่างอื่น (ข้อมูล RSC, รูป OG, sitemap …) → เน็ตตามปกติ
});
