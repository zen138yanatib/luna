"use client";

/* ชิ้นส่วนที่ใช้ร่วมกันของปฏิทินมงคล (การ์ดหน้า "วันนี้" + หน้าต่างปฏิทินทั้งเดือน)
   ข้อมูลมาจาก lib/thaiCalendar.js (dayInfo) · สีของดาวใช้ชุดเดียวกับ lib/dayMatch.js */

import { Flag, Moon, Sparkles, Star } from "lucide-react";
import { DAYS } from "@/lib/dayMatch";
import { TODAY_TEXT } from "@/lib/todayText";
import { localeOf } from "@/lib/i18n";

const cx = (...a) => a.filter(Boolean).join(" ");

export const BADGE = {
  holy: "bg-[#fff1d6] text-[#734500] shadow-[0_0_0_1px_rgba(196,124,14,.35)] dark:bg-[#3d2c0c] dark:text-[#ffd58a] dark:shadow-[0_0_0_1px_rgba(255,213,138,.3)]",
  holiday: "bg-[#efe8ff] text-[#5a2fc0] shadow-[0_0_0_1px_rgba(124,77,223,.3)] dark:bg-[#2c2150] dark:text-[#d2c2ff] dark:shadow-[0_0_0_1px_rgba(210,194,255,.28)]",
  good: "bg-[#e3f6ef] text-[#09654c] shadow-[0_0_0_1px_rgba(14,138,106,.3)] dark:bg-[#0f3329] dark:text-[#7ee8c8] dark:shadow-[0_0_0_1px_rgba(126,232,200,.25)]",
  bad: "bg-[#fde7ec] text-[#a3203f] shadow-[0_0_0_1px_rgba(200,50,79,.3)] dark:bg-[#3d1621] dark:text-[#ffa3b6] dark:shadow-[0_0_0_1px_rgba(255,163,182,.25)]",
};

export function Badge({ tone, icon: Icon, children, className = "", ...rest }) {
  return (
    <span className={cx("inline-flex min-h-[28px] items-center gap-1.5 rounded-full px-2.5 py-1 text-caption font-semibold", BADGE[tone], className)} {...rest}>
      {Icon && <Icon aria-hidden="true" className="h-3.5 w-3.5 flex-none" strokeWidth={2.2} />}
      {children}
    </span>
  );
}

export const lunarText = (l, tx) => (l ? tx.lunarLabel(l.waxing, l.day, l.month, l.second, l.firstOfDouble) : tx.noData);

// วันที่สากลแบบเต็ม (ไทย = พุทธศักราช) — ใช้เวลาเที่ยงวัน UTC กันวันเลื่อนตามเขตเวลา
export function formatDay({ y, m, d }, lang, opts = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) {
  const loc = lang === "th" ? "th-TH-u-ca-buddhist" : localeOf(lang);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  try {
    return new Intl.DateTimeFormat(loc, { ...opts, timeZone: "UTC" }).format(dt);
  } catch {
    return dt.toDateString();
  }
}

// ป้ายของวัน: วันพระ · วันสำคัญ · กาลโยค
export function DayBadges({ info, tx, withKalayoga = true }) {
  const { flags } = info;
  return (
    <div className="flex flex-wrap gap-1.5">
      {info.holy && (
        <Badge tone="holy" icon={Moon} data-cal-holy-badge>
          {tx.holyDay}
        </Badge>
      )}
      {info.holidays.map((h) => (
        <Badge key={h} tone="holiday" icon={Sparkles}>
          {tx.holidays[h]}
        </Badge>
      ))}
      {withKalayoga &&
        ["thongchai", "athibodi", "ubat", "lokawinat"]
          .filter((k) => flags[k])
          .map((k) => (
            <Badge key={k} tone={k === "thongchai" || k === "athibodi" ? "good" : "bad"} icon={Flag} title={tx.kalayogaHint[k]}>
              {tx.kalayoga[k]}
            </Badge>
          ))}
    </div>
  );
}

// สีมงคล 4 ด้าน + สีที่ควรเลี่ยง (เลขดาว → สี/ชื่อสีตามตำราเดียวกับ "สีประจำวัน")
export function LuckyColors({ colors, lang, tx, compact = false }) {
  const names = TODAY_TEXT[lang].colorNames;
  const order = ["work", "money", "luck", "charm", "avoid"];
  return (
    <ul className={cx("grid gap-2", compact ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-5")} data-cal-colors>
      {order.map((k) => {
        const p = colors[k];
        const avoid = k === "avoid";
        return (
          <li
            key={k}
            className={cx("flex min-h-[48px] items-center gap-2.5 rounded-[14px] px-3 py-2", avoid ? "bg-rev-bg/60 shadow-[0_0_0_1px_rgb(229_72_111/.25)]" : "bg-raised/70 shadow-e1")}
          >
            <span
              aria-hidden="true"
              className={cx("relative h-6 w-6 flex-none rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,.12)]", avoid && "opacity-80")}
              style={{ background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,.5), transparent 45%), ${DAYS[p].color}` }}
            >
              {avoid && <span className="absolute left-1/2 top-1/2 h-[2px] w-7 -translate-x-1/2 -translate-y-1/2 -rotate-45 rounded bg-[#a3203f] dark:bg-[#ffa3b6]" />}
            </span>
            <span className="min-w-0 leading-tight">
              <span className={cx("block text-caption", avoid ? "font-semibold text-[#a3203f] dark:text-[#ffa3b6]" : "text-ink-soft")}>{tx.colors[k]}</span>
              <span className="block text-sm2 font-semibold text-ink">{names[p]}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function Stars({ value, tx, size = "h-4 w-4" }) {
  return (
    <span className="inline-flex items-center gap-2" data-cal-rating={value}>
      <span role="img" aria-label={tx.ratingAria(value)} className="inline-flex gap-0.5">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star key={i} aria-hidden="true" className={cx(size, i <= value ? "fill-[#f5b13d] text-[#c27c0e]" : "text-line-strong")} strokeWidth={1.8} />
        ))}
      </span>
      <span className="text-sm2 font-semibold text-ink">{tx.ratingWords[value - 1]}</span>
    </span>
  );
}
