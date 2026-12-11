"use client";

/* =====================================================================
   คอนโซลผู้ดูแล (เปิดจากปุ่ม 🛡️ แอดมิน) — เต็มหน้าจอ
   งานประจำ: ภาพรวม · ผู้ใช้ · คำสั่งซื้อ · ตลาด
   การเงิน:  ธุรกรรม · การชำระเงิน · ตรวจยอดเงิน · รายงานรายเดือน
   ติดตาม:   การใช้ AI · สถิติการใช้งาน · การเข้าสู่ระบบ · บันทึกการตรวจสอบ · สถานะระบบ
   ตั้งค่า:   ตั้งค่าระบบ
   คลิกชื่อผู้ใช้/เลขออเดอร์ได้จากทุกแท็บ → เปิดลิ้นชักรายละเอียดด้านขวา
   ===================================================================== */

import { useCallback, useEffect, useRef, useState } from "react";
import AdminMarket from "@/components/market/AdminMarket";
import { shortId } from "@/components/market/ui";
import { MARKET_TEXT } from "@/lib/marketText";
import { adminApi } from "@/lib/adminApi";
import { OrdersPanel, OverviewPanel, ReconcilePanel } from "./OverviewPanels";
import TransactionsPanel from "./TransactionsPanel";
import UsersPanel, { UserDrawer } from "./UsersPanel";
import { AiPanel, AuditPanel, PaymentsPanel, SecurityPanel } from "./MonitorPanels";
import { SettingsPanel, SystemPanel } from "./SettingsPanels";
import AdminOrder from "./AdminOrder";
import FinancePanel from "./FinancePanel";
import AnalyticsPanel from "./AnalyticsPanel";
import { Drawer, useConsoleText } from "./shared";
import { useDialogFocus, useLoad } from "./kit";

const NAV = [
  ["operate", [["overview", "◎"], ["users", "👤"], ["orders", "🧾"], ["market", "🛍"]]],
  ["money", [["tx", "⇄"], ["payments", "💳"], ["reconcile", "⚖"], ["finance", "📊"]]],
  ["monitor", [["ai", "✦"], ["analytics", "📈"], ["security", "🔐"], ["audit", "📜"], ["system", "🖥"]]],
  ["configure", [["settings", "⚙"]]],
];

// ตัวเลขงานค้างบนเมนู (มาจาก /admin/overview)
function badgeFor(id, o) {
  if (!o) return 0;
  const q = o.queue;
  if (id === "market") return q.shopsPending + q.payoutsPending + q.disputesOpen + q.reportsOpen;
  if (id === "orders") return q.returnsOpen;
  if (id === "payments") return q.paymentsPending;
  if (id === "reconcile") return o.ledgerMismatches;
  if (id === "system") return o.configProblems;
  return 0;
}

export default function AdminConsole({ onClose }) {
  const { c, lang } = useConsoleText();
  const [tab, setTab] = useState("overview");
  const [marketTab, setMarketTab] = useState(null);
  const [txPreset, setTxPreset] = useState(null);
  const [userEmail, setUserEmail] = useState(null);
  const [orderId, setOrderId] = useState(null);
  const rootRef = useRef(null);
  const mainRef = useRef(null);
  useDialogFocus(rootRef, onClose);

  // ภาพรวมโหลดที่ระดับคอนโซล เพื่อใช้ทั้งหน้าภาพรวมและตัวเลขงานค้างบนเมนู · โหลดใหม่ทุก 60 วิ
  const ov = useLoad(() => adminApi.overview(), []);
  const [ovAt, setOvAt] = useState(0);
  useEffect(() => {
    if (ov.data) setOvAt(Date.now());
  }, [ov.data]);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && ov.load(), 60000);
    return () => clearInterval(t);
  }, [ov.load]); // eslint-disable-line react-hooks/exhaustive-deps

  // ล็อกการเลื่อนของหน้าหลักระหว่างเปิดคอนโซล
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const goTab = useCallback(
    (id, sub) => {
      setTab(id);
      setMarketTab(id === "market" ? sub || null : null);
      mainRef.current?.scrollTo({ top: 0 });
      if (id === "overview") ov.load();
    },
    [ov]
  );
  const openTx = (preset) => {
    setUserEmail(null);
    setOrderId(null);
    setTxPreset({ ...preset, _t: Date.now() }); // _t: บังคับให้ตัวกรองรีเซ็ตแม้ค่าซ้ำ
    goTab("tx");
  };

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-console-title"
      className="allow-select fixed inset-0 z-40 flex animate-fade-in flex-col overflow-hidden bg-page text-left outline-none"
    >
      <header className="flex items-center justify-between gap-3 border-b border-cream-deep bg-card-bg px-4 py-2.5 shadow-chip sm:px-6">
        <h2 id="admin-console-title" className="font-display text-[1.3rem] text-ink">
          🛡️ {c.title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] rounded-full border border-cream-deep px-4 text-[.9rem] text-ink-soft hover:bg-hover hover:text-ink"
        >
          ✕ {c.close}
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <nav
          aria-label={c.title}
          className="flex flex-none gap-1 overflow-x-auto border-b border-cream-deep bg-card-bg p-2 md:w-[220px] md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:p-3"
        >
          {NAV.map(([group, items]) => (
            <div key={group} className="flex flex-none gap-1 md:flex-col">
              <span className="hidden px-3 pb-0.5 pt-3 text-[.7rem] font-semibold uppercase tracking-wider text-ink-soft first:pt-0 md:block">{c.navGroups[group]}</span>
              {items.map(([id, icon]) => {
                const n = badgeFor(id, ov.data);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => goTab(id)}
                    aria-current={tab === id ? "page" : undefined}
                    className={`flex min-h-[40px] flex-none items-center gap-2 whitespace-nowrap rounded-[12px] px-3 py-2 text-[.92rem] transition-colors ${
                      tab === id ? "bg-accent-deep text-white shadow-accent" : "text-ink-soft hover:bg-hover hover:text-ink"
                    }`}
                  >
                    <span className="w-5 text-center" aria-hidden="true">
                      {icon}
                    </span>
                    <span className="flex-1 text-left">{c.tabs[id]}</span>
                    {n > 0 && (
                      <span className="rounded-full bg-gold px-1.5 text-[.72rem] tabular-nums text-[#3a2400]">
                        {n}
                        <span className="sr-only"> {c.attention}</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <main ref={mainRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <div className="mx-auto max-w-[1100px]">
            <h3 className="mb-4 font-display text-[1.35rem] text-ink md:hidden">{c.tabs[tab]}</h3>
            {tab === "overview" && <OverviewPanel goTab={goTab} overview={{ ...ov, at: ovAt }} />}
            {tab === "users" && <UsersPanel onUser={setUserEmail} />}
            {tab === "orders" && <OrdersPanel onOrder={setOrderId} />}
            {tab === "market" && <AdminMarket key={marketTab || "stats"} initialTab={marketTab} onChange={ov.load} />}
            {tab === "tx" && <TransactionsPanel preset={txPreset} onUser={setUserEmail} onOrder={setOrderId} />}
            {tab === "payments" && <PaymentsPanel onUser={setUserEmail} />}
            {tab === "reconcile" && <ReconcilePanel onUser={setUserEmail} />}
            {tab === "finance" && <FinancePanel goTab={goTab} />}
            {tab === "analytics" && <AnalyticsPanel goTab={goTab} />}
            {tab === "ai" && <AiPanel onUser={setUserEmail} goTab={goTab} />}
            {tab === "security" && <SecurityPanel onUser={setUserEmail} />}
            {tab === "audit" && <AuditPanel onUser={setUserEmail} />}
            {tab === "system" && <SystemPanel />}
            {tab === "settings" && <SettingsPanel onSaved={ov.load} />}
          </div>
        </main>
      </div>

      {userEmail && <UserDrawer email={userEmail} onClose={() => setUserEmail(null)} onOrder={setOrderId} onAllTx={openTx} />}
      {orderId && (
        <Drawer onClose={() => setOrderId(null)} title={`${MARKET_TEXT[lang].orderNo} #${shortId(orderId)}`}>
          <AdminOrder key={orderId} id={orderId} onUser={(email) => (setOrderId(null), setUserEmail(email))} />
          <button type="button" onClick={() => openTx({ orderId })} className="self-end text-[.85rem] text-accent-deep hover:underline">
            {c.viewAllTx}
          </button>
        </Drawer>
      )}
    </div>
  );
}
