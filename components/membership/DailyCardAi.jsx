"use client";

/* AI อ่านไพ่ประจำวัน — สิทธิพิเศษสมาชิก Selene Plus (ฟรีวันละครั้ง) · คนอื่นใช้ได้ในราคา AI ปกติ
   สิทธิ์ฟรีตรวจและจองฝั่ง server (perk: "dailyCard" → chargeAction) — หน้านี้แค่แสดงป้าย "ฟรี" / ราคา */

import { useEffect, useRef, useState } from "react";
import { Crown, Square, WandSparkles } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useAiModel, useConfig } from "@/context/ConfigContext";
import { useWallet } from "@/context/WalletContext";
import { isAbortError, streamReading } from "@/lib/api";
import { BILLING_TEXT } from "@/lib/billing";
import { LANG_META } from "@/lib/i18n";
import { PLUS_TEXT } from "@/lib/plusText";
import { Button } from "../ui/kit";
import TokenShort from "../ui/TokenShort";

function buildPrompt(card, reversed, lang) {
  const langName = (LANG_META[lang] || LANG_META.en).ai;
  const meaning = (reversed ? card.rev : card.up).en;
  return (
    `The querent drew one tarot card as their card of the day: ${card.name.en} (${reversed ? "reversed" : "upright"}) — ${meaning}.\n\n` +
    `Give a short, warm reading in ${langName} about what this card suggests for today: ` +
    `the energy of the day, one thing to embrace and one to be mindful of. Two short paragraphs.`
  );
}

export default function DailyCardAi({ card, reversed }) {
  const { lang } = useApp();
  const { config } = useConfig();
  const { model } = useAiModel();
  const { wallet, refresh } = useWallet();
  const p = PLUS_TEXT[lang];
  const [status, setStatus] = useState("idle"); // idle | thinking | streaming | done | error
  const [text, setText] = useState("");
  const [short, setShort] = useState(false);
  const ctrl = useRef(null);
  useEffect(() => () => ctrl.current?.abort(), []);

  if (config.aiEnabled === false || !wallet) return null;
  const m = wallet.membership || {};
  const freeToday = m.active && !m.dailyPerkUsed && wallet.benefits?.freeDailyCard;
  const busy = status === "thinking" || status === "streaming";

  async function run() {
    if (busy) return;
    const ac = new AbortController();
    ctrl.current = ac;
    setStatus("thinking");
    setText("");
    setShort(false);
    let reply = "";
    try {
      await streamReading(buildPrompt(card, reversed, lang), model, (chunk) => {
        reply += chunk;
        setStatus("streaming");
        setText(reply);
      }, ac.signal, { perk: "dailyCard" });
      setStatus(reply.trim() ? "done" : "error");
      if (!reply.trim()) setText(p.dailyError);
    } catch (err) {
      if (isAbortError(err)) return setStatus(reply ? "done" : "idle");
      setShort(err?.code === "insufficient_tokens");
      setStatus("error");
      setText(err?.code === "insufficient_tokens" ? BILLING_TEXT[lang].notEnough : p.dailyError);
    } finally {
      if (ctrl.current === ac) ctrl.current = null;
      refresh(); // ยอดโทเคน/สิทธิ์ฟรีของวันนี้เปลี่ยน
    }
  }

  return (
    <div className="mt-4 flex w-full max-w-[46ch] flex-col items-center gap-2" data-daily-ai>
      {status !== "idle" && (
        <div aria-live="polite" className="w-full rounded-[18px] bg-ink/[0.035] px-4 py-3 text-left shadow-[0_0_0_1px_var(--line)]">
          <p className="mb-1 text-overline uppercase text-ink-soft">{p.dailyTitle}</p>
          {short ? (
            <TokenShort />
          ) : (
            <p className={`whitespace-pre-line text-body ${status === "error" ? "text-[#b8284a] dark:text-rev" : "text-ink"}`} data-daily-ai-text>
              {text || "…"}
            </p>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {busy ? (
          <Button size="sm" icon={Square} onClick={() => ctrl.current?.abort()}>
            {p.dailyStop}
          </Button>
        ) : (
          <Button size="sm" icon={WandSparkles} onClick={run} data-daily-ai-run>
            {p.dailyAi}
          </Button>
        )}
        {freeToday ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[linear-gradient(135deg,#2d1b69,#4a2a8a)] px-2.5 py-1 text-caption font-semibold text-[#ffd98a]" data-daily-ai-free>
            <Crown aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.2} />
            {p.dailyFree}
          </span>
        ) : wallet.enabled ? (
          <span className="text-caption tabular-nums text-ink-soft">{p.dailyCost(wallet.costs?.ai ?? 0)}</span>
        ) : null}
      </div>
      {!m.active && wallet.enabled && <p className="text-caption text-ink-soft">{p.dailyHint}</p>}
      {m.active && m.dailyPerkUsed && wallet.enabled && status === "idle" && <p className="text-caption text-ink-soft">{p.dailyUsed}</p>}
    </div>
  );
}
