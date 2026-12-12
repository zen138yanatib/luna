"use client";

/* เติมโทเคน (Lab 12): เลือกแพ็กเกจ → วิธีจ่าย → พร้อมเพย์ (QR + เช็คสถานะอัตโนมัติ) / บัตร
   kind="membership" → ซื้อ/ต่ออายุ Selene Plus ด้วยขั้นตอนเดียวกันทุกอย่าง (ส่ง planId แทน packageId)
     Grid = ตัวเลือกแผน · payLabel(pack, money) = ข้อความปุ่ม · paidText = ข้อความเมื่อจ่ายแล้ว · closed = ปิดขาย
   ยอดเงินและโทเคนมาจากเซิร์ฟเวอร์ทั้งหมด · โทเคนเข้ากระเป๋าเมื่อเซิร์ฟเวอร์ยืนยันกับ gateway แล้วเท่านั้น */

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { BILLING_TEXT, formatMoney } from "@/lib/billing";
import { useApp } from "@/context/AppContext";
import { useWallet } from "@/context/WalletContext";
import { useToast } from "./ui/Toast";
import { track } from "@/lib/analytics";
import { CHROME_TEXT } from "@/lib/chromeText";
import { AlertCircle, Check, CheckCircle2, Coins, CreditCard, FlaskConical, Lock, QrCode, RotateCcw, Sparkles } from "lucide-react";
import { Button, Segmented } from "./ui/kit";

const POLL_MS = 3000;
const POLL_MAX_MS = 15 * 60 * 1000; // เช็คสถานะนานสุด 15 นาที (QR หมดอายุไปนานแล้ว) — เกินนี้ให้ผู้ใช้กดเช็คเอง

// แพ็กเกจเป็นการ์ดให้เลือก (aria-pressed) — เลือกแล้วขอบเข้ม + เครื่องหมายถูก
function PackageGrid({ packages, currency, t, value, onPick, disabled, selectedLabel }) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {packages.map((p) => {
        const on = value?.id === p.id;
        return (
          <button
            key={p.id}
            type="button"
            data-pack={p.id}
            aria-pressed={on}
            disabled={disabled}
            onClick={() => {
              navigator.vibrate?.(8);
              onPick(p);
            }}
            className={`relative flex flex-col items-start rounded-[20px] px-4 pb-3.5 pt-4 text-left transition-[box-shadow,background-color,transform] duration-200 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-55 ${
              on ? "bg-raised shadow-[0_0_0_2px_var(--inverse),0_12px_28px_-14px_var(--shadow-strong)]" : "bg-ink/[0.035] shadow-[0_0_0_1px_var(--line)] enabled:hover:bg-ink/[0.06]"
            }`}
          >
            {p.popular && (
              <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-gold/20 px-2 py-px text-[.68rem] font-semibold text-[#7a4a00] dark:text-gold">
                <Sparkles aria-hidden="true" className="h-3 w-3" strokeWidth={2.2} />
                {t.popular}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 font-display text-h2 tabular-nums text-ink">
              <Coins aria-hidden="true" className="h-[18px] w-[18px] text-[#c2850f] dark:text-gold" strokeWidth={2} />
              {p.total.toLocaleString("en-US")}
            </span>
            <span className="mt-0.5 text-sm2 tabular-nums text-ink-soft">{formatMoney(p.amount, currency)}</span>
            <span className="mt-1 h-[1.1rem] text-caption font-medium text-[#0b7a5f] dark:text-ok">{p.bonus > 0 ? t.bonus(p.bonus) : ""}</span>
            {on && (
              <span aria-hidden="true" className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-inverse text-on-inverse">
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
              </span>
            )}
            {on && <span className="sr-only">{selectedLabel}</span>}
          </button>
        );
      })}
    </div>
  );
}

export default function TopupPanel({ kind = "topup", Grid = PackageGrid, payLabel, paidText, closed = false } = {}) {
  const plan = kind === "membership";
  const { lang } = useApp();
  const { refresh } = useWallet();
  const t = BILLING_TEXT[lang];
  const ct = CHROME_TEXT[lang];
  const [method, setMethod] = useState("promptpay");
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
      if (!plan) track("topup_paid");
    }
  }, [pay?.id, pay?.status, plan]);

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
    const r = await api("/api/payments", { method: "POST", auth: true, body: plan ? { planId: pack.id, method, cardToken } : { packageId: pack.id, method, cardToken } });
    inFlight.current = false;
    if (!alive.current) return;
    setBusy(false);
    if (!r.ok) return setErr(errText(r));
    if (!plan) track("topup_started");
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
    if (!cfgErr)
      return (
        <div role="status" aria-label={t.loading} className="grid grid-cols-2 gap-2.5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skel h-[104px] !rounded-[20px]" style={{ "--skel-delay": `${i * 0.08}s` }} />
          ))}
        </div>
      );
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-ink/[0.035] px-4 py-3 text-sm2 text-ink-soft shadow-[0_0_0_1px_var(--line)]">
        <span>{t.loadError}</span>
        <Button size="sm" icon={RotateCcw} onClick={loadCfg}>
          {t.retry}
        </Button>
      </div>
    );
  }
  const open = cfg.methods.length > 0 && !closed;
  const items = (plan ? cfg.plans : cfg.packages) || [];
  const isMock = cfg.provider === "mock";
  // วิธีจ่ายที่ใช้ได้จริงตอนนี้ (บัตรต้องมีตัวเก็บข้อมูลบัตรของ gateway — ตอนนี้มีแค่โหมดทดสอบ)
  const methods = [cfg.methods.includes("promptpay") && "promptpay", cfg.methods.includes("card") && isMock && "card"].filter(Boolean);
  const cur = methods.includes(method) ? method : methods[0];

  return (
    <div className="flex flex-col gap-3">
      {isMock && (
        <p className="flex items-center justify-center gap-2 rounded-full bg-gold/15 px-3 py-1.5 text-center text-caption font-medium text-ink shadow-[0_0_0_1px_rgb(245_177_61/.45)]">
          <FlaskConical aria-hidden="true" className="h-3.5 w-3.5 flex-none text-[#9a5b00] dark:text-gold" strokeWidth={2.2} />
          {t.testMode}
        </p>
      )}
      {!open && (
        <p className="flex items-center gap-2 rounded-[14px] bg-ink/[0.05] px-3.5 py-2.5 text-sm2 text-ink-soft">
          <Lock aria-hidden="true" className="h-4 w-4 flex-none" strokeWidth={2} />
          {t.notOpen}
        </p>
      )}

      {!pay && (
        <>
          <Grid packages={items} currency={cfg.currency} t={t} value={pack} disabled={!open} onPick={setPack} selectedLabel={ct.selected} />

          {open && methods.length > 0 && (
            <div className="mt-1 flex flex-col gap-3">
              {methods.length > 1 && (
                <Segmented
                  label={ct.payMethod}
                  value={cur}
                  onChange={setMethod}
                  className="flex w-full [&>button]:flex-1 [&>button]:justify-center"
                  options={methods.map((m) => ({ id: m, label: ct.methodShort[m], icon: m === "card" ? CreditCard : QrCode }))}
                />
              )}
              {cur === "promptpay" ? (
                <Button variant="primary" size="lg" block icon={QrCode} disabled={!pack || busy} loading={busy} onClick={() => start("promptpay")}>
                  {busy ? t.loading : pack ? (payLabel ? payLabel(pack, formatMoney(pack.amount, cfg.currency)) : t.payFor(formatMoney(pack.amount, cfg.currency), pack.total.toLocaleString("en-US"))) : ct.choosePackage}
                </Button>
              ) : (
                <div className="flex flex-col gap-2">
                  <Button variant="primary" size="lg" block icon={CreditCard} disabled={!pack || busy} loading={busy} onClick={() => start("card", `tokn_mock_${Date.now()}`)}>
                    {pack ? t.testCard : ct.choosePackage}
                  </Button>
                  <Button variant="ghost" size="sm" disabled={!pack || busy} onClick={() => start("card", "tokn_mock_fail")} className="self-center">
                    {t.testCardFail}
                  </Button>
                </div>
              )}
              {err && <p role="alert" className="flex items-center gap-1.5 text-caption font-medium text-[#b8284a] dark:text-rev"><AlertCircle aria-hidden="true" className="h-3.5 w-3.5 flex-none" strokeWidth={2.2} />{err}</p>}
            </div>
          )}
        </>
      )}

      {pay && (
        <div className="flex animate-fade-in flex-col items-center gap-2.5 rounded-[20px] bg-ink/[0.035] p-5 text-center shadow-[0_0_0_1px_var(--line)]">
          {pay.status === "pending" && (
            <>
              {pay.qrUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={pay.qrUrl} alt="PromptPay QR" className="h-52 w-52 rounded-[16px] bg-white p-2.5 shadow-e2" />
              )}
              {pay.authorizeUri && (
                <a href={pay.authorizeUri} className="inline-flex min-h-[44px] items-center rounded-full bg-inverse px-5 font-medium text-on-inverse shadow-e1">
                  3-D Secure →
                </a>
              )}
              <p className="font-display text-title tabular-nums text-ink">{formatMoney(pay.amount, pay.currency)}</p>
              <p className="text-sm2 text-ink-soft">{t.scanQr}</p>
              {stalled ? (
                <Button size="sm" icon={RotateCcw} onClick={() => setPollKey((k) => k + 1)}>
                  {t.retry}
                </Button>
              ) : (
                <p role="status" className="inline-flex items-center gap-2 text-caption text-ink-soft">
                  <span aria-hidden="true" className="h-2 w-2 animate-pulse-soft rounded-full bg-accent-deep" />
                  {t.waiting}
                </p>
              )}
              {pay.expiresAt && <p className="text-caption tabular-nums text-ink-soft">{t.expiresIn(Math.max(0, Math.round((Date.parse(pay.expiresAt) - now) / 60000)))}</p>}
              {isMock && (
                <div className="mt-1 flex flex-wrap justify-center gap-2">
                  <Button size="sm" disabled={busy} onClick={() => simulate("paid")}>
                    {t.simulatePaid}
                  </Button>
                  <Button size="sm" disabled={busy} onClick={() => simulate("failed")}>
                    {t.simulateFail}
                  </Button>
                </div>
              )}
            </>
          )}
          {pay.status === "paid" && (
            <p role="status" className="flex flex-col items-center gap-2 py-2 font-display text-h3 text-ink">
              <CheckCircle2 aria-hidden="true" className="h-10 w-10 text-[#0b7a5f] dark:text-ok" strokeWidth={1.8} />
              {plan ? paidText : t.paidOk(pay.tokens)}
            </p>
          )}
          {pay.status === "failed" && <p role="alert" className="py-2 text-sm2 font-medium text-[#b8284a] dark:text-rev">{t.failedMsg}</p>}
          {pay.status === "expired" && <p role="alert" className="py-2 text-sm2 font-medium text-[#b8284a] dark:text-rev">{t.expiredMsg}</p>}
          {pay.status !== "pending" && (
            <Button size="sm" icon={RotateCcw} onClick={reset}>
              {t.again}
            </Button>
          )}
        </div>
      )}
      {!plan && <p className="text-caption text-ink-soft">{t.gatewayNote}</p>}
    </div>
  );
}
