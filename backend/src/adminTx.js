// =====================================================================
// adminTx.js — มุมมองแอดมิน: ธุรกรรมทั้งหมด / ผู้ใช้ / ตรวจยอดเงิน (PostgreSQL)
// ---------------------------------------------------------------------
// ทุกการเคลื่อนไหวของโทเคนอยู่ในตาราง ledger แต่แต่ละชนิดเก็บฟิลด์ต่างกัน
// (เติมเงิน / ดูดวง / แอดมินเติม / ตลาด) ไฟล์นี้แปลงให้เป็นรูปแบบเดียวกัน
// เพื่อค้นหา กรอง รวมยอด และส่งออก CSV ได้
//
// "บัญชี" ของแต่ละแถว:
//   user:<email>   กระเป๋าผู้ใช้          shop:<shopId>  ยอดรายได้ร้าน
//   platform       ค่าคอมของแพลตฟอร์ม
// =====================================================================

import * as db from "./pg/db.js";
import * as R from "./pg/repo.js";
import { publicUser, isAdminIdentity } from "./auth.js";
import { orderView } from "./market/service.js";
import { publicShop } from "./market/models.js";

// ชนิดรายการ → กลุ่ม (ใช้กรอง/แสดงสี) — ตรงกับ type ที่เขียนลง ledger ทั้งระบบ
export const TX_TYPES = {
  topup: "wallet",
  spend: "wallet",
  spend_refund: "wallet",
  grant: "wallet",
  membership: "wallet", // ค่าสมาชิก Selene Plus (tokens = 0 · ยอดเงินใน data.amount)
  member_grant: "wallet", // โทเคนรายเดือนของสมาชิก
  referral_reward: "wallet",
  referral_revoke: "wallet",
  market_hold: "market",
  market_refund: "market",
  market_release: "market",
  market_fee: "platform",
  market_payout: "payout",
};
const groupTypes = (g) => Object.entries(TX_TYPES).filter(([, v]) => v === g).map(([k]) => k);

// รายการนี้ทำให้ยอดเปลี่ยนจริงหรือยัง (เติมเงินที่ยังไม่จ่าย = ยังไม่เข้ากระเป๋า)
// หมายเหตุ: ถอนเงินที่ถูกปฏิเสธ แถวเดิม (status "reversed") ยังนับ เพราะมีแถวคืนเงิน (+) คู่กันอยู่แล้ว
const SETTLED_SQL = `not (type = 'topup' and status <> 'paid')`;
const settled = (x) => !(x.type === "topup" && x.status !== "paid");

function account(x) {
  if (x.email) return `user:${x.email}`;
  if (x.shopId) return `shop:${x.shopId}`;
  if (x.account) return x.account;
  return "unknown";
}

async function nameMaps() {
  const users = new Map((await db.q(`select email, name from users`)).map((r) => [r.email, r.name]));
  const shops = new Map((await db.q(`select id, name from shops`)).map((r) => [r.id, r.name]));
  return { users, shops };
}

// แปลงแถว ledger → รูปแบบเดียวกันสำหรับแอดมิน
function normalize(x, names) {
  let label = account(x);
  if (x.email) label = names.users.get(x.email) ? `${names.users.get(x.email)} (${x.email})` : x.email;
  else if (x.shopId) label = names.shops.get(x.shopId) || x.shopId;
  else if (x.account === "platform") label = "Selene (platform)";
  return {
    id: x.id,
    ts: x.ts,
    type: x.type,
    group: TX_TYPES[x.type] || "other",
    account: account(x),
    accountLabel: label,
    email: x.email || null,
    shopId: x.shopId || null,
    tokens: Number(x.tokens) || 0,
    settled: settled(x),
    status: x.status || "done",
    orderId: x.orderId || null,
    payoutId: x.payoutId || null,
    action: x.action || null,
    amount: x.amount ?? null, // เงินบาทของการเติมเงิน
    by: x.by || null,
    note: x.note || "",
  };
}

// วันที่แบบ YYYY-MM-DD ตามเวลาท้องถิ่นของเซิร์ฟเวอร์ (ไม่ใช่ UTC)
const dayStart = (d) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || ""));
  return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : null;
};

// สร้างเงื่อนไข SQL จากตัวกรอง — ทุกค่าส่งเป็นพารามิเตอร์ (กัน SQL injection)
function buildWhere(q, names) {
  const where = [];
  const params = [];
  const p = (v) => {
    params.push(v);
    return `$${params.length}`;
  };
  if (q.type) {
    const types = String(q.type).split(",").flatMap((t) => (groupTypes(t).length ? groupTypes(t) : [t]));
    where.push(`type = any(${p(types)})`);
  }
  if (q.account) {
    const a = String(q.account);
    if (a.startsWith("user:")) where.push(`email = ${p(a.slice(5))}`);
    else if (a.startsWith("shop:")) where.push(`shop_id = ${p(a.slice(5))}`);
    else where.push(`account = ${p(a)}`);
  }
  if (q.email) where.push(`email = ${p(String(q.email).toLowerCase())}`);
  if (q.shopId) where.push(`shop_id = ${p(q.shopId)}`);
  if (q.orderId) where.push(`order_id = ${p(q.orderId)}`);
  if (q.direction === "in") where.push(`tokens > 0`);
  if (q.direction === "out") where.push(`tokens < 0`);
  const from = dayStart(q.from);
  const to = dayStart(q.to);
  if (from !== null) where.push(`ts >= ${p(from)}`);
  if (to !== null) where.push(`ts < ${p(to + 24 * 3600 * 1000)}`);
  if (q.q) {
    const needle = String(q.q).toLowerCase().trim().slice(0, 100);
    const like = p(`%${needle.replace(/[\\%_]/g, (m) => "\\" + m)}%`);
    // ค้นในชื่อผู้ใช้/ร้านด้วย: แปลงชื่อที่ตรง → email / shop id
    const emails = [...names.users].filter(([e, n]) => e.toLowerCase().includes(needle) || (n || "").toLowerCase().includes(needle)).map(([e]) => e);
    const shops = [...names.shops].filter(([, n]) => (n || "").toLowerCase().includes(needle)).map(([id]) => id);
    where.push(
      `(lower(id) like ${like} or lower(type) like ${like} or lower(coalesce(order_id,'')) like ${like}
        or lower(coalesce(payout_id,'')) like ${like} or lower(data::text) like ${like}
        or email = any(${p(emails)}) or shop_id = any(${p(shops)}))`
    );
  }
  return { where: where.join(" and "), params };
}

export async function queryTransactions(q = {}, { limit = null, offset = 0 } = {}) {
  const names = await nameMaps();
  const { where, params } = buildWhere(q, names);
  const W = where ? `where ${where}` : "";

  const sum = await db.one(
    `select count(*)::int as count,
            coalesce(sum(tokens) filter (where tokens > 0 and ${SETTLED_SQL}), 0)::int as "in",
            coalesce(-sum(tokens) filter (where tokens < 0 and ${SETTLED_SQL}), 0)::int as "out"
       from ledger ${W}`,
    params
  );
  const byTypeRows = await db.q(
    `select type, count(*)::int as count, coalesce(sum(tokens), 0)::int as tokens from ledger ${W ? W + " and" : "where"} ${SETTLED_SQL} group by type`,
    params
  );
  const summary = {
    count: sum.count,
    in: sum.in,
    out: sum.out,
    net: sum.in - sum.out,
    byType: Object.fromEntries(byTypeRows.map((r) => [r.type, { count: r.count, tokens: r.tokens }])),
  };

  const page = limit ? `limit ${Number(limit)} offset ${Number(offset)}` : "";
  const rows = (await R.ledgerWhere(db, where, params, `order by ts desc, id desc ${page}`)).map((x) => normalize(x, names));
  return { rows, summary };
}

export async function listTransactions(q = {}) {
  const limit = Math.min(200, Math.max(1, parseInt(q.limit, 10) || 50));
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const { rows, summary } = await queryTransactions(q, { limit, offset: (page - 1) * limit });
  return { items: rows, summary, page, pages: Math.max(1, Math.ceil(summary.count / limit)), limit };
}

// CSV (มี BOM ให้ Excel อ่านภาษาไทยถูก) — กัน CSV/formula injection ด้วยการนำหน้า ' ถ้าขึ้นต้นด้วย = + - @
export async function transactionsCsv(q = {}) {
  const { rows } = await queryTransactions(q);
  const cols = ["id", "time", "type", "account", "accountLabel", "tokens", "status", "settled", "orderId", "payoutId", "action", "amount", "by", "note"];
  const esc = (v) => {
    let s = v === null || v === undefined ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [cols.join(",")];
  for (const r of rows) {
    const rec = { ...r, time: new Date(r.ts).toISOString() };
    lines.push(cols.map((c) => esc(rec[c])).join(","));
  }
  return "﻿" + lines.join("\r\n");
}

// ---------------------------------------------------------------------
// ผู้ใช้
// ---------------------------------------------------------------------

// ยอดสรุปต่อผู้ใช้จาก ledger (คำนวณใน SQL ทีเดียวทุกคน)
const TOTALS_SQL = `
  select email,
    coalesce(sum(tokens) filter (where type = 'topup' and status = 'paid'), 0)::int as topped_up,
    coalesce(sum(tokens) filter (where type = 'grant'), 0)::int as granted,
    coalesce(-sum(tokens) filter (where type in ('spend','spend_refund')), 0)::int as spent_readings,
    coalesce(-sum(tokens) filter (where type = 'market_hold'), 0)::int as market_spent,
    coalesce(sum(tokens) filter (where type = 'market_refund'), 0)::int as market_refunded,
    count(*)::int as tx_count
  from ledger where email is not null`;

const totalsOf = (r) => ({
  toppedUp: r?.topped_up || 0,
  granted: r?.granted || 0,
  spentReadings: r?.spent_readings || 0,
  marketSpent: r?.market_spent || 0,
  marketRefunded: r?.market_refunded || 0,
  txCount: r?.tx_count || 0,
});

const USER_SELECT = `
  select u.*, coalesce(w.balance, 0) as balance,
         (select count(*)::int from orders o where o.buyer_email = u.email) as orders,
         greatest((select max(ts) from events e where e.email = u.email), (extract(epoch from u.last_seen_at) * 1000)::bigint) as last_seen,
         to_jsonb(s) as shop, to_jsonb(t) as totals
    from users u
    left join wallets w on w.email = u.email
    left join shops s on s.owner_email = u.email
    left join (${TOTALS_SQL} group by email) t on t.email = u.email`;

function userRow(r) {
  const u = R.fromRow("users", r);
  const shop = r.shop ? R.fromRow("shops", r.shop) : null;
  return {
    ...publicUser(u),
    verified: !!u.verified,
    status: u.status || "active",
    statusReason: u.statusReason || "",
    lastLoginAt: u.lastLoginAt || null,
    deletedAt: u.deletedAt || null,
    balance: r.balance,
    orders: r.orders,
    shop: shop ? { id: shop.id, name: shop.name, status: shop.status, balance: shop.balance } : null,
    lastSeen: r.last_seen ? Number(r.last_seen) : null,
    ...totalsOf(r.totals),
  };
}

const likeOf = (needle) => `%${needle.replace(/[\\%_]/g, (m) => "\\" + m)}%`;

export async function listUsers(q = {}) {
  const needle = String(q.q || "").toLowerCase().trim();
  const rows = await db.q(
    `${USER_SELECT}
      where ($1 = '' or lower(u.email) like $2 or lower(u.name) like $2)
      order by u.created_at desc limit 1000`,
    [needle, likeOf(needle)]
  );
  return rows.map(userRow);
}

// ค้นหาผู้ใช้แบบแบ่งหน้า + ตัวกรอง (คอนโซลแอดมิน)
const USER_SORT = {
  newest: "u.created_at desc",
  oldest: "u.created_at asc",
  balance: "balance desc, u.created_at desc",
  active: "last_seen desc nulls last",
  name: "lower(u.name) asc",
};
export async function searchUsers(q = {}) {
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 25));
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const where = [];
  const params = [];
  const p = (v) => (params.push(v), `$${params.length}`);
  const needle = String(q.q || "").toLowerCase().trim().slice(0, 100);
  if (needle) {
    const l = p(likeOf(needle));
    where.push(`(lower(u.email) like ${l} or lower(u.name) like ${l})`);
  }
  if (["user", "admin"].includes(q.role)) where.push(`u.role = ${p(q.role)}`);
  if (["active", "suspended"].includes(q.status)) where.push(`u.status = ${p(q.status)} and u.deleted_at is null`);
  if (q.status === "deleted") where.push(`u.deleted_at is not null`);
  if (q.verified === "yes") where.push(`u.verified`);
  if (q.verified === "no") where.push(`not u.verified`);
  if (q.seller === "yes") where.push(`s.id is not null`);
  const W = where.length ? `where ${where.join(" and ")}` : "";
  const sort = USER_SORT[q.sort] || USER_SORT.newest;
  const total = (await db.one(`select count(*)::int as n from users u left join shops s on s.owner_email = u.email ${W}`, params)).n;
  const rows = await db.q(`${USER_SELECT} ${W} order by ${sort} limit ${limit} offset ${(page - 1) * limit}`, params);
  return { items: rows.map(userRow), total, page, pages: Math.max(1, Math.ceil(total / limit)), limit };
}

export async function userDetail(email) {
  const u = await R.get(db, "users", String(email).toLowerCase());
  if (!u) return null;
  const shop = R.fromRow("shops", await db.one(`select * from shops where owner_email = $1`, [u.email]));
  const totals = await db.one(`${TOTALS_SQL} and email = $1 group by email`, [u.email]);
  const wallet = await db.one(`select balance from wallets where email = $1`, [u.email]);
  const orders = await R.ordersWhere(db, "buyer_email = $1", [u.email]);
  const admin = new Set(["admin"]);
  return {
    user: {
      ...publicUser(u),
      verified: !!u.verified,
      status: u.status || "active",
      statusReason: u.statusReason || "",
      lastLoginAt: u.lastLoginAt || null,
      lastLoginIp: u.lastLoginIp || null,
      lastSeenAt: u.lastSeenAt || null,
      isAdminByConfig: isAdminIdentity(u.email),
      deletedAt: u.deletedAt || null,
    },
    wallet: { balance: wallet?.balance ?? 0, ...totalsOf(totals) },
    shop: shop ? publicShop(shop, { owner: true }) : null,
    transactions: (await queryTransactions({ email: u.email }, { limit: 200 })).rows,
    shopTransactions: shop ? (await queryTransactions({ shopId: shop.id }, { limit: 200 })).rows : [],
    orders: await Promise.all(orders.map((o) => orderView(o, admin))),
    readings: (await db.one(`select count(*)::int as n from events where email = $1`, [u.email])).n,
  };
}

// ---------------------------------------------------------------------
// ตรวจยอด: ยอดคงเหลือจริง เทียบกับผลรวมใน ledger ของบัญชีนั้น
// ---------------------------------------------------------------------
export async function walletCheck() {
  const wallets = await db.q(
    `select w.email as id, coalesce(u.name, w.email) as label, w.balance,
            coalesce((select sum(tokens) from ledger l where l.email = w.email and ${SETTLED_SQL}), 0)::int as ledger
       from wallets w left join users u on u.email = w.email`
  );
  // ยอดร้าน = ปล่อยเงิน − ถอน (ถอนที่ยังรอ ถูกกันไว้แล้วตอนขอ จึงนับด้วย)
  const shops = await db.q(
    `select s.id, s.name as label, s.balance,
            coalesce((select sum(tokens) from ledger l where l.shop_id = s.id), 0)::int as ledger
       from shops s`
  );
  const rows = [
    ...wallets.map((r) => ({ account: `user:${r.id}`, label: r.label, kind: "wallet", balance: r.balance, ledger: r.ledger })),
    ...shops.map((r) => ({ account: `shop:${r.id}`, label: r.label, kind: "shop", balance: r.balance, ledger: r.ledger })),
  ];
  for (const r of rows) r.diff = r.balance - r.ledger;
  const mismatches = rows.filter((r) => r.diff !== 0);
  const t = await db.one(
    `select (select coalesce(sum(balance), 0) from wallets)::int as wallets,
            (select coalesce(sum(balance), 0) from shops)::int as shops,
            (select coalesce(sum(tokens), 0) from ledger where account = 'platform')::int as fees,
            ((select count(*) from payments where status = 'pending') + (select count(*) from ledger where type = 'topup' and status = 'pending'))::int as pending`
  );
  return {
    checked: rows.length,
    ok: mismatches.length === 0,
    mismatches,
    totals: { wallets: t.wallets, shops: t.shops, platformFees: t.fees, pendingTopups: t.pending },
  };
}
