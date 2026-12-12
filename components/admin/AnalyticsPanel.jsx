"use client";

/* สถิติการใช้งานแบบรวมยอด (ไม่ระบุตัวตน) — ช่วง 7/30/90 วัน
   การเปิดแต่ละหมวด · การใช้ฟีเจอร์ · funnel (สมัคร → ยืนยันอีเมล → ดูดวงครั้งแรก → เติมเงินสำเร็จ) · ภาษา · อุปกรณ์ */

import { useState } from "react";
import { adminApi } from "@/lib/adminApi";
import { OPS_TEXT } from "@/lib/adminOpsText";
import { Card, Loading, Notice, Tabs } from "@/components/market/ui";
import { Stat, useConsoleText } from "./shared";
import { BarList, MiniBars, Section, num, useLoad } from "./kit";

const RANGES = [7, 30, 90];

function Funnel({ steps, a }) {
  const first = steps[0]?.value || 0;
  return (
    <ol className="flex flex-col gap-2.5">
      {steps.map((s, i) => {
        const prev = i ? steps[i - 1].value : null;
        const pctPrev = prev ? Math.round((s.value / prev) * 100) : null;
        const width = first ? Math.min(100, (s.value / first) * 100) : 0;
        return (
          <li key={s.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-[.88rem]">
            <span className="truncate text-ink">
              {i + 1}. {a.events[s.key] || s.key}
            </span>
            <span className="font-display tabular-nums text-ink">{num(s.value)}</span>
            <span className="col-span-2 h-[10px] rounded-full bg-cream-deep/60">
              <span className="block h-full rounded-full bg-accent-fill" style={{ width: `${width}%` }} />
            </span>
            {pctPrev !== null && <span className="col-span-2 text-[.76rem] text-ink-soft">{a.ofPrev(pctPrev)}</span>}
          </li>
        );
      })}
    </ol>
  );
}

export default function AnalyticsPanel({ goTab }) {
  const { c, lang } = useConsoleText();
  const a = (OPS_TEXT[lang] || OPS_TEXT.en).an;
  const [days, setDays] = useState(30);
  const rep = useLoad(() => adminApi.analytics(days), [days]);
  const d = rep.data;

  const perDay = d ? Array.from({ length: d.days }, (_, i) => Object.values(d.daily).reduce((s, arr) => s + (arr[i] || 0), 0)) : [];
  const label = (map) => (rows) => rows.map((r) => ({ ...r, label: map[r.key] || r.key }));

  return (
    <div className="flex flex-col gap-5 text-left">
      <p className="text-[.9rem] text-ink-soft">🔒 {a.intro}</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs tabs={RANGES.map((n) => [n, a.days(n)])} value={days} onChange={setDays} label={a.range} />
      </div>
      <Notice type="error">{rep.err}</Notice>

      {!d ? (
        <Loading text={c.loading} />
      ) : (
        <>
          {!d.enabled && (
            <button type="button" onClick={() => goTab?.("settings")} className="text-left">
              <Notice type="error">
                {a.off} <span className="underline">{c.editSettings}</span>
              </Notice>
            </button>
          )}
          <div className="flex flex-wrap gap-2.5">
            <Stat label={a.total} value={num(d.total)} />
            {d.funnel.map((s) => (
              <Stat key={s.key} label={a.events[s.key]} value={num(s.value)} />
            ))}
          </div>

          {d.total === 0 ? (
            <Notice>{a.empty}</Notice>
          ) : (
            <>
              <MiniBars title={a.perDay} values={perDay} start={d.start} />

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Section title={a.sections}>
                  <Card className="p-3">
                    <BarList rows={label(a.sectionNames)([...d.sections].sort((x, y) => y.value - x.value))} empty={a.empty} />
                  </Card>
                </Section>
                <Section title={a.features}>
                  <Card className="p-3">
                    <BarList rows={label(a.events)([...d.features].sort((x, y) => y.value - x.value))} empty={a.empty} />
                  </Card>
                </Section>
              </div>

              <Section title={a.funnel}>
                <Card className="flex flex-col gap-3 p-4">
                  <Funnel steps={d.funnel} a={a} />
                  <p className="text-[.76rem] text-ink-soft">{a.funnelHint}</p>
                </Card>
              </Section>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Section title={a.langs}>
                  <Card className="p-3">
                    <BarList rows={label(a.langNames)(d.byLang)} empty={a.empty} />
                  </Card>
                </Section>
                <Section title={a.devices}>
                  <Card className="p-3">
                    <BarList rows={label(a.deviceNames)(d.byDevice)} empty={a.empty} />
                  </Card>
                </Section>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
