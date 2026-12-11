"use client";

import Selene from "@/components/Selene";
import DeepLink from "@/components/pwa/DeepLink";
import PwaManager from "@/components/pwa/PwaManager";
import { ToastProvider } from "@/components/ui/Toast";
import { AppProvider } from "@/context/AppContext";
import { AuthProvider } from "@/context/AuthContext";
import { ConfigProvider } from "@/context/ConfigContext";
import { WalletProvider } from "@/context/WalletContext";
import { MarketProvider } from "@/context/MarketContext";

export default function Page() {
  return (
    <AppProvider>
      <ConfigProvider>
        <ToastProvider>
          <AuthProvider>
            <WalletProvider>
              <MarketProvider>
                <Selene />
                {/* ลิงก์ตรงเข้าส่วนต่าง ๆ (?section= ?product= ?shop=) + service worker / การ์ดชวนติดตั้งแอป */}
                <DeepLink />
                <PwaManager />
              </MarketProvider>
            </WalletProvider>
          </AuthProvider>
        </ToastProvider>
      </ConfigProvider>
    </AppProvider>
  );
}
