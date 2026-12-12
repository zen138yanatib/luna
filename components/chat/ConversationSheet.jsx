"use client";

/* รายการบทสนทนาที่บันทึกไว้ (แผ่นล่างบนมือถือ / หน้าต่างกลางจอบนจอใหญ่ — ผ่าน Modal)
   เริ่มแชทใหม่ · เปิดบทเก่า · เปลี่ยนชื่อ (แก้ในแถว) · ลบ · ลบทั้งหมด (ถามยืนยันในหน้าต่างเดียวกัน) */

import { useEffect, useRef, useState } from "react";
import { Check, MessageSquareText, Pencil, SquarePen, Trash2, X } from "lucide-react";
import Modal from "../ui/Modal";
import { Button, IconButton, Spinner } from "../ui/kit";
import { localeOf } from "@/lib/i18n";

const cx = (...a) => a.filter(Boolean).join(" ");

function when(ts, lang) {
  const d = new Date(ts);
  const sameDay = d.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(localeOf(lang), sameDay ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" }).format(d);
}

function RenameRow({ initial, t, onSave, onCancel }) {
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <form
      className="flex items-center gap-1.5 px-2 py-1.5"
      onSubmit={async (e) => {
        e.preventDefault();
        const v = value.trim();
        if (!v || saving) return;
        setSaving(true);
        const ok = await onSave(v);
        if (!ok) setSaving(false);
      }}
    >
      <input
        ref={ref}
        value={value}
        maxLength={80}
        aria-label={t.renameLabel}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            onCancel();
          }
        }}
        className="min-h-[40px] min-w-0 flex-1 rounded-[12px] border border-line-strong bg-field px-3 text-sm2 text-ink outline-none focus:border-[#ec4f80]/60 focus:shadow-[0_0_0_3px_rgba(236,79,128,.18)]"
      />
      <IconButton icon={saving ? Spinner : Check} label={t.save} type="submit" disabled={!value.trim() || saving} />
      <IconButton icon={X} label={t.cancel} onClick={onCancel} />
    </form>
  );
}

export default function ConversationSheet({ t, lang, closeLabel, conversations, loadError, currentId, busy, onClose, onOpen, onNew, onRename, onDelete, onDeleteAll }) {
  const [editing, setEditing] = useState(null);
  const [askAll, setAskAll] = useState(false);
  const [working, setWorking] = useState(false);
  const list = conversations || [];

  return (
    <Modal title={t.conversationsTitle} onClose={onClose} closeLabel={closeLabel} size="md">
      <div data-chat-conversations className="flex flex-col gap-3">
        <Button variant="secondary" icon={SquarePen} onClick={onNew} disabled={busy} className="self-start">
          {t.newChat}
        </Button>

        {conversations === null && !loadError && (
          <div className="flex justify-center py-8 text-ink-soft">
            <Spinner className="h-5 w-5" />
          </div>
        )}
        {loadError && (
          <p role="alert" className="rounded-[14px] bg-[#e5484d]/[.08] px-3 py-2.5 text-sm2 text-ink">
            {t.loadFailed}
          </p>
        )}
        {conversations && !list.length && <p className="px-1 py-4 text-sm2 text-ink-soft">{t.convEmpty}</p>}

        {list.length > 0 && (
          <ul className="-mx-2 flex flex-col">
            {list.map((c) => {
              const title = c.title || t.untitled;
              const current = c.id === currentId;
              if (editing === c.id)
                return (
                  <li key={c.id}>
                    <RenameRow
                      initial={c.title}
                      t={t}
                      onCancel={() => setEditing(null)}
                      onSave={async (v) => {
                        const ok = await onRename(c.id, v);
                        if (ok) setEditing(null);
                        return ok;
                      }}
                    />
                  </li>
                );
              return (
                <li key={c.id} data-chat-conversation={c.id} className={cx("flex items-center gap-0.5 rounded-[16px] pr-1", current && "bg-hover/70")}>
                  <button
                    type="button"
                    onClick={() => onOpen(c.id)}
                    disabled={busy}
                    aria-current={current ? "true" : undefined}
                    className="flex min-h-[56px] min-w-0 flex-1 items-center gap-3 rounded-[16px] px-3 py-2 text-left outline-none transition-colors duration-150 enabled:hover:bg-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#ec4f80]/45 disabled:cursor-wait"
                  >
                    <MessageSquareText aria-hidden="true" className="h-[18px] w-[18px] flex-none text-ink-soft" strokeWidth={1.9} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm2 font-medium text-ink">{title}</span>
                      <span className="mt-0.5 block truncate text-caption text-ink-soft">
                        {current ? `${t.current} · ` : ""}
                        {when(c.updatedAt, lang)} · {t.messagesCount(c.messageCount)}
                      </span>
                    </span>
                  </button>
                  <IconButton icon={Pencil} label={`${t.rename}: ${title}`} onClick={() => setEditing(c.id)} />
                  <IconButton icon={Trash2} label={`${t.del}: ${title}`} onClick={() => onDelete(c.id)} disabled={busy && current} />
                </li>
              );
            })}
          </ul>
        )}

        {list.length > 0 && (
          <div className="mt-2 border-t border-line pt-3">
            {askAll ? (
              <div role="group" aria-label={t.deleteAll} className="rounded-[16px] bg-[#e5484d]/[.07] p-3">
                <p className="text-sm2 text-ink">{t.deleteAllAsk}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="danger"
                    loading={working}
                    disabled={working || busy}
                    onClick={async () => {
                      setWorking(true);
                      await onDeleteAll();
                      setWorking(false);
                      setAskAll(false);
                    }}
                  >
                    {t.deleteAll}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setAskAll(false)}>
                    {t.cancel}
                  </Button>
                </div>
              </div>
            ) : (
              <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setAskAll(true)} className="!text-[#b8284a] dark:!text-[#ff8a8f]">
                {t.deleteAll}
              </Button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
