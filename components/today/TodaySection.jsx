"use client";

/* =====================================================================
   หน้า "วันนี้" — หน้าแรกหลังล็อกอิน: เหตุผลที่คนเปิดแอปทุกวัน
   คำทักทาย + ดวงจันทร์ · ไพ่ประจำวัน (ฟรี) · พลังของวัน · บทสวดประจำวัน · ปฏิทินมงคล · ทางลัดทุกศาสตร์
   จอใหญ่ = ตารางสองคอลัมน์ (ไพ่เด่นด้านซ้าย) · มือถือ = คอลัมน์เดียว ไพ่อยู่สูง
   ===================================================================== */

import { useAuth } from "@/context/AuthContext";
import AuspiciousCard from "./AuspiciousCard";
import DailyCard from "./DailyCard";
import DayEnergyCard from "./DayEnergyCard";
import GreetingHero from "./GreetingHero";
import PrayerOfDay from "./PrayerOfDay";
import QuickTools from "./QuickTools";
import { dateKey, dayNumber, useNow, useStreak } from "./todayLogic";

export default function TodaySection() {
  const { user } = useAuth();
  const now = useNow();
  const key = dateKey(now);
  const email = user?.email || "";
  const streak = useStreak(email, key);

  return (
    <div className="mx-auto w-full max-w-[1080px] px-5 pb-6 pt-5 text-left sm:px-8 md:pt-8">
      <div className="grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
        <div className="md:col-span-2">
          <GreetingHero name={user?.name} now={now} streak={streak} />
        </div>
        <div className="md:row-span-2">
          <DailyCard key={key} email={email} dayKey={key} />
        </div>
        <DayEnergyCard day={dayNumber(now)} />
        <PrayerOfDay dayKey={key} />
        <div className="md:col-span-2">
          <AuspiciousCard now={now} />
        </div>
        <div className="md:col-span-2">
          <QuickTools />
        </div>
      </div>
    </div>
  );
}
