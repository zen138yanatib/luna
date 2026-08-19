"use client";

import Luna from "@/components/Luna";
import { AppProvider } from "@/context/AppContext";
import { AuthProvider } from "@/context/AuthContext";

export default function Page() {
  return (
    <AppProvider>
      <AuthProvider>
        <Luna />
      </AuthProvider>
    </AppProvider>
  );
}
