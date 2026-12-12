"use client";

/* Selene Plus ในหน้าต่างกระเป๋า — สถานะสมาชิก · สิทธิประโยชน์ · ซื้อ/ต่ออายุ (ใช้ TopupPanel kind="membership")
   ตัวเลขทั้งหมด (ราคา ส่วนลด จำนวนโทเคน) มาจาก GET /api/wallet — หน้านี้ไม่เก็บราคาเอง */

import { BadgeCheck, CalendarClock, Check, Coins, Crown, Gauge, Info, Percent, Sparkles, WandSparkles } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/context/AppContext";
import { useWallet } from "@/context/WalletContext";
import { BILLING_TEXT, formatMoney } from "@/lib/billing";
import { PLUS_TEXT } from "@/lib/plusText";
import { localeOf } from "@/lib/i18n";
import TopupPanel from "../TopupPanel";
import PlusBadge from "./PlusBadge";

const fmtDay = (iso, lang) => new Date(iso).toLocaleDateString(localeOf(lang), { day: "numeric", month: "long", year: "numeric" });

// การ์ดแผน (เลือกได้ทีละแผน) — รูปแบบเดียวกับการ์ดแพ็กเกจเติมเงิน
function PlanGrid({ packages, currency, value, onPick, disabled, selectedLabel }) {
  const { lang } = useApp();
  const p = PLUS_TEXT[lang];
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {packages.map((plan) => {
        const on = value?.id === plan.id;
        return (
          <button
            key={plan.id}
            type="button"
            data-plan={plan.id}
            aria-pressed={on}
            disabled={disabled}
            onClick={() => {
              navigator.vibrate?.(8);
              onPick(plan);
            }}
            className={`relative flex flex-col items-start rounded-[20px] px-4 pb-3.5 pt-4 text-left transition-[box-shadow,background-color,transform] duration-200 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-55 ${
              on ? "bg-raised shadow-[0_0_0_2px_var(--inverse),0_12px_28px_-14px_var(--shadow-strong)]" : "bg-ink/[0.035] shadow-[0_0_0_1px_var(--line)] enabled:hover:bg-ink/[0.06]"
            }`}
          >
            <span className="mb-2 h-[1.15rem]">
              {plan.popular && (
                <span className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-2 py-px text-[.68rem] font-semibold text-[#7a4a00] dark:text-gold">
                  <Sparkles aria-hidden="true" className="h-3 w-3" strokeWidth={2.2} />
                  {p.bestValue}
                </span>
              )}
            </span>
            <span className="text-sm2 font-medium text-ink-soft">{p.planName[plan.id] || plan.id}</span>
            <span className="mt-0.5 font-display text-h2 tabular-nums text-ink">
              {formatMoney(plan.amount, currency)} <span className="text-caption font-normal text-ink-soft">{p.per[plan.id] || ""}</span>
            </span>
            <span className="mt-1 text-caption font-medium text-[#0b7a5f] dark:text-ok">{p.planGrants(plan.grants, plan.grantTokens)}</span>
            {on && (
              <span aria-hidden="true" className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-inverse text-on-inverse">
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
              </span>
            )}
            {on && <span className="sr-only">{selectedLabel}</span>}
          </button>
        );
      })}
    </div>
  );
}

function Perk({ icon: Icon, children }) {
  return (
    <li className="flex items-start gap-3 py-2">
      <span aria-hidden="true" className="mt-px flex h-7 w-7 flex-none items-center justify-center rounded-full bg-violet/15 text-[#6d3fd8] dark:bg-violet/20 dark:text-[#c4b5fd]">
        <Icon className="h-4 w-4" strokeWidth={2} />
      </span>
      <span className="pt-1 text-sm2 text-ink">{children}</span>
    </li>
  );
}

export default function PlusPanel() {
  const { lang } = useApp();
  const { wallet } = useWallet();
  const p = PLUS_TEXT[lang];
  const t = BILLING_TEXT[lang];
  const m = wallet.membership || { active: false };
  const b = wallet.benefits || {};
  const [wasMember] = useState(m.active); // ข้อความหลังจ่าย: สมัครใหม่ หรือ ต่ออายุ (วัดตอนเปิดหน้า ไม่ใช่หลังจ่าย)
  const h3 = "mb-2.5 mt-6 px-1 text-overline uppercase text-ink-soft";

  return (
    <div data-plus-panel>
      {/* สถานะ — การ์ดสีกลับ (เข้มทั้งสองธีม) */}
      <div className="relative overflow-hidden rounded-[24px] bg-[linear-gradient(150deg,#241552_0%,#3b1f7a_55%,#5a2f8f_100%)] px-5 pb-5 pt-4 text-white shadow-e2">
        <span aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-[radial-gradient(circle,rgba(245,177,61,.42),transparent_70%)]" />
        <div className="relative flex items-center gap-2">
          <Crown aria-hidden="true" className="h-5 w-5 text-[#ffd98a]" strokeWidth={2} />
          <span className="font-display text-h2">{p.title}</span>
          {m.active && <PlusBadge className="ml-auto" />}
        </div>
        {m.active ? (
          <div className="relative mt-3 flex flex-col gap-1" data-plus-status="active">
            <p className="font-display text-h3">{p.activeUntil(fmtDay(m.expiresAt, lang))}</p>
            <p className="inline-flex items-center gap-1.5 text-caption text-white/80">
              <CalendarClock aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
              {p.daysLeft(m.daysLeft)}
              {m.nextGrantAt && ` · ${p.nextGrant(fmtDay(m.nextGrantAt, lang))}`}
            </p>
          </div>
        ) : (
          <div className="relative mt-3" data-plus-status="none">
            <p className="font-display text-h3">{m.expiresAt ? p.expiredOn(fmtDay(m.expiresAt, lang)) : p.notMember}</p>
            <p className="mt-0.5 text-caption text-white/80">{p.tagline}</p>
          </div>
        )}
      </div>

      <h3 className={h3}>{p.perksTitle}</h3>
      <ul className="rounded-[20px] bg-ink/[0.035] px-4 py-1.5 shadow-[0_0_0_1px_var(--line)]">
        <Perk icon={Coins}>{p.perkTokens(b.grantTokens)}</Perk>
        <Perk icon={Percent}>{p.perkDiscount(b.discountPct)}</Perk>
        <Perk icon={Gauge}>{p.perkLimit(b.aiLimitMultiplier)}</Perk>
        {b.freeDailyCard && <Perk icon={WandSparkles}>{p.perkDaily}</Perk>}
        <Perk icon={BadgeCheck}>{p.perkBadge}</Perk>
      </ul>

      <h3 className={h3}>{m.active ? p.extendTitle : p.choosePlan}</h3>
      {!wallet.enabled ? (
        <p className="flex items-start gap-2 rounded-[16px] bg-gold/15 px-4 py-3 text-sm2 text-ink shadow-[0_0_0_1px_rgb(245_177_61/.4)]">
          <Info aria-hidden="true" className="mt-0.5 h-4 w-4 flex-none text-[#9a5b00] dark:text-gold" strokeWidth={2} />
          {p.billingOff}
        </p>
      ) : (
        <>
          {!wallet.membershipOpen && <p className="mb-3 rounded-[14px] bg-ink/[0.05] px-3.5 py-2.5 text-sm2 text-ink-soft">{p.unavailable}</p>}
          <TopupPanel
            kind="membership"
            Grid={PlanGrid}
            closed={!wallet.membershipOpen}
            payLabel={(plan, money) => p.payFor(money)}
            paidText={wasMember ? p.paidRenew : p.paidNew}
          />
          <p className="mt-3 flex items-start gap-2 text-caption text-ink-soft">
            <Info aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 flex-none" strokeWidth={2} />
            <span>
              {m.active && `${p.stackNote} `}
              {p.noAutoRenew} {t.gatewayNote}
            </span>
          </p>
        </>
      )}
    </div>
  );
}
