"use client";

/* การชำระเงิน · การใช้ AI · การเข้าสู่ระบบ (ความปลอดภัย) · บันทึกการตรวจสอบ (audit log) · error ล่าสุด */

import { useEffect, useState } from "react";
import { adminApi, downloadAuditCsv } from "@/lib/adminApi";
import { errorText } from "@/lib/marketText";
import { Badge, Button, Card, Input, Loading, Notice, Select } from "@/components/market/ui";
import { Stat, useConsoleText } from "./shared";
import { BarList, EmptyRow, LinkButton, MiniBars, Pager, ROW, Section, TABLE, TABLE_WRAP, TD, TH, baht, fmtAgo, fmtWhen, num, useDebounced, useLoad } from "./kit";
import { auditDetail, shortUa } from "./UsersPanel";
import { opsApi } from "@/lib/opsApi";
import { OPS_TEXT } from "@/lib/opsText";

const PAY_TONE = { paid: "completed", pending: "pending", failed: "rejected", expired: "draft" };

function DateRange({ value, onChange }) {
  const { c } = useConsoleText();
  return (
    <>
      <label className="flex items-center gap-1.5 text-[.85rem] text-ink-soft">
        {c.from}
        <Input type="date" className="!w-auto" value={value.from} max={value.to || undefined} onChange={(e) => onChange({ ...value, from: e.target.value })} />
      </label>
      <label className="flex items-center gap-1.5 text-[.85rem] text-ink-soft">
        {c.to}
        <Input type="date" className="!w-auto" value={value.to} min={value.from || undefined} onChange={(e) => onChange({ ...value, to: e.target.value })} />
      </label>
    </>
  );
}

// ================================================================ การชำระเงิน
export function PaymentsPanel({ onUser }) {
  const { c, lang } = useConsoleText();
  const [q, setQ] = useState("");
  const [f, setF] = useState({ status: "", method: "", from: "", to: "" });
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const dq = useDebounced(q);
  useEffect(() => setPage(1), [dq, f]);
  const { data, err, load, loading } = useLoad(() => adminApi.payments({ q: dq, ...f, page }), [dq, f, page]);

  async function recheck(id) {
    setBusyId(id);
    setMsg(null);
    const r = await adminApi.recheckPayment(id);
    setBusyId(null);
    if (r.ok) {
      setMsg({ type: "ok", text: c.rechecked(c.payStatus[r.data.payment.status] || r.data.payment.status) });
      if (r.data.changed) load();
    } else setMsg({ type: "error", text: errorText(lang, r) });
  }
  const clear = () => (setQ(""), setF({ status: "", method: "", from: "", to: "" }));
  const filtered = q || f.status || f.method || f.from || f.to;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input type="search" className="min-w-[200px] flex-[2_1_240px]" placeholder={c.paySearch} aria-label={c.paySearch} value={q} onChange={(e) => setQ(e.target.value)} />
        <Select className="flex-[1_1_130px]" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} aria-label={c.colStatus}>
          <option value="">{c.allStatuses}</option>
          {Object.entries(c.payStatus).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select className="flex-[1_1_120px]" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} aria-label={c.method}>
          <option value="">{c.method}: {c.all}</option>
          {Object.entries(c.methods).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <DateRange value={f} onChange={setF} />
        {filtered && (
          <Button variant="ghost" onClick={clear}>
            {c.clear}
          </Button>
        )}
      </div>
      <Notice type="error">{err}</Notice>
      <Notice type={msg?.type}>{msg?.text}</Notice>
      {!data ? (
        <Loading text={c.loading} />
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Stat label={c.paidSum} value={baht(data.summary.paidAmount)} tone="text-ok" sub={`${num(data.summary.paid)} ×`} />
            <Stat label={c.paidTokens} value={num(data.summary.paidTokens)} />
            <Stat label={c.pendingSum} value={num(data.summary.pending)} />
            <Stat label={c.failedSum} value={num(data.summary.failed)} tone={data.summary.failed ? "text-rev" : "text-ink"} />
          </div>
          <p className="text-right text-[.78rem] text-ink-soft">{c.provider(data.provider)}</p>
          <div className={`${TABLE_WRAP} ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th scope="col" className={TH}>{c.colTime}</th>
                  <th scope="col" className={TH}>{c.colUser}</th>
                  <th scope="col" className={TH}>{c.method}</th>
                  <th scope="col" className={`${TH} text-right`}>{c.colBaht}</th>
                  <th scope="col" className={`${TH} text-right`}>{c.colTokens}</th>
                  <th scope="col" className={TH}>{c.colStatus}</th>
                  <th scope="col" className={TH}>{c.colRef}</th>
                </tr>
              </thead>
              <tbody>
                {!data.items.length && <EmptyRow cols={7}>{c.noPays}</EmptyRow>}
                {data.items.map((p) => (
                  <tr key={p.id} className={ROW}>
                    <td className={`${TD} whitespace-nowrap text-ink-soft`}>{fmtWhen(p.createdAt, lang)}</td>
                    <td className={`${TD} max-w-[220px]`}>
                      <LinkButton onClick={() => onUser(p.email)} className="block truncate">
                        {p.userName || p.email}
                      </LinkButton>
                      {p.userName && <span className="block truncate text-[.76rem] text-ink-soft">{p.email}</span>}
                    </td>
                    <td className={TD}>{c.methods[p.method] || p.method}</td>
                    <td className={`${TD} text-right tabular-nums`}>{baht(p.amount)}</td>
                    <td className={`${TD} text-right tabular-nums`}>{num(p.tokens)}</td>
                    <td className={TD}>
                      <Badge status={PAY_TONE[p.status]}>{c.payStatus[p.status] || p.status}</Badge>
                      {p.failure && <span className="block text-[.74rem] text-rev">{p.failure}</span>}
                    </td>
                    <td className={`${TD} text-[.76rem] text-ink-soft`}>
                      <span className="block font-mono">{p.id}</span>
                      {p.providerRef && <span className="block font-mono opacity-70">{p.providerRef}</span>}
                      {p.status === "pending" && (
                        <Button className="mt-1 !px-3 !py-1 !text-[.8rem]" disabled={busyId === p.id} onClick={() => recheck(p.id)}>
                          {busyId === p.id ? c.working : c.recheckPay}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data.page} pages={data.pages} total={data.summary.count} onPage={setPage} />
        </>
      )}
    </div>
  );
}

// ================================================================ การใช้ AI
export function AiPanel({ onUser, goTab }) {
  const { c, lang } = useConsoleText();
  const [days, setDays] = useState(30);
  const { data: d, err, loading } = useLoad(() => adminApi.aiUsage(days), [days]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label={c.period} className="flex gap-1.5">
          {[7, 30, 90].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={days === n}
              onClick={() => setDays(n)}
              className={`min-h-[36px] rounded-full px-4 text-[.88rem] ${days === n ? "bg-accent-fill text-white" : "bg-card-bg text-ink-soft shadow-chip hover:text-ink"}`}
            >
              {c.daysN(n)}
            </button>
          ))}
        </div>
        {d && (
          <span className="text-[.82rem] text-ink-soft">
            {c.limitLine(d.limits.dailyLimit)} ·{" "}
            <LinkButton onClick={() => goTab("settings")} className="!text-accent-deep">
              {c.editSettings}
            </LinkButton>
          </span>
        )}
      </div>
      <Notice type="error">{err}</Notice>
      {d && !d.hasApiKey && <Notice type="error">{c.noKey}</Notice>}
      {d && !d.limits.aiEnabled && <Notice type="info">{c.aiOff}</Notice>}
      {!d ? (
        <Loading text={c.loading} />
      ) : (
        <div className={`flex flex-col gap-4 ${loading ? "opacity-60" : ""}`}>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <MiniBars title={c.aiCalls} values={d.calls} start={d.start} height={110} />
            <MiniBars title={c.aiUsers} values={d.users} start={d.start} height={110} total={Math.max(0, ...d.users)} />
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Card className="flex flex-col gap-2 p-4">
              <h4 className="font-display text-ink">{c.byModel}</h4>
              <BarList empty={c.noData} rows={d.byModel.map((x) => ({ key: x.key, label: c.modelNames[x.key]?.split(" — ")[0] || x.key, value: x.count }))} />
            </Card>
            <Card className="flex flex-col gap-2 p-4">
              <h4 className="font-display text-ink">{c.byFeature}</h4>
              <BarList empty={c.noData} rows={d.byFeature.map((x) => ({ key: x.key, label: c.features[x.key] || x.key, value: x.count }))} />
            </Card>
          </div>
          <Section title={c.topUsers}>
            <div className={TABLE_WRAP}>
              <table className={TABLE}>
                <thead>
                  <tr>
                    <th scope="col" className={TH}>{c.colUser}</th>
                    <th scope="col" className={`${TH} text-right`}>{c.calls}</th>
                    <th scope="col" className={TH}>{c.lastUsed}</th>
                  </tr>
                </thead>
                <tbody>
                  {!d.topUsers.length && <EmptyRow cols={3}>{c.noData}</EmptyRow>}
                  {d.topUsers.map((u) => (
                    <tr key={u.email} className={ROW}>
                      <td className={TD}>
                        <LinkButton onClick={() => onUser(u.email)}>{u.name || u.email}</LinkButton>
                        {u.name && <span className="block text-[.76rem] text-ink-soft">{u.email}</span>}
                      </td>
                      <td className={`${TD} text-right tabular-nums`}>{num(u.count)}</td>
                      <td className={`${TD} text-ink-soft`}>{fmtAgo(u.last, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </div>
      )}
    </div>
  );
}

// ================================================================ การเข้าสู่ระบบ / ความปลอดภัย
export function SecurityPanel({ onUser }) {
  const { c, lang } = useConsoleText();
  const [f, setF] = useState({ email: "", ip: "", ok: "" });
  const [page, setPage] = useState(1);
  const df = { ...f, email: useDebounced(f.email), ip: useDebounced(f.ip) };
  const key = JSON.stringify(df);
  useEffect(() => setPage(1), [key]);
  const { data, err, loading } = useLoad(() => adminApi.logins({ ...df, page }), [key, page]);

  return (
    <div className="flex flex-col gap-4">
      <Section title={c.hotIps}>
        {data && (data.hotIps.length ? (
          <div className="flex flex-wrap gap-2">
            {data.hotIps.map((h) => (
              <Card key={h.ip} className="flex items-center gap-3 border-rev/50 p-3">
                <span className="font-mono text-ink">{h.ip}</span>
                <span className="text-[.82rem] text-rev">
                  {num(h.fails)} {c.fails} · {num(h.accounts)} {c.accounts}
                </span>
                <Button className="!px-3 !py-1 !text-[.8rem]" onClick={() => setF({ email: "", ok: "no", ip: h.ip })}>
                  {c.filterIp}
                </Button>
              </Card>
            ))}
          </div>
        ) : (
          <Notice type="ok">{c.noHotIps}</Notice>
        ))}
      </Section>

      <div className="flex flex-wrap items-center gap-2">
        <Input type="search" className="flex-[2_1_200px]" placeholder={c.loginEmail} aria-label={c.loginEmail} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <Input type="search" className="flex-[1_1_140px] font-mono" placeholder={c.loginIp} aria-label={c.loginIp} value={f.ip} onChange={(e) => setF({ ...f, ip: e.target.value })} />
        <Select className="flex-[1_1_130px]" value={f.ok} onChange={(e) => setF({ ...f, ok: e.target.value })} aria-label={c.result}>
          <option value="">{c.result}: {c.all}</option>
          <option value="yes">{c.ok}</option>
          <option value="no">{c.failed}</option>
        </Select>
        {(f.email || f.ip || f.ok) && (
          <Button variant="ghost" onClick={() => setF({ email: "", ip: "", ok: "" })}>
            {c.clear}
          </Button>
        )}
      </div>
      <Notice type="error">{err}</Notice>
      {!data ? (
        <Loading text={c.loading} />
      ) : (
        <>
          <div className={`${TABLE_WRAP} ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th scope="col" className={TH}>{c.colTime}</th>
                  <th scope="col" className={TH}>{c.loginEmail}</th>
                  <th scope="col" className={TH}>{c.result}</th>
                  <th scope="col" className={TH}>{c.loginIp}</th>
                  <th scope="col" className={TH}>{c.device}</th>
                </tr>
              </thead>
              <tbody>
                {!data.items.length && <EmptyRow cols={5}>{c.noLogins}</EmptyRow>}
                {data.items.map((l) => (
                  <tr key={l.id} className={ROW}>
                    <td className={`${TD} whitespace-nowrap text-ink-soft`}>{fmtWhen(l.at, lang)}</td>
                    <td className={`${TD} max-w-[240px] truncate`}>
                      {l.reason === "no_user" ? <span className="text-ink-soft">{l.email}</span> : <LinkButton onClick={() => onUser(l.email)}>{l.email}</LinkButton>}
                    </td>
                    <td className={TD}>{l.ok ? <span className="text-ok">✓ {c.ok}</span> : <span className="text-rev">✕ {c.reasons[l.reason] || l.reason || c.failed}</span>}</td>
                    <td className={TD}>
                      <button type="button" className="font-mono text-ink hover:text-accent-deep hover:underline" onClick={() => setF({ ...f, ip: l.ip || "" })}>
                        {l.ip || "—"}
                      </button>
                    </td>
                    <td className={`${TD} text-ink-soft`} title={l.ua || undefined}>
                      {shortUa(l.ua)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}

// ================================================================ บันทึกการตรวจสอบ
const isEmail = (s) => typeof s === "string" && s.includes("@");
export function AuditPanel({ onUser }) {
  const { c, lang } = useConsoleText();
  const [f, setF] = useState({ q: "", action: "", from: "", to: "" });
  const [page, setPage] = useState(1);
  const [exportErr, setExportErr] = useState("");
  const [exporting, setExporting] = useState(false);
  const dq = useDebounced(f.q);
  const filters = { q: dq, action: f.action, from: f.from, to: f.to };
  const key = JSON.stringify(filters);
  useEffect(() => setPage(1), [key]);
  const { data, err, loading } = useLoad(() => adminApi.audit({ ...filters, page }), [key, page]);

  async function exportCsv() {
    setExportErr("");
    setExporting(true);
    const ok = await downloadAuditCsv(filters);
    setExporting(false);
    if (!ok) setExportErr(c.exportFailed);
  }
  const who = (s) => (isEmail(s) ? <LinkButton onClick={() => onUser(s)}>{s}</LinkButton> : <span className="text-ink">{s || "—"}</span>);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input type="search" className="min-w-[200px] flex-[2_1_220px]" placeholder={c.auditSearch} aria-label={c.auditSearch} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <Select className="flex-[1_1_180px]" value={f.action} onChange={(e) => setF({ ...f, action: e.target.value })} aria-label={c.action}>
          <option value="">{c.anyAction}</option>
          {(data?.actions || []).map((a) => (
            <option key={a.action} value={a.action}>
              {c.actions[a.action] || a.action} ({a.count})
            </option>
          ))}
        </Select>
        <DateRange value={f} onChange={setF} />
        {(f.q || f.action || f.from || f.to) && (
          <Button variant="ghost" onClick={() => setF({ q: "", action: "", from: "", to: "" })}>
            {c.clear}
          </Button>
        )}
        <Button className="ml-auto" onClick={exportCsv} disabled={exporting}>
          {exporting ? c.working : c.auditCsv}
        </Button>
      </div>
      <Notice type="error">{err || exportErr}</Notice>
      {!data ? (
        <Loading text={c.loading} />
      ) : (
        <>
          <div className={`${TABLE_WRAP} ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th scope="col" className={TH}>{c.colTime}</th>
                  <th scope="col" className={TH}>{c.actor}</th>
                  <th scope="col" className={TH}>{c.action}</th>
                  <th scope="col" className={TH}>{c.target}</th>
                  <th scope="col" className={TH}>{c.detail}</th>
                </tr>
              </thead>
              <tbody>
                {!data.items.length && <EmptyRow cols={5}>{c.noAudit}</EmptyRow>}
                {data.items.map((a) => (
                  <tr key={a.id} className={`${ROW} ${a.action === "auth.refresh_reuse" ? "bg-rev-bg/40" : ""}`}>
                    <td className={`${TD} whitespace-nowrap text-ink-soft`}>{fmtWhen(a.at, lang)}</td>
                    <td className={`${TD} max-w-[200px] truncate`}>{who(a.actor)}</td>
                    <td className={TD}>
                      <span className="block text-ink">{c.actions[a.action] || a.action}</span>
                      <span className="font-mono text-[.7rem] text-ink-soft">{a.action}</span>
                    </td>
                    <td className={`${TD} max-w-[200px] truncate font-mono text-[.8rem]`}>{who(a.target)}</td>
                    <td className={`${TD} max-w-[360px] break-words text-[.8rem] text-ink-soft`}>{auditDetail(a)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}

// ================================================================ error ล่าสุด (หน้าเว็บ + backend 5xx) — แสดงในแท็บสถานะระบบ
export function OpsErrorsSection() {
  const { lang } = useConsoleText();
  const t = OPS_TEXT[lang] || OPS_TEXT.en;
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null);
  const { data, err, load, loading } = useLoad(() => opsApi.errors(source), [source]);

  async function resolve(fp) {
    setBusy(fp);
    setMsg(null);
    const r = await opsApi.resolve(fp);
    setBusy(null);
    if (r.ok) load();
    else setMsg(errorText(lang, r));
  }
  const day = data?.last24h || {};

  return (
    <Section
      title={t.title}
      actions={
        <Button className="!px-3 !py-1.5" onClick={load} disabled={loading}>
          {t.refresh}
        </Button>
      }
    >
      <p className="mb-2 text-[.82rem] text-ink-soft">{t.hint}</p>
      <div className="mb-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={t.colSource}>
        {[["", t.all], ["client", t.sources.client], ["server", t.sources.server]].map(([k, label]) => (
          <button
            key={k || "all"}
            type="button"
            aria-pressed={source === k}
            onClick={() => setSource(k)}
            className={`min-h-[36px] rounded-full px-4 text-[.86rem] ${source === k ? "bg-accent-fill text-white" : "bg-card-bg text-ink-soft shadow-chip hover:text-ink"}`}
          >
            {label}
            {k && day[k] ? ` · ${num(day[k].events)}` : ""}
          </button>
        ))}
      </div>
      <Notice type="error">{err || msg}</Notice>
      {!data ? (
        <Loading text="…" />
      ) : (
        <>
          <p className="mb-2 text-[.78rem] text-ink-soft">
            {["client", "server"].map((k) => (day[k] ? `${t.sources[k]} — ${t.last24h(num(day[k].kinds), num(day[k].events))}` : null)).filter(Boolean).join(" · ")}
          </p>
          {!data.items.length ? (
            <Notice type="ok">{t.none}</Notice>
          ) : (
            <div className={`${TABLE_WRAP} ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
              <table className={TABLE}>
                <thead>
                  <tr>
                    <th scope="col" className={TH}>{t.colLast}</th>
                    <th scope="col" className={TH}>{t.colSource}</th>
                    <th scope="col" className={TH}>{t.colError}</th>
                    <th scope="col" className={`${TH} text-right`}>{t.colCount}</th>
                    <th scope="col" className={TH}>
                      <span className="sr-only">{t.resolve}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((e) => (
                    <tr key={e.fingerprint} className={ROW}>
                      <td className={`${TD} whitespace-nowrap text-ink-soft`} title={`${t.firstSeen}: ${fmtWhen(e.firstAt, lang)}`}>
                        {fmtAgo(e.lastAt, lang)}
                      </td>
                      <td className={TD}>
                        <Badge status={e.source === "server" ? "rejected" : "pending"}>{t.sources[e.source] || e.source}</Badge>
                        {e.status && <span className="block text-[.74rem] text-rev">{e.status}</span>}
                      </td>
                      <td className={`${TD} max-w-[460px]`}>
                        <span className="block break-words text-ink">{e.message}</span>
                        <span className="block break-all font-mono text-[.74rem] text-ink-soft">
                          {[e.route, e.kind && (t.kinds[e.kind] || e.kind), e.lang, e.version && `${t.version} ${e.version}`].filter(Boolean).join(" · ")}
                        </span>
                        {e.requestId && (
                          <span className="block break-all font-mono text-[.72rem] text-ink-soft">
                            {t.requestId}: {e.requestId}
                          </span>
                        )}
                        {e.stack && (
                          <details className="mt-1">
                            <summary className="cursor-pointer text-[.76rem] text-accent-deep">{t.stack}</summary>
                            <pre className="mt-1 max-h-[220px] overflow-auto whitespace-pre-wrap break-all rounded-[10px] bg-cream-deep/40 p-2 text-[.72rem] text-ink">{e.stack}</pre>
                          </details>
                        )}
                      </td>
                      <td className={`${TD} text-right tabular-nums`}>{num(e.count)}</td>
                      <td className={TD}>
                        <Button className="!px-3 !py-1 !text-[.8rem]" disabled={busy === e.fingerprint} onClick={() => resolve(e.fingerprint)}>
                          {busy === e.fingerprint ? t.resolving : t.resolve}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.info && <p className="mt-2 text-right text-[.74rem] text-ink-soft">{t.infoLine(data.info.rateLimitStore, data.info.logFormat, data.info.sentry, data.info.alertRecipients)}</p>}
        </>
      )}
    </Section>
  );
}
