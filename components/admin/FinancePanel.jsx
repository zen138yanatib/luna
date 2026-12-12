"use client";

/* รายงานการเงินรายเดือน — เลือกเดือน · ตัวเลขสำคัญ · หนี้สินคงค้าง · สถานะตรวจยอด · แนวโน้ม 12 เดือน · ดาวน์โหลด CSV
   ตัวเลขทั้งหมดมาจาก GET /api/admin/finance (คำนวณจาก ledger ฝั่งเซิร์ฟเวอร์) — หน้านี้แค่จัดวาง */

import { useState } from "react";
import { adminApi, downloadFinanceCsv } from "@/lib/adminApi";
import { OPS_TEXT } from "@/lib/adminOpsText";
import { PLUS_ADMIN_TEXT } from "@/lib/plusText";
import { localeOf } from "@/lib/i18n";
import { Button, Card, Input, Loading, Notice, Tokens } from "@/components/market/ui";
import { Stat, useConsoleText } from "./shared";
import { BarList, MiniBars, Section, baht, fmtWhen, num, useLoad } from "./kit";

const monthNow = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const GRID = "flex flex-wrap gap-2.5";

export default function FinancePanel({ goTab }) {
  const { c, lang } = useConsoleText();
  const f = (OPS_TEXT[lang] || OPS_TEXT.en).fin;
  const pf = (PLUS_ADMIN_TEXT[lang] || PLUS_ADMIN_TEXT.en).fin;
  const pn = (PLUS_ADMIN_TEXT[lang] || PLUS_ADMIN_TEXT.en).planName;
  const [month, setMonth] = useState(monthNow());
  const [exporting, setExporting] = useState(false);
  const [exportErr, setExportErr] = useState("");
  const rep = useLoad(() => adminApi.finance(month), [month]);
  const d = rep.data;

  const monthLabel = (key) => {
    const [y, m] = key.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(localeOf(lang), { month: "short", year: "2-digit" });
  };
  const tok = (n) => `✦ ${num(n)}`;

  async function exportCsv() {
    setExporting(true);
    setExportErr("");
    const ok = await downloadFinanceCsv({ month: d?.month || month, lang });
    setExporting(false);
    if (!ok) setExportErr(f.exportFail);
  }

  const trend = d?.trend || [];
  const labels = trend.map((t) => monthLabel(t.month));
  const series = (k) => trend.map((t) => t[k]);
  const plans = d?.membership ? Object.entries(d.membership.byPlan).map(([key, v]) => ({ key, label: `${pn[key] || key} · ${v.count}`, value: v.baht })) : [];
  const providers = d ? Object.entries(d.topups.byProvider).map(([key, v]) => ({ key, label: `${f.providers[key] || key} · ${v.count}`, value: v.baht })) : [];

  return (
    <div className="flex flex-col gap-5 text-left">
      <p className="text-[.9rem] text-ink-soft">{f.intro}</p>
      <Card className="flex flex-wrap items-end gap-3 p-3">
        <label className="flex flex-col gap-1 text-[.82rem] text-ink-soft">
          {f.month}
          <Input type="month" value={month} max={monthNow()} onChange={(e) => e.target.value && setMonth(e.target.value)} className="sm:w-48" />
        </label>
        {d?.current && <span className="pb-2 text-[.82rem] text-ink-soft">{f.current}</span>}
        <div className="ml-auto flex flex-wrap gap-2">
          <Button onClick={rep.load} disabled={rep.loading}>
            {c.refresh}
          </Button>
          <Button variant="primary" onClick={exportCsv} disabled={exporting || !d}>
            {exporting ? c.working : f.download}
          </Button>
        </div>
      </Card>
      <Notice type="error">{rep.err || exportErr}</Notice>

      {!d ? (
        <Loading text={c.loading} />
      ) : (
        <>
          <button type="button" onClick={() => goTab?.("reconcile")} className="text-left" aria-label={`${f.recon}: ${f.openRecon}`}>
            <Notice type={d.reconciliation.ok ? "ok" : "error"}>
              <b>{f.recon}:</b>{" "}
              {d.reconciliation.walletsOk ? f.reconOk : f.reconBad(d.reconciliation.mismatches)}
              {!d.reconciliation.marketBalanced && ` · ${f.marketBad}`} <span className="underline">{f.openRecon}</span>
            </Notice>
          </button>

          <Section title={f.revenue}>
            <div className={GRID}>
              <Stat label={f.revenue} value={baht(d.topups.baht)} tone="text-ok" />
              <Stat label={f.topups} value={num(d.topups.count)} sub={tok(d.topups.tokens)} />
            </div>
            <Card className="p-3">
              <p className="mb-2 text-[.82rem] text-ink-soft">{f.byProvider}</p>
              <BarList rows={providers} format={baht} empty={f.noProviders} />
            </Card>
          </Section>

          {d.membership && (
            <Section title={pf.title}>
              <div className={GRID}>
                <Stat label={pf.revenue} value={baht(d.membership.baht)} tone="text-ok" />
                <Stat label={pf.purchases} value={num(d.membership.count)} />
                <Stat label={pf.memberGrants} value={<Tokens n={d.promo.memberGrants} />} />
                <Stat label={pf.referralRewards} value={<Tokens n={d.promo.referralRewards} />} />
              </div>
              <Card className="p-3">
                <p className="mb-2 text-[.82rem] text-ink-soft">{pf.byPlan}</p>
                <BarList rows={plans} format={baht} empty={pf.noPlans} />
              </Card>
            </Section>
          )}

          <Section title={f.spend}>
            <div className={GRID}>
              <Stat label={f.ai} value={<Tokens n={d.spend.ai} />} sub={`${num(d.spend.aiCalls)} ${f.aiCalls}`} />
              <Stat label={f.readings} value={<Tokens n={d.spend.readings} />} />
              <Stat label={f.grants} value={<Tokens n={d.grants} />} />
            </div>
          </Section>

          <Section title={f.market}>
            <div className={GRID}>
              <Stat label={f.gmv} value={<Tokens n={d.market.gmv} />} sub={`${num(d.market.orders)} ${f.orders}`} />
              <Stat label={f.commission} value={<Tokens n={d.market.commission} />} tone="text-ok" />
              <Stat label={f.refunds} value={<Tokens n={d.market.refunds} />} tone="text-rev" />
              <Stat label={f.released} value={<Tokens n={d.market.released} />} />
              <Stat label={f.payouts} value={<Tokens n={d.payouts.paid} />} sub={f.payoutsN(d.payouts.count)} />
            </div>
          </Section>

          <Section title={f.liabilities}>
            <p className="text-[.82rem] text-ink-soft">{f.asOf(fmtWhen(d.asOf, lang))}</p>
            <div className={GRID}>
              <Stat label={f.wallets} value={<Tokens n={d.liabilities.wallets} />} />
              <Stat label={f.shops} value={<Tokens n={d.liabilities.shops} />} />
              <Stat label={f.escrow} value={<Tokens n={d.liabilities.escrow} />} />
              <Stat label={f.payoutsPending} value={<Tokens n={d.liabilities.payoutsPending} />} />
              <Stat label={f.total} value={<Tokens n={d.liabilities.total} />} tone="text-ink font-semibold" />
            </div>
          </Section>

          <Section title={f.trend}>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-2.5">
              <MiniBars title={f.chartTopup} values={series("topupBaht")} labels={labels} format={baht} />
              {trend.some((x) => x.membershipBaht !== undefined) && <MiniBars title={pf.chart} values={series("membershipBaht")} labels={labels} format={baht} />}
              <MiniBars title={f.chartGmv} values={series("gmv")} labels={labels} format={tok} />
              <MiniBars title={f.chartCommission} values={series("commission")} labels={labels} format={tok} />
              <MiniBars title={f.chartAi} values={series("aiSpend")} labels={labels} format={tok} />
              <MiniBars title={f.chartRefunds} values={series("refunds")} labels={labels} format={tok} />
              <MiniBars title={f.chartPayouts} values={series("payoutsPaid")} labels={labels} format={tok} />
            </div>
          </Section>
          <p className="text-[.78rem] text-ink-soft">{f.units}</p>
        </>
      )}
    </div>
  );
}
