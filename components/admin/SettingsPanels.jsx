"use client";

/* ตั้งค่าระบบ (สวิตช์ฟีเจอร์ / AI / คิดเงิน / ประกาศ) · สถานะระบบ (เซิร์ฟเวอร์ ฐานข้อมูล บริการภายนอก งานเบื้องหลัง) */

import { useEffect, useMemo, useState } from "react";
import { adminApi } from "@/lib/adminApi";
import { errorText } from "@/lib/marketText";
import { Badge, Button, Card, Input, Loading, Notice, Select, Textarea } from "@/components/market/ui";
import { useConsoleText } from "./shared";
import { OpsErrorsSection } from "./MonitorPanels";
import { Section, TABLE, TABLE_WRAP, TD, TH, ROW, Toggle, fmtAgo, fmtWhen, num, useLoad } from "./kit";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const TONE_CLASS = { info: "border-accent/40 bg-accent/10", warn: "border-gold bg-gold/15", success: "border-ok bg-ok-bg" };

// ================================================================ ตั้งค่าระบบ
export function SettingsPanel({ onSaved }) {
  const { c, lang } = useConsoleText();
  const { data, err, load } = useLoad(() => adminApi.settings(), []);
  const [draft, setDraft] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (data) setDraft(structuredClone(data.settings));
  }, [data]);

  const changes = useMemo(() => {
    if (!data || !draft) return {};
    const out = {};
    for (const k of Object.keys(draft)) if (!same(draft[k], data.settings[k])) out[k] = draft[k];
    return out;
  }, [data, draft]);
  const dirty = Object.keys(changes).length > 0;

  // เตือนก่อนปิดแท็บถ้ายังไม่บันทึก
  useEffect(() => {
    if (!dirty) return;
    const h = (e) => (e.preventDefault(), (e.returnValue = ""));
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  async function save() {
    setBusy(true);
    setMsg(null);
    const r = await adminApi.saveSettings(changes);
    setBusy(false);
    if (r.ok) {
      await load(); // โหลดใหม่ให้ได้ "แก้ล่าสุดโดย" ที่ถูกต้อง
      setMsg({ type: "ok", text: c.saved });
      onSaved?.();
    } else {
      const key = r.data?.key;
      setMsg({ type: "error", text: errorText(lang, r) + (key && c.set[key] ? ` — ${c.set[key][0]}` : "") });
    }
  }

  if (err) return <Notice type="error">{err}</Notice>;
  if (!data || !draft) return <Loading text={c.loading} />;
  const set = (k, v) => (setDraft({ ...draft, [k]: v }), setMsg(null));
  const meta = (k) =>
    data.meta[k] ? (
      <span className="block text-[.72rem] text-ink-soft">{c.lastChanged(data.meta[k].by, fmtWhen(data.meta[k].at, lang))}</span>
    ) : (
      <span className="block text-[.72rem] text-ink-soft">{c.envDefault}</span>
    );
  const T = (k, props = {}) => (
    <div className="border-b border-cream-deep last:border-0">
      <Toggle checked={!!draft[k]} onChange={(v) => set(k, v)} label={c.set[k][0]} hint={c.set[k][1]} {...props} />
      <div className="-mt-1.5 pb-2">{meta(k)}</div>
    </div>
  );
  const allModels = Array.from(new Set([...(data.allModels || data.defaults.aiModels || []), ...draft.aiModels]));
  const ann = draft.announcement;
  const annText = lang === "th" ? ann.th || ann.en : ann.en || ann.th;

  return (
    <div className="flex flex-col gap-5 pb-24">
      {draft.maintenance && <Notice type="error">🛠 {c.maintenanceOn}</Notice>}

      <Section title={c.sAccess}>
        <Card className="px-4 py-1">
          {T("maintenance", { tone: "danger" })}
          {T("signupsOpen")}
          {T("marketEnabled")}
          {T("analyticsEnabled")}
        </Card>
      </Section>

      <Section title={c.sAi}>
        <Card className="flex flex-col px-4 py-1">
          {T("aiEnabled")}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-cream-deep py-3">
            <label htmlFor="set-ai-limit" className="flex min-w-0 flex-1 flex-col text-left">
              <span className="text-[.95rem] text-ink">{c.set.aiDailyLimit[0]}</span>
              <span className="text-[.8rem] text-ink-soft">{c.set.aiDailyLimit[1]}</span>
              {meta("aiDailyLimit")}
            </label>
            <Input
              id="set-ai-limit"
              type="number"
              min="0"
              max="10000"
              step="1"
              inputMode="numeric"
              className="!w-28 text-right"
              value={draft.aiDailyLimit}
              onChange={(e) => set("aiDailyLimit", e.target.value === "" ? 0 : Math.max(0, Math.min(10000, parseInt(e.target.value, 10) || 0)))}
            />
          </div>
          <fieldset className="flex flex-col gap-1.5 py-3">
            <legend className="text-left">
              <span className="text-[.95rem] text-ink">{c.set.aiModels[0]}</span>
              <span className="block text-[.8rem] text-ink-soft">{c.set.aiModels[1]}</span>
              {meta("aiModels")}
            </legend>
            {allModels.map((m) => {
              const on = draft.aiModels.includes(m);
              const last = on && draft.aiModels.length === 1;
              return (
                <label key={m} className={`flex min-h-[40px] items-center gap-2.5 text-[.9rem] ${last ? "opacity-70" : ""}`}>
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[rgb(var(--accent-deep-rgb))]"
                    checked={on}
                    disabled={last}
                    onChange={() => set("aiModels", on ? draft.aiModels.filter((x) => x !== m) : allModels.filter((x) => x === m || draft.aiModels.includes(x)))}
                  />
                  <span className="text-ink">{c.modelNames[m] || m}</span>
                  <span className="font-mono text-[.72rem] text-ink-soft">{m}</span>
                </label>
              );
            })}
          </fieldset>
        </Card>
      </Section>

      <Section title={c.sMoney}>
        <Card className="px-4 py-1">
          {T("billingEnabled")}
          {T("membershipEnabled")}
          {T("referralEnabled")}
        </Card>
      </Section>

      <Section title={c.sAnnounce}>
        <Card className="flex flex-col gap-3 px-4 py-1 pb-4">
          <div className="border-b border-cream-deep">
            <Toggle checked={ann.active} onChange={(v) => set("announcement", { ...ann, active: v })} label={c.set.announcement[0]} hint={c.set.announcement[1]} />
            <div className="-mt-1.5 pb-2">{meta("announcement")}</div>
          </div>
          <label className="flex flex-col gap-1 text-[.85rem] text-ink-soft">
            {c.tone}
            <Select className="sm:w-56" value={ann.tone} onChange={(e) => set("announcement", { ...ann, tone: e.target.value })}>
              {Object.entries(c.tones).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </label>
          {[
            ["th", c.msgTh],
            ["en", c.msgEn],
          ].map(([k, label]) => (
            <label key={k} className="flex flex-col gap-1 text-[.85rem] text-ink-soft">
              <span className="flex justify-between">
                {label}
                <span className={`tabular-nums ${ann[k].length > 260 ? "text-rev" : ""}`}>{ann[k].length}/280</span>
              </span>
              <Textarea rows={2} maxLength={280} value={ann[k]} lang={k} onChange={(e) => set("announcement", { ...ann, [k]: e.target.value })} />
            </label>
          ))}
          {annText && (
            <div className="flex flex-col gap-1">
              <span className="text-[.8rem] text-ink-soft">{c.preview}</span>
              <div className={`rounded-[12px] border px-4 py-2.5 text-[.9rem] text-ink ${TONE_CLASS[ann.tone] || TONE_CLASS.info}`}>
                {ann.tone === "warn" ? "⚠️ " : ann.tone === "success" ? "✨ " : "📣 "}
                {annText}
              </div>
            </div>
          )}
        </Card>
      </Section>

      {/* แถบบันทึกลอยด้านล่าง — เห็นเสมอเมื่อมีการแก้ไข */}
      <div
        className={`sticky bottom-0 z-[2] -mx-1 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cream-deep bg-card-bg/95 p-3 shadow-modal backdrop-blur transition-all ${
          dirty || msg ? "opacity-100" : "pointer-events-none translate-y-2 opacity-0"
        }`}
        aria-hidden={!(dirty || msg)}
      >
        <span className="text-[.88rem] text-ink" role="status">
          {msg ? <span className={msg.type === "ok" ? "text-ok" : "text-rev"}>{msg.text}</span> : dirty ? c.unsaved : ""}
        </span>
        <div className="flex gap-2">
          <Button disabled={!dirty || busy} onClick={() => (setDraft(structuredClone(data.settings)), setMsg(null))} tabIndex={dirty ? 0 : -1}>
            {c.revert}
          </Button>
          <Button variant="primary" disabled={!dirty || busy} onClick={save} tabIndex={dirty ? 0 : -1}>
            {busy ? c.working : c.save}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ================================================================ สถานะระบบ
const fmtUptime = (s) => {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
};
const fmtBytes = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);

function KV({ rows }) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[.88rem]">
      {rows.filter(Boolean).map(([k, v, tone]) => (
        <div key={k} className="contents">
          <dt className="text-ink-soft">{k}</dt>
          <dd className={`min-w-0 break-words text-right ${tone || "text-ink"}`}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SystemPanel() {
  const { c, lang } = useConsoleText();
  const { data: s, err, load, loading } = useLoad(() => adminApi.system(), []);
  if (err) return <Notice type="error">{err}</Notice>;
  if (!s) return <Loading text={c.loading} />;
  const pending = s.db.pendingMigrations.length;
  const jobs = Object.entries(s.jobs || {});
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button className="!px-3 !py-1.5" onClick={load} disabled={loading}>
          {c.refresh}
        </Button>
      </div>
      {s.config.errors.length > 0 && <Notice type="error">{s.config.errors.join(" · ")}</Notice>}

      <div className="grid gap-3 md:grid-cols-2">
        <Card className="flex flex-col gap-3 p-4">
          <h4 className="font-display text-ink">{c.sysRuntime}</h4>
          <KV
            rows={[
              [c.environment, <Badge key="e" status={s.env === "production" ? "approved" : "pending"}>{s.env}</Badge>],
              ["Node.js", s.node],
              [c.uptime, fmtUptime(s.uptimeSec)],
              [c.memory, `${num(s.memoryMb.rss)} MB (heap ${num(s.memoryMb.heapUsed)} MB)`],
            ]}
          />
        </Card>
        <Card className="flex flex-col gap-3 p-4">
          <h4 className="font-display text-ink">{c.database}</h4>
          <KV
            rows={[
              [c.database, s.db.kind],
              [c.latency, `${s.db.latencyMs} ms`, s.db.latencyMs > 200 ? "text-rev" : ""],
              [c.migrations, pending ? c.pendingMig(pending) : `${s.db.migrations.length} ✓`, pending ? "text-rev" : "text-ok"],
            ]}
          />
        </Card>
        <Card className="flex flex-col gap-3 p-4">
          <h4 className="font-display text-ink">{c.integrations}</h4>
          <KV
            rows={[
              [c.mail, c.mailModes[s.mail] || s.mail, s.mail === "smtp" ? "text-ok" : "text-rev"],
              [c.payGateway, s.payments.provider ? `${s.payments.provider} · ${s.payments.methods.join(", ")}` : c.missing, s.payments.provider && s.payments.provider !== "mock" ? "text-ok" : "text-rev"],
              [c.aiKey, s.ai.hasApiKey ? c.configured : c.missing, s.ai.hasApiKey ? "text-ok" : "text-rev"],
            ]}
          />
        </Card>
        <Card className="flex flex-col gap-3 p-4">
          <h4 className="font-display text-ink">{c.dataCounts}</h4>
          <KV
            rows={[
              ...["users", "events", "ledger", "audit", "orders", "products", "sessions"].map((k) => [c.counts[k], num(s.counts[k])]),
              [c.counts.uploads, `${num(s.counts.uploads)} · ${fmtBytes(s.counts.upload_bytes)}`],
            ]}
          />
        </Card>
      </div>

      <OpsErrorsSection />

      <Section title={c.jobs}>
        {!jobs.length ? (
          <p className="text-[.88rem] italic text-ink-soft">{c.noJobs}</p>
        ) : (
          <div className={TABLE_WRAP}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th scope="col" className={TH}>{c.jobs}</th>
                  <th scope="col" className={TH}>{c.lastRun}</th>
                  <th scope="col" className={`${TH} text-right`}>{c.runs}</th>
                  <th scope="col" className={TH}>{c.result}</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map(([name, j]) => (
                  <tr key={name} className={ROW}>
                    <td className={TD}>{c.jobNames[name] || name}</td>
                    <td className={`${TD} text-ink-soft`}>{fmtAgo(j.at, lang)}</td>
                    <td className={`${TD} text-right tabular-nums`}>
                      {num(j.runs)}
                      {j.fails > 0 && <span className="text-rev"> ({num(j.fails)} ✕)</span>}
                    </td>
                    <td className={TD}>
                      {j.ok ? <span className="text-ok">✓ {j.ms} ms</span> : <span className="break-all text-rev">✕ {j.error}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title={c.configTitle}>
        {s.config.warnings.length || s.config.errors.length ? (
          <ul className="flex flex-col gap-1.5">
            {[...s.config.errors.map((x) => ["error", x]), ...s.config.warnings.map((x) => ["warn", x])].map(([t, x], i) => (
              <li key={i} className={`rounded-[12px] border px-3 py-2 text-[.85rem] ${t === "error" ? "border-rev bg-rev-bg text-rev" : "border-gold bg-gold/10 text-ink"}`}>
                {t === "error" ? "✕ " : "⚠ "}
                {x}
              </li>
            ))}
          </ul>
        ) : (
          <Notice type="ok">{c.configOk}</Notice>
        )}
      </Section>
    </div>
  );
}
