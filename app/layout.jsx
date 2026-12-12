import { Anuphan, Inter, Inter_Tight } from "next/font/google";
import { headers } from "next/headers";
import { LANG_META, isLang } from "@/lib/i18n";
import { siteUrl } from "@/lib/publicMarket";
import "./globals.css";
import "./styles/today.css";
import "./styles/chat.css";
import "./styles/sections.css";
import "./styles/chrome.css";
import "./styles/market.css";
import "./styles/cards.css";
import "./styles/astro.css";
import "./styles/themes.css";

// ฟอนต์ sans สมัยใหม่: หัวข้อ = Inter Tight, เนื้อหา = Inter
// ฟอนต์ละตินไม่มีอักขระไทย เบราว์เซอร์จึงตกไปใช้ Anuphan เองทีละอักขระ
const display = Inter_Tight({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display",
});
const body = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-body",
});
const thai = Anuphan({
  subsets: ["thai", "latin"],
  display: "swap",
  variable: "--font-thai",
});

// คำอธิบายสองภาษา (อังกฤษ + ไทย) — หน้าแรกไม่ได้ผูกกับภาษาเดียว ภาษาจริงเลือกตอนเปิดแอป
const SITE_DESCRIPTION =
  "Moonlit fortunes — AI tarot, playing cards, birth-date readings, prayers and a market of lucky things. · ดูดวงไพ่ทาโรต์ ไพ่ป๊อก ดวงวันเกิด บทสวด และตลาดของมงคล";

export const metadata = {
  metadataBase: new URL(siteUrl()),
  title: "✦ Selene ✦",
  description: SITE_DESCRIPTION,
  applicationName: "Selene",
  alternates: { canonical: "/" },
  // รูป OG มาจาก app/opengraph-image.jsx (Next ใส่ og:image / twitter:image ให้เอง)
  openGraph: { type: "website", siteName: "Selene", title: "Selene", description: SITE_DESCRIPTION, url: "/" },
  twitter: { card: "summary_large_image", title: "Selene", description: SITE_DESCRIPTION },
  // ติดตั้งลงหน้าจอโฮมของ iPhone/iPad: เปิดเต็มจอ แถบสถานะโปร่งใสทับพื้นหลังแอป
  appleWebApp: { capable: true, title: "Selene", statusBarStyle: "black-translucent" },
  // Next 15 ใส่แค่ mobile-web-app-capable — iOS รุ่นก่อน 16.4 ยังต้องใช้ชื่อ apple- เดิม
  other: { "apple-mobile-web-app-capable": "yes" },
  formatDetection: { telephone: false },
};

// ให้แถบเบราว์เซอร์บนมือถือเข้าธีม และรองรับจอที่มีรอยบาก
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4ebff" },
    { media: "(prefers-color-scheme: dark)", color: "#07041a" },
  ],
};

// ตั้งธีมก่อนหน้าจอวาดครั้งแรก ไม่ให้เห็นธีมสว่างวาบตอนโหลดในโหมดมืด
// (ตรรกะเดียวกับ lib/theme.js: ค่าเริ่มต้น = auto → มืดตอนกลางคืน + ตั้ง data-tod ตามช่วงเวลา)
const THEME_SCRIPT = `
try {
  var d = new Date(), h = d.getHours() + d.getMinutes() / 60;
  var tod = h >= 5 && h < 10 ? 'dawn' : h >= 10 && h < 16 ? 'day' : h >= 16 && h < 19 ? 'dusk' : 'night';
  document.documentElement.dataset.tod = tod;
  var p = localStorage.getItem('tarot_theme');
  var dark = p === 'dark' || (p !== 'light' && tod === 'night');
  if (dark) document.documentElement.classList.add('dark');
  // ภาษา: ที่เคยเลือกไว้ → ไม่งั้นเดาจากเบราว์เซอร์ (ตรรกะเดียวกับ detectLang ใน lib/i18n.js)
  // หน้าสาธารณะ (/shop, /product) server เลือกภาษาไว้แล้ว (data-page-lang) — ไม่ทับ
  if (document.documentElement.hasAttribute('data-page-lang')) throw 0;
  var l = localStorage.getItem('tarot_lang');
  if (!/^(th|en|zh|ja)$/.test(l || '')) {
    l = 'th';
    var ls = navigator.languages || [navigator.language || ''];
    for (var i = 0; i < ls.length; i++) {
      var m = /^(th|en|zh|ja)/.exec(String(ls[i]).toLowerCase());
      if (m) { l = m[1]; break; }
    }
  }
  document.documentElement.dataset.lang = l;
  document.documentElement.lang = l === 'zh' ? 'zh-Hans' : l;
} catch (e) {}
`;

export default async function RootLayout({ children }) {
  // หน้าสาธารณะ: middleware.js ส่งภาษาที่เลือกมาทาง header → ตั้ง <html lang> ตั้งแต่ฝั่ง server
  const pageLang = (await headers()).get("x-selene-page-lang");
  const fixedLang = isLang(pageLang) ? pageLang : null;
  return (
    <html
      lang={fixedLang ? LANG_META[fixedLang].html : "th"}
      data-page-lang={fixedLang || undefined}
      data-lang={fixedLang || undefined}
      suppressHydrationWarning
      className={`${display.variable} ${body.variable} ${thai.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="relative">{children}</body>
    </html>
  );
}
