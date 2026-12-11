"use client";

import Selene from "@/components/Selene";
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
              </MarketProvider>
            </WalletProvider>
          </AuthProvider>
        </ToastProvider>
      </ConfigProvider>
    </AppProvider>
  );
}
