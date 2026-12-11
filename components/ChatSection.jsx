"use client";

/* แชทกับ AI — บทสนทนาหลายรอบกับ "Selene" ผ่าน backend (/api/ai/chat)
   ประวัติเก็บใน state + sessionStorage (สลับไปเมนูอื่นแล้วกลับมาไม่หาย) และส่งไปทั้งชุดทุกครั้ง */

import { useEffect, useRef, useState } from "react";
import { Thinking, TypeReveal, aiErrorText } from "./AiSection";
import TokenShort from "./ui/TokenShort";
import { useToast } from "./ui/Toast";
import { useApp } from "@/context/AppContext";
import { useAiModel, useConfig } from "@/context/ConfigContext";
import { useWallet } from "@/context/WalletContext";
import { isAbortError, streamChat } from "@/lib/api";
import { CHAT_MAX_CHARS, CHAT_STORE, CHAT_TEXT, historyToSend } from "@/lib/chat";
import { track } from "@/lib/analytics";

function loadHistory() {
  try {
    const v = JSON.parse(sessionStorage.getItem(CHAT_STORE) || "[]");
    return Array.isArray(v) ? v.filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string") : [];
  } catch {
    return [];
  }
}
function saveHistory(messages) {
  try {
    sessionStorage.setItem(CHAT_STORE, JSON.stringify(messages));
  } catch {
    /* โหมดส่วนตัว / พื้นที่เต็ม — ไม่เป็นไร */
  }
}

function MoonAvatar({ pulse }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-8 w-8 flex-none items-center justify-center rounded-full bg-[radial-gradient(circle_at_30%_25%,#3b2470,#120b2e)] text-[1rem] text-[#ffe28a] shadow-[0_4px_14px_rgba(139,92,246,.4)] ${pulse ? "animate-pulse-soft" : ""}`}
    >
      ☾
    </span>
  );
}

function Bubble({ role, children }) {
  const mine = role === "user";
  return (
    <div className={`flex animate-fade-in-lg items-end gap-2 ${mine ? "justify-end" : "justify-start"}`}>
      {!mine && <MoonAvatar />}
      <div
        className={`max-w-[85%] whitespace-pre-wrap break-words px-4 py-2.5 text-left text-[1rem] leading-[1.7] ${
          mine
            ? "rounded-[20px] rounded-br-[6px] bg-accent-grad text-white shadow-accent"
            : "rounded-[20px] rounded-bl-[6px] border border-cream-deep bg-surface-soft text-ink shadow-card"
        }`}
      >
        {children}
      </div>
    </div>
  );
}

export default function ChatSection() {
  const { lang, t: ui } = useApp();
  const { refresh } = useWallet();
  const { config } = useConfig();
  const { model: aiModel, label: modelLabel } = useAiModel();
  const toast = useToast();
  const t = CHAT_TEXT[lang];
  const aiOff = config.aiEnabled === false;

  const [messages, setMessages] = useState([]); // [{role, content}] เฉพาะที่ตอบเสร็จแล้ว
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("idle"); // idle | thinking | streaming
  const [live, setLive] = useState(""); // คำตอบที่กำลังสตรีม
  const [error, setError] = useState("");
  const [short, setShort] = useState(false); // โทเคนไม่พอ → โชว์ปุ่มเติมโทเคน
  const busy = status !== "idle";

  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const inFlight = useRef(false); // กันส่งซ้ำระหว่างรอ (state อัปเดตไม่ทันการกดรัว ๆ)
  const ctrl = useRef(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  // ออกจากหน้าแชทระหว่างรอคำตอบ → ยกเลิกคำขอ (server หยุดเรียก AI)
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      ctrl.current?.abort();
    };
  }, []);

  useEffect(() => setMessages(loadHistory()), []);

  // เลื่อนลงล่างสุดเมื่อมีข้อความใหม่ (เลื่อนเฉพาะกล่องแชท ไม่ใช่ทั้งหน้า)
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, live, status, error]);

  // ช่องพิมพ์ขยายตามข้อความ (สูงสุด ~5 บรรทัด)
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 140) + "px";
  }, [input]);

  async function send(textArg) {
    const text = (textArg ?? input).trim();
    if (!text || inFlight.current || aiOff) return;
    if (text.length > CHAT_MAX_CHARS) return setError(t.tooLong(CHAT_MAX_CHARS));

    inFlight.current = true;
    setError("");
    setShort(false);

    const before = messagesRef.current;
    const next = [...before, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setStatus("thinking");
    setLive("");

    const ac = new AbortController();
    ctrl.current = ac;
    track("ai_chat_sent");
    let reply = "";
    let stopped = false;
    let failed = false;
    try {
      // ค่าใช้จ่ายถูกหักฝั่ง server (ห้ามเรียก charge("chat") ซ้ำ)
      await streamChat(historyToSend(next), aiModel, (chunk) => {
        reply += chunk;
        setStatus("streaming");
        setLive(reply);
      }, ac.signal);
    } catch (err) {
      if (isAbortError(err)) {
        stopped = true; // กดหยุด — เก็บส่วนที่ได้มาแล้วไว้
      } else {
        reply = "";
        failed = true;
        if (err?.code === "insufficient_tokens") setShort(true);
        else setError(err?.code === "ai_disabled" ? ui.aiUnavailable : aiErrorText(lang, err));
      }
    } finally {
      if (ctrl.current === ac) ctrl.current = null;
    }

    // คอมโพเนนต์ถูกถอดไปแล้ว (ออกจากหน้าแชท) → ไม่ต้องอัปเดตอะไร
    if (!alive.current) {
      inFlight.current = false;
      refresh();
      return;
    }

    if (reply.trim()) {
      const done = [...next, { role: "assistant", content: reply.trim() }];
      setMessages(done);
      saveHistory(done);
    } else {
      // ไม่ได้คำตอบ → เอาข้อความคืนช่องพิมพ์ ให้ประวัติยังสลับ user/assistant ถูกต้อง
      setMessages(before);
      setInput(text);
      if (!stopped && !failed) setError(aiErrorText(lang, { status: 500, code: "ai_empty" }));
    }
    setLive("");
    setStatus("idle");
    inFlight.current = false;
    refresh(); // ยอดโทเคนเปลี่ยน (หัก/คืน) → อัปเดตชิปยอดเงิน
    inputRef.current?.focus();
  }

  // หยุดคำตอบที่กำลังมา — ส่วนที่ได้แล้วยังเก็บเป็นข้อความของ Selene
  function stop() {
    ctrl.current?.abort();
  }

  // เริ่มแชทใหม่ — ไม่ถามยืนยัน แต่มีปุ่ม "เลิกทำ" ในแถบแจ้งเตือนแทน
  function clearChat() {
    if (busy) return;
    const prev = messagesRef.current;
    setMessages([]);
    setError("");
    setShort(false);
    saveHistory([]);
    inputRef.current?.focus();
    toast({
      message: t.cleared,
      action: {
        label: ui.undo,
        onClick: () => {
          setMessages(prev);
          saveHistory(prev);
        },
      },
    });
  }

  function onKeyDown(e) {
    // Enter = ส่ง · Shift+Enter = ขึ้นบรรทัด · ระหว่างพิมพ์ภาษาไทยด้วย IME อย่าส่ง
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  }

  const empty = messages.length === 0 && !busy;

  return (
    <section className="relative z-[1] mx-auto mt-6 max-w-reading animate-fade-in-lg px-5 pb-10">
      <div className="flex h-[min(68dvh,640px)] min-h-[420px] flex-col overflow-hidden rounded-[22px] border border-cream-deep bg-surface shadow-form supports-[height:1dvh]:h-[min(68dvh,640px)]">
        {/* หัวกล่อง */}
        <div className="flex items-center gap-3 border-b border-cream-deep px-4 py-3">
          <MoonAvatar pulse={busy} />
          <div className="flex-1 text-left leading-tight">
            <div className="font-display text-[1.05rem] font-semibold text-ink">{t.header}</div>
            <div className="flex items-center gap-1.5 text-[.78rem] text-ink-soft">
              <span className="h-1.5 w-1.5 rounded-full bg-[#0ea371]" aria-hidden="true" />
              {t.online} · {modelLabel}
            </div>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={clearChat}
              disabled={busy}
              className="min-h-[40px] rounded-full px-3 py-1.5 text-[.84rem] text-ink-soft transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
            >
              <span aria-hidden="true">↺ </span>
              {t.clear}
            </button>
          )}
        </div>

        {/* ข้อความ */}
        {/* role="log" อ่านเฉพาะข้อความที่ "เพิ่มเข้ามา" — คำตอบที่กำลังสตรีมถูกซ่อนจากโปรแกรมอ่านหน้าจอ
            แล้วค่อยอ่านทีเดียวตอนกลายเป็นข้อความที่ตอบเสร็จ */}
        <div ref={scrollRef} role="log" aria-label={t.header} tabIndex={0} className="flex flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-4">
          <Bubble role="assistant">{t.greeting}</Bubble>

          {empty && (
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {t.suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  disabled={aiOff}
                  className="min-h-[40px] rounded-full border border-cream-deep bg-card-bg px-3.5 py-1.5 text-[.88rem] text-ink shadow-chip transition-transform enabled:hover:-translate-y-px disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {messages.map((m, i) => (
            <Bubble key={i} role={m.role}>
              {m.content}
            </Bubble>
          ))}

          {status === "thinking" && (
            <div className="flex items-end gap-2">
              <MoonAvatar pulse />
              <div className="w-[min(85%,320px)] rounded-[20px] rounded-bl-[6px] border border-cream-deep bg-surface-soft px-4 py-3 shadow-card">
                <Thinking label={t.thinking} />
              </div>
            </div>
          )}
          {status === "streaming" && (
            <div aria-hidden="true">
              <Bubble role="assistant">
                <TypeReveal text={live} lang={lang} live />
              </Bubble>
            </div>
          )}

          {error && (
            <p role="alert" className="mx-auto max-w-[90%] rounded-[12px] border border-[#e5484d]/40 bg-[#e5484d]/10 px-3 py-2 text-center text-[.9rem] text-ink">
              {error}
            </p>
          )}
          {short && <TokenShort className="mx-auto max-w-[90%]" />}
        </div>

        {/* ช่องพิมพ์ */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="border-t border-cream-deep bg-card-bg px-3 py-3"
        >
          {aiOff && (
            <p id="chat-ai-off" className="mb-2 px-1 text-left text-[.84rem] text-ink-soft">
              {ui.aiUnavailable}
            </p>
          )}
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t.placeholder}
              aria-label={t.placeholder}
              aria-describedby={aiOff ? "chat-ai-off" : undefined}
              disabled={aiOff}
              maxLength={CHAT_MAX_CHARS}
              className="max-h-[140px] min-h-[44px] flex-1 resize-none rounded-[16px] border border-cream-deep bg-field px-4 py-[10px] text-[1rem] leading-[1.5] text-ink transition-shadow placeholder:text-ink-soft focus:shadow-[0_0_0_3px_rgba(236,79,128,.25)] disabled:cursor-not-allowed disabled:opacity-60"
            />
            {busy ? (
              <button
                type="button"
                onClick={stop}
                aria-label={ui.aiStop}
                title={ui.aiStop}
                className="flex h-11 w-11 flex-none items-center justify-center rounded-full border border-cream-deep bg-card-bg text-ink shadow-chip transition-transform hover:-translate-y-0.5 active:scale-95"
              >
                <span aria-hidden="true" className="block h-3.5 w-3.5 rounded-[3px] bg-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={aiOff || !input.trim()}
                aria-label={t.send}
                className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-accent-grad text-white shadow-accent-btn transition-transform enabled:hover:-translate-y-0.5 enabled:active:scale-95 disabled:opacity-40"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </button>
            )}
          </div>
          <p className="mt-1.5 hidden px-1 text-left text-[.74rem] text-ink-soft sm:block">{t.hint}</p>
        </form>
      </div>
      <p className="mt-3 text-[.78rem] text-ink-soft">{t.disclaimer}</p>
    </section>
  );
}
