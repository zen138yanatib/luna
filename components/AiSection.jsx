"use client";

/* คำทำนายจาก AI — ส่งไพ่ที่เปิดได้ไปให้ backend (/api/ai/interpret) แล้วสตรีมข้อความกลับมา
   API key อยู่ฝั่ง server ผู้ใช้จึงไม่ต้องกรอกเอง */

import { useState } from "react";
import { useApp } from "@/context/AppContext";
import { streamReading } from "@/lib/api";
import { SPREAD_LABELS } from "@/lib/tarotDeck";

// สร้างคำอธิบายไพ่ที่เปิดได้ เพื่อส่งให้ Claude วิเคราะห์
function buildPrompt(picks, deck, lang) {
  const labels = SPREAD_LABELS[picks.length][lang];
  const deckName = deck === "poker" ? "playing-card (cartomancy)" : "tarot";
  const lines = picks.map((item, i) => {
    const c = item.card;
    const meaning = (item.reversed ? c.rev : c.up).en;
    const orient = c.type === "poker" ? "" : item.reversed ? " (reversed)" : " (upright)";
    return `${i + 1}. [${labels[i]}] ${c.name.en}${orient} — ${meaning}`;
  });
  const langName = lang === "th" ? "Thai" : "English";
  return (
    `A querent has drawn a ${deckName} spread. The cards are:\n\n` +
    lines.join("\n") +
    `\n\nGive a warm, encouraging fortune reading in ${langName}. ` +
    `Weave the cards together into one flowing story (don't just list them), ` +
    `relate each card to its position, and end with one gentle piece of guidance. ` +
    `Keep it to about 3 short paragraphs.`
  );
}

export default function AiSection({ picks, deck }) {
  const { lang, t, aiModel } = useApp();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hasRead, setHasRead] = useState(false);

  async function interpret() {
    if (busy) return;

    if (!picks.length) {
      setOpen(true);
      setLoading(false);
      setText(t.aiNoCards);
      return;
    }

    setBusy(true);
    setOpen(true);
    setLoading(true);
    setText(t.aiThinking + " …");

    let first = true;
    try {
      await streamReading(buildPrompt(picks, deck, lang), aiModel, (chunk) => {
        if (first) {
          setText("");
          setLoading(false);
          first = false;
        }
        setText((prev) => prev + chunk);
      });
      if (first) {
        setLoading(false);
        setText(t.aiError);
      }
    } catch (err) {
      setLoading(false);
      setText(t.aiError + "\n(" + err.message + ")");
    } finally {
      setBusy(false);
      setHasRead(true);
    }
  }

  return (
    <section className="relative z-[1] mx-auto max-w-reading px-5 pb-5">
      <button
        type="button"
        onClick={interpret}
        disabled={busy}
        className="mx-auto block rounded-full border-2 border-gold bg-card-bg px-[30px] py-3 font-display text-[1.1rem] text-ink shadow-deck [transition:transform_.15s_ease,box-shadow_.2s_ease,background_.2s_ease] enabled:hover:-translate-y-0.5 enabled:hover:bg-hover disabled:cursor-default disabled:opacity-60"
      >
        {hasRead && open ? t.aiReadAgain : t.aiButton}
      </button>

      {open && (
        <div className="mx-auto mt-[18px] rounded-[20px] border border-cream-deep bg-surface-soft px-[22px] py-5 text-left shadow-card">
          <div className="mb-3 flex items-center justify-between gap-2.5 border-b border-dashed border-gold pb-2.5">
            <span className="font-display text-[1.1rem] text-accent-deep">{t.aiBoxTitle}</span>
          </div>
          <div
            className={`whitespace-pre-wrap text-[1.05rem] leading-[1.7] ${
              loading ? "italic text-ink-soft" : "text-ink"
            }`}
          >
            {text}
          </div>
        </div>
      )}
    </section>
  );
}
