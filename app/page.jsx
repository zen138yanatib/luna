"use client";

import Selene from "@/components/Selene";
import { AppProvider } from "@/context/AppContext";
import { AuthProvider } from "@/context/AuthContext";

export default function Page() {
  return (
    <AppProvider>
      <AuthProvider>
        <Selene />
      </AuthProvider>
    </AppProvider>
  );
}
