"use client";

/* ผู้ใช้ทั้งหมด (แบ่งหน้า + ตัวกรอง) และลิ้นชักรายละเอียดผู้ใช้ 1 คน
   ลิ้นชัก: จัดการบัญชี (ระงับ / สิทธิ์ / ออกทุกเครื่อง / ยืนยันอีเมล / ส่งลิงก์ / ปลดล็อก / ล้าง 2FA) · กระเป๋า · ประวัติต่าง ๆ */

import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/adminApi";
import { errorText } from "@/lib/marketText";
import { Badge, Button, Card, ConfirmButton, Field, Input, Loading, Notice, Select, Tabs, Tokens } from "@/components/market/ui";
import { OrderRow } from "@/components/market/OrdersView";
import { useWallet } from "@/context/WalletContext";
import { useAuth } from "@/context/AuthContext";
import { Drawer, Stat, TxTable, useConsoleText } from "./shared";
import { EmptyRow, Pager, ReasonAction, ROW, TABLE, TABLE_WRAP, TD, TH, baht, fmtAgo, fmtWhen, num, useDebounced, useLoad } from "./kit";


export function UserStatus({ u }) {
  const { c } = useConsoleText();
  if (u.deletedAt) return <Badge status="draft">{c.deletedBadge}</Badge>;
  if (u.status === "suspended") return <Badge status="rejected">{c.suspendedBadge}</Badge>;
  return null;
}

export default function UsersPanel({ onUser }) {
  const { c, lang } = useConsoleText();
  const [q, setQ] = useState("");
  const [f, setF] = useState({ role: "", status: "", verified: "", seller: "", sort: "newest" });
  const [page, setPage] = useState(1);
  const dq = useDebounced(q, 250);
  const set = (k) => (e) => (setF({ ...f, [k]: e.target.type === "checkbox" ? (e.target.checked ? "yes" : "") : e.target.value }), setPage(1));
  useEffect(() => setPage(1), [dq]);
  const { data, err, loading } = useLoad(() => adminApi.searchUsers({ q: dq, ...f, page, limit: 50 }), [dq, f, page]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-2">
        <Input type="search" className="min-w-[200px] flex-[2_1_220px]" placeholder={c.userSearch} value={q} onChange={(e) => setQ(e.target.value)} aria-label={c.userSearch} />
        <Select className="flex-[1_1_120px]" value={f.role} onChange={set("role")} aria-label={c.fRole}>
          <option value="">{c.fRole}: {c.all}</option>
          {Object.entries(c.roles).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select className="flex-[1_1_130px]" value={f.status} onChange={set("status")} aria-label={c.fStatus}>
          <option value="">{c.fStatus}: {c.all}</option>
          {Object.entries(c.statuses).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select className="flex-[1_1_130px]" value={f.verified} onChange={set("verified")} aria-label={c.fVerified}>
          <option value="">{c.fVerified}: {c.all}</option>
          <option value="yes">{c.verified}</option>
          <option value="no">{c.unverified}</option>
        </Select>
        <Select className="flex-[1_1_150px]" value={f.sort} onChange={set("sort")} aria-label={c.fSort}>
          {Object.entries(c.sorts).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <label className="flex min-h-[40px] items-center gap-2 px-1 text-[.88rem] text-ink">
          <input type="checkbox" checked={f.seller === "yes"} onChange={set("seller")} className="h-4 w-4 accent-[rgb(var(--accent-deep-rgb))]" />
          {c.fSeller}
        </label>
      </div>
      <Notice type="error">{err}</Notice>
      {!data ? (
        <Loading text={c.loading} />
      ) : (
        <>
          <div className={`${TABLE_WRAP} transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <table className={TABLE}>
              <thead>
                <tr>
                  {[c.colUser, c.colBalance, c.colIn, c.colSpent, c.colOrders, c.colShop, c.colLastSeen].map((h, i) => (
                    <th key={h} scope="col" className={`${TH} ${i >= 1 && i <= 4 ? "text-right" : ""}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {!data.items.length && <EmptyRow cols={7}>{c.noUsers}</EmptyRow>}
                {data.items.map((u) => (
                  <tr key={u.email} className={`${ROW} cursor-pointer ${u.status === "suspended" || u.deletedAt ? "opacity-75" : ""}`} onClick={() => onUser(u.email)}>
                    <td className={TD}>
                      <button
                        type="button"
                        onClick={(e) => (e.stopPropagation(), onUser(u.email))}
                        className="block text-left text-ink underline-offset-2 hover:text-accent-deep hover:underline"
                      >
                        {u.name} {u.role === "admin" && <Badge status="approved">admin</Badge>} <UserStatus u={u} />
                      </button>
                      <span className="text-[.78rem] text-ink-soft">
                        {u.email} · {u.verified ? c.verified : c.unverified}
                      </span>
                    </td>
                    <td className={`${TD} text-right`}>
                      <Tokens n={u.balance} className="font-display text-ink" />
                    </td>
                    <td className={`${TD} text-right tabular-nums text-ok`}>{num(u.toppedUp + u.granted)}</td>
                    <td className={`${TD} text-right tabular-nums text-ink-soft`}>{num(u.spentReadings + u.marketSpent - u.marketRefunded)}</td>
                    <td className={`${TD} text-right tabular-nums`}>{u.orders}</td>
                    <td className={TD}>
                      {u.shop ? (
                        <>
                          <span className="block text-ink">{u.shop.name}</span>
                          <Badge status={u.shop.status}>{u.shop.status}</Badge>
                        </>
                      ) : (
                        <span className="text-ink-soft">—</span>
                      )}
                    </td>
                    <td className={`${TD} whitespace-nowrap text-ink-soft`} title={u.lastSeen ? fmtWhen(u.lastSeen, lang) : undefined}>
                      {fmtAgo(u.lastSeen, lang)}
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

// ---------------------------------------------------------------- จัดการบัญชี
function AccountActions({ d, reload }) {
  const { c, lang } = useConsoleText();
  const { user: me } = useAuth();
  const [msg, setMsg] = useState(null);
  const u = d.user;
  const isSelf = me?.email === u.email;
  const deleted = !!u.deletedAt;

  async function run(action, body, okText) {
    setMsg(null);
    const r = await adminApi.userAction(u.email, action, body);
    if (r.ok) {
      setMsg({ type: "ok", text: typeof okText === "function" ? okText(r.data) : okText || c.done });
      reload();
      return true;
    }
    setMsg({ type: "error", text: errorText(lang, r) });
    return false;
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-display text-ink">{c.accountActions}</h4>
        <span className="text-[.8rem] text-ink-soft">
          {c.lastLogin}: {fmtWhen(u.lastLoginAt, lang)}
          {u.lastLoginIp && ` · ${c.fromIp(u.lastLoginIp)}`}
        </span>
      </div>
      {u.status === "suspended" && <Notice type="error">{c.suspendedWhy(u.statusReason || "—")}</Notice>}
      {d.locked?.length > 0 && <Notice type="info">🔒 {c.lockedNote(d.locked.length)}</Notice>}
      {u.isAdminByConfig && <p className="text-[.8rem] text-ink-soft">{c.adminByConfig}</p>}
      {d.mfa && (
        <p className="text-[.8rem] text-ink-soft">
          🔐 {d.mfa.enabled ? `${c.mfaOn} · ${c.mfaRecoveryLeft(d.mfa.recoveryRemaining)}` : c.mfaOff}
        </p>
      )}

      {!deleted && !isSelf && (
        <div className="flex flex-wrap items-start gap-2">
          {u.status === "suspended" ? (
            <ConfirmButton confirmText={c.unsuspendConfirm} onConfirm={() => run("unsuspend")}>
              {c.unsuspend}
            </ConfirmButton>
          ) : (
            u.role !== "admin" && (
              <ReasonAction label={c.suspend} confirmLabel={c.suspendConfirm} placeholder={c.suspendPh} variant="danger" onSubmit={(reason) => run("suspend", { reason })}>
                <p className="text-[.82rem] text-ink-soft">{c.suspendHint}</p>
              </ReasonAction>
            )
          )}
          {!u.isAdminByConfig && u.status !== "suspended" && u.verified && (
            <ReasonAction
              label={u.role === "admin" ? c.makeUser : c.makeAdmin}
              onSubmit={(reason) => run("role", { role: u.role === "admin" ? "user" : "admin", reason })}
            >
              <p className="text-[.82rem] text-ink-soft">{c.roleHint}</p>
            </ReasonAction>
          )}
          <ConfirmButton confirmText={c.revokeConfirm} onConfirm={() => run("revoke-sessions", {}, (x) => c.revoked(x.revoked))} disabled={!d.sessions.length}>
            {c.revokeSessions}
          </ConfirmButton>
          {/* ผู้ใช้ทำอุปกรณ์ 2FA หาย → ล้างให้ (ต้องมีเหตุผล · ผู้ใช้ถูกออกจากระบบทุกเครื่อง) */}
          {d.mfa?.enabled && (
            <ReasonAction label={c.mfaReset} confirmLabel={c.mfaResetConfirm} placeholder={c.mfaResetPh} variant="danger" onSubmit={(reason) => run("mfa-reset", { reason }, c.mfaResetDone)}>
              <p className="text-[.82rem] text-ink-soft">{c.mfaResetHint}</p>
            </ReasonAction>
          )}
        </div>
      )}
      {!deleted && (
        <div className="flex flex-wrap gap-2">
          {!u.verified && (
            <>
              <Button onClick={() => run("verify")}>{c.verifyEmail}</Button>
              <Button onClick={() => run("send-verify", {}, c.sent)}>{c.sendVerify}</Button>
            </>
          )}
          {u.provider !== "google" && u.verified && <Button onClick={() => run("send-reset", {}, c.sent)}>{c.sendReset}</Button>}
          {d.locked?.length > 0 && <Button onClick={() => run("unlock")}>{c.unlock}</Button>}
        </div>
      )}
      <Notice type={msg?.type}>{msg?.text}</Notice>
    </Card>
  );
}

// ---------------------------------------------------------------- ตารางย่อยในลิ้นชัก
function MiniTable({ head, rows, empty }) {
  return (
    <div className={TABLE_WRAP}>
      <table className={TABLE}>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className={TH}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {!rows.length && <EmptyRow cols={head.length}>{empty}</EmptyRow>}
          {rows.map((cells, i) => (
            <tr key={i} className={ROW}>
              {cells.map((x, j) => (
                <td key={j} className={`${TD} text-[.82rem]`}>
                  {x}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const shortUa = (ua) => {
  if (!ua) return "—";
  const os = /Windows/.test(ua) ? "Windows" : /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : /node|undici|curl/i.test(ua) ? "API" : "";
  return [br, os].filter(Boolean).join(" · ") || ua.slice(0, 40);
};
export { shortUa };

export function auditDetail(a) {
  const d = a.detail || {};
  if (a.action === "settings.update" && d.changed)
    return Object.entries(d.changed)
      .map(([k, v]) => `${k}: ${JSON.stringify(v.from)} → ${JSON.stringify(v.to)}`)
      .join(" · ");
  return Object.entries(d)
    .filter(([, v]) => v !== "" && v !== undefined && v !== null)
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`)
    .join(" · ");
}

// ---------------------------------------------------------------- รายละเอียดผู้ใช้ 1 คน
export function UserDrawer({ email, onClose, onOrder, onAllTx }) {
  const { c, lang } = useConsoleText();
  const { refresh: refreshMyWallet } = useWallet();
  const [tab, setTab] = useState("tx");
  const [adj, setAdj] = useState({ tokens: "", note: "" });
  const [adjMsg, setAdjMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const { data: d, err, load } = useLoad(() => adminApi.user(email), [email]);
  const reload = useCallback(() => load(), [load]);

  async function adjust(e) {
    e.preventDefault();
    if (busy) return;
    setAdjMsg(null);
    setBusy(true);
    const n = parseInt(adj.tokens, 10);
    const r = await adminApi.grant(email, n, adj.note.trim());
    setBusy(false);
    if (r.ok) {
      setAdj({ tokens: "", note: "" });
      setAdjMsg({ type: "ok", text: c.adjusted });
      load();
      refreshMyWallet();
    } else setAdjMsg({ type: "error", text: errorText(lang, r) });
  }
  const adjOk = Number.isInteger(parseInt(adj.tokens, 10)) && parseInt(adj.tokens, 10) !== 0 && adj.note.trim().length >= 3;

  return (
    <Drawer onClose={onClose} title={d ? `${d.user.name} · ${d.user.email}` : email}>
      <Notice type="error">{err}</Notice>
      {!d ? (
        !err && <Loading text={c.loading} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-[.82rem]">
            <Badge status={d.user.role === "admin" ? "approved" : "draft"}>{c.roles[d.user.role] || d.user.role}</Badge>
            <Badge status={d.user.verified ? "completed" : "pending"}>{d.user.verified ? c.verified : c.unverified}</Badge>
            <UserStatus u={d.user} />
            {d.mfa?.enabled && <Badge status="completed">{c.mfaOn}</Badge>}
            <span className="text-ink-soft">
              {d.user.provider} · {c.joined} {fmtWhen(d.user.createdAt, lang)} · {c.readings}: {d.readings}
            </span>
          </div>

          <AccountActions d={d} reload={reload} />

          <section className="flex flex-col gap-2">
            <h4 className="font-display text-ink">{c.walletSummary}</h4>
            <div className="flex flex-wrap gap-2">
              <Stat label={c.colBalance} value={<Tokens n={d.wallet.balance} />} />
              <Stat label={c.toppedUp} value={num(d.wallet.toppedUp)} tone="text-ok" />
              <Stat label={c.granted} value={num(d.wallet.granted)} tone="text-ok" />
              <Stat label={c.spentReadings} value={num(d.wallet.spentReadings)} tone="text-rev" />
              <Stat label={c.marketSpent} value={num(d.wallet.marketSpent)} tone="text-rev" />
              <Stat label={c.marketRefunded} value={num(d.wallet.marketRefunded)} />
            </div>
          </section>

          {!d.user.deletedAt && (
            <Card className="p-3">
              <form onSubmit={adjust} className="flex flex-col gap-2">
                <h4 className="font-display text-ink">{c.adjust}</h4>
                <p className="text-[.8rem] text-ink-soft">{c.adjustHint}</p>
                <div className="flex flex-wrap items-end gap-2">
                  <Field label={c.amount} className="w-32">
                    <Input type="number" step="1" min="-1000000" max="1000000" inputMode="numeric" value={adj.tokens} onChange={(e) => setAdj({ ...adj, tokens: e.target.value })} />
                  </Field>
                  <Field label={`${c.note} *`} className="min-w-[180px] flex-1">
                    <Input value={adj.note} maxLength={200} required minLength={3} onChange={(e) => setAdj({ ...adj, note: e.target.value })} />
                  </Field>
                  <Button type="submit" variant="primary" disabled={!adjOk || busy}>
                    {busy ? c.working : c.apply}
                  </Button>
                </div>
                <Notice type={adjMsg?.type}>{adjMsg?.text}</Notice>
              </form>
            </Card>
          )}

          {d.shop && (
            <Card className="flex flex-wrap items-center justify-between gap-2 p-3">
              <div>
                <span className="font-display text-ink">🏪 {d.shop.name}</span> <Badge status={d.shop.status}>{d.shop.status}</Badge>
                {d.shop.payoutInfo && (
                  <p className="text-[.8rem] text-ink-soft">
                    {d.shop.payoutInfo.bankName} · {d.shop.payoutInfo.accountName} · <span className="font-mono">{d.shop.payoutInfo.accountNo}</span>
                  </p>
                )}
              </div>
              <Tokens n={d.shop.balance} className="font-display text-[1.1rem] text-ok" />
            </Card>
          )}

          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              ["tx", c.userTx, d.transactions.length],
              ...(d.shop ? [["shop", c.shopTx, d.shopTransactions.length]] : []),
              ["orders", c.userOrders, d.orders.length],
              ["security", c.tSecurity],
              ["payments", c.tPayments, d.payments.length],
              ["ai", c.tAi],
              ["consents", c.tConsents],
              ["audit", c.tAudit],
            ]}
          />
          {tab === "tx" && (
            <>
              <TxTable rows={d.transactions} onOrder={onOrder} compact />
              <button type="button" onClick={() => onAllTx({ email })} className="self-end text-[.85rem] text-accent-deep hover:underline">
                {c.viewAllTx}
              </button>
            </>
          )}
          {tab === "shop" && <TxTable rows={d.shopTransactions} onOrder={onOrder} compact />}
          {tab === "orders" &&
            (d.orders.length ? (
              <div className="flex flex-col gap-2">
                {d.orders.map((o) => (
                  <OrderRow key={o.id} o={o} onOpen={() => onOrder(o.id)} />
                ))}
              </div>
            ) : (
              <p className="py-4 text-center italic text-ink-soft">{c.noOrders}</p>
            ))}
          {tab === "security" && (
            <div className="flex flex-col gap-3">
              <h5 className="font-display text-[.95rem] text-ink">{c.sessions}</h5>
              <MiniTable
                head={[c.device, c.loginIp, c.started, c.lastUsed]}
                empty={c.noSessions}
                rows={d.sessions.map((s) => [
                  <span key="d">
                    {shortUa(s.ua)}
                    {s.persistent && <span className="block text-[.72rem] text-ink-soft">{c.remember}</span>}
                  </span>,
                  <span key="ip" className="font-mono">{s.ip || "—"}</span>,
                  fmtWhen(s.startedAt, lang),
                  fmtAgo(s.lastUsedAt, lang),
                ])}
              />
              <h5 className="font-display text-[.95rem] text-ink">{c.logins}</h5>
              <MiniTable
                head={[c.colTime, c.result, c.loginIp, c.device]}
                empty={c.noLogins}
                rows={d.logins.map((l) => [
                  fmtWhen(l.at, lang),
                  l.ok ? <span key="r" className="text-ok">✓ {c.ok}</span> : <span key="r" className="text-rev">✕ {c.reasons[l.reason] || l.reason || c.failed}</span>,
                  <span key="ip" className="font-mono">{l.ip || "—"}</span>,
                  shortUa(l.ua),
                ])}
              />
            </div>
          )}
          {tab === "payments" && (
            <MiniTable
              head={[c.colTime, c.method, c.colBaht, c.colTokens, c.colStatus]}
              empty={c.noPayments}
              rows={d.payments.map((p) => [
                fmtWhen(p.createdAt, lang),
                c.methods[p.method] || p.method,
                baht(p.amount),
                num(p.tokens),
                <Badge key="s" status={p.status === "paid" ? "completed" : p.status === "pending" ? "pending" : "rejected"}>
                  {c.payStatus[p.status] || p.status}
                </Badge>,
              ])}
            />
          )}
          {tab === "ai" && (
            <MiniTable
              head={[c.byFeature, c.byModel, c.calls, c.lastUsed]}
              empty={c.noAi}
              rows={d.aiUsage.map((a) => [c.features[a.feature] || a.feature || "—", a.model || "—", num(a.count), fmtAgo(a.last, lang)])}
            />
          )}
          {tab === "consents" && (
            <MiniTable
              head={[c.colTime, c.colType, c.colStatus, c.loginIp]}
              empty={c.noConsents}
              rows={d.consents.map((x) => [
                fmtWhen(x.at, lang),
                `${x.kind}${x.version ? ` (${x.version})` : ""}`,
                x.granted ? c.consentGranted : c.consentWithdrawn,
                <span key="ip" className="font-mono">{x.ip || "—"}</span>,
              ])}
            />
          )}
          {tab === "audit" && (
            <MiniTable
              head={[c.colTime, c.actor, c.action, c.detail]}
              empty={c.noAudit}
              rows={d.audit.map((a) => [fmtWhen(a.at, lang), a.actor, c.actions[a.action] || a.action, <span key="d" className="break-all text-ink-soft">{auditDetail(a)}</span>])}
            />
          )}
        </>
      )}
    </Drawer>
  );
}
