"use client";

/* =====================================================================
   MarketContext — สถานะร่วมของหน้า Marketplace
   ---------------------------------------------------------------------
   • meta  : หมวดหมู่ / ขีดจำกัด / อัตราค่าคอม (จาก GET /api/market/meta)
   • me    : ร้านของผู้ใช้ปัจจุบัน { isSeller, shop }
   • cart  : ใบเสนอราคาตะกร้าจากเซิร์ฟเวอร์ (ราคาคิดฝั่ง server เสมอ)
   • route : หน้าย่อยที่กำลังเปิด { view, id } — นำทางผ่าน go(view, id)
   ===================================================================== */

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { market } from "@/lib/marketApi";
import { MARKET_TEXT } from "@/lib/marketText";
import { useApp } from "./AppContext";
import { useAuth } from "./AuthContext";
import { track } from "@/lib/analytics";

const MarketContext = createContext(null);

export function MarketProvider({ children }) {
  const { user } = useAuth();
  const [meta, setMeta] = useState(null);
  const [me, setMe] = useState(null);
  const [cart, setCart] = useState(null);
  const [route, setRoute] = useState({ view: "browse", id: null });
  const [trail, setTrail] = useState([]); // ประวัติหน้าที่เปิดมา (ให้ปุ่มกลับย้อนถูกที่)
  // คำทำนายที่ส่งต่อมาจากหน้าดูดวง → หน้าผู้ช่วยเลือกของจะใช้เป็นโจทย์ให้ AI ทันที
  const [advisorSeed, setAdvisorSeed] = useState(null);

  useEffect(() => {
    market.meta().then((r) => r.ok && setMeta(r.data));
  }, []);

  const refreshMe = useCallback(async () => {
    if (!user) return setMe(null);
    const r = await market.me();
    setMe(r.ok ? r.data : null);
  }, [user]);

  const refreshCart = useCallback(async () => {
    if (!user) return setCart(null);
    const r = await market.cart();
    if (r.ok) setCart(r.data);
  }, [user]);

  useEffect(() => {
    refreshMe();
    refreshCart();
  }, [refreshMe, refreshCart]);

  const top = () => typeof window !== "undefined" && window.scrollTo({ top: 0, behavior: "smooth" });
  // แท็บหลัก (ไม่มี id) = เริ่มเส้นทางใหม่ / หน้าย่อย = ต่อท้ายประวัติ
  const go = useCallback(
    (view, id = null) => {
      setTrail((t) => (id === null ? [] : [...t, route].slice(-20)));
      setRoute({ view, id });
      top();
    },
    [route]
  );
  const back = useCallback(
    (fallback = "browse") => {
      setRoute(trail[trail.length - 1] || { view: fallback, id: null });
      setTrail(trail.slice(0, -1));
      top();
    },
    [trail]
  );

  // ตะกร้าคืนใบเสนอราคาใหม่ทั้งใบทุกครั้ง → แทนที่ state ได้เลย
  const cartCall = useCallback(async (p) => {
    const r = await p;
    if (r.ok) setCart(r.data);
    return r;
  }, []);
  const addToCart = useCallback(
    async (id, qty, variantId) => {
      const r = await cartCall(market.addToCart(id, qty, variantId));
      if (r.ok) track("add_to_cart");
      return r;
    },
    [cartCall]
  );
  const removeFromCart = useCallback((id, variantId) => cartCall(market.removeFromCart(id, variantId)), [cartCall]);
  const setCartItems = useCallback((items) => cartCall(market.setCart(items)), [cartCall]);

  return (
    <MarketContext.Provider
      value={{ meta, me, cart, route, go, back, advisorSeed, setAdvisorSeed, refreshMe, refreshCart, addToCart, removeFromCart, setCartItems }}
    >
      {children}
    </MarketContext.Provider>
  );
}

export function useMarket() {
  const ctx = useContext(MarketContext);
  if (!ctx) throw new Error("useMarket must be used inside <MarketProvider>");
  return ctx;
}

export function useMarketText() {
  const { lang } = useApp();
  return { m: MARKET_TEXT[lang] || MARKET_TEXT.en, lang };
}

// ชื่อหมวดตามภาษา (backend ส่ง label ไทยมา ภาษาอื่นแปลงจาก key)
const CATEGORY_I18N = {
  en: { reading: "Personal readings", amulet: "Amulets & charms", worship: "Offerings & altar sets", crystal: "Crystals & lucky stones", tarot_deck: "Tarot & divination tools", ritual: "Rituals & blessings", other: "Other" },
  zh: { reading: "一对一占卜", amulet: "护身符与吉祥物", worship: "供品与祭坛用品", crystal: "水晶与幸运石", tarot_deck: "塔罗与占卜工具", ritual: "仪式与祈福", other: "其他" },
  ja: { reading: "個人鑑定", amulet: "お守り・開運グッズ", worship: "供物・祭壇セット", crystal: "クリスタル・パワーストーン", tarot_deck: "タロット・占い道具", ritual: "儀式・祈祷", other: "その他" },
};
export function categoryLabel(meta, key, lang) {
  if (CATEGORY_I18N[lang]) return CATEGORY_I18N[lang][key] || key;
  return meta?.categories?.find((c) => c.key === key)?.label || key;
}
