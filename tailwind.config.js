/** @type {import('tailwindcss').Config} */

// โทเคนสีที่ "เปลี่ยนตามธีม" ถูกประกาศเป็น CSS variable ใน app/globals.css
// (:root = ธีมสว่าง, html.dark = ธีมมืด) แล้วอ้างถึงจากที่นี่
// ส่วนสีที่คงที่ทั้งสองธีม (accent / gold) ใส่เป็น hex ตรง ๆ เพื่อให้ใช้ opacity modifier
// อย่าง bg-gold/15 ได้
module.exports = {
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
        accent: "#e8b4a0",
        "accent-deep": "#d99a86",
        gold: "#d8b66a",
        "poker-red": "#d97b7b",
        // เปลี่ยนตามธีม
        cream: "var(--cream)",
        "cream-deep": "var(--cream-deep)",
        "card-bg": "var(--card-bg)",
        ink: "var(--ink)",
        "ink-soft": "var(--ink-soft)",
        field: "var(--field)",
        "front-bg": "var(--front-bg)",
        "front-border": "var(--front-border)",
        "pos-label": "var(--pos-label-bg)",
        "pip-black": "var(--pip-black)",
        ok: "var(--ok)",
        "ok-bg": "var(--ok-bg)",
        rev: "var(--rev)",
        "rev-bg": "var(--rev-bg)",
        hover: "var(--hover-surface)",
      },
      fontFamily: {
        // ฟอนต์ละตินไม่มีสระ/พยัญชนะไทย เบราว์เซอร์จึงตกไปใช้ฟอนต์ไทยที่ต่อท้ายเองทีละอักขระ
        // (แทนกฎ body.th ... { font-family } ทั้งชุดของ style.css เดิม)
        display: ["var(--font-playfair)", "var(--font-trirong)", "serif"],
        body: ["var(--font-garamond)", "var(--font-noto-thai)", "serif"],
      },
      backgroundImage: {
        page: "var(--page-bg)",
        surface: "var(--surface)",
        "surface-soft": "var(--surface-soft)",
        "deck-back": "var(--deck-back)",
        "animal-on": "var(--animal-on)",
        "mark-core": "var(--auth-mark-core)",
        shoot: "var(--shoot-bg)",
        "accent-grad": "linear-gradient(135deg, #e8b4a0 0%, #d99a86 100%)",
        "auth-bg":
          "radial-gradient(circle at 22% 14%, #574a42 0%, transparent 52%), radial-gradient(circle at 80% 84%, #454150 0%, transparent 48%), linear-gradient(160deg, #3a332f 0%, #272431 100%)",
        "gold-line":
          "linear-gradient(90deg, transparent, #d8b66a, #e8b4a0, #d8b66a, transparent)",
        halo: "conic-gradient(from 0deg, transparent, rgba(216,182,106,.55), transparent, rgba(232,180,160,.55), transparent)",
        "card-glow":
          "radial-gradient(circle, rgba(232,180,160,.3), transparent 70%)",
        "poker-glow":
          "radial-gradient(circle, rgba(216,182,106,.18), transparent 70%)",
        "daybar": "linear-gradient(180deg, #d8b66a 0%, #d99a86 100%)",
        "bar-tarot": "linear-gradient(90deg, #d99a86, #c97e68)",
        "bar-poker": "linear-gradient(90deg, #d8b66a, #c69a3c)",
        "bar-birthday": "linear-gradient(90deg, #a7b98a, #86a05b)",
        dots: "var(--dots-bg)",
      },
      boxShadow: {
        chip: "0 6px 16px var(--shadow)",
        deck: "0 6px 18px var(--shadow)",
        pile: "0 6px 14px var(--shadow)",
        "pile-hover": "0 16px 28px var(--shadow)",
        card: "0 10px 26px var(--shadow)",
        shuffle: "0 10px 24px var(--shadow)",
        form: "0 12px 30px var(--shadow)",
        modal: "0 18px 50px rgba(107,91,77,.35)",
        popover: "0 16px 40px rgba(107,91,77,.32)",
        "auth-card":
          "0 22px 60px rgba(107,91,77,.32), 0 0 0 1px rgba(255,255,255,.5) inset, 0 0 46px rgba(216,182,106,.18)",
        accent: "0 4px 12px rgba(217,154,134,.4)",
        "accent-lg": "0 8px 22px rgba(217,154,134,.45)",
        "accent-xl": "0 12px 26px rgba(217,154,134,.55)",
        "accent-btn": "0 8px 20px rgba(217,154,134,.4)",
        "accent-btn-hover": "0 12px 24px rgba(217,154,134,.5)",
        gold: "0 3px 10px rgba(216,182,106,.45)",
        "gold-sm": "0 3px 9px rgba(216,182,106,.4)",
        "gold-md": "0 4px 12px rgba(216,182,106,.4)",
        "gold-lg": "0 8px 20px rgba(216,182,106,.35)",
        art: "0 6px 16px rgba(107,91,77,.35)",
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
              "0 0 22px rgba(247,230,184,.7), 0 0 44px rgba(216,182,106,.4)",
          },
          "50%": {
            opacity: "1",
            transform: "translateY(-6px) scale(1.06)",
            textShadow:
              "0 0 34px rgba(247,230,184,.95), 0 0 66px rgba(216,182,106,.6)",
          },
        },
        twinkleFloat: {
          "0%,100%": { opacity: "0", transform: "translateY(10px) scale(.7)" },
          "50%": { opacity: ".9", transform: "translateY(-10px) scale(1)" },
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
        "pop-in-fast": "popIn .2s cubic-bezier(.34,1.4,.5,1) both",
        "pop-in-slow": "popIn .4s cubic-bezier(.34,1.4,.5,1) both",
        halo: "spinHalo 6s linear infinite",
        drift: "drift 20s ease-in-out infinite",
        moon: "moonGlow 5s ease-in-out infinite",
        float: "twinkleFloat 7s ease-in-out infinite",
        astar: "astarTwinkle 4.2s ease-in-out infinite",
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
