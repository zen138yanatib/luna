// =====================================================================
// finance.js — รายงานการเงินรายเดือน (คอนโซลแอดมิน → การเงิน → รายงานรายเดือน)
// ---------------------------------------------------------------------
// ทุกตัวเลขคำนวณจาก ledger / payments / payouts (แหล่งเดียวกับตรวจยอด) — ไม่มีตัวเลขที่พิมพ์เอง
//
//  เงินเข้า        เติมเงิน (บาท แยกตามช่องทาง: mock / omise / manual = แอดมินยืนยันโอนนอกระบบ)
//                 สมาชิก Selene Plus (บาท แยกตามแผน — ledger type membership)
//  โทเคนโปรโมชัน    โทเคนรายเดือนของสมาชิก (member_grant) + รางวัลชวนเพื่อน (referral_reward − referral_revoke)
//  การใช้โทเคน     AI (ai + chat) / ดูดวงอื่น ๆ — สุทธิหลังคืนเงินเมื่อ AI ล้มเหลว
//  ตลาด           GMV (ยอดที่ผู้ซื้อจ่ายเข้า escrow) · ค่าคอม · คืนเงินผู้ซื้อ · ปล่อยให้ร้าน · จ่ายถอนแล้ว
//  หนี้สินคงค้าง    ณ สิ้นเดือน (หรือ ณ ตอนนี้ถ้าเป็นเดือนปัจจุบัน):
//                 โทเคนในกระเป๋าผู้ใช้ + ยอดร้าน + เงินพักใน escrow + ถอนที่รอโอน
//                 คิดย้อนจาก ledger ทั้งหมด จึงดูเดือนในอดีตได้ด้วย
//  ตรวจยอด         ผล walletCheck + moneyCheck ปัจจุบัน
//
// เดือน = ตามเวลาท้องถิ่นของเซิร์ฟเวอร์ (เหมือนตัวกรองวันที่อื่น ๆ ในคอนโซล)
// หน่วย: เติมเงินเป็นบาท (฿) · ที่เหลือเป็นโทเคน (✦) — อัตราฐาน 1 บาท = 1 โทเคน
// =====================================================================

import * as db from "./pg/db.js";
import { walletCheck } from "./adminTx.js";
import { moneyCheck } from "./market/service.js";

const SETTLED_SQL = `not (type = 'topup' and status <> 'paid')`;
const AI_ACTIONS = ["ai", "chat"];
// เวลาที่เงินเติมเข้ากระเป๋าจริง: แอดมินยืนยันทีหลัง → paidAt · จ่ายผ่าน gateway → ts ของแถว
const TOPUP_TS = `coalesce((data->>'paidAt')::bigint, ts)`;
const msOf = (col) => `(extract(epoch from ${col}) * 1000)::bigint`;

export const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

// "YYYY-MM" → { key, start, end } (ms) · ค่าผิดรูป/เดือนในอนาคต → เดือนปัจจุบัน
export function parseMonth(v, now = new Date()) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(v || ""));
  let y = now.getFullYear();
  let mo = now.getMonth();
  if (m && +m[2] >= 1 && +m[2] <= 12 && +m[1] >= 2000) {
    const cand = new Date(+m[1], +m[2] - 1, 1);
    if (cand.getTime() <= now.getTime()) [y, mo] = [+m[1], +m[2] - 1];
  }
  const start = new Date(y, mo, 1).getTime();
  const end = new Date(y, mo + 1, 1).getTime();
  return { key: monthKey(new Date(start)), start, end };
}

const n = (v) => Number(v) || 0;
const money = (v) => Math.round(n(v) * 100) / 100;

// ---------------------------------------------------------------------
// ตัวเลขของช่วงเวลาหนึ่ง (แยกเป็นถัง ๆ ด้วย width_bucket — ถัง 1..N ตามขอบที่ส่งมา)
// ---------------------------------------------------------------------
async function bucketed(bounds) {
  const B = `$1::bigint[]`;
  const lo = bounds[0];
  const hi = bounds[bounds.length - 1];
  const p = [bounds, lo, hi];
  const topups = await db.q(
    `select width_bucket(${TOPUP_TS}, ${B}) as b, coalesce(data->>'provider', 'manual') as provider,
            count(*)::int as n, coalesce(sum((data->>'amount')::numeric), 0)::float8 as baht, coalesce(sum(tokens), 0)::bigint as tokens
       from ledger where type = 'topup' and status = 'paid' and ${TOPUP_TS} >= $2 and ${TOPUP_TS} < $3 group by 1, 2`,
    p
  );
  const spend = await db.q(
    `select width_bucket(ts, ${B}) as b, coalesce(data->>'action', '?') as action,
            coalesce(-sum(tokens), 0)::bigint as tokens, count(*) filter (where type = 'spend')::int as n
       from ledger where type in ('spend', 'spend_refund') and ts >= $2 and ts < $3 group by 1, 2`,
    p
  );
  const ledgerTypes = await db.q(
    `select width_bucket(ts, ${B}) as b, type, coalesce(sum(tokens), 0)::bigint as tokens,
            count(distinct order_id)::int as orders
       from ledger where type in ('market_hold','market_refund','market_release','market_fee','grant','member_grant','referral_reward','referral_revoke') and ts >= $2 and ts < $3 group by 1, 2`,
    p
  );
  const payouts = await db.q(
    `select width_bucket(${msOf("processed_at")}, ${B}) as b, count(*)::int as n, coalesce(sum(amount), 0)::bigint as amount
       from payouts where status = 'paid' and ${msOf("processed_at")} >= $2 and ${msOf("processed_at")} < $3 group by 1`,
    p
  );
  const members = await db.q(
    `select width_bucket(ts, ${B}) as b, coalesce(data->>'planId', '?') as plan,
            count(*)::int as n, coalesce(sum((data->>'amount')::numeric), 0)::float8 as baht
       from ledger where type = 'membership' and status = 'paid' and ts >= $2 and ts < $3 group by 1, 2`,
    p
  );
  const ai = await db.q(`select width_bucket(ts, ${B}) as b, count(*)::int as n from events where type = 'ai' and ts >= $2 and ts < $3 group by 1`, p);

  const out = Array.from({ length: bounds.length - 1 }, () => ({
    topup: { baht: 0, tokens: 0, count: 0, byProvider: {} },
    spend: { ai: 0, readings: 0, aiCalls: 0, readingCount: 0, byAction: {} },
    market: { gmv: 0, orders: 0, refunds: 0, released: 0, commission: 0 },
    grants: 0,
    payouts: { paid: 0, count: 0 },
    membership: { baht: 0, count: 0, byPlan: {} },
    promo: { memberGrants: 0, referralRewards: 0 },
  }));
  const at = (b) => out[Number(b) - 1];
  for (const r of topups) {
    const x = at(r.b);
    if (!x) continue;
    x.topup.baht = money(x.topup.baht + n(r.baht));
    x.topup.tokens += n(r.tokens);
    x.topup.count += r.n;
    const pv = (x.topup.byProvider[r.provider] ||= { baht: 0, tokens: 0, count: 0 });
    pv.baht = money(pv.baht + n(r.baht));
    pv.tokens += n(r.tokens);
    pv.count += r.n;
  }
  for (const r of spend) {
    const x = at(r.b);
    if (!x) continue;
    const isAi = AI_ACTIONS.includes(r.action);
    x.spend[isAi ? "ai" : "readings"] += n(r.tokens);
    if (!isAi) x.spend.readingCount += r.n;
    x.spend.byAction[r.action] = (x.spend.byAction[r.action] || 0) + n(r.tokens);
  }
  for (const r of ai) if (at(r.b)) at(r.b).spend.aiCalls += r.n;
  for (const r of ledgerTypes) {
    const x = at(r.b);
    if (!x) continue;
    const t = n(r.tokens);
    if (r.type === "market_hold") (x.market.gmv += -t), (x.market.orders += r.orders);
    else if (r.type === "market_refund") x.market.refunds += t;
    else if (r.type === "market_release") x.market.released += t;
    else if (r.type === "market_fee") x.market.commission += t;
    else if (r.type === "grant") x.grants += t;
    else if (r.type === "member_grant") x.promo.memberGrants += t;
    else if (r.type === "referral_reward" || r.type === "referral_revoke") x.promo.referralRewards += t;
  }
  for (const r of members) {
    const x = at(r.b);
    if (!x) continue;
    x.membership.baht = money(x.membership.baht + n(r.baht));
    x.membership.count += r.n;
    const pl = (x.membership.byPlan[r.plan] ||= { baht: 0, count: 0 });
    pl.baht = money(pl.baht + n(r.baht));
    pl.count += r.n;
  }
  for (const r of payouts) {
    const x = at(r.b);
    if (!x) continue;
    x.payouts.paid += n(r.amount);
    x.payouts.count += r.n;
  }
  return out;
}

// ---------------------------------------------------------------------
// หนี้สินคงค้าง ณ เวลา T — คิดย้อนจาก ledger (ใช้ได้กับเดือนในอดีต)
//   escrow = −Σ(tokens) ของ hold/refund/release/fee (เงินเข้า escrow ตอน hold ออกตอน refund/release/fee)
// ---------------------------------------------------------------------
async function liabilitiesAt(T) {
  const r = await db.one(
    `select
      (select coalesce(sum(tokens), 0) from ledger where email is not null and ${SETTLED_SQL} and ${TOPUP_TS} < $1)::bigint as wallets,
      (select coalesce(sum(tokens), 0) from ledger where shop_id is not null and ts < $1)::bigint as shops,
      (select coalesce(-sum(tokens), 0) from ledger where type in ('market_hold','market_refund','market_release','market_fee') and ts < $1)::bigint as escrow,
      (select coalesce(sum(amount), 0) from payouts
        where ${msOf("created_at")} < $1 and (processed_at is null or ${msOf("processed_at")} >= $1))::bigint as payouts_pending`,
    [T]
  );
  const out = { wallets: n(r.wallets), shops: n(r.shops), escrow: n(r.escrow), payoutsPending: n(r.payouts_pending) };
  out.total = out.wallets + out.shops + out.escrow + out.payoutsPending;
  return out;
}

export async function monthlyReport(month, { now = new Date() } = {}) {
  const sel = parseMonth(month, now);
  // ขอบเดือน 12 เดือนย้อนหลัง (รวมเดือนที่เลือก) → 13 ขอบ
  const first = new Date(sel.start);
  const bounds = Array.from({ length: 13 }, (_, i) => new Date(first.getFullYear(), first.getMonth() - 11 + i, 1).getTime());
  const months = await bucketed(bounds);
  const cur = months[11];
  const asOf = Math.min(sel.end, now.getTime());
  const liabilities = await liabilitiesAt(asOf + (asOf === now.getTime() ? 1 : 0));
  const check = await walletCheck();
  const market = await moneyCheck();
  return {
    month: sel.key,
    start: sel.start,
    end: sel.end,
    asOf,
    current: sel.end > now.getTime(),
    topups: cur.topup,
    spend: cur.spend,
    market: cur.market,
    grants: cur.grants,
    payouts: cur.payouts,
    membership: cur.membership,
    promo: cur.promo,
    liabilities,
    reconciliation: {
      ok: check.ok && market.balanced,
      walletsOk: check.ok,
      mismatches: check.mismatches.length,
      checked: check.checked,
      marketBalanced: market.balanced,
      at: now.getTime(),
    },
    trend: months.map((x, i) => ({
      month: monthKey(new Date(bounds[i])),
      topupBaht: x.topup.baht,
      topupCount: x.topup.count,
      membershipBaht: x.membership.baht,
      aiSpend: x.spend.ai,
      readingSpend: x.spend.readings,
      gmv: x.market.gmv,
      commission: x.market.commission,
      refunds: x.market.refunds,
      payoutsPaid: x.payouts.paid,
    })),
  };
}

// ---------------------------------------------------------------------
// CSV — UTF-8 + BOM (Excel เปิดภาษาไทยถูก) · หัวคอลัมน์ตามภาษาที่เลือก · กัน formula injection
// ---------------------------------------------------------------------
const CSV_LABELS = {
  th: {
    section: "หมวด", metric: "รายการ", value: "ค่า", unit: "หน่วย", month: "เดือน",
    sTopup: "เติมเงิน", sSpend: "การใช้โทเคน", sMarket: "ตลาด", sPayout: "ถอนเงิน", sLiab: "หนี้สินคงค้าง", sCheck: "ตรวจยอด", sTrend: "แนวโน้ม 12 เดือน",
    topupTotal: "รายได้เติมเงินรวม", topupCount: "จำนวนรายการ", provider: (p) => `ช่องทาง ${p}`,
    aiSpend: "ใช้กับ AI", aiCalls: "จำนวนครั้งที่เรียก AI", readingSpend: "ใช้กับการดูดวงอื่น", grants: "แอดมินปรับยอด",
    gmv: "ยอดขายรวม (GMV)", orders: "จำนวนออเดอร์", commission: "ค่าคอมมิชชัน", refunds: "คืนเงินผู้ซื้อ", released: "ปล่อยเงินให้ร้าน",
    payoutsPaid: "จ่ายถอนเงินแล้ว", payoutCount: "จำนวนครั้งที่จ่าย",
    wallets: "โทเคนในกระเป๋าผู้ใช้", shops: "ยอดค้างจ่ายร้านค้า", escrow: "เงินพักใน escrow", payoutsPending: "ถอนเงินที่รอโอน", total: "รวม", asOf: "ณ วันที่",
    recon: "สถานะ", ok: "ตรงกันทั้งหมด", bad: "พบยอดไม่ตรง", mismatches: "บัญชีที่ไม่ตรง",
    baht: "บาท", tokens: "โทเคน", count: "รายการ",
    sMember: "สมาชิก Selene Plus", memberRevenue: "รายได้ค่าสมาชิก", memberCount: "จำนวนการซื้อ/ต่ออายุ", plan: (p) => `แผน ${p}`, memberGrants: "โทเคนรายเดือนของสมาชิก", referralRewards: "รางวัลชวนเพื่อน (สุทธิ)",
  },
  en: {
    section: "Section", metric: "Metric", value: "Value", unit: "Unit", month: "Month",
    sTopup: "Top-ups", sSpend: "Token spend", sMarket: "Marketplace", sPayout: "Payouts", sLiab: "Outstanding liabilities", sCheck: "Reconciliation", sTrend: "12-month trend",
    topupTotal: "Top-up revenue", topupCount: "Top-ups", provider: (p) => `Provider ${p}`,
    aiSpend: "AI spend", aiCalls: "AI calls", readingSpend: "Other readings spend", grants: "Admin adjustments",
    gmv: "GMV", orders: "Orders", commission: "Commission earned", refunds: "Refunds to buyers", released: "Released to shops",
    payoutsPaid: "Payouts paid", payoutCount: "Payouts",
    wallets: "User wallet balances", shops: "Shop balances", escrow: "Held in escrow", payoutsPending: "Payouts awaiting transfer", total: "Total", asOf: "As of",
    recon: "Status", ok: "All balanced", bad: "Mismatch found", mismatches: "Mismatched accounts",
    baht: "THB", tokens: "tokens", count: "count",
    sMember: "Selene Plus membership", memberRevenue: "Membership revenue", memberCount: "Purchases / renewals", plan: (p) => `Plan ${p}`, memberGrants: "Member monthly tokens", referralRewards: "Referral rewards (net)",
  },
  zh: {
    section: "类别", metric: "项目", value: "数值", unit: "单位", month: "月份",
    sTopup: "充值", sSpend: "代币消费", sMarket: "市场", sPayout: "提现", sLiab: "未结负债", sCheck: "对账", sTrend: "12 个月趋势",
    topupTotal: "充值收入", topupCount: "充值笔数", provider: (p) => `渠道 ${p}`,
    aiSpend: "AI 消费", aiCalls: "AI 调用次数", readingSpend: "其他占卜消费", grants: "管理员调整",
    gmv: "成交总额 (GMV)", orders: "订单数", commission: "佣金收入", refunds: "退款给买家", released: "结算给店铺",
    payoutsPaid: "已支付提现", payoutCount: "提现笔数",
    wallets: "用户钱包余额", shops: "店铺余额", escrow: "托管中金额", payoutsPending: "待转账提现", total: "合计", asOf: "截至",
    recon: "状态", ok: "全部一致", bad: "发现不一致", mismatches: "不一致账户",
    baht: "泰铢", tokens: "代币", count: "笔",
    sMember: "Selene Plus 会员", memberRevenue: "会员收入", memberCount: "购买/续订次数", plan: (p) => `方案 ${p}`, memberGrants: "会员每月代币", referralRewards: "邀请奖励（净额）",
  },
  ja: {
    section: "区分", metric: "項目", value: "値", unit: "単位", month: "月",
    sTopup: "チャージ", sSpend: "トークン消費", sMarket: "マーケット", sPayout: "出金", sLiab: "未決済の負債", sCheck: "照合", sTrend: "12 か月の推移",
    topupTotal: "チャージ売上", topupCount: "チャージ件数", provider: (p) => `決済手段 ${p}`,
    aiSpend: "AI 消費", aiCalls: "AI 呼び出し回数", readingSpend: "その他の占い消費", grants: "管理者による調整",
    gmv: "流通総額 (GMV)", orders: "注文数", commission: "手数料収入", refunds: "購入者への返金", released: "ショップへの支払い",
    payoutsPaid: "支払済みの出金", payoutCount: "出金件数",
    wallets: "ユーザーのウォレット残高", shops: "ショップ残高", escrow: "エスクロー保留中", payoutsPending: "振込待ちの出金", total: "合計", asOf: "時点",
    recon: "状態", ok: "すべて一致", bad: "不一致あり", mismatches: "不一致のアカウント",
    baht: "バーツ", tokens: "トークン", count: "件",
    sMember: "Selene Plus メンバーシップ", memberRevenue: "メンバーシップ売上", memberCount: "購入・更新件数", plan: (p) => `プラン ${p}`, memberGrants: "メンバーの月次トークン", referralRewards: "紹介特典（純額）",
  },
};

const csvEsc = (v) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function financeCsv(rep, lang = "th") {
  const L = CSV_LABELS[lang] || CSV_LABELS.th;
  const rows = [[L.section, L.metric, L.value, L.unit]];
  const add = (sec, metric, value, unit) => rows.push([sec, metric, value, unit]);
  add(L.month, rep.month, "", "");
  add(L.sTopup, L.topupTotal, rep.topups.baht, L.baht);
  add(L.sTopup, L.topupCount, rep.topups.count, L.count);
  for (const [p, v] of Object.entries(rep.topups.byProvider)) add(L.sTopup, L.provider(p), v.baht, L.baht);
  add(L.sMember, L.memberRevenue, rep.membership.baht, L.baht);
  add(L.sMember, L.memberCount, rep.membership.count, L.count);
  for (const [p, v] of Object.entries(rep.membership.byPlan)) add(L.sMember, L.plan(p), v.baht, L.baht);
  add(L.sMember, L.memberGrants, rep.promo.memberGrants, L.tokens);
  add(L.sMember, L.referralRewards, rep.promo.referralRewards, L.tokens);
  add(L.sSpend, L.aiSpend, rep.spend.ai, L.tokens);
  add(L.sSpend, L.aiCalls, rep.spend.aiCalls, L.count);
  add(L.sSpend, L.readingSpend, rep.spend.readings, L.tokens);
  add(L.sSpend, L.grants, rep.grants, L.tokens);
  add(L.sMarket, L.gmv, rep.market.gmv, L.tokens);
  add(L.sMarket, L.orders, rep.market.orders, L.count);
  add(L.sMarket, L.commission, rep.market.commission, L.tokens);
  add(L.sMarket, L.refunds, rep.market.refunds, L.tokens);
  add(L.sMarket, L.released, rep.market.released, L.tokens);
  add(L.sPayout, L.payoutsPaid, rep.payouts.paid, L.tokens);
  add(L.sPayout, L.payoutCount, rep.payouts.count, L.count);
  add(L.sLiab, L.asOf, new Date(rep.asOf).toISOString(), "");
  for (const k of ["wallets", "shops", "escrow", "payoutsPending", "total"]) add(L.sLiab, L[k], rep.liabilities[k], L.tokens);
  add(L.sCheck, L.recon, rep.reconciliation.ok ? L.ok : L.bad, "");
  add(L.sCheck, L.mismatches, rep.reconciliation.mismatches, L.count);

  const lines = rows.map((r) => r.map(csvEsc).join(","));
  lines.push("", csvEsc(L.sTrend));
  lines.push([L.month, L.topupTotal, L.topupCount, L.memberRevenue, L.aiSpend, L.readingSpend, L.gmv, L.commission, L.refunds, L.payoutsPaid].map(csvEsc).join(","));
  for (const t of rep.trend) {
    lines.push([t.month, t.topupBaht, t.topupCount, t.membershipBaht, t.aiSpend, t.readingSpend, t.gmv, t.commission, t.refunds, t.payoutsPaid].map(csvEsc).join(","));
  }
  return "﻿" + lines.join("\r\n");
}
