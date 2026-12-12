"use client";

/* ธุรกรรมทั้งหมดในระบบ — ค้นหา · กรองประเภท/ทิศทาง/ช่วงวันที่/ผู้ใช้ · ยอดรวม · ส่งออก CSV */

import { useEffect, useState } from "react";
import { adminApi, downloadTransactionsCsv } from "@/lib/adminApi";
import { errorText } from "@/lib/marketText";
import { Button, Card, Input, Loading, Notice, Select } from "@/components/market/ui";
import { Amount, Stat, TxTable, useConsoleText } from "./shared";

const EMPTY = { q: "", type: "", direction: "", from: "", to: "", email: "", orderId: "", page: 1 };

export default function TransactionsPanel({ preset, onUser, onOrder }) {
  const { c, lang } = useConsoleText();
  const [f, setF] = useState({ ...EMPTY, ...preset });
  const [typed, setTyped] = useState(preset?.q || "");
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (preset) {
      setF({ ...EMPTY, ...preset });
      setTyped(preset.q || "");
    }
  }, [preset]);

  useEffect(() => {
    const t = setTimeout(() => setF((s) => (s.q === typed ? s : { ...s, q: typed, page: 1 })), 300);
    return () => clearTimeout(t);
  }, [typed]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    adminApi.transactions({ ...f, limit: 50 }).then((r) => {
      if (!alive) return;
      setLoading(false);
      if (r.ok) {
        setData(r.data);
        setErr("");
      } else setErr(errorText(lang, r));
    });
    return () => {
      alive = false;
    };
  }, [f, lang]);

  const set = (patch) => setF((s) => ({ ...s, ...patch, page: patch.page ?? 1 }));
  const { page, ...filters } = f;
  void page;
  const active = Object.values(filters).some(Boolean);

  async function exportCsv() {
    setExporting(true);
    const ok = await downloadTransactionsCsv(filters);
    setExporting(false);
    if (!ok) setErr(c.loadErr);
  }

  return (
    <div className="flex flex-col gap-3">
      <Card className="grid grid-cols-2 gap-2 p-3 md:grid-cols-12">
        <Input className="col-span-2 md:col-span-12" type="search" placeholder={c.search} value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={c.search} />
        <Select className="col-span-2 md:col-span-3" value={f.type} onChange={(e) => set({ type: e.target.value })} aria-label={c.colType}>
          <option value="">{c.allTypes}</option>
          {Object.entries(c.groups).map(([k, v]) => (
            <option key={k} value={k}>
              ▸ {v}
            </option>
          ))}
          {Object.entries(c.types).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select className="col-span-2 md:col-span-3" value={f.direction} onChange={(e) => set({ direction: e.target.value })} aria-label={c.allDirections}>
          <option value="">{c.allDirections}</option>
          <option value="in">{c.dirIn}</option>
          <option value="out">{c.dirOut}</option>
        </Select>
        <label className="flex flex-col gap-0.5 text-[.78rem] text-ink-soft md:col-span-3">
          {c.from}
          <Input type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} />
        </label>
        <label className="flex flex-col gap-0.5 text-[.78rem] text-ink-soft md:col-span-3">
          {c.to}
          <Input type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} />
        </label>
        {active && (
        <div className="col-span-2 flex justify-end md:col-span-12">
            <Button
              variant="ghost"
              className="px-3"
              onClick={() => {
                setTyped("");
                setF(EMPTY);
              }}
            >
              {c.clear}
            </Button>
        </div>
        )}
        {(f.email || f.orderId) && (
          <p className="col-span-2 text-left text-[.82rem] text-ink-soft md:col-span-12">
            {f.email && <span className="mr-2 rounded-full bg-gold/20 px-2 py-[2px] text-ink">👤 {f.email}</span>}
            {f.orderId && <span className="rounded-full bg-accent/25 px-2 py-[2px] text-ink">🧾 {f.orderId}</span>}
          </p>
        )}
      </Card>

      <Notice type="error">{err}</Notice>

      {data && (
        <div className="flex flex-wrap items-stretch gap-2.5">
          <Stat label={c.count} value={data.summary.count.toLocaleString("en-US")} />
          <Stat label={c.sumIn} value={<Amount n={data.summary.in} />} />
          <Stat label={c.sumOut} value={<Amount n={-data.summary.out} />} />
          <Stat label={c.net} value={<Amount n={data.summary.net} />} />
          <div className="flex flex-1 basis-[150px] items-center justify-center">
            <Button variant="primary" disabled={exporting || !data.summary.count} onClick={exportCsv}>
              {c.exportCsv}
            </Button>
          </div>
        </div>
      )}

      {!data ? (
        <Loading text={c.loading} />
      ) : (
        <div className={`flex flex-col gap-3 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <TxTable rows={data.items} onUser={onUser} onOrder={onOrder} />
          {data.pages > 1 && (
            <div className="flex items-center justify-center gap-3">
              <Button disabled={data.page <= 1} onClick={() => set({ page: data.page - 1 })}>
                {c.prev}
              </Button>
              <span className="text-[.85rem] text-ink-soft">
                {data.page} / {data.pages}
              </span>
              <Button disabled={data.page >= data.pages} onClick={() => set({ page: data.page + 1 })}>
                {c.next}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
