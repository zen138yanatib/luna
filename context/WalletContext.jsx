"use client";

/* =====================================================================
   WalletContext — กระเป๋าโทเคนของผู้ใช้ที่ล็อกอินอยู่
   ---------------------------------------------------------------------
   • ยอดคงเหลือ / แพ็กเกจ / ราคาต่อครั้ง / ประวัติ มาจาก GET /api/wallet
     (backend เป็นเจ้าของตัวเลขราคาทั้งหมด ฝั่งนี้ไม่เก็บซ้ำ)
   • ระบบคิดเงินยังปิดอยู่ (enabled: false) — spend() จึงยังไม่หักโทเคนจริง
     แต่เรียกไว้ได้เลย พอเปิดระบบก็ทำงานทันทีโดยไม่ต้องแก้หน้าเว็บ
   ===================================================================== */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "./AuthContext";

const WalletContext = createContext(null);

export function WalletProvider({ children }) {
  const { user } = useAuth();
  const [wallet, setWallet] = useState(null); // null = ยังไม่ได้โหลด/โหลดไม่สำเร็จ
  const [loading, setLoading] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false); // หน้าต่างเติมโทเคน (เปิดได้จากทุกที่ เช่น ข้อความ "โทเคนไม่พอ")

  // จำผู้ใช้ปัจจุบันไว้ — คำตอบที่มาถึงหลังสลับบัญชี/ล็อกเอาต์จะถูกทิ้ง ไม่ไปทับข้อมูลของคนใหม่
  const userId = user?.email ?? null; // backend ไม่ส่ง id มา — อีเมลไม่ซ้ำกันอยู่แล้ว
  const currentUser = useRef(userId);
  currentUser.current = userId;
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++seq.current;
    if (!userId) {
      setWallet(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { ok, data } = await api("/api/wallet", { auth: true });
    // มีคำขอใหม่กว่า หรือเปลี่ยนผู้ใช้ไปแล้ว → ไม่ใช้ผลนี้
    if (mine !== seq.current || currentUser.current !== userId) return;
    setWallet(ok ? data : null);
    setLoading(false);
  }, [userId]);

  // โหลดใหม่ทุกครั้งที่สลับผู้ใช้ (รวมถึงตอนล็อกเอาต์ → เคลียร์เป็น null)
  useEffect(() => {
    refresh();
  }, [refresh]);

  // การเติมเงินจริงอยู่ที่ components/TopupPanel.jsx (เรียก /api/payments โดยตรง)

  // หักโทเคนตามการใช้งาน (action ต้องตรงกับคีย์ใน COSTS ฝั่ง backend)
  // ระบบปิดอยู่จะได้ charged:false กลับมา — เรียกได้ปลอดภัย ไม่กระทบผู้ใช้
  const spend = useCallback(
    async (action) => {
      const res = await api("/api/wallet/spend", {
        method: "POST",
        auth: true,
        body: { action },
      });
      if (res.ok && res.data?.charged) refresh();
      return res;
    },
    [refresh]
  );

  // เรียกก่อนเริ่มดูดวง — true = ไปต่อได้
  // ระบบคิดเงินปิดอยู่จะคืน true ทันทีโดยไม่ยิง API เลย โฟลว์เดิมจึงไม่เปลี่ยนสักนิด
  const charge = useCallback(
    async (action) => {
      if (!wallet?.enabled) return true;
      const res = await spend(action);
      return res.ok; // 402 = โทเคนไม่พอ
    },
    [wallet, spend]
  );

  // ล็อกเอาต์แล้วปิดหน้าต่างกระเป๋าด้วย
  useEffect(() => {
    if (!userId) setWalletOpen(false);
  }, [userId]);

  // openWallet("plus" | "invite") เปิดตรงแท็บนั้น · เรียกจาก onClick ได้ตรง ๆ (อาร์กิวเมนต์เป็น event = แท็บแรก)
  const openWallet = useCallback((tab) => setWalletOpen(typeof tab === "string" ? tab : true), []);
  const closeWallet = useCallback(() => setWalletOpen(false), []);

  const value = useMemo(
    () => ({ wallet, loading, refresh, spend, charge, walletOpen, openWallet, closeWallet }),
    [wallet, loading, refresh, spend, charge, walletOpen, openWallet, closeWallet]
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used inside <WalletProvider>");
  return ctx;
}
