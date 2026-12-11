/** @type {import('tailwindcss').Config} */

// สีที่มาจาก CSS variable (ค่าอาจเป็น rgba อยู่แล้ว) ใส่ /opacity ตรง ๆ ไม่ได้ —
// Tailwind จะไม่สร้างสีให้เลย แล้วเส้นขอบตกไปใช้สีตัวหนังสือ (เส้นขาวจ้าในธีมมืด)
// จึงผสมด้วย color-mix แทน: border-cream-deep/60 = สีเดิมจางลงเหลือ 60%
const themed = (v) => ({ opacityValue }) =>
  // ไม่มี /opacity (Tailwind ส่ง var(--tw-…-opacity) มา) → ใช้สีเดิมตรง ๆ
  opacityValue === undefined || opacityValue === "1" || String(opacityValue).startsWith("var(")
    ? v
    : `color-mix(in srgb, ${v} calc(${opacityValue} * 100%), transparent)`;

// โทเคนสีที่ "เปลี่ยนตามธีม" ถูกประกาศเป็น CSS variable ใน app/globals.css
// (:root = ธีมสว่าง, html.dark = ธีมมืด) แล้วอ้างถึงจากที่นี่
// ส่วนสีที่คงที่ทั้งสองธีม (accent / gold) ใส่เป็น hex ตรง ๆ เพื่อให้ใช้ opacity modifier
// อย่าง bg-gold/15 ได้
module.exports = {
  // hover: ทำงานเฉพาะอุปกรณ์ที่มีเมาส์ — บน iPhone/iPad แตะแล้วปุ่มไม่ค้างสถานะ hover (ลอยค้าง/เปลี่ยนสีค้าง)
  future: { hoverOnlyWhenSupported: true },
  darkMode: "class",
  content: [
    "./app/**/*.{js,jsx}",
    "./components/**/*.{js,jsx}",
    "./context/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      colors: {
        // คงที่ทั้งสองธีม
        accent: "#ff8fa3",
        // ค่ามาจาก --accent-deep-rgb (เข้มขึ้นในธีมสว่างให้ตัวหนังสือขาวบนพื้นนี้ผ่าน WCAG) และยังใช้ /opacity ได้
        "accent-deep": "rgb(var(--accent-deep-rgb) / <alpha-value>)",
        // พื้นทึบใต้ตัวหนังสือขาว (ค่าเดียวทั้งสองธีม — คอนทราสต์ 4.69:1)
        "accent-fill": "rgb(var(--accent-fill-rgb) / <alpha-value>)",
        gold: "#f5b13d",
        violet: "#8b5cf6",
        sky: "#38bdf8",
        mint: "#2dd4bf",
        coral: "#ff7a59",
        "poker-red": "#e5484d",
        // เปลี่ยนตามธีม
        cream: themed("var(--cream)"),
        "cream-deep": themed("var(--cream-deep)"),
        "card-bg": themed("var(--card-bg)"),
        ink: themed("var(--ink)"),
        "ink-soft": themed("var(--ink-soft)"),
        field: themed("var(--field)"),
        "front-bg": themed("var(--front-bg)"),
        "front-border": themed("var(--front-border)"),
        "pos-label": themed("var(--pos-label-bg)"),
        "pip-black": themed("var(--pip-black)"),
        ok: themed("var(--ok)"),
        "ok-bg": themed("var(--ok-bg)"),
        rev: themed("var(--rev)"),
        "rev-bg": themed("var(--rev-bg)"),
        hover: themed("var(--hover-surface)"),
        // ระบบดีไซน์ v2
        line: themed("var(--line)"),
        "line-strong": themed("var(--line-strong)"),
        raised: themed("var(--raised)"),
        inverse: themed("var(--inverse)"),
        "on-inverse": themed("var(--on-inverse)"),
        nav: themed("var(--nav-bg)"),
      },
      // สเกลตัวอักษร (ไทยต้องการระยะบรรทัดมากกว่าละติน — สระบน/ล่าง)
      fontSize: {
        display: ["clamp(2rem, 4.4vw, 3.1rem)", { lineHeight: "1.2", letterSpacing: "-0.02em", fontWeight: "600" }],
        title: ["clamp(1.5rem, 2.6vw, 1.85rem)", { lineHeight: "1.3", letterSpacing: "-0.01em", fontWeight: "600" }],
        h2: ["1.2rem", { lineHeight: "1.4", fontWeight: "600" }],
        h3: ["1.04rem", { lineHeight: "1.45", fontWeight: "600" }],
        body: ["0.97rem", { lineHeight: "1.65" }],
        sm2: ["0.875rem", { lineHeight: "1.55" }],
        caption: ["0.8rem", { lineHeight: "1.45" }],
        overline: ["0.72rem", { lineHeight: "1.3", letterSpacing: "0.08em", fontWeight: "600" }],
      },
      spacing: {
        sidebar: "248px",
        rail: "84px",
      },
      fontFamily: {
        // ฟอนต์ละตินไม่มีสระ/พยัญชนะไทย เบราว์เซอร์จึงตกไปใช้ฟอนต์ไทยที่ต่อท้ายเองทีละอักขระ
        // (แทนกฎ body.th ... { font-family } ทั้งชุดของ style.css เดิม)
        // อักษรจีน/ญี่ปุ่น: ใช้ฟอนต์ของระบบที่เลือกตามภาษา (--font-cjk ใน globals.css) — ไม่โหลดเว็บฟอนต์ CJK หลาย MB
        display: ["var(--font-display)", "var(--font-thai)", "var(--font-cjk)", "system-ui", "sans-serif"],
        body: ["var(--font-body)", "var(--font-thai)", "var(--font-cjk)", "system-ui", "sans-serif"],
      },
      backgroundImage: {
        page: "var(--page-bg)",
        surface: "var(--surface)",
        "surface-soft": "var(--surface-soft)",
        // แผงลอย/หน้าต่าง — ทึบเกือบเต็ม ไม่ให้สีพื้นหลังที่เบลอซึมจนหน้าต่างดูขุ่น
        popover: "var(--popover-bg)",
        "deck-back": "var(--deck-back)",
        "animal-on": "var(--animal-on)",
        "mark-core": "var(--auth-mark-core)",
        shoot: "var(--shoot-bg)",
        // จุดเริ่ม/กลางเข้มขึ้นจากเดิม (#ff7a59 / #ec4f80) ให้ตัวหนังสือขาวบนปุ่มอ่านง่ายขึ้น โทนเดิม
        "accent-grad": "linear-gradient(120deg, #e65a32 0%, #d63a6c 48%, #7c4ddf 100%)",
        "meteor-grad": "linear-gradient(90deg, #ffc46b, #ff7a59, #ec4f80, #8b5cf6, #38bdf8)",
        "auth-bg": "var(--auth-bg)",
        "gold-line":
          "linear-gradient(90deg, transparent, #ff7a59, #ec4f80, #8b5cf6, #38bdf8, transparent)",
        halo: "conic-gradient(from 0deg, #ff7a59, #ec4f80, #8b5cf6, #38bdf8, #2dd4bf, #ffc46b, #ff7a59)",
        "card-glow":
          "radial-gradient(circle, rgba(236,79,128,.32), transparent 70%)",
        "poker-glow":
          "radial-gradient(circle, rgba(139,92,246,.24), transparent 70%)",
        "daybar": "linear-gradient(180deg, #ffc46b 0%, #ec4f80 55%, #8b5cf6 100%)",
        "bar-tarot": "linear-gradient(90deg, #ec4f80, #8b5cf6)",
        "bar-poker": "linear-gradient(90deg, #ffc46b, #ff7a59)",
        "bar-birthday": "linear-gradient(90deg, #2dd4bf, #38bdf8)",
        "bar-phone": "linear-gradient(90deg, #a78bfa, #ec4f80)",
        dots: "var(--dots-bg)",
      },
      boxShadow: {
        // ระดับความสูง v2: เส้นขอบบาง + เงานุ่ม (แทนขอบกระจกขาวจ้า)
        e1: "0 1px 2px var(--shadow), 0 0 0 1px var(--line)",
        e2: "0 10px 28px -12px var(--shadow-strong), 0 0 0 1px var(--line)",
        e3: "0 28px 64px -20px var(--shadow-strong), 0 0 0 1px var(--line)",
        chip: "0 8px 24px var(--shadow), inset 0 0 0 1px var(--glass-edge)",
        deck: "0 10px 30px var(--shadow), inset 0 0 0 1px var(--glass-edge)",
        pile: "0 6px 14px var(--shadow)",
        "pile-hover": "0 16px 28px var(--shadow)",
        card: "0 18px 44px var(--shadow), inset 0 0 0 1px var(--glass-edge)",
        shuffle: "0 10px 24px var(--shadow)",
        form: "0 18px 44px var(--shadow), inset 0 0 0 1px var(--glass-edge)",
        modal: "0 30px 80px var(--shadow-strong), inset 0 0 0 1px var(--glass-edge)",
        popover: "0 20px 50px var(--shadow-strong), inset 0 0 0 1px var(--glass-edge)",
        "auth-card":
          "0 30px 80px var(--shadow-strong), inset 0 0 0 1px var(--glass-edge), 0 0 70px rgba(236,79,128,.22)",
        accent: "0 6px 18px rgba(236,79,128,.38)",
        "accent-lg": "0 10px 28px rgba(236,79,128,.42)",
        "accent-xl": "0 14px 34px rgba(236,79,128,.5)",
        "accent-btn": "0 10px 26px rgba(236,79,128,.4), 0 2px 0 rgba(255,255,255,.25) inset",
        "accent-btn-hover": "0 16px 34px rgba(139,92,246,.45), 0 2px 0 rgba(255,255,255,.25) inset",
        gold: "0 4px 14px rgba(245,177,61,.45)",
        "gold-sm": "0 3px 10px rgba(245,177,61,.4)",
        "gold-md": "0 5px 16px rgba(245,177,61,.4)",
        "gold-lg": "0 10px 26px rgba(245,177,61,.35)",
        art: "0 10px 26px var(--shadow-strong)",
        thumb: "0 2px 5px rgba(0,0,0,.2)",
        star: "var(--star-shadow)",
      },
      dropShadow: {
        shoot: "var(--shoot-drop)",
      },
      borderRadius: {
        card: "24px",
      },
      keyframes: {
        twinkleStar: {
          "0%,100%": { opacity: "0", transform: "scale(.3)" },
          "50%": { opacity: "1", transform: "scale(1)" },
        },
        sparkle: {
          "0%,100%": { opacity: "0", transform: "scale(.4) rotate(0deg)" },
          "50%": { opacity: ".95", transform: "scale(1) rotate(180deg)" },
        },
        shootL: {
          "0%": { opacity: "0", transform: "rotate(35deg) translateX(-160px)" },
          "4%": { opacity: "1" },
          "22%,100%": {
            opacity: "0",
            transform: "rotate(35deg) translateX(380px)",
          },
        },
        shootR: {
          "0%": { opacity: "0", transform: "rotate(145deg) translateX(-160px)" },
          "4%": { opacity: "1" },
          "22%,100%": {
            opacity: "0",
            transform: "rotate(145deg) translateX(380px)",
          },
        },
        dealIn: {
          "0%": {
            opacity: "0",
            transform: "translateY(-110px) rotate(-22deg) scale(.55)",
          },
          "55%": {
            opacity: "1",
            transform: "translateY(12px) rotate(5deg) scale(1.04)",
          },
          "100%": {
            opacity: "1",
            transform: "translateY(0) rotate(0) scale(1)",
          },
        },
        btnWiggle: {
          "0%,100%": { transform: "rotate(0)" },
          "25%": { transform: "rotate(-3deg) scale(1.03)" },
          "75%": { transform: "rotate(3deg) scale(1.03)" },
        },
        pulse2: {
          "0%,100%": { transform: "scale(1)", opacity: ".85" },
          "50%": { transform: "scale(1.12)", opacity: "1" },
        },
        fadeIn: { from: { opacity: "0" }, to: { opacity: "1" } },
        menuIn: {
          from: { opacity: "0", transform: "translateY(-6px) scale(.96)" },
          to: { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        popIn: {
          from: { opacity: "0", transform: "translateY(12px) scale(.96)" },
          to: { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        spinHalo: { to: { transform: "rotate(360deg)" } },
        drift: {
          "0%,100%": { transform: "translate(0,0) scale(1)" },
          "33%": { transform: "translate(42px,30px) scale(1.12)" },
          "66%": { transform: "translate(-32px,22px) scale(.94)" },
        },
        moonGlow: {
          "0%,100%": {
            opacity: ".9",
            transform: "translateY(0) scale(1)",
            textShadow:
              "0 0 22px rgba(255,236,200,.8), 0 0 44px rgba(236,79,128,.45)",
          },
          "50%": {
            opacity: "1",
            transform: "translateY(-6px) scale(1.06)",
            textShadow:
              "0 0 34px rgba(255,236,200,1), 0 0 70px rgba(139,92,246,.6)",
          },
        },
        twinkleFloat: {
          "0%,100%": { opacity: "0", transform: "translateY(10px) scale(.7)" },
          "50%": { opacity: ".9", transform: "translateY(-10px) scale(1)" },
        },
        meteor: {
          "0%": { opacity: "0", transform: "rotate(var(--angle,-32deg)) translateX(0)" },
          "6%": { opacity: "1" },
          "28%": { opacity: "0", transform: "rotate(var(--angle,-32deg)) translateX(var(--dist,-120vw))" },
          "100%": { opacity: "0", transform: "rotate(var(--angle,-32deg)) translateX(var(--dist,-120vw))" },
        },
        aurora: {
          "0%,100%": { transform: "translate3d(0,0,0) scale(1)" },
          "33%": { transform: "translate3d(6vw,4vh,0) scale(1.15)" },
          "66%": { transform: "translate3d(-5vw,6vh,0) scale(.92)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "0% 50%" },
          "100%": { backgroundPosition: "200% 50%" },
        },
        dotTwinkle: {
          "0%,100%": { opacity: "var(--dot-min,.35)" },
          "50%": { opacity: "var(--dot-max,.8)" },
        },
        astarTwinkle: {
          "0%,100%": { opacity: "0", transform: "scale(.35)" },
          "50%": { opacity: "1", transform: "scale(1)" },
        },
      },
      animation: {
        twinkle: "twinkleStar 3.4s ease-in-out infinite",
        sparkle: "sparkle 4.5s ease-in-out infinite",
        "shoot-l": "shootL 6s ease-in infinite",
        "shoot-r": "shootR 6.5s ease-in infinite",
        "deal-in": "dealIn .6s cubic-bezier(.34,1.45,.5,1) both",
        wiggle: "btnWiggle .39s ease-in-out 2",
        "pulse-soft": "pulse2 2.4s ease-in-out infinite",
        "pulse-slow": "pulse2 2.6s ease-in-out infinite",
        "fade-in": "fadeIn .2s ease",
        "fade-in-md": "fadeIn .3s ease",
        "fade-in-lg": "fadeIn .4s ease",
        "fade-in-fan": "fadeIn .5s ease",
        "pop-in": "popIn .25s cubic-bezier(.34,1.4,.5,1) both",
        "menu-in": "menuIn .18s cubic-bezier(.2,.9,.3,1.2) both",
        "pop-in-fast": "popIn .2s cubic-bezier(.34,1.4,.5,1) both",
        "pop-in-slow": "popIn .4s cubic-bezier(.34,1.4,.5,1) both",
        halo: "spinHalo 6s linear infinite",
        drift: "drift 20s ease-in-out infinite",
        moon: "moonGlow 5s ease-in-out infinite",
        float: "twinkleFloat 7s ease-in-out infinite",
        astar: "astarTwinkle 4.2s ease-in-out infinite",
        meteor: "meteor var(--dur,9s) cubic-bezier(.3,.1,.6,1) infinite",
        aurora: "aurora 26s ease-in-out infinite",
        shimmer: "shimmer 8s linear infinite",
        "dot-twinkle": "dotTwinkle 6s ease-in-out infinite",
      },
      transitionTimingFunction: {
        flip: "cubic-bezier(.4,.1,.2,1)",
        fan: "cubic-bezier(.2,.7,.2,1)",
        check: "cubic-bezier(.34,1.5,.5,1)",
      },
      maxWidth: {
        board: "980px",
        picker: "940px",
        reading: "640px",
        admin: "720px",
      },
    },
  },
  plugins: [],
};
