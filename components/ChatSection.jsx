"use client";

/* แชทกับ AI — บทสนทนาหลายรอบกับ "Selene" ผ่าน backend (/api/ai/chat)
   ประวัติเก็บใน state + sessionStorage (สลับไปเมนูอื่นแล้วกลับมาไม่หาย) และส่งไปทั้งชุดทุกครั้ง
   เลย์เอาต์: กล่องแชทสูงเต็มจอที่เหลือ (วัดจริง) — รายการข้อความเลื่อนในกล่อง ช่องพิมพ์ติดล่างเสมอ */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BriefcaseBusiness,
  Check,
  CircleAlert,
  Clover,
  Copy,
  CornerDownRight,
  Heart,
  MoonStar,
  RotateCw,
  Share2,
  Square,
  SquarePen,
} from "lucide-react";
import { TypeReveal, aiErrorText } from "./AiSection";
import { reducedMotion } from "./fx/motion";
import TokenShort from "./ui/TokenShort";
import { useToast } from "./ui/Toast";
import { Button, IconButton } from "./ui/kit";
import { useApp } from "@/context/AppContext";
import { useAiModel, useConfig } from "@/context/ConfigContext";
import { useWallet } from "@/context/WalletContext";
import { isAbortError, streamChat } from "@/lib/api";
import { CHAT_CARD_IDS, CHAT_COUNTER_AT, CHAT_MAX_CHARS, CHAT_STORE, CHAT_TEXT, historyToSend } from "@/lib/chat";
import { track } from "@/lib/analytics";

const cx = (...a) => a.filter(Boolean).join(" ");

// ไอคอน + สีของการ์ดคำถามแนะนำ (สีอ่อนเป็นพื้น สีเข้มเป็นไอคอน)
const CARD_LOOK = {
  love: { icon: Heart, color: "#d6336c" },
  career: { icon: BriefcaseBusiness, color: "#0284c7" },
  dreams: { icon: MoonStar, color: "#7c4ddf" },
  lucky: { icon: Clover, color: "#0f9488" },
};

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

const buzz = () => {
  try {
    navigator.vibrate?.(10);
  } catch {
    /* บางเบราว์เซอร์ห้ามสั่น — ข้าม */
  }
};

// ตัดเครื่องหมาย markdown ออกตอนกำลังพิมพ์ทีละคำ (ไม่ให้เห็น ** โผล่แล้วหายไป)
const plain = (s) => s.replace(/\*\*/g, "").replace(/^#{1,6}\s+/gm, "").trim();

// ตัวหนา **...** ในบรรทัด
function inline(s) {
  return s.split(/(\*\*[^*\n]+\*\*)/g).map((part, i) =>
    /^\*\*[^*\n]+\*\*$/.test(part) ? (
      <strong key={i} className="font-semibold text-ink">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    )
  );
}

/* จัดรูปแบบข้อความของ Selene แบบเบา ๆ: ย่อหน้า, รายการ (- • 1.), หัวข้อ (#), ตัวหนา
   (backend ขอให้ตอบเป็นข้อความธรรมดา แต่บางครั้งโมเดลยังใส่รายการ/ตัวหนามา) */
const LIST_RE = /^\s*([-*•]|\d+[.)])\s+/;
function RichText({ text }) {
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim());
  return (
    <div className="flex flex-col gap-3">
      {blocks.map((b, i) => {
        const lines = b.split("\n").filter((l) => l.trim());
        if (lines.length && lines.every((l) => LIST_RE.test(l))) {
          const ordered = /^\s*\d/.test(lines[0]);
          const Tag = ordered ? "ol" : "ul";
          return (
            <Tag key={i} className={cx("flex flex-col gap-1.5 pl-5", ordered ? "list-decimal" : "list-disc marker:text-[#d6336c]")}>
              {lines.map((l, j) => (
                <li key={j} className="pl-1">
                  {inline(l.replace(LIST_RE, ""))}
                </li>
              ))}
            </Tag>
          );
        }
        if (lines.length === 1 && /^#{1,6}\s+/.test(lines[0])) {
          return (
            <p key={i} className="font-display font-semibold text-ink">
              {inline(lines[0].replace(/^#{1,6}\s+/, ""))}
            </p>
          );
        }
        return (
          <p key={i} className="whitespace-pre-line">
            {inline(b.trim())}
          </p>
        );
      })}
    </div>
  );
}

function SeleneAvatar({ size = 28, pulse = false }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex flex-none items-center justify-center rounded-full bg-[radial-gradient(circle_at_30%_25%,#4a2d8a,#140c33)] text-[#ffe28a] shadow-[0_4px_14px_-4px_rgba(139,92,246,.6)] ring-1 ring-white/10",
        pulse && "motion-safe:animate-pulse-soft"
      )}
      style={{ width: size, height: size }}
    >
      <MoonStar style={{ width: size * 0.52, height: size * 0.52 }} strokeWidth={2} />
    </span>
  );
}

function TypingDots({ label }) {
  return (
    <div role="status" className="chat-in flex items-center gap-3">
      <SeleneAvatar pulse />
      <span className="flex h-9 items-center gap-1.5 rounded-full bg-hover/70 px-4 text-ink-soft">
        <span className="chat-dot" />
        <span className="chat-dot [animation-delay:.16s]" />
        <span className="chat-dot [animation-delay:.32s]" />
        <span className="sr-only">{label}</span>
      </span>
    </div>
  );
}

function UserMessage({ children, failed, t }) {
  return (
    <div className="chat-in flex flex-col items-end">
      <h3 className="sr-only">{t.you}</h3>
      <div
        className={cx(
          "max-w-[85%] whitespace-pre-wrap break-words rounded-[20px] rounded-br-[6px] border border-[#ec4f80]/15 bg-[#ec4f80]/[.10] px-4 py-2.5 text-left text-body text-ink dark:bg-[#ec4f80]/[.16]",
          failed && "opacity-70"
        )}
      >
        {children}
      </div>
      {failed && (
        <span className="mt-1 flex items-center gap-1 text-caption text-ink-soft">
          <CircleAlert aria-hidden="true" className="h-3.5 w-3.5 text-[#d13438] dark:text-[#ff8a8f]" strokeWidth={2} />
          {t.notSent}
        </span>
      )}
    </div>
  );
}

function AssistantMessage({ text, lang, t, live, revealing, onRevealed, actions, onCopy, onShare, copied }) {
  const typing = live || revealing;
  return (
    <div className="chat-in flex gap-3">
      <SeleneAvatar />
      <div className="min-w-0 flex-1 pt-0.5">
        <h3 className="sr-only">{t.header}</h3>
        {/* ระหว่างพิมพ์ทีละคำ ซ่อนจากโปรแกรมอ่านหน้าจอ — อ่านครั้งเดียวตอนจบผ่าน announcer */}
        <div
          aria-hidden={typing ? "true" : undefined}
          className="break-words text-left text-[1rem] leading-[1.8] text-ink [&>p]:!text-[1rem] [&>p]:!leading-[1.8]"
        >
          {typing ? <TypeReveal text={plain(text)} lang={lang} live={live} onCaughtUp={revealing ? onRevealed : undefined} /> : <RichText text={text} />}
        </div>
        {actions && !typing && (
          <div className="chat-in -ml-2.5 mt-1 flex items-center gap-0.5">
            <IconButton icon={copied ? Check : Copy} label={copied ? t.copied : t.copy} onClick={onCopy} className={copied ? "!text-[#0f8a63] dark:!text-[#4fd1a5]" : ""} />
            <IconButton icon={Share2} label={t.share} onClick={onShare} />
            {copied && (
              <span aria-hidden="true" className="chat-in ml-1 text-caption text-ink-soft">
                {t.copied}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// วัดพื้นที่ที่เหลือของจอ → ตั้งตัวแปร CSS ให้กล่องแชทสูงพอดี (ดู app/styles/chat.css)
// คีย์บอร์ดมือถือเปิด (visualViewport หดมาก) → กล่องสูงเท่าส่วนที่มองเห็น แล้วเลื่อนให้ช่องพิมพ์อยู่เหนือคีย์บอร์ด
function useFitHeight(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const vv = window.visualViewport;
    let raf = 0;
    let kbWas = false;
    const fit = () => {
      raf = 0;
      const vh = vv ? vv.height : window.innerHeight;
      const kb = !!vv && window.innerHeight - vv.height > 140 && window.matchMedia("(pointer: coarse)").matches;
      const top = el.getBoundingClientRect().top + window.scrollY;
      el.style.setProperty("--chat-top", `${Math.round(top)}px`);
      el.style.setProperty("--vvh", `${Math.round(vh)}px`);
      el.dataset.kb = kb ? "1" : "0";
      if (kb && !kbWas) requestAnimationFrame(() => el.scrollIntoView({ block: "end" }));
      kbWas = kb;
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(fit);
    };
    fit();
    const late = setTimeout(schedule, 500); // หลังอนิเมชันเข้าหน้า (transform) จบ วัดอีกรอบ
    window.addEventListener("resize", schedule);
    vv?.addEventListener("resize", schedule);
    // ส่วนหัว/แบนเนอร์ด้านบนเปลี่ยนความสูง (เช่น เปลี่ยนภาษา) → วัดใหม่
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    if (el.parentElement) ro?.observe(el.parentElement);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(late);
      window.removeEventListener("resize", schedule);
      vv?.removeEventListener("resize", schedule);
      ro?.disconnect();
    };
  }, [ref]);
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
  const [failedText, setFailedText] = useState(""); // ข้อความที่ส่งไม่สำเร็จ (กด "ลองอีกครั้ง" ได้)
  const [revealIdx, setRevealIdx] = useState(null); // ข้อความที่ยังพิมพ์ทีละคำไม่จบ
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [announce, setAnnounce] = useState(""); // ให้โปรแกรมอ่านหน้าจออ่านคำตอบครั้งเดียวตอนจบ
  const [touch, setTouch] = useState(false); // จอสัมผัส: Enter = ขึ้นบรรทัด (ส่งด้วยปุ่ม)
  const [away, setAway] = useState(false); // เลื่อนขึ้นไปอ่านข้างบน → โชว์ปุ่มกลับล่างสุด
  const busy = status !== "idle";

  const sectionRef = useRef(null);
  const scrollRef = useRef(null);
  const contentRef = useRef(null);
  const inputRef = useRef(null);
  const inFlight = useRef(false); // กันส่งซ้ำระหว่างรอ (state อัปเดตไม่ทันการกดรัว ๆ)
  const ctrl = useRef(null);
  const stick = useRef(true); // อยู่ล่างสุดอยู่ไหม — ถ้าใช่ เลื่อนตามข้อความใหม่
  const copyTimer = useRef(0);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  useFitHeight(sectionRef);

  // ออกจากหน้าแชทระหว่างรอคำตอบ → ยกเลิกคำขอ (server หยุดเรียก AI)
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      ctrl.current?.abort();
      clearTimeout(copyTimer.current);
    };
  }, []);

  useEffect(() => {
    setMessages(loadHistory());
    setTouch(window.matchMedia("(hover: none) and (pointer: coarse)").matches);
  }, []);

  const toBottom = useCallback((smooth) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth && !reducedMotion() ? "smooth" : "auto" });
  }, []);

  // เนื้อหาสูงขึ้น (ข้อความใหม่ / คำตอบค่อย ๆ พิมพ์) → ตามลงล่าง ถ้าผู้ใช้ไม่ได้เลื่อนขึ้นไปอ่าน
  useEffect(() => {
    const el = contentRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => stick.current && (messagesRef.current.length > 0 || inFlight.current) && toBottom(false));
    ro.observe(el);
    return () => ro.disconnect();
  }, [toBottom]);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 72;
    stick.current = near;
    setAway(!near);
  }

  // ช่องพิมพ์ขยายตามข้อความ 1–6 บรรทัด
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    const max = parseFloat(getComputedStyle(el).lineHeight || "24") * 6 + 16;
    el.style.height = Math.min(el.scrollHeight, max) + "px";
    el.style.overflowY = el.scrollHeight > max ? "auto" : "hidden";
  }, [input]);

  async function send(textArg) {
    const text = (textArg ?? input).trim();
    if (!text || inFlight.current || aiOff) return;
    if (text.length > CHAT_MAX_CHARS) {
      setError(t.tooLong(CHAT_MAX_CHARS));
      return;
    }

    inFlight.current = true;
    buzz();
    setError("");
    setShort(false);
    setFailedText("");
    setAnnounce("");
    setRevealIdx(null);

    const before = messagesRef.current;
    const next = [...before, { role: "user", content: text }];
    setMessages(next);
    if (textArg === undefined) setInput("");
    setStatus("thinking");
    setLive("");
    stick.current = true;
    requestAnimationFrame(() => toBottom(true));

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
      setRevealIdx(stopped ? null : next.length); // พิมพ์ต่อจนครบ (ตำแหน่ง/คีย์เดียวกับตอนสตรีม)
      setAnnounce(plain(reply));
    } else {
      // ไม่ได้คำตอบ → ประวัติกลับเป็นเหมือนเดิม (user/assistant ต้องสลับกัน) แล้วโชว์แถว "ส่งไม่สำเร็จ" + ลองอีกครั้ง
      setMessages(before);
      if (stopped) {
        setInput((cur) => (cur.trim() ? cur : text)); // กดหยุดก่อนได้คำตอบ → คืนข้อความให้แก้แล้วส่งใหม่
      } else {
        setFailedText(text);
        if (!failed) setError(aiErrorText(lang, { status: 500, code: "ai_empty" }));
      }
    }
    setLive("");
    setStatus("idle");
    inFlight.current = false;
    refresh(); // ยอดโทเคนเปลี่ยน (หัก/คืน) → อัปเดตชิปยอดเงิน
    if (!touch) inputRef.current?.focus();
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
    setFailedText("");
    setRevealIdx(null);
    saveHistory([]);
    if (!touch) inputRef.current?.focus();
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

  async function copy(i, text) {
    try {
      await navigator.clipboard.writeText(text);
      buzz();
      setCopiedIdx(i);
      setAnnounce(t.copied);
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      toast({ tone: "error", message: t.copyFailed });
    }
  }

  async function share(i, text) {
    if (navigator.share) {
      try {
        await navigator.share({ title: t.shareTitle, text });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return; // ผู้ใช้ปิดหน้าแชร์เอง
      }
    }
    copy(i, text);
  }

  function onKeyDown(e) {
    // Enter = ส่ง · Shift+Enter = ขึ้นบรรทัด · ระหว่างพิมพ์ด้วย IME อย่าส่ง · จอสัมผัส Enter = ขึ้นบรรทัด
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !touch) {
      e.preventDefault();
      send();
    }
  }

  const empty = messages.length === 0 && !busy && !failedText;
  const lastAssistant = messages.length - 1;
  const showFollow = !busy && !failedText && !error && messages[lastAssistant]?.role === "assistant" && revealIdx === null;
  const count = input.length;
  const showCounter = count >= CHAT_MAX_CHARS * CHAT_COUNTER_AT;
  const canSend = !aiOff && !!input.trim() && !busy;

  return (
    <section ref={sectionRef} aria-label={t.title} className="chat-fit relative z-[1] mx-auto w-full max-w-[1080px] px-3 pb-2 sm:px-8">
      <div className="mx-auto flex h-full w-full max-w-[760px] flex-col overflow-hidden rounded-[24px] bg-card-bg shadow-e2 backdrop-blur-xl">
        {/* แถบเครื่องมือเล็ก ๆ: ชื่อ + โมเดล + เริ่มแชทใหม่ */}
        <div className="flex h-[52px] flex-none items-center gap-2.5 border-b border-line pl-4 pr-2">
          <SeleneAvatar size={26} pulse={busy} />
          <div className="flex min-w-0 flex-1 items-baseline gap-2 text-left">
            <span className="font-display text-h3 text-ink">{t.header}</span>
            <span className="flex items-center gap-1 text-caption text-ink-soft">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10b981]" aria-hidden="true" />
              {t.online}
            </span>
          </div>
          {modelLabel && (
            <span data-chat-model className="max-w-[40%] truncate rounded-full border border-line px-2.5 py-1 text-caption text-ink-soft">
              <span className="sr-only">{t.modelAria} </span>
              {modelLabel}
            </span>
          )}
          {(messages.length > 0 || failedText) && <IconButton icon={SquarePen} label={t.clear} onClick={clearChat} disabled={busy} />}
        </div>

        {/* ข้อความ — คำตอบอ่านผ่าน announcer (aria-live) ครั้งเดียวตอนจบ จึงปิด live ของ log ไว้ไม่ให้อ่านซ้ำ */}
        <div
          ref={scrollRef}
          onScroll={onScroll}
          role="log"
          aria-live="off"
          aria-label={t.header}
          aria-busy={busy}
          tabIndex={0}
          className="relative flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-contain outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#ec4f80]/40"
        >
          <div ref={contentRef} className="mx-auto flex w-full max-w-[720px] flex-1 flex-col gap-6 px-4 py-5 sm:px-6">
            {empty ? (
              <div className="chat-in my-auto flex flex-col items-center text-center sm:py-4">
                <span className="sm:hidden">
                  <SeleneAvatar size={44} />
                </span>
                <span className="hidden sm:block">
                  <SeleneAvatar size={56} />
                </span>
                <h2 className="mt-3 font-display text-h2 text-ink sm:mt-4">{t.welcomeTitle}</h2>
                <p className="mt-1 max-w-[40ch] text-sm2 text-ink-soft">{t.welcomeBody}</p>
                <div className="mt-5 grid w-full max-w-[560px] grid-cols-2 gap-2 sm:mt-6 sm:gap-2.5">
                  {CHAT_CARD_IDS.map((id, i) => {
                    const c = t.cards[i];
                    const look = CARD_LOOK[id];
                    return (
                      <button
                        key={id}
                        type="button"
                        data-chat-card={id}
                        onClick={() => send(c.prompt)}
                        disabled={aiOff}
                        className="group flex min-h-[96px] flex-col items-start gap-2 rounded-[18px] border border-line bg-raised/60 p-3 sm:min-h-[104px] sm:p-3.5 text-left outline-none transition-[transform,background-color,box-shadow] duration-200 ease-out enabled:hover:-translate-y-0.5 enabled:hover:bg-hover enabled:hover:shadow-e2 enabled:active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-55"
                      >
                        <span
                          aria-hidden="true"
                          className="chat-card-icon flex h-8 w-8 items-center justify-center rounded-full"
                          style={{ "--tint": look.color }}
                        >
                          <look.icon className="h-[17px] w-[17px]" strokeWidth={2} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm2 font-semibold text-ink">{c.title}</span>
                          <span className="mt-0.5 line-clamp-2 block text-caption text-ink-soft">{c.sub}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                {messages.map((m, i) =>
                  m.role === "user" ? (
                    <UserMessage key={i} t={t}>
                      {m.content}
                    </UserMessage>
                  ) : (
                    <AssistantMessage
                      key={i}
                      text={m.content}
                      lang={lang}
                      t={t}
                      revealing={revealIdx === i}
                      onRevealed={(done) => done && setRevealIdx((v) => (v === i ? null : v))}
                      actions
                      copied={copiedIdx === i}
                      onCopy={() => copy(i, m.content)}
                      onShare={() => share(i, m.content)}
                    />
                  )
                )}

                {/* คำตอบที่กำลังสตรีม — คีย์เดียวกับตำแหน่งที่จะกลายเป็นข้อความจริง เลยพิมพ์ต่อเนื่องไม่สะดุด */}
                {status === "streaming" && <AssistantMessage key={messages.length} text={live} lang={lang} t={t} live />}
                {status === "thinking" && <TypingDots label={t.thinking} />}

                {failedText && (
                  <UserMessage t={t} failed>
                    {failedText}
                  </UserMessage>
                )}

                {showFollow && (
                  <div className="chat-in -mt-2 flex flex-wrap items-center gap-2 pl-10">
                    <span className="flex items-center gap-1 text-caption text-ink-soft">
                      <CornerDownRight aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
                      {t.followUpLabel}
                    </span>
                    {t.followUps.map((f) => (
                      <button
                        key={f.label}
                        type="button"
                        data-chat-follow
                        onClick={() => send(f.prompt)}
                        disabled={aiOff}
                        className="inline-flex min-h-[40px] items-center rounded-full border border-line bg-raised/70 px-3.5 text-sm2 text-ink outline-none transition-colors duration-200 enabled:hover:bg-hover disabled:opacity-55"
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {(error || short) && (
              <div data-chat-error className="chat-in flex gap-3">
                <span aria-hidden="true" className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-[#e5484d]/[.12] text-[#c62a2f] dark:text-[#ff8a8f]">
                  <CircleAlert className="h-4 w-4" strokeWidth={2} />
                </span>
                <div className="min-w-0 flex-1 rounded-[16px] border border-[#e5484d]/25 bg-[#e5484d]/[.06] px-4 py-3 text-left">
                  {error && (
                    <div role="alert">
                      <p className="text-sm2 font-semibold text-ink">{t.errorTitle}</p>
                      <p className="mt-0.5 text-sm2 text-ink-soft">{error}</p>
                    </div>
                  )}
                  {short && <TokenShort className="!justify-start" />}
                  {failedText && (
                    <Button size="sm" variant="secondary" icon={RotateCw} onClick={() => send(failedText)} className="mt-2.5" disabled={aiOff}>
                      {t.retry}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <p className="sr-only-live" role="status" aria-live="polite">
          {announce}
        </p>

        {/* ช่องพิมพ์ — ติดล่างกล่องเสมอ */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="relative flex-none px-3 pb-2.5 pt-1 sm:px-4"
        >
          {away && (
            <IconButton
              icon={ArrowDown}
              label={t.scrollDown}
              variant="secondary"
              onClick={() => {
                stick.current = true;
                toBottom(true);
              }}
              className="chat-in absolute -top-12 left-1/2 z-[2] -translate-x-1/2"
            />
          )}
          {aiOff && (
            <p id="chat-ai-off" className="mb-2 px-1 text-left text-caption text-ink-soft">
              {ui.aiUnavailable}
            </p>
          )}
          <div className="mx-auto flex max-w-[720px] items-end gap-2 rounded-[22px] border border-line-strong bg-field p-1.5 pl-4 shadow-e1 transition-[box-shadow,border-color] duration-200 focus-within:border-[#ec4f80]/50 focus-within:shadow-[0_0_0_3px_rgba(236,79,128,.18)]">
            <textarea
              ref={inputRef}
              id="chat-input"
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t.placeholder}
              aria-label={t.placeholder}
              aria-describedby={aiOff ? "chat-ai-off" : showCounter ? "chat-counter" : undefined}
              disabled={aiOff}
              maxLength={CHAT_MAX_CHARS}
              enterKeyHint={touch ? "enter" : "send"}
              className="chat-input min-h-[40px] flex-1 resize-none self-center bg-transparent py-2 text-[1rem] leading-[1.5] text-ink outline-none placeholder:text-ink-soft focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            />
            {showCounter && (
              <span
                id="chat-counter"
                className={cx("mb-2.5 flex-none text-caption tabular-nums", count >= CHAT_MAX_CHARS ? "font-semibold text-[#c62a2f] dark:text-[#ff8a8f]" : "text-ink-soft")}
              >
                <span aria-hidden="true">
                  {count}/{CHAT_MAX_CHARS}
                </span>
                <span className="sr-only">{t.counter(count, CHAT_MAX_CHARS)}</span>
              </span>
            )}
            {busy ? (
              <IconButton icon={Square} label={t.stop} variant="inverse" onClick={stop} />
            ) : (
              <IconButton
                icon={ArrowUp}
                label={t.send}
                type="submit"
                variant="primary"
                disabled={!canSend}
                // กดปุ่มแล้วอย่าดึงโฟกัสออกจากช่องพิมพ์ (คีย์บอร์ดมือถือไม่หุบ)
                onMouseDown={(e) => e.preventDefault()}
                className="disabled:!bg-none disabled:bg-line-strong disabled:!text-ink-soft disabled:!opacity-100 disabled:shadow-none"
              />
            )}
          </div>
          <p className="mt-1.5 text-center text-[.72rem] leading-snug text-ink-soft">
            {t.disclaimer}
            {!touch && <span className="hidden md:inline"> · {t.hint}</span>}
          </p>
        </form>
      </div>
    </section>
  );
}
