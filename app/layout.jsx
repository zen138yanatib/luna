import {
  EB_Garamond,
  Noto_Serif_Thai,
  Playfair_Display,
  Trirong,
} from "next/font/google";
import "./globals.css";

// ฟอนต์ละติน (หัวข้อ = Playfair, เนื้อหา = EB Garamond)
const playfair = Playfair_Display({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-playfair",
});
const garamond = EB_Garamond({
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-garamond",
});

// ฟอนต์ไทย — ฟอนต์ละตินไม่มีอักขระไทย เบราว์เซอร์จึงตกมาใช้สองตัวนี้เองทีละอักขระ
const trirong = Trirong({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-trirong",
});
const notoThai = Noto_Serif_Thai({
  subsets: ["thai"],
  display: "swap",
  variable: "--font-noto-thai",
});

export const metadata = {
  title: "✦ Selene ✦",
  description: "Moonlit fortunes — tarot, playing cards and birth-date readings.",
};

// ตั้งธีมก่อนหน้าจอวาดครั้งแรก ไม่ให้เห็นธีมสว่างวาบตอนโหลดในโหมดมืด
const THEME_SCRIPT = `
try {
  if (localStorage.getItem('tarot_theme') === 'dark') {
    document.documentElement.classList.add('dark');
  }
  var l = localStorage.getItem('tarot_lang');
  if (l === 'th' || l === 'en') document.documentElement.lang = l;
} catch (e) {}
`;

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${playfair.variable} ${garamond.variable} ${trirong.variable} ${notoThai.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="relative">{children}</body>
    </html>
  );
}
