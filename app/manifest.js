/* =====================================================================
   manifest.webmanifest — ให้ติดตั้ง Selene เป็นแอปได้ (Android / Chrome / Edge / iOS 16.4+)
   สีพื้น/ธีม = ธีมมืดของแอป (--sky-base) · ไอคอนสร้างจาก app/icon.svg ไว้ที่ public/icons/
   shortcuts = กดค้างที่ไอคอนแล้วเข้าส่วนนั้นตรง ๆ (?section= — ดู components/pwa/DeepLink.jsx)
   ===================================================================== */

export default function manifest() {
  return {
    id: "/",
    name: "Selene — moonlit fortunes",
    short_name: "Selene",
    description: "Tarot, playing cards, birth-date readings, prayers and a market of lucky things. · ดูดวง ไพ่ทาโรต์ ดวงวันเกิด บทสวด และตลาดของมงคล",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "any",
    background_color: "#07041a",
    theme_color: "#07041a",
    lang: "th",
    dir: "ltr",
    categories: ["lifestyle", "entertainment", "shopping"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "AI chat · แชทดูดวง", short_name: "Chat", url: "/?section=chat", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Astrology · ดวงดาว", short_name: "Astrology", url: "/?section=astro", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Prayers · บทสวด", short_name: "Prayers", url: "/?section=prayer", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Birthday · ดวงวันเกิด", short_name: "Birthday", url: "/?section=birthday", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Market · ตลาด", short_name: "Market", url: "/?section=market", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
