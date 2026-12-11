"use client";

/* การใช้งานแอป (แท็บภาพรวมของคอนโซลแอดมิน) — สรุปยอด, กราฟผู้ใช้ต่อวัน (14 วัน),
   แยกตามประเภท, ตารางผู้ใช้ — ข้อมูลจาก GET /api/admin/stats (เฉพาะ role = "admin")
   เดิมคือ AdminModal.jsx ย้ายมาเป็นส่วนหนึ่งของ AdminConsole */

import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { ADMIN_TEXT } from "@/lib/adminText";

const TYPES = ["tarot", "poker", "birthday", "phone"];
const TYPE_BAR = {
  tarot: "bg-bar-tarot",
  poker: "bg-bar-poker",
  birthday: "bg-bar-birthday",
  phone: "bg-bar-phone",
};

function dayKey(d) {
  return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
}
function fmtDate(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d)) return "-";
  return d.getDate() + "/" + (d.getMonth() + 1) + "/" + d.getFullYear();
}

function summarise(data) {
  const users = data.users || [];
  const events = (data.events || []).filter((e) => e && typeof e.ts === "number");

  // นับเฉพาะการดูดวง (ไม่รวม event ประเภท "ai")
  const readings = events.filter((e) => TYPES.includes(e.type));
  const typeCount = { tarot: 0, poker: 0, birthday: 0, phone: 0 };
  readings.forEach((e) => typeCount[e.type]++);

  // ผู้ใช้ต่อวัน (14 วัน)
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    days.push(d);
  }
  const dayMap = {};
  readings.forEach((e) => {
    const k = dayKey(new Date(e.ts));
    (dayMap[k] = dayMap[k] || new Set()).add(e.email);
  });
  const dayCounts = days.map((d) => ({ d, n: dayMap[dayKey(d)] ? dayMap[dayKey(d)].size : 0 }));

  const perUser = {};
  readings.forEach((e) => {
    perUser[e.email] = (perUser[e.email] || 0) + 1;
  });

  return {
    users,
    totalReadings: readings.length,
    typeCount,
    typeMax: Math.max(1, ...Object.values(typeCount)),
    dayCounts,
    dayMax: Math.max(1, ...dayCounts.map((c) => c.n)),
    activeToday: dayCounts[dayCounts.length - 1].n,
    perUser,
  };
}

function StatCard({ label, value }) {
  return (
    <div className="flex-1 basis-[120px] rounded-2xl border border-cream-deep bg-card-bg p-4 text-center">
      <span className="block font-display text-[1.8rem] text-ink">{value}</span>
      <span className="text-[.82rem] text-ink-soft">{label}</span>
    </div>
  );
}

export default function UsageOverview() {
  const { lang } = useApp();
  const t = ADMIN_TEXT[lang];

  const [raw, setRaw] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { ok, data } = await api("/api/admin/stats", { auth: true });
      if (!alive) return;
      if (!ok || !data) setError(true);
      else setRaw(data);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const s = useMemo(() => (raw ? summarise(raw) : null), [raw]);

  return (
    <div className="text-left">

        {error ? (
          <p className="py-2 italic text-ink-soft">{t.loadErr}</p>
        ) : !s ? (
          <p className="py-2 italic text-ink-soft">{t.loading}</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-3">
              <StatCard label={t.totalUsers} value={s.users.length} />
              <StatCard label={t.totalReadings} value={s.totalReadings} />
              <StatCard label={t.activeToday} value={s.activeToday} />
            </div>

            {/* กราฟผู้ใช้ต่อวัน */}
            <h3 className="mb-3 mt-[22px] font-display text-[1.02rem] font-semibold text-accent-deep">
              {t.perDay}
            </h3>
            <div className="flex h-[150px] items-end gap-[5px] rounded-2xl border border-cream-deep bg-card-bg px-1 pt-2">
              {s.dayCounts.map((c, i) => {
                const h = Math.round((c.n / s.dayMax) * 100);
                return (
                  <div key={i} title={String(c.n)} className="flex h-full flex-1 flex-col items-center">
                    <div className="flex w-full flex-1 items-end justify-center">
                      <div
                        className="relative w-[70%] rounded-t-md bg-daybar transition-[height] duration-[400ms]"
                        style={{ height: `${c.n ? Math.max(h, 6) : 0}%` }}
                      >
                        {!!c.n && (
                          <span className="absolute -top-4 left-1/2 -translate-x-1/2 text-[.7rem] text-ink-soft">
                            {c.n}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="mt-[5px] whitespace-nowrap text-[.62rem] text-ink-soft">
                      {c.d.getDate()}/{c.d.getMonth() + 1}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* แยกตามประเภท */}
            <h3 className="mb-3 mt-[22px] font-display text-[1.02rem] font-semibold text-accent-deep">
              {t.byType}
            </h3>
            <div className="flex flex-col gap-2.5">
              {TYPES.map((k) => {
                const w = Math.round((s.typeCount[k] / s.typeMax) * 100);
                return (
                  <div key={k} className="flex items-center gap-2.5">
                    <span className="w-24 flex-none text-[.88rem] text-ink">{t.types[k]}</span>
                    <div className="h-4 flex-1 overflow-hidden rounded-full bg-cream-deep">
                      <div
                        className={`h-full rounded-full transition-[width] duration-500 ${TYPE_BAR[k]}`}
                        style={{ width: `${s.typeCount[k] ? Math.max(w, 4) : 0}%` }}
                      />
                    </div>
                    <span className="w-8 flex-none text-right text-[.85rem] font-semibold text-ink">
                      {s.typeCount[k]}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* ตารางผู้ใช้ */}
            <h3 className="mb-3 mt-[22px] font-display text-[1.02rem] font-semibold text-accent-deep">
              {t.userList}
            </h3>
            {!s.users.length ? (
              <p className="py-2 italic text-ink-soft">{t.none}</p>
            ) : (
              <div className="overflow-x-auto rounded-[14px] border border-cream-deep">
                <table className="w-full border-collapse text-[.86rem]">
                  <thead>
                    <tr>
                      {[t.colName, t.colEmail, t.colProvider, t.colRole, t.colReadings, t.colJoined].map(
                        (h) => (
                          <th
                            key={h}
                            className="whitespace-nowrap border-b border-cream-deep bg-card-bg px-3 py-[9px] text-left text-[.78rem] font-semibold text-ink-soft"
                          >
                            {h}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {s.users
                      .slice()
                      .sort((a, b) => (s.perUser[b.email] || 0) - (s.perUser[a.email] || 0))
                      .map((u) => (
                        <tr key={u.email} className="[&:last-child>td]:border-b-0">
                          <td className="whitespace-nowrap border-b border-cream-deep px-3 py-[9px] text-ink">
                            {u.name}
                          </td>
                          <td className="whitespace-nowrap border-b border-cream-deep px-3 py-[9px] text-ink">
                            {u.email}
                          </td>
                          <td className="whitespace-nowrap border-b border-cream-deep px-3 py-[9px] text-ink-soft">
                            {u.provider || "email"}
                          </td>
                          <td className="whitespace-nowrap border-b border-cream-deep px-3 py-[9px]">
                            <span
                              className={`rounded-full px-[9px] py-0.5 text-[.72rem] ${
                                u.role === "admin"
                                  ? "bg-gold text-white"
                                  : "bg-cream-deep text-ink-soft"
                              }`}
                            >
                              {u.role === "admin" ? t.admin : t.user}
                            </span>
                          </td>
                          <td className="whitespace-nowrap border-b border-cream-deep px-3 py-[9px] text-center font-semibold text-ink">
                            {s.perUser[u.email] || 0}
                          </td>
                          <td className="whitespace-nowrap border-b border-cream-deep px-3 py-[9px] text-ink-soft">
                            {fmtDate(u.createdAt)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
    </div>
  );
}
