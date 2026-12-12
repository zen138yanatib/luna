/* แปลงผลดูดวง 1 รายการ (รูปเดียวกับแถวในประวัติ: { type, data, aiText }) → ข้อความ/ข้อมูลที่วาดลงรูปแชร์
   ใช้ทั้งกับผลที่เพิ่งดูเสร็จและรายการในประวัติ — คำนวณคำทำนายใหม่จากข้อมูลตั้งต้น (ไม่ได้เก็บข้อความไว้) */

import { BIRTH_TEXT, computeCode, pickAnimals, shiftCode, ZODIAC } from "@/lib/birthday";
import { CARDS_TEXT } from "@/lib/cardsText";
import { readingPicks, cardFromKey } from "@/lib/historyApi";
import { SHARE_UI_TEXT } from "@/lib/historyText";
import { localeOf, tr } from "@/lib/i18n";
import { analyzePhone, formatPhone, PHONE_TEXT } from "@/lib/phone";
import { SPREAD_LABELS } from "@/lib/tarotDeck";
import { TODAY_TEXT } from "@/lib/todayText";

// สีระดับคู่เลข/เกรด (ตรงกับ components/PhoneSection.jsx)
export const RATING_COLOR = { good: "#0ea371", fair: "#e0951a", neutral: "#94a3b8", bad: "#e5484d" };
export const GRADE_COLOR = { excellent: "#0ea371", good: "#14b8a6", fair: "#e0951a", poor: "#e5484d" };

const AI_EXCERPT = 600;

// เบอร์โทรบนรูปแชร์: ค่าเริ่มต้นซ่อนกลางเบอร์ (081-•••-5678) — ผู้ใช้เลือกแสดงเต็มเองได้
export function maskPhone(digits) {
  const f = formatPhone(digits);
  const parts = f.split("-");
  if (parts.length !== 3) return f;
  return `${parts[0]}-${"•".repeat(parts[1].length)}-${parts[2]}`;
}

// วันที่ "YYYY-MM-DD" → ข้อความตามภาษา (ไม่แปลงเขตเวลา)
export function formatDay(day, lang) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || "");
  if (!m) return "";
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.toLocaleDateString(localeOf(lang), { day: "numeric", month: "long", year: "numeric" });
}

// ผลวันเกิดทั้งหมดจาก { d, m, y, g } (เหมือน components/BirthdaySection.jsx)
export function birthResult(data, lang) {
  const t = BIRTH_TEXT[lang];
  const reading = { day: data.d, month: data.m, year: data.y };
  const c = computeCode(reading.day, reading.month, reading.year);
  const pick = pickAnimals(reading, data.g);
  const shifted = shiftCode(c, pick.pair);
  const parts = [
    { n: c.d1, label: t.yearLabel(tr(ZODIAC[c.zi], lang)) },
    { n: c.d2, label: t.months[reading.month - 1] },
    { n: c.d3, label: t.dayLabel(t.dows[c.dow]) },
  ];
  const bornLine = t.bornLine({ dow: t.dows[c.dow], day: reading.day, month: t.months[reading.month - 1], year: reading.year });
  return { t, c, pick, shifted, parts, bornLine };
}

// การ์ดในผล → [{ card, reversed, label }]
export function entryCards(entry, lang) {
  if (entry.type === "daily") {
    const card = cardFromKey("tarot", entry.data.id);
    return card ? [{ card, reversed: !!entry.data.r, label: "" }] : [];
  }
  if (entry.type !== "tarot" && entry.type !== "poker") return [];
  const picks = readingPicks(entry.type, entry.data);
  const labels = tr(SPREAD_LABELS[picks.length] || SPREAD_LABELS[1], lang);
  return picks.map((p, i) => ({ ...p, label: labels[i] || "" }));
}

const excerpt = (s) => {
  const t = String(s || "").replace(/\s+\n/g, "\n").replace(/\n{2,}/g, "\n").trim();
  return t.length > AI_EXCERPT ? t.slice(0, AI_EXCERPT) : t;
};

/* → spec ของ lib/shareCard.js renderShareCard() + cards (ไว้โหลดรูปหน้าไพ่) + shareText */
export function buildShareSpec(entry, lang, { showNumber = false, host = "" } = {}) {
  const s = SHARE_UI_TEXT[lang];
  const kicker = s.kicker[entry.type] || "";
  const base = { kind: entry.type, lang, kicker, footer: s.footer, host: host || (typeof location !== "undefined" ? location.host : "selene") };
  const shareText = s.shareText(kicker);

  if (entry.type === "phone") {
    const r = analyzePhone(entry.data.n);
    const pt = PHONE_TEXT[lang];
    return {
      shareText,
      cards: [],
      spec: {
        ...base,
        phone: {
          number: showNumber ? formatPhone(r.digits) : maskPhone(r.digits),
          score: r.score,
          scoreLabel: s.scoreLabel,
          grade: pt.grades[r.grade],
          gradeColor: GRADE_COLOR[r.grade],
          counts: r.count,
          colors: RATING_COLOR,
          pairs: r.pairs.map((p) => ({ pair: p.pair, rating: p.rating })),
          pairsLabel: s.pairsLabel,
        },
      },
    };
  }

  if (entry.type === "birthday") {
    const b = birthResult(entry.data, lang);
    return {
      shareText,
      cards: [],
      spec: {
        ...base,
        birth: {
          code: b.c.code,
          codeLabel: b.t.codeLabel,
          parts: b.parts,
          bornLine: b.bornLine,
          animal: { emoji: b.pick.main.emoji, name: tr(b.pick.main.name, lang), desc: tr(b.pick.main.desc, lang) },
          pairLabel: b.t.pairsLabel,
          pair: { emoji: b.pick.pair.emoji, name: tr(b.pick.pair.name, lang) },
          codes: b.shifted.codes,
        },
      },
    };
  }

  // ไพ่ (ทาโรต์ / ไพ่ป๊อก / ไพ่ประจำวัน)
  const cards = entryCards(entry, lang);
  const ct = CARDS_TEXT[lang];
  const dt = TODAY_TEXT[lang];
  const daily = entry.type === "daily";
  const specCards = cards.map(({ card, reversed, label }) => ({
    label,
    name: tr(card.name, lang),
    orient: card.type === "poker" ? null : reversed ? (daily ? dt.reversed : ct.reversed) : daily ? dt.upright : ct.upright,
    reversed: card.type !== "poker" && reversed,
    keywords: String(tr(card.kw, lang) || "").replace(/\s*•\s*/g, " · "),
  }));
  const ai = entry.aiText ? excerpt(entry.aiText) : "";
  const one = cards[0];
  const meaning = cards.length === 1 && one ? tr(one.card.type === "poker" ? one.card.up : one.reversed ? one.card.rev : one.card.up, lang) : "";
  return {
    shareText,
    cards,
    spec: {
      ...base,
      date: daily ? formatDay(entry.data.day, lang) : undefined,
      question: entry.data?.q || undefined,
      cards: specCards,
      quote: ai || undefined,
      text: ai ? undefined : meaning || undefined,
    },
  };
}
