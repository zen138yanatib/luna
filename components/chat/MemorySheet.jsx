"use client";

/* "สิ่งที่ Selene จำได้" — ผู้ใช้ควบคุมความจำเอง (PDPA)
   สวิตช์เปิด/ปิด · คำอธิบายว่าจำอะไร/ไม่จำอะไร · รายการพร้อมปุ่มลืมทีละข้อ · ลืมทุกอย่าง (ถามยืนยันในหน้าต่างเดียวกัน) */

import { useId, useState } from "react";
import { Brain, ShieldCheck, Trash2 } from "lucide-react";
import Modal from "../ui/Modal";
import Switch from "../ui/Switch";
import { Button, IconButton, Spinner } from "../ui/kit";

export default function MemorySheet({ t, closeLabel, memory, loadError, onClose, onToggle, onForget, onForgetAll }) {
  const [askAll, setAskAll] = useState(false);
  const [working, setWorking] = useState(false);
  const [toggling, setToggling] = useState(false);
  const labelId = useId();
  const items = memory?.items || [];
  const enabled = memory?.enabled !== false;

  return (
    <Modal title={t.memoryTitle} onClose={onClose} closeLabel={closeLabel} size="md">
      <div data-chat-memory className="flex flex-col gap-4">
        <div className="rounded-[20px] bg-ink/[0.035] p-4 shadow-[0_0_0_1px_var(--line)]">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="flex h-[30px] w-[30px] flex-none items-center justify-center rounded-[9px] bg-[#7c4ddf] text-white">
              <Brain className="h-[17px] w-[17px]" strokeWidth={2} />
            </span>
            <span id={labelId} className="min-w-0 flex-1 text-sm2 font-medium text-ink">
              {t.memorySwitch}
            </span>
            <Switch
              checked={enabled}
              disabled={!memory || toggling}
              label={t.memorySwitch}
              onChange={async (v) => {
                setToggling(true);
                await onToggle(v);
                setToggling(false);
              }}
            />
          </div>
          <p className="mt-2.5 text-caption leading-relaxed text-ink-soft">
            {enabled ? t.memoryOnHint : t.memoryOffHint}
          </p>
        </div>

        {memory === null && !loadError && (
          <div className="flex justify-center py-6 text-ink-soft">
            <Spinner className="h-5 w-5" />
          </div>
        )}
        {loadError && (
          <p role="alert" className="rounded-[14px] bg-[#e5484d]/[.08] px-3 py-2.5 text-sm2 text-ink">
            {t.loadFailed}
          </p>
        )}

        {memory && (
          <section aria-labelledby={`${labelId}-list`}>
            <div className="mb-2 flex items-baseline justify-between gap-2 px-1">
              <h3 id={`${labelId}-list`} className="text-overline uppercase text-ink-soft">
                {t.memoryTitle}
              </h3>
              <span className="text-caption tabular-nums text-ink-soft">{t.memoryCount(items.length, memory.limit || 30)}</span>
            </div>
            {items.length ? (
              <ul className="overflow-hidden rounded-[20px] bg-ink/[0.035] shadow-[0_0_0_1px_var(--line)] [&>*+*]:border-t [&>*+*]:border-line">
                {items.map((m) => (
                  <li key={m.id} data-memory-item className="flex items-start gap-2 py-2 pl-4 pr-1.5">
                    <span className="min-w-0 flex-1 py-1.5">
                      <span className="block text-caption font-semibold text-ink-soft">{t.categories[m.category] || t.categories.other}</span>
                      <span className="block break-words text-sm2 text-ink">{m.text}</span>
                    </span>
                    <IconButton icon={Trash2} label={`${t.forgetItem}: ${m.text}`} onClick={() => onForget(m.id)} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-[20px] bg-ink/[0.035] px-4 py-4 text-sm2 text-ink-soft shadow-[0_0_0_1px_var(--line)]">{t.memoryEmpty}</p>
            )}
          </section>
        )}

        {items.length > 0 &&
          (askAll ? (
            <div role="group" aria-label={t.forgetAll} className="rounded-[16px] bg-[#e5484d]/[.07] p-3">
              <p className="text-sm2 text-ink">{t.forgetAllAsk}</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="danger"
                  loading={working}
                  disabled={working}
                  onClick={async () => {
                    setWorking(true);
                    await onForgetAll();
                    setWorking(false);
                    setAskAll(false);
                  }}
                >
                  {t.forgetAll}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setAskAll(false)}>
                  {t.cancel}
                </Button>
              </div>
            </div>
          ) : (
            <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setAskAll(true)} className="self-start !text-[#b8284a] dark:!text-[#ff8a8f]">
              {t.forgetAll}
            </Button>
          ))}

        <p className="flex items-start gap-2 px-1 text-caption text-ink-soft">
          <ShieldCheck aria-hidden="true" className="mt-0.5 h-4 w-4 flex-none" strokeWidth={1.9} />
          {t.privacyNote}
        </p>
      </div>
    </Modal>
  );
}
