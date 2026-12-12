"use client";

/* Selene Plus + ชวนเพื่อน (คอนโซลแอดมิน → การเงิน)
   สมาชิก: ค้นหา · ให้สมาชิก (เลือกแผน + เหตุผล) · เพิกถอน (เหตุผล) — ทุกอย่างลง audit ฝั่งเซิร์ฟเวอร์
   ชวนเพื่อน: รายการทั้งหมด + เหตุผลที่ถูกกัน · เพิกถอน (หักรางวัลคืนเท่าที่ยอดยังมี) */

import { useState } from "react";
import { adminApi } from "@/lib/adminApi";
import { errorText } from "@/lib/marketText";
import { PLUS_ADMIN_TEXT } from "@/lib/plusText";
import { Button, Card, Input, Loading, Notice, Select } from "@/components/market/ui";
import { Stat, useConsoleText } from "./shared";
import { EmptyRow, LinkButton, Pager, ROW, ReasonAction, Section, TABLE, TABLE_WRAP, TD, TH, fmtWhen, num, useDebounced, useLoad } from "./kit";

function useText() {
  const { c, lang } = useConsoleText();
  return { c, lang, p: PLUS_ADMIN_TEXT[lang] || PLUS_ADMIN_TEXT.en };
}

const errOf = (p, lang, r) => p.errors[r?.data?.error] || errorText(lang, r);

function GrantForm({ onDone }) {
  const { c, lang, p } = useText();
  const [email, setEmail] = useState("");
  const [plan, setPlan] = useState("plus_month");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const who = email.trim().toLowerCase();
    const r = await adminApi.grantMembership(who, plan, reason.trim());
    setBusy(false);
    if (!r.ok) return setMsg({ type: "error", text: errOf(p, lang, r) });
    setMsg({ type: "ok", text: p.granted(who) });
    setReason("");
    onDone?.();
  }
  return (
    <Card className="p-3">
      <form onSubmit={submit} className="flex flex-col gap-2.5" aria-label={p.grantTitle}>
        <p className="font-display text-[1.02rem] text-ink">{p.grantTitle}</p>
        <div className="grid gap-2.5 sm:grid-cols-[1.4fr_.8fr]">
          <label className="flex flex-col gap-1 text-[.82rem] text-ink-soft">
            {p.grantEmail}
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
          </label>
          <label className="flex flex-col gap-1 text-[.82rem] text-ink-soft">
            {p.grantPlan}
            <Select value={plan} onChange={(e) => setPlan(e.target.value)}>
              {Object.entries(p.planName).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <label className="flex flex-col gap-1 text-[.82rem] text-ink-soft">
          {p.grantReason}
          <Input value={reason} maxLength={200} required minLength={3} onChange={(e) => setReason(e.target.value)} />
        </label>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {msg && <span className="mr-auto"><Notice type={msg.type}>{msg.text}</Notice></span>}
          <Button type="submit" variant="primary" disabled={busy || !email.trim() || reason.trim().length < 3}>
            {busy ? c.working : p.grantBtn}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function Members({ onUser }) {
  const { c, lang, p } = useText();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("active");
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const list = useLoad(() => adminApi.memberships({ q: dq, status, page }), [dq, status, page]);
  const [rowMsg, setRowMsg] = useState(null);
  const d = list.data;

  async function revoke(email, reason) {
    const r = await adminApi.revokeMembership(email, reason);
    if (!r.ok) {
      setRowMsg({ type: "error", text: errOf(p, lang, r) });
      return false;
    }
    setRowMsg({ type: "ok", text: p.revoked });
    list.load();
  }

  return (
    <Section title={p.membersTitle}>
      {d && (
        <div className="flex flex-wrap gap-2.5">
          <Stat label={p.stats.active} value={num(d.stats.active)} tone="text-ok" />
          <Stat label={p.stats.expiring} value={num(d.stats.expiring)} />
          <Stat label={p.stats.purchases} value={num(d.stats.purchasesThisMonth)} />
        </div>
      )}
      <GrantForm onDone={list.load} />
      <Card className="flex flex-wrap items-end gap-2.5 p-3">
        <Input type="search" aria-label={p.search} placeholder={p.search} value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} className="min-w-[200px] flex-1" />
        <Select aria-label={p.colStatus} value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} className="sm:w-40">
          {Object.entries(p.filter).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </Select>
        <Button onClick={list.load} disabled={list.loading}>
          {c.refresh}
        </Button>
      </Card>
      <Notice type="error">{list.err}</Notice>
      {rowMsg && <Notice type={rowMsg.type}>{rowMsg.text}</Notice>}
      {!d ? (
        <Loading text={c.loading} />
      ) : (
        <>
          <div className={TABLE_WRAP}>
            <table className={TABLE} data-admin-members>
              <thead>
                <tr>
                  <th className={TH}>{p.colUser}</th>
                  <th className={TH}>{p.colPlan}</th>
                  <th className={TH}>{p.colUntil}</th>
                  <th className={TH}>{p.colGrants}</th>
                  <th className={TH}>{p.colStatus}</th>
                  <th className={TH}>
                    <span className="sr-only">{p.revoke}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {d.rows.length === 0 && <EmptyRow cols={6}>{p.none}</EmptyRow>}
                {d.rows.map((m) => (
                  <tr key={m.email} className={ROW}>
                    <td className={TD}>
                      <LinkButton onClick={() => onUser?.(m.email)}>{m.name}</LinkButton>
                      <span className="block text-[.76rem] text-ink-soft">{m.email}</span>
                    </td>
                    <td className={TD}>{p.planName[m.planId] || m.planId}</td>
                    <td className={`${TD} whitespace-nowrap`}>{m.expiresAt ? fmtWhen(m.expiresAt, lang) : "—"}</td>
                    <td className={`${TD} tabular-nums`}>{m.active ? num(m.grantsLeft) : "—"}</td>
                    <td className={TD}>
                      <span className={`rounded-full px-2 py-[2px] text-[.74rem] ${m.active ? "bg-ok-bg text-ok" : "bg-cream-deep text-ink-soft"}`}>{m.active ? p.active : p.expired}</span>
                    </td>
                    <td className={`${TD} min-w-[140px]`}>
                      {m.active && <ReasonAction label={p.revoke} confirmLabel={p.revokeConfirm} placeholder={p.revokeReason} variant="danger" onSubmit={(why) => revoke(m.email, why)} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={d.page} pages={d.pages} total={d.total} onPage={setPage} />
        </>
      )}
    </Section>
  );
}

function Referrals({ onUser }) {
  const { c, lang, p } = useText();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const list = useLoad(() => adminApi.referrals({ q: dq, status, page }), [dq, status, page]);
  const [rowMsg, setRowMsg] = useState(null);
  const d = list.data;

  async function revoke(id, reason) {
    const r = await adminApi.revokeReferral(id, reason);
    if (!r.ok) {
      setRowMsg({ type: "error", text: errOf(p, lang, r) });
      return false;
    }
    setRowMsg({ type: "ok", text: p.revoked });
    list.load();
  }
  const who = (email) => (
    <LinkButton onClick={() => onUser?.(email)} className="block max-w-[220px] truncate">
      {email}
    </LinkButton>
  );

  return (
    <Section title={p.referralsTitle}>
      {d && (
        <div className="flex flex-wrap gap-2.5">
          <Stat label={p.stats.pending} value={num(d.stats.pending)} />
          <Stat label={p.stats.rewarded} value={num(d.stats.rewarded)} tone="text-ok" />
          <Stat label={p.stats.blocked} value={num(d.stats.blocked)} tone="text-rev" />
          <Stat label={p.stats.tokens} value={`✦ ${num(d.stats.tokens)}`} />
        </div>
      )}
      <Card className="flex flex-wrap items-end gap-2.5 p-3">
        <Input type="search" aria-label={p.searchRef} placeholder={p.searchRef} value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} className="min-w-[200px] flex-1" />
        <Select aria-label={p.colStatus} value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} className="sm:w-44">
          {Object.entries(p.refFilter).map(([id, label]) => (
            <option key={id || "all"} value={id}>
              {label}
            </option>
          ))}
        </Select>
        <Button onClick={list.load} disabled={list.loading}>
          {c.refresh}
        </Button>
      </Card>
      <Notice type="error">{list.err}</Notice>
      {rowMsg && <Notice type={rowMsg.type}>{rowMsg.text}</Notice>}
      {!d ? (
        <Loading text={c.loading} />
      ) : (
        <>
          <div className={TABLE_WRAP}>
            <table className={TABLE} data-admin-referrals>
              <thead>
                <tr>
                  <th className={TH}>{p.colReferrer}</th>
                  <th className={TH}>{p.colReferee}</th>
                  <th className={TH}>{p.colStatus}</th>
                  <th className={TH}>{p.colTokens}</th>
                  <th className={TH}>{p.colWhen}</th>
                  <th className={TH}>
                    <span className="sr-only">{p.revoke}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {d.rows.length === 0 && <EmptyRow cols={6}>{p.noRefs}</EmptyRow>}
                {d.rows.map((r) => (
                  <tr key={r.id} className={ROW}>
                    <td className={TD}>
                      {who(r.referrerEmail)}
                      <span className="font-mono text-[.72rem] text-ink-soft">{r.code}</span>
                    </td>
                    <td className={TD}>{who(r.refereeEmail)}</td>
                    <td className={TD}>
                      <span className={`rounded-full px-2 py-[2px] text-[.74rem] ${r.status === "rewarded" ? "bg-ok-bg text-ok" : r.status === "pending" ? "bg-gold/20 text-ink" : "bg-rev-bg text-rev"}`}>
                        {p.refStatus[r.status] || r.status}
                      </span>
                      {r.reason && <span className="mt-0.5 block text-[.74rem] text-ink-soft">{p.refReason[r.reason] || r.reason}</span>}
                    </td>
                    <td className={`${TD} whitespace-nowrap tabular-nums`}>
                      {r.status === "rewarded" || r.status === "revoked" ? `✦ ${num(r.referrerTokens)} / ${num(r.refereeTokens)}` : "—"}
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>{fmtWhen(r.createdAt, lang)}</td>
                    <td className={`${TD} min-w-[140px]`}>
                      {r.status !== "revoked" && <ReasonAction label={p.revoke} confirmLabel={p.revokeConfirm} placeholder={p.revokeReason} variant="danger" onSubmit={(why) => revoke(r.id, why)} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={d.page} pages={d.pages} total={d.total} onPage={setPage} />
        </>
      )}
    </Section>
  );
}

export default function MembersPanel({ onUser }) {
  const { p } = useText();
  return (
    <div className="flex flex-col gap-6 text-left">
      <p className="text-[.9rem] text-ink-soft">{p.intro}</p>
      <Members onUser={onUser} />
      <Referrals onUser={onUser} />
    </div>
  );
}
