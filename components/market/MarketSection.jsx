"use client";

/* หน้าหลักของ Marketplace — แถบเมนูย่อย + สลับหน้าตาม route ใน MarketContext */

import { useAuth } from "@/context/AuthContext";
import { useConfig } from "@/context/ConfigContext";
import { errorText } from "@/lib/marketText";
import { Notice } from "./ui";
import { useMarket, useMarketText } from "@/context/MarketContext";
import dynamic from "next/dynamic";

const AdminMarket = dynamic(() => import("./AdminMarket"), { ssr: false });
import AdvisorView from "./AdvisorView";
import CartView from "./CartView";
import Catalog from "./Catalog";
import OrdersView, { OrderDetail } from "./OrdersView";
import ProductView, { ShopView } from "./ProductView";
import SellerDashboard from "./SellerDashboard";

const TOP = ["browse", "advisor", "cart", "orders", "seller", "admin"];
// หน้าย่อยที่ไม่มีแท็บของตัวเอง — ไฮไลต์แท็บแม่แทน
const PARENT = { product: "browse", shop: "browse", order: "orders" };

export default function MarketSection() {
  const { route, go, back, cart, me } = useMarket();
  const { isAdmin } = useAuth();
  const { m, lang } = useMarketText();
  const { config } = useConfig();
  // แอดมินปิดตลาดชั่วคราว: ผู้ใช้ทั่วไปเหลือแค่ "คำสั่งซื้อ" (ติดตามของที่ซื้อไปแล้วได้)
  const closed = config.marketEnabled === false && !isAdmin;

  const active = PARENT[route.view] || route.view;
  const tabs = closed ? ["orders"] : TOP.filter((t) => t !== "admin" || isAdmin);
  const reachable = !closed || route.view === "orders" || route.view === "order";

  const page = {
    browse: <Catalog />,
    advisor: <AdvisorView />,
    product: <ProductView id={route.id} />,
    shop: <ShopView slug={route.id} />,
    cart: <CartView />,
    orders: <OrdersView />,
    order: <OrderDetail id={route.id} />,
    seller: <SellerDashboard />,
    admin: isAdmin ? <AdminMarket /> : null,
  }[route.view];

  return (
    <section className="relative z-[1] mx-auto flex w-full max-w-board flex-col gap-4 px-4 pb-8 pt-4 sm:px-5">
      <nav aria-label={m.deckBtn.replace(/^[^\p{L}]+/u, "")} className="flex flex-wrap justify-center gap-1.5">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => go(t)}
            aria-current={active === t ? "page" : undefined}
            className={`relative whitespace-nowrap rounded-full px-4 py-2 text-[.92rem] transition-all ${
              active === t ? "bg-ink text-cream shadow-chip" : "bg-card-bg text-ink-soft shadow-chip hover:text-ink"
            }`}
          >
            {m.nav[t]}
            {t === "cart" && cart?.count > 0 && (
              <span className="ml-1.5 rounded-full bg-accent-fill px-1.5 text-[.74rem] text-white">{cart.count}</span>
            )}
            {t === "seller" && me?.shop?.status === "pending" && <span className="ml-1">⏳</span>}
          </button>
        ))}
      </nav>

      {closed && <Notice>{errorText(lang, { status: 503, data: { error: "market_disabled" } })}</Notice>}

      {PARENT[route.view] && reachable && (
        <button type="button" onClick={() => back(PARENT[route.view])} className="self-start text-[.9rem] text-ink-soft hover:text-accent-deep">
          {m.back}
        </button>
      )}

      {reachable && page}
    </section>
  );
}
