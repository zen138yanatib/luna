/* =====================================================================
   pwaText.js — ข้อความของระบบแอป (ติดตั้งลงเครื่อง / มีเวอร์ชันใหม่)
   ใช้ใน components/pwa/PwaManager.jsx
   ===================================================================== */

import { withLangs } from "./i18n";

export const PWA_TEXT = withLangs({
  en: {
    installTitle: "Install Selene",
    installBody: "Add Selene to your device — it opens full screen like an app, and saved prayers work offline.",
    install: "Install",
    notNow: "Not now",
    iosTitle: "Add Selene to your Home Screen",
    iosStep1: "Tap the Share button",
    iosStep2: "Choose “Add to Home Screen”",
    gotIt: "Got it",
    close: "Close",
    updateReady: "A new version of Selene is ready.",
    reload: "Reload",
  },
  th: {
    installTitle: "ติดตั้ง Selene",
    installBody: "เพิ่ม Selene ลงเครื่อง — เปิดเต็มจอเหมือนแอป และบทสวดที่เคยเปิดไว้ใช้ได้แม้ไม่มีเน็ต",
    install: "ติดตั้ง",
    notNow: "ไว้ทีหลัง",
    iosTitle: "เพิ่ม Selene ไว้ที่หน้าจอโฮม",
    iosStep1: "แตะปุ่มแชร์",
    iosStep2: "เลือก “เพิ่มไปยังหน้าจอโฮม”",
    gotIt: "เข้าใจแล้ว",
    close: "ปิด",
    updateReady: "Selene มีเวอร์ชันใหม่แล้ว",
    reload: "โหลดใหม่",
  },
  zh: {
    installTitle: "安装 Selene",
    installBody: "将 Selene 添加到设备——像应用一样全屏打开，打开过的祈祷文离线也能使用。",
    install: "安装",
    notNow: "以后再说",
    iosTitle: "将 Selene 添加到主屏幕",
    iosStep1: "点按“分享”按钮",
    iosStep2: "选择“添加到主屏幕”",
    gotIt: "知道了",
    close: "关闭",
    updateReady: "Selene 有新版本了。",
    reload: "重新加载",
  },
  ja: {
    installTitle: "Selene をインストール",
    installBody: "Selene をデバイスに追加すると、アプリのように全画面で開き、開いたことのあるお祈りはオフラインでも使えます。",
    install: "インストール",
    notNow: "後で",
    iosTitle: "Selene をホーム画面に追加",
    iosStep1: "共有ボタンをタップ",
    iosStep2: "「ホーム画面に追加」を選択",
    gotIt: "わかりました",
    close: "閉じる",
    updateReady: "Selene の新しいバージョンがあります。",
    reload: "再読み込み",
  },
});
