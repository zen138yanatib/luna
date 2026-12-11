"use client";

/* หน้า "วันนี้" — โครงชั่วคราว (จะถูกแทนด้วยหน้าเต็ม) */

import { useApp } from "@/context/AppContext";
import { SHELL_TEXT } from "@/lib/shellText";
import { PageHeader } from "../ui/kit";

export default function TodaySection() {
  const { lang } = useApp();
  return <PageHeader deck="today" title={SHELL_TEXT[lang].nav.today} />;
}
