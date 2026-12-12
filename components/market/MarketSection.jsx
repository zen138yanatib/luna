"use client";

/* หน้าหลักของ Marketplace — แถบเมนูย่อย (ติดบนตอนเลื่อน) + สลับหน้าตาม route ใน MarketContext */

import { ChevronLeft, Hourglass, LayoutGrid, Package, ShieldCheck, ShoppingCart, Sparkles, Store } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useConfig } from "@/context/ConfigContext";
import { errorText } from "@/lib/marketText";
import { Notice, ScrollRow, StickyBar, hero, useUiText, withViewTransition } from "./ui";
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
const ICON = { browse: LayoutGrid, advisor: Sparkles, cart: ShoppingCart, orders: Package, seller: Store, admin: ShieldCheck };
// หน้าย่อยที่ไม่มีแท็บของตัวเอง — ไฮไลต์แท็บแม่แทน
const PARENT = { product: "browse", shop: "browse", order: "orders" };

function SubNav({ tabs, active, onGo }) {
  const { cart, me } = useMarket();
  const { m } = useMarketText();
  const u = useUiText();
  return (
    // จอกลาง: ปุ่มมุมขวาบนลอยทับ → แถวนี้เว้นที่ขวา (จอใหญ่กว้างพอ ไม่ต้องเว้น)
    <ScrollRow className="-mx-1 -my-2 px-1 py-2 md:mr-[380px] xl:mr-0">
      <nav aria-label={u.marketNav} className="inline-flex gap-1 rounded-full bg-raised/90 p-1 shadow-e1">
        {tabs.map((t) => {
          const Icon = ICON[t];
          const on = active === t;
          const count = t === "cart" ? cart?.count || 0 : 0;
          const pending = t === "seller" && me?.shop?.status === "pending";
          return (
            <button
              key={t}
              type="button"
              onClick={() => onGo(t)}
              aria-current={on ? "page" : undefined}
              className={`relative inline-flex min-h-[40px] flex-none items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm2 font-medium outline-none transition-[background-color,color,box-shadow] duration-200 ${
                on ? "bg-inverse text-on-inverse shadow-e2" : "text-ink-soft hover:bg-hover hover:text-ink"
              }`}
            >
              <Icon aria-hidden="true" className="h-4 w-4 flex-none" strokeWidth={1.9} />
              {m.nav[t]}
              {count > 0 && (
                <>
                  <span aria-hidden="true" className="min-w-[20px] rounded-full bg-[#0369a1] px-1.5 text-center text-caption font-semibold tabular-nums leading-[20px] text-white">
                    {count > 99 ? "99+" : count}
                  </span>
                  <span className="sr-only">{u.cartCount(count)}</span>
                </>
              )}
              {pending && (
                <>
                  <Hourglass aria-hidden="true" className="h-3.5 w-3.5 flex-none text-[#b45309] dark:text-gold" strokeWidth={2} />
                  <span className="sr-only">{u.pendingShop}</span>
                </>
              )}
            </button>
          );
        })}
      </nav>
    </ScrollRow>
  );
}

export default function MarketSection() {
  const { route, go, back } = useMarket();
  const { isAdmin } = useAuth();
  const { m, lang } = useMarketText();
  const { config } = useConfig();
  // แอดมินปิดตลาดชั่วคราว: ผู้ใช้ทั่วไปเหลือแค่ "คำสั่งซื้อ" (ติดตามของที่ซื้อไปแล้วได้)
  const closed = config.marketEnabled === false && !isAdmin;

  const active = PARENT[route.view] || route.view;
  const tabs = closed ? ["orders"] : TOP.filter((t) => t !== "admin" || isAdmin);
  const reachable = !closed || route.view === "orders" || route.view === "order";
  const nav = <SubNav tabs={tabs} active={active} onGo={(t) => go(t)} />;

  // ย้อนจากหน้าสินค้า → รูปสินค้าบินกลับไปหาการ์ดเดิม (View Transitions)
  const goBack = () => {
    const parent = PARENT[route.view];
    if (route.view === "product") {
      hero.id = route.id;
      withViewTransition(() => back(parent));
    } else back(parent);
  };

  const page = {
    browse: <Catalog bar={nav} />,
    advisor: <AdvisorView />,
    product: <ProductView id={route.id} />,
    shop: <ShopView slug={route.id} />,
    cart: <CartView />,
    orders: <OrdersView />,
    order: <OrderDetail id={route.id} />,
    seller: <SellerDashboard />,
    admin: isAdmin ? <AdminMarket /> : null,
  }[route.view];

  const ownBar = route.view === "browse" && reachable;

  return (
    <section className="relative z-[1] mx-auto flex w-full max-w-[1080px] flex-col gap-4 px-5 pb-10 text-left sm:px-8">
      {!ownBar && (
        <StickyBar>
          {nav}
        </StickyBar>
      )}

      {closed && <Notice>{errorText(lang, { status: 503, data: { error: "market_disabled" } })}</Notice>}

      {PARENT[route.view] && reachable && (
        <button
          type="button"
          onClick={goBack}
          className="-ml-2 -mt-1 inline-flex min-h-[40px] items-center gap-1 self-start rounded-full pl-1.5 pr-3.5 text-sm2 font-medium text-ink-soft outline-none transition-colors hover:bg-hover hover:text-ink"
        >
          <ChevronLeft aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} />
          {m.back.replace(/^[^\p{L}]+/u, "")}
        </button>
      )}

      {reachable && page}
    </section>
  );
}
