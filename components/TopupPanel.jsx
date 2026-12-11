"use client";

/* เติมโทเคน (Lab 12): เลือกแพ็กเกจ → วิธีจ่าย → พร้อมเพย์ (QR + เช็คสถานะอัตโนมัติ) / บัตร
   ยอดเงินและโทเคนมาจากเซิร์ฟเวอร์ทั้งหมด · โทเคนเข้ากระเป๋าเมื่อเซิร์ฟเวอร์ยืนยันกับ gateway แล้วเท่านั้น */

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { BILLING_TEXT, formatMoney } from "@/lib/billing";
import { useApp } from "@/context/AppContext";
import { useWallet } from "@/context/WalletContext";
import { useToast } from "./ui/Toast";
import { track } from "@/lib/analytics";

const POLL_MS = 3000;
const POLL_MAX_MS = 15 * 60 * 1000; // เช็คสถานะนานสุด 15 นาที (QR หมดอายุไปนานแล้ว) — เกินนี้ให้ผู้ใช้กดเช็คเอง

function PackageGrid({ packages, currency, t, onPick, disabled }) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {packages.map((p) => (
        <button
          key={p.id}
          type="button"
          disabled={disabled}
          onClick={() => onPick(p)}
          className={`relative flex flex-col items-center rounded-[16px] border bg-card-bg px-4 py-4 text-center transition-transform enabled:hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60 ${
            p.popular ? "border-gold shadow-gold-sm" : "border-cream-deep"
          }`}
        >
          {p.popular && <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gold px-2.5 py-[2px] text-[.72rem] font-medium text-[#3a2400]">{t.popular}</span>}
          <span className="font-display text-[1.5rem] leading-none text-ink">{formatMoney(p.amount, currency)}</span>
          <span className="mt-2 text-[.95rem] text-ink">
            <span className="mr-1 text-gold" aria-hidden="true">✦</span>
            <span className="tabular-nums">{p.total.toLocaleString("en-US")}</span>
          </span>
          <span className="mt-0.5 h-[1.1rem] text-[.78rem] text-accent-deep">{p.bonus > 0 ? t.bonus(p.bonus) : ""}</span>
        </button>
      ))}
    </div>
  );
}

export default function TopupPanel() {
  const { lang } = useApp();
  const { refresh } = useWallet();
  const t = BILLING_TEXT[lang];
  const toast = useToast();
  const [cfg, setCfg] = useState(null);
  const [cfgErr, setCfgErr] = useState(false);
  const [pack, setPack] = useState(null);
  const [pay, setPay] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [stalled, setStalled] = useState(false); // เลิกเช็คอัตโนมัติแล้ว (นานเกิน)
  const [pollKey, setPollKey] = useState(0); // กด "ลองใหม่" → เริ่มเช็คอัตโนมัติรอบใหม่
  const inFlight = useRef(false);
  const alive = useRef(true);
  // สถิติแบบรวมยอด: นับ "จ่ายสำเร็จ" ครั้งเดียวต่อรายการ (สถานะ paid มาได้จากหลายทาง: จ่ายทันที / poll / จำลอง)
  const countedPaid = useRef(new Set());
  useEffect(() => {
    if (pay?.status === "paid" && !countedPaid.current.has(pay.id)) {
      countedPaid.current.add(pay.id);
      track("topup_paid");
    }
  }, [pay?.id, pay?.status]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const loadCfg = useCallback(async () => {
    setCfgErr(false);
    const r = await api("/api/payments/config");
    if (!alive.current) return;
    if (r.ok && r.data) setCfg(r.data);
    else setCfgErr(true);
  }, []);
  useEffect(() => {
    loadCfg();
  }, [loadCfg]);

  const errText = (r) => t.errors?.[r?.data?.error] || t.failedMsg;

  const poll = useCallback(
    async (id) => {
      const r = await api(`/api/payments/${id}`, { auth: true });
      if (!alive.current || !r.ok) return;
      setPay((cur) => (cur && cur.id === id ? r.data.payment : cur)); // ผู้ใช้เริ่มรายการใหม่ไปแล้ว → ไม่ทับ
      if (r.data.payment.status === "paid") refresh();
    },
    [refresh]
  );

  // เช็คสถานะทุก 3 วินาทีระหว่างรอจ่าย — หยุดเมื่อแท็บถูกซ่อน และเลิกเมื่อนานเกิน 15 นาที
  useEffect(() => {
    if (pay?.status !== "pending") return;
    setStalled(false);
    const started = Date.now();
    let id = null;
    const tick = () => {
      if (Date.now() - started > POLL_MAX_MS) {
        stop();
        setStalled(true);
        return;
      }
      setNow(Date.now());
      poll(pay.id);
    };
    const begin = () => {
      if (id === null) id = setInterval(tick, POLL_MS);
    };
    const stop = () => {
      clearInterval(id);
      id = null;
    };
    const onVis = () => {
      if (document.hidden) stop();
      else {
        tick(); // กลับมาที่แท็บ (เช่น หลังจ่ายในแอปธนาคาร) → เช็คทันที
        begin();
      }
    };
    if (!document.hidden) begin();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [pay?.id, pay?.status, poll, pollKey]);

  async function start(method, cardToken) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setErr("");
    const r = await api("/api/payments", { method: "POST", auth: true, body: { packageId: pack.id, method, cardToken } });
    inFlight.current = false;
    if (!alive.current) return;
    setBusy(false);
    if (!r.ok) return setErr(errText(r));
    track("topup_started");
    setPay(r.data.payment);
    if (r.data.payment.status === "paid") refresh();
  }

  async function simulate(outcome) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    const r = await api(`/api/payments/${pay.id}/simulate`, { method: "POST", auth: true, body: { outcome } });
    inFlight.current = false;
    if (!alive.current) return;
    setBusy(false);
    if (r.ok) {
      setPay(r.data.payment);
      if (r.data.payment.status === "paid") refresh();
    } else {
      toast({ tone: "error", message: errText(r) });
    }
  }

  const reset = () => {
    setPay(null);
    setPack(null);
    setErr("");
    setStalled(false);
  };

  if (!cfg) {
    if (!cfgErr) return null;
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-cream-deep bg-card-bg px-4 py-3 text-[.88rem] text-ink-soft">
        <span>{t.loadError}</span>
        <button type="button" onClick={loadCfg} className="min-h-[36px] rounded-full border border-cream-deep px-3.5 py-1 text-ink hover:bg-hover">
          {t.retry}
        </button>
      </div>
    );
  }
  const open = cfg.methods.length > 0;
  const isMock = cfg.provider === "mock";

  return (
    <div className="flex flex-col gap-2.5">
      {isMock && <p className="rounded-[12px] border border-dashed border-gold bg-gold/10 px-3 py-1.5 text-center text-[.8rem] text-ink">🧪 {t.testMode}</p>}
      {!open && (
        <p className="flex items-center gap-2 rounded-[12px] border border-cream-deep bg-cream px-3 py-2 text-[.86rem] text-ink-soft">
          <svg className="h-4 w-4 flex-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          {t.notOpen}
        </p>
      )}

      {!pack && <PackageGrid packages={cfg.packages} currency={cfg.currency} t={t} disabled={!open} onPick={setPack} />}

      {pack && !pay && (
        <div className="flex animate-fade-in flex-col gap-2 rounded-[16px] border border-cream-deep bg-card-bg p-4">
          <button type="button" onClick={reset} className="min-h-[36px] self-start text-[.84rem] text-ink-soft hover:text-accent-deep">
            {t.back}
          </button>
          <p className="font-display text-[1.05rem] text-ink">{t.payFor(formatMoney(pack.amount, cfg.currency), pack.total)}</p>
          <p className="text-[.85rem] text-ink-soft">{t.chooseMethod}</p>
          {cfg.methods.includes("promptpay") && (
            <button type="button" disabled={busy} aria-busy={busy} onClick={() => start("promptpay")} className="min-h-[44px] rounded-full bg-accent-grad px-4 py-2.5 text-white shadow-accent disabled:opacity-60">
              {busy ? t.loading : t.methods.promptpay}
            </button>
          )}
          {cfg.methods.includes("card") && isMock && (
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => start("card", `tokn_mock_${Date.now()}`)} className="flex-1 rounded-full border border-cream-deep px-3 py-2 text-[.88rem] text-ink hover:bg-hover">
                💳 {t.testCard}
              </button>
              <button type="button" disabled={busy} onClick={() => start("card", "tokn_mock_fail")} className="rounded-full border border-cream-deep px-3 py-2 text-[.82rem] text-ink-soft hover:bg-hover">
                {t.testCardFail}
              </button>
            </div>
          )}
          {err && <p className="text-[.85rem] text-rev">{err}</p>}
        </div>
      )}

      {pay && (
        <div className="flex animate-fade-in flex-col items-center gap-2 rounded-[16px] border border-cream-deep bg-card-bg p-4 text-center">
          {pay.status === "pending" && (
            <>
              {pay.qrUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={pay.qrUrl} alt="PromptPay QR" className="h-52 w-52 rounded-[12px] border border-cream-deep bg-white p-2" />
              )}
              {pay.authorizeUri && (
                <a href={pay.authorizeUri} className="rounded-full bg-accent-grad px-5 py-2.5 text-white shadow-accent">
                  3-D Secure →
                </a>
              )}
              <p className="font-display text-[1.2rem] text-ink">{formatMoney(pay.amount, pay.currency)}</p>
              <p className="text-[.85rem] text-ink-soft">{t.scanQr}</p>
              {stalled ? (
                <button type="button" onClick={() => setPollKey((k) => k + 1)} className="min-h-[36px] rounded-full border border-cream-deep px-3.5 py-1 text-[.84rem] text-ink hover:bg-hover">
                  {t.retry}
                </button>
              ) : (
                <p role="status" className="animate-pulse-soft text-[.82rem] text-ink-soft">{t.waiting}</p>
              )}
              {pay.expiresAt && <p className="text-[.78rem] text-ink-soft">{t.expiresIn(Math.max(0, Math.round((Date.parse(pay.expiresAt) - now) / 60000)))}</p>}
              {isMock && (
                <div className="mt-1 flex flex-wrap justify-center gap-2">
                  <button type="button" disabled={busy} onClick={() => simulate("paid")} className="rounded-full bg-ok-bg px-3 py-1.5 text-[.82rem] text-ok disabled:opacity-60">
                    {t.simulatePaid}
                  </button>
                  <button type="button" disabled={busy} onClick={() => simulate("failed")} className="rounded-full bg-rev-bg px-3 py-1.5 text-[.82rem] text-rev disabled:opacity-60">
                    {t.simulateFail}
                  </button>
                </div>
              )}
            </>
          )}
          {pay.status === "paid" && <p role="status" className="py-3 font-display text-[1.1rem] text-ok">✓ {t.paidOk(pay.tokens)}</p>}
          {pay.status === "failed" && <p role="alert" className="py-3 text-rev">{t.failedMsg}</p>}
          {pay.status === "expired" && <p role="alert" className="py-3 text-rev">{t.expiredMsg}</p>}
          {pay.status !== "pending" && (
            <button type="button" onClick={reset} className="rounded-full border border-cream-deep px-4 py-1.5 text-[.88rem] text-ink-soft hover:text-ink">
              {t.again}
            </button>
          )}
        </div>
      )}
      <p className="text-[.78rem] italic text-ink-soft">{t.gatewayNote}</p>
    </div>
  );
}
