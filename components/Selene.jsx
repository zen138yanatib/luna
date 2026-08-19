"use client";

/* ประกอบหน้าเว็บทั้งหมดเข้าด้วยกัน */

import { useState } from "react";
import AdminModal from "./AdminModal";
import AuthGate from "./AuthGate";
import Background from "./Background";
import BirthdaySection from "./BirthdaySection";
import DeckBar from "./DeckBar";
import Hero from "./Hero";
import ReadingSection from "./ReadingSection";
import SettingsModal from "./SettingsModal";
import TopControls from "./TopControls";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";

export default function Selene() {
  const { t, deck } = useApp();
  const { user, isAdmin } = useAuth();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);

  return (
    <>
      <Background />

      <TopControls
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAdmin={() => setAdminOpen(true)}
      />

      {/* ม่านล็อกอิน — ปิดเองเมื่อยืนยัน session ได้แล้ว */}
      {!user && <AuthGate />}

      <DeckBar />
      <Hero />

      <main>{deck === "birthday" ? <BirthdaySection /> : <ReadingSection />}</main>

      <footer className="relative z-[1] px-5 pb-10 pt-6 text-[.88rem] text-ink-soft">
        <p>{t.footer}</p>
      </footer>

      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
      {adminOpen && isAdmin && <AdminModal onClose={() => setAdminOpen(false)} />}
    </>
  );
}
