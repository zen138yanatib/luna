"use client";

/* ภาพรวม · คำสั่งซื้อทั้งหมด · ตรวจยอดเงิน */

import { useState } from "react";
import { adminApi } from "@/lib/adminApi";
import { errorText, MARKET_TEXT } from "@/lib/marketText";
import { Button, Card, Loading, Notice, Select, Tokens } from "@/components/market/ui";
import { OrderRow } from "@/components/market/OrdersView";
import UsageOverview from "./UsageOverview";
import { Amount, Stat, useConsoleText } from "./shared";
import { LinkButton, MiniBars, Section, baht, fmtAgo, num, useLoad } from "./kit";

export function OverviewPanel({ goTab, overview }) {
  const { c, lang } = useConsoleText();
  const check = useLoad(() => adminApi.walletCheck(), []);
  const stats = useLoad(() => adminApi.marketStats(), []);
  const ck = check.data;
  const st = stats.data;
  const o = overview.data;

  const queue = o
    ? [
        ["shopsPending", o.queue.shopsPending, ["market", "shops"]],
        ["payoutsPending", o.queue.payoutsPending, ["market", "payouts"], o.queue.payoutsPendingAmount ? <Tokens n={o.queue.payoutsPendingAmount} /> : null],
        ["disputesOpen", o.queue.disputesOpen, ["market", "disputes"]],
        ["reportsOpen", o.queue.reportsOpen, ["market", "reports"]],
        ["reviewReportsOpen", o.queue.reviewReportsOpen || 0, ["market", "reviews"]],
        ["returnsOpen", o.queue.returnsOpen, ["orders"]],
        ["paymentsPending", o.queue.paymentsPending, ["payments"]],
        ["failedLogins", o.kpi.failedLogins24h, ["security"]],
        ["ledger", o.ledgerMismatches, ["reconcile"]],
        ["config", o.configProblems, ["system"]],
      ]
    : [];
  const waiting = queue.filter(([, n]) => n > 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-end gap-2 text-[.8rem] text-ink-soft">
        {o && <span aria-live="polite">{c.updatedAgo(fmtAgo(overview.at, lang))}</span>}
        <Button className="!px-3 !py-1.5" onClick={() => (overview.load(), check.load(), stats.load())} disabled={overview.loading}>
          {c.refresh}
        </Button>
      </div>
      <Notice type="error">{overview.err}</Notice>

      {o?.flags.maintenance && (
        <button type="button" onClick={() => goTab("settings")} className="text-left">
          <Notice type="error">
            🛠 {c.maintenanceOn} <span className="underline">{c.editSettings}</span>
          </Notice>
        </button>
      )}

      <Section title={c.attention}>
        {!o ? (
          <Loading text={c.loading} rows={2} />
        ) : waiting.length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-2.5">
            {waiting.map(([key, n, dest, sub]) => (
              <button
                key={key}
                type="button"
                onClick={() => goTab(...dest)}
                className="flex items-center justify-between gap-3 rounded-2xl border border-gold/60 bg-gold/10 p-3.5 text-left transition-colors hover:bg-gold/20"
              >
                <span className="flex flex-col">
                  <span className="text-[.86rem] text-ink">{c.q[key]}</span>
                  {sub && <span className="text-[.76rem] text-ink-soft">{sub}</span>}
                </span>
                <span className="font-display text-[1.5rem] tabular-nums text-ink">{num(n)}</span>
              </button>
            ))}
          </div>
        ) : (
          <Notice type="ok">{c.allClear}</Notice>
        )}
      </Section>

      <Section title={c.kpis}>
        {o ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5">
            {[
              ["users", num(o.kpi.users), "users"],
              ["newUsers7d", num(o.kpi.newUsers7d), "users"],
              ["active24h", num(o.kpi.active24h), "users"],
              ["aiToday", num(o.kpi.aiToday), "ai"],
              ["readingsToday", num(o.kpi.readingsToday)],
              ["revenue30d", baht(o.kpi.revenue30d), "payments"],
              ["suspended", num(o.kpi.suspended), "users"],
              ["unverified", num(o.kpi.unverified), "users"],
            ].map(([key, value, dest]) => {
              const body = (
                <>
                  <span className="block font-display text-[1.45rem] tabular-nums text-ink">{value}</span>
                  <span className="text-[.8rem] text-ink-soft">{c.k[key]}</span>
                </>
              );
              const cls = "rounded-2xl border border-cream-deep bg-card-bg p-3.5 text-center";
              return dest ? (
                <button key={key} type="button" onClick={() => goTab(dest)} className={`${cls} transition-colors hover:bg-hover`}>
                  {body}
                </button>
              ) : (
                <div key={key} className={cls}>
                  {body}
                </div>
              );
            })}
          </div>
        ) : (
          <Loading text={c.loading} rows={2} />
        )}
      </Section>

      {o && (
        <Section title={c.trends}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-2.5">
            <MiniBars title={c.s.activeUsers} values={o.series.activeUsers} start={o.series.start} total={o.series.activeUsers[13]} />
            <MiniBars title={c.s.signups} values={o.series.signups} start={o.series.start} />
            <MiniBars title={c.s.readings} values={o.series.readings} start={o.series.start} />
            <MiniBars title={c.s.ai} values={o.series.ai} start={o.series.start} />
            <MiniBars title={c.s.revenue} values={o.series.revenue} start={o.series.start} format={baht} />
          </div>
        </Section>
      )}

      {o && (
        <Section title={c.flagsTitle} actions={<LinkButton onClick={() => goTab("settings")} className="text-[.85rem] !text-accent-deep">{c.editSettings}</LinkButton>}>
          <div className="flex flex-wrap gap-2">
            {Object.entries(o.flags).map(([k, v]) => {
              const bad = k === "maintenance" ? v : k === "announcement" || k === "billingEnabled" ? null : !v;
              return (
                <span
                  key={k}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[.82rem] ${
                    bad ? "border-rev bg-rev-bg text-rev" : "border-cream-deep bg-card-bg text-ink"
                  }`}
                >
                  <span aria-hidden="true">{v ? "●" : "○"}</span>
                  {c.flag[k]}: <b>{v ? c.on : c.off}</b>
                </span>
              );
            })}
          </div>
        </Section>
      )}

      <Section title={c.moneyHealth}>
        <Notice type="error">{check.err || stats.err}</Notice>
        {ck && (
          <button type="button" onClick={() => goTab("reconcile")} className="text-left">
            <Notice type={ck.ok ? "ok" : "error"}>{ck.ok ? c.ledgerOk : c.ledgerBad(ck.mismatches.length)}</Notice>
          </button>
        )}
        {ck && st ? (
          <div className="flex flex-wrap gap-2.5">
            <Stat label={c.walletsTotal} value={<Tokens n={ck.totals.wallets} />} />
            <Stat label={c.escrowTotal} value={<Tokens n={st.money.escrowHeld} />} />
            <Stat label={c.shopsTotal} value={<Tokens n={ck.totals.shops} />} />
            <Stat label={c.feesTotal} value={<Tokens n={ck.totals.platformFees} />} tone="text-ok" />
            <Stat label={c.pendingTopups} value={ck.totals.pendingTopups} />
          </div>
        ) : (
          <Loading text={c.loading} />
        )}
      </Section>

      <Section title={c.usage}>
        <UsageOverview />
      </Section>
    </div>
  );
}

export function OrdersPanel({ onOrder }) {
  const { c, lang } = useConsoleText();
  const mt = MARKET_TEXT[lang];
  const [status, setStatus] = useState("");
  const { data, err } = useLoad(() => adminApi.orders(status), [status]);
  return (
    <div className="flex flex-col gap-3">
      <Select className="sm:w-64" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">{c.allStatuses}</option>
        {Object.entries(mt.status).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </Select>
      <Notice type="error">{err}</Notice>
      {!data ? (
        <Loading text={c.loading} />
      ) : !data.orders.length ? (
        <p className="py-6 text-center italic text-ink-soft">{c.noOrders}</p>
      ) : (
        data.orders.map((o) => (
          <div key={o.id} className="flex flex-col gap-0.5">
            <OrderRow o={o} onOpen={() => onOrder(o.id)} />
            <span className="pl-3 text-left text-[.75rem] text-ink-soft">
              👤 {o.buyerEmail} · escrow: {o.escrow.status}
            </span>
          </div>
        ))
      )}
    </div>
  );
}

export function ReconcilePanel({ onUser }) {
  const { c } = useConsoleText();
  const check = useLoad(() => adminApi.walletCheck(), []);
  const stats = useLoad(() => adminApi.marketStats(), []);
  const ck = check.data;
  const money = stats.data?.money;

  return (
    <div className="flex flex-col gap-4 text-left">
      <p className="text-[.9rem] text-ink-soft">{c.reconcileIntro}</p>
      <Notice type="error">{check.err || stats.err}</Notice>
      {!ck ? (
        <Loading text={c.loading} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Notice type={ck.ok ? "ok" : "error"}>{ck.ok ? c.allMatch : c.ledgerBad(ck.mismatches.length)}</Notice>
            <span className="text-[.82rem] text-ink-soft">{c.checkedN(ck.checked)}</span>
            <Button
              onClick={() => {
                check.load();
                stats.load();
              }}
            >
              {c.recheck}
            </Button>
          </div>
          {!ck.ok && (
            <div className="overflow-x-auto rounded-[14px] border border-rev bg-card-bg">
              <table className="w-full border-collapse text-[.86rem]">
                <thead>
                  <tr className="text-[.76rem] text-ink-soft">
                    <th className="border-b border-cream-deep px-3 py-2 text-left">{c.colAccount}</th>
                    <th className="border-b border-cream-deep px-3 py-2 text-right">{c.colActual}</th>
                    <th className="border-b border-cream-deep px-3 py-2 text-right">{c.colExpected}</th>
                    <th className="border-b border-cream-deep px-3 py-2 text-right">{c.colDiff}</th>
                  </tr>
                </thead>
                <tbody>
                  {ck.mismatches.map((m) => (
                    <tr key={m.account}>
                      <td className="border-b border-cream-deep px-3 py-2">
                        {m.kind === "wallet" ? (
                          <button type="button" onClick={() => onUser(m.account.slice(5))} className="text-ink hover:text-accent-deep hover:underline">
                            👤 {m.label}
                          </button>
                        ) : (
                          <span className="text-ink">🏪 {m.label}</span>
                        )}
                      </td>
                      <td className="border-b border-cream-deep px-3 py-2 text-right tabular-nums">{m.balance.toLocaleString("en-US")}</td>
                      <td className="border-b border-cream-deep px-3 py-2 text-right tabular-nums">{m.ledger.toLocaleString("en-US")}</td>
                      <td className="border-b border-cream-deep px-3 py-2 text-right">
                        <Amount n={m.diff} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {money && (
        <Card className="flex flex-col gap-3 p-4">
          <h4 className="font-display text-ink">{c.marketFlow}</h4>
          <Notice type={money.balanced ? "ok" : "error"}>
            <Tokens n={money.held} /> − <Tokens n={money.refunded} /> = <Tokens n={money.held - money.refunded} />
            {money.balanced ? "  ✓" : "  ✗"}
          </Notice>
          <div className="grid grid-cols-2 gap-2 text-[.88rem] sm:grid-cols-3">
            {[
              [c.flowHeld, money.held],
              [c.flowRefunded, money.refunded],
              [c.flowEscrow, money.escrowHeld],
              [c.flowShops, money.shopBalances],
              [c.flowPayoutsPending, money.payoutsPending],
              [c.flowPayoutsPaid, money.payoutsPaid],
              [c.flowFees, money.fees],
            ].map(([label, n]) => (
              <div key={label} className="flex items-center justify-between gap-2 rounded-[12px] bg-surface-soft px-3 py-2">
                <span className="text-ink-soft">{label}</span>
                <Tokens n={n} className="text-ink" />
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
