import { Anuphan, Inter, Inter_Tight } from "next/font/google";
import "./globals.css";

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

export const metadata = {
  title: "✦ Selene ✦",
  description: "Moonlit fortunes — tarot, playing cards and birth-date readings.",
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

export default function RootLayout({ children }) {
  return (
    <html
      lang="th"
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
