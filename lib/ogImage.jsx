/* =====================================================================
   ogImage.jsx — รูปพรีวิวเวลาแชร์ลิงก์ (OpenGraph / Twitter) ด้วย next/og
   ---------------------------------------------------------------------
   ใช้โดย app/opengraph-image.jsx, app/shop/[slug]/opengraph-image.jsx, app/product/[id]/opengraph-image.jsx
   • โทนเดียวกับธีมมืดของแอป: กรมท่าเข้ม + วงแสงแมเจนตา/ม่วง + ดวงจันทร์ทอง + เส้นไล่สี
   • ดาว/ประกายวาดด้วย SVG (ไม่พึ่งฟอนต์สัญลักษณ์) — ชื่อสินค้าภาษาไทย/จีน/ญี่ปุ่น
     next/og โหลดฟอนต์ Noto ที่ขาดจาก Google Fonts ให้เองตอนสร้างรูป (ต้องออกเน็ตได้)
   ===================================================================== */

import { ImageResponse } from "next/og";
import { API_BASE } from "./config";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_ALT = "Selene";

const SERVER_API = (process.env.API_INTERNAL_BASE || API_BASE).replace(/\/+$/, "");

function Sparkle({ size = 28, color = "#ffc46b", style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={style}>
      <path d="M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0 Z" fill={color} />
    </svg>
  );
}

function Moon({ size = 120 }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundImage: "radial-gradient(circle at 30% 25%, #3b2470, #120b2e)",
        boxShadow: "0 12px 40px rgba(139,92,246,.55)",
      }}
    >
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24">
        <path d="M15.5 2.5 A10 10 0 1 0 21.5 17 A8 8 0 1 1 15.5 2.5 Z" fill="#ffe28a" />
      </svg>
    </div>
  );
}

function Stars({ value = 0 }) {
  const full = Math.round(value);
  return (
    <div style={{ display: "flex", gap: 6 }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} width={34} height={34} viewBox="0 0 24 24">
          <path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7.1L12 17.3 5.8 21l1.6-7.1L2 9.2l7.1-.6z" fill={i < full ? "#f5b13d" : "rgba(255,255,255,.18)"} />
        </svg>
      ))}
    </div>
  );
}

// รูปสินค้าจาก backend → data URL (เฉพาะ PNG/JPEG ที่ next/og วาดได้) · โหลดไม่ได้ = ไม่ใส่รูป
export async function loadImage(path) {
  if (typeof path !== "string" || !/^\/uploads\/[0-9a-f]{24}\.(png|jpg)$/.test(path)) return null;
  try {
    const res = await fetch(SERVER_API + path, { signal: AbortSignal.timeout(5000), next: { revalidate: 3600 } });
    const type = res.headers.get("content-type") || "";
    if (!res.ok || !/^image\/(png|jpeg)/.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 4 * 1024 * 1024) return null;
    return `data:${type.split(";")[0]};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

const cut = (s, n) => {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};

/* eyebrow: บรรทัดเล็กด้านบน · title: ชื่อใหญ่ · subtitle: บรรทัดรอง
   price: ตัวเลขโทเคน (หรือ null) · rating: { avg, count } · image: data URL */
export function renderOg({ eyebrow = "", title = "Selene", subtitle = "", price = null, rating = null, image = null } = {}) {
  const hasImage = !!image;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          backgroundColor: "#07041a",
          backgroundImage:
            "radial-gradient(55% 60% at 12% 10%, rgba(139,92,246,.45) 0%, transparent 70%), radial-gradient(50% 55% at 90% 15%, rgba(236,72,153,.35) 0%, transparent 70%), radial-gradient(60% 60% at 65% 100%, rgba(168,85,247,.35) 0%, transparent 70%)",
          color: "#f3f0ff",
          fontFamily: "sans-serif",
          padding: 64,
        }}
      >
        <Sparkle size={22} color="#ffffff" style={{ position: "absolute", left: 470, top: 60, opacity: 0.7 }} />
        <Sparkle size={14} color="#ffd1f0" style={{ position: "absolute", left: 980, top: 520, opacity: 0.8 }} />
        <Sparkle size={18} color="#a78bfa" style={{ position: "absolute", left: 120, top: 540, opacity: 0.8 }} />

        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "space-between", paddingRight: hasImage ? 48 : 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <Moon size={84} />
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 44, fontWeight: 700, letterSpacing: -1 }}>Selene</div>
              {eyebrow ? <div style={{ fontSize: 26, color: "#aab0d9" }}>{cut(eyebrow, 48)}</div> : null}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ fontSize: title.length > 40 ? 54 : 68, fontWeight: 700, lineHeight: 1.15, letterSpacing: -1, display: "flex" }}>
              {cut(title, 80)}
            </div>
            {subtitle ? <div style={{ fontSize: 30, color: "#aab0d9", display: "flex" }}>{cut(subtitle, 90)}</div> : null}
            <div style={{ display: "flex", alignItems: "center", gap: 28, marginTop: 6 }}>
              {price !== null ? (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: "12px 28px",
                    borderRadius: 999,
                    backgroundImage: "linear-gradient(120deg, #e65a32 0%, #d63a6c 48%, #7c4ddf 100%)",
                    fontSize: 42,
                    fontWeight: 700,
                    color: "#ffffff",
                  }}
                >
                  <Sparkle size={30} color="#ffe28a" />
                  {Number(price).toLocaleString("en-US")}
                </div>
              ) : null}
              {rating && rating.count > 0 ? (
                <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 30, color: "#aab0d9" }}>
                  <Stars value={rating.avg} />
                  {`${Number(rating.avg).toFixed(1)} (${rating.count})`}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {hasImage ? (
          <div
            style={{
              display: "flex",
              width: 440,
              height: 502,
              borderRadius: 32,
              overflow: "hidden",
              boxShadow: "0 30px 80px rgba(0,0,10,.7)",
              border: "2px solid rgba(255,255,255,.14)",
            }}
          >
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            <img src={image} width={440} height={502} style={{ objectFit: "cover", width: 440, height: 502 }} />
          </div>
        ) : null}

        {/* เส้นไล่สีด้านล่าง — สีเดียวกับ gold-line ของแอป */}
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: 10,
            backgroundImage: "linear-gradient(90deg, #ffc46b, #ff7a59, #ec4f80, #8b5cf6, #38bdf8)",
          }}
        />
      </div>
    ),
    { ...OG_SIZE }
  );
}
