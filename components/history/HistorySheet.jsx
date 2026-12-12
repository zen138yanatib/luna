"use client";

/* หน้าต่าง "ประวัติการดูดวง" (แผ่นล่างบนมือถือ / หน้าต่างกลางจอบนจอใหญ่)
   รายการ: ไทม์ไลน์จัดกลุ่มตามวัน · ชิปกรองตามชนิด/ติดดาว · โหลดเพิ่มทีละหน้า · ลบทั้งหมด (ยืนยันก่อน)
   เปิดรายการ: ผลเต็มที่คำนวณใหม่ · คำทำนาย AI (ถ้ามี) · บันทึกส่วนตัว · ติดดาว · แชร์เป็นรูป · ลบ (ยืนยันก่อน) */

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, History, NotebookPen, RotateCcw, Sparkles, Star, Trash2 } from "lucide-react";
import Modal from "../ui/Modal";
import { Button, Chip, DeckIcon, IconButton, Spinner } from "../ui/kit";
import { useToast } from "../ui/Toast";
import ShareSheet from "../share/ShareSheet";
import { DECK_OF, EntryBody, entryMeta } from "./EntryView";
import { useApp } from "@/context/AppContext";
import { clearHistory, deleteHistory, getHistory, HISTORY_TYPES, listHistory, NOTE_MAX, updateHistory } from "@/lib/historyApi";
import { HISTORY_TEXT } from "@/lib/historyText";
import { localeOf } from "@/lib/i18n";

const PAGE = 20;
const dayKey = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

function dayLabel(ts, lang, h) {
  const now = new Date();
  const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dayKey(ts) === dayKey(now)) return h.today;
  if (dayKey(ts) === dayKey(yest)) return h.yesterday;
  const d = new Date(ts);
  return d.toLocaleDateString(localeOf(lang), {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}
const timeOf = (ts, lang) => new Date(ts).toLocaleTimeString(localeOf(lang), { hour: "2-digit", minute: "2-digit" });
const fullTime = (ts, lang) => new Date(ts).toLocaleString(localeOf(lang), { dateStyle: "long", timeStyle: "short" });

// กล่องยืนยันในหน้าต่าง (ไม่ซ้อนหน้าต่างอีกชั้น) — ปุ่มยืนยันได้โฟกัสก่อน
function Confirm({ text, yes, no, onYes, onNo, busy }) {
  const ref = useRef(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div role="alertdialog" aria-label={text} className="mt-3 rounded-[18px] bg-rev-bg p-4 text-left shadow-e1">
      <p className="text-sm2 text-ink">{text}</p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onNo}>
          {no}
        </Button>
        <Button ref={ref} size="sm" variant="danger" icon={Trash2} loading={busy} disabled={busy} onClick={onYes} data-confirm-delete="">
          {yes}
        </Button>
      </div>
    </div>
  );
}

function EntryDetail({ entry, lang, onBack, onChange, onDeleted }) {
  const h = HISTORY_TEXT[lang];
  const toast = useToast();
  const meta = entryMeta(entry, lang);
  const [note, setNote] = useState(entry.note || "");
  const [saving, setSaving] = useState(false);
  const [starBusy, setStarBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const backRef = useRef(null);
  const dirty = note !== (entry.note || "");

  useEffect(() => backRef.current?.focus({ preventScroll: true }), []);

  async function saveNote() {
    setSaving(true);
    const r = await updateHistory(entry.id, { note });
    setSaving(false);
    if (!r.ok) return toast({ tone: "error", message: h.saveError });
    onChange(r.data.item);
    toast({ tone: "ok", message: h.noteSaved });
  }
  async function toggleStar() {
    setStarBusy(true);
    const r = await updateHistory(entry.id, { starred: !entry.starred });
    setStarBusy(false);
    if (!r.ok) return toast({ tone: "error", message: h.saveError });
    onChange(r.data.item);
  }
  async function remove() {
    setDeleting(true);
    const r = await deleteHistory(entry.id);
    setDeleting(false);
    if (!r.ok && r.status !== 404) return toast({ tone: "error", message: h.saveError });
    toast({ tone: "ok", message: h.deleted });
    onDeleted(entry.id);
  }

  return (
    <div data-history-detail={entry.id}>
      <div className="flex items-center justify-between gap-2">
        <Button ref={backRef} variant="ghost" size="sm" icon={ArrowLeft} onClick={onBack} className="-ml-2" data-history-back="">
          {h.back}
        </Button>
        <div className="flex items-center gap-1">
          <IconButton
            icon={Star}
            label={entry.starred ? h.unstar : h.star}
            aria-pressed={entry.starred}
            onClick={toggleStar}
            disabled={starBusy}
            className={entry.starred ? "!text-[#c2850f] dark:!text-gold [&_svg]:fill-current" : ""}
            data-history-star=""
          />
          <IconButton icon={Trash2} label={h.delete} onClick={() => setConfirm(true)} data-history-delete="" />
        </div>
      </div>

      <div className="mt-2 flex items-start gap-3">
        <DeckIcon deck={DECK_OF[entry.type]} size={44} iconSize={22} />
        <div className="min-w-0">
          <h3 className="font-display text-h2 text-ink">{meta.title}</h3>
          <p className="text-caption text-ink-soft">
            {h.types[entry.type]} · <time dateTime={new Date(entry.createdAt).toISOString()}>{fullTime(entry.createdAt, lang)}</time>
          </p>
        </div>
      </div>
      {confirm && <Confirm text={h.deleteConfirm} yes={h.deleteYes} no={h.cancel} busy={deleting} onYes={remove} onNo={() => setConfirm(false)} />}

      {entry.data?.q && (
        <p className="mt-3 rounded-[16px] bg-ink/[0.04] px-4 py-2.5 text-sm2 text-ink">
          <span className="text-ink-soft">{h.question}: </span>
          {entry.data.q}
        </p>
      )}

      <div className="mt-4">
        <EntryBody entry={entry} lang={lang} />
      </div>

      {entry.aiText && (
        <section className="mt-4 rounded-[18px] bg-raised/60 p-4 shadow-e1">
          <h4 className="flex items-center gap-2 font-display text-h3 text-ink">
            <Sparkles aria-hidden="true" className="h-4 w-4 text-violet" strokeWidth={1.9} />
            {h.aiTitle}
          </h4>
          <p className="mt-2 whitespace-pre-wrap text-body text-ink">{entry.aiText}</p>
        </section>
      )}

      {/* บันทึกส่วนตัว */}
      <section className="mt-4">
        <label htmlFor="history-note" className="flex items-center gap-2 pl-1 text-sm2 font-medium text-ink-soft">
          <NotebookPen aria-hidden="true" className="h-4 w-4" strokeWidth={1.9} />
          {h.noteLabel}
        </label>
        <textarea
          id="history-note"
          value={note}
          maxLength={NOTE_MAX}
          rows={4}
          onChange={(e) => setNote(e.target.value)}
          placeholder={h.notePlaceholder}
          aria-describedby="history-note-count"
          data-history-note=""
          className="mt-1.5 w-full resize-y rounded-[16px] bg-field px-3.5 py-3 text-body text-ink shadow-e1 outline-none placeholder:text-ink-soft focus-visible:ring-2 focus-visible:ring-[#7c5ce0]/55"
        />
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span id="history-note-count" className="pl-1 text-caption tabular-nums text-ink-soft">
            {h.noteCount(note.length, NOTE_MAX)}
          </span>
          <Button size="sm" variant="inverse" onClick={saveNote} loading={saving} disabled={!dirty || saving} data-history-note-save="">
            {h.noteSave}
          </Button>
        </div>
      </section>

      <div className="mt-5 flex justify-center">
        <Button variant="secondary" onClick={() => setSharing(true)} data-share-open="">
          {h.share}
        </Button>
      </div>
      {sharing && <ShareSheet entry={entry} onClose={() => setSharing(false)} />}
    </div>
  );
}

export default function HistorySheet({ initialId = null, onClose }) {
  const { lang } = useApp();
  const h = HISTORY_TEXT[lang];
  const toast = useToast();
  const [filter, setFilter] = useState("all"); // all | starred | <type>
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [counts, setCounts] = useState(null);
  const [state, setState] = useState("loading"); // loading | ready | error | more
  const [selected, setSelected] = useState(null); // แถวที่เปิดดู
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const lastOpened = useRef(null);
  const listRef = useRef(null);
  const reqSeq = useRef(0);

  const load = useCallback(
    async (more = false) => {
      const my = ++reqSeq.current;
      setState(more ? "more" : "loading");
      const r = await listHistory({
        type: HISTORY_TYPES.includes(filter) ? filter : undefined,
        starred: filter === "starred",
        cursor: more ? cursor : undefined,
        limit: PAGE,
      });
      if (my !== reqSeq.current) return;
      if (!r.ok) return setState("error");
      setItems((prev) => (more ? [...prev, ...r.data.items] : r.data.items));
      setCursor(r.data.nextCursor);
      if (r.data.counts) setCounts(r.data.counts);
      setState("ready");
    },
    [filter, cursor]
  );

  // เปลี่ยนตัวกรอง → โหลดหน้าแรกใหม่
  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  // เปิดจากลิงก์ "ดูประวัติ" ของผลที่เพิ่งดู → เปิดรายการนั้นเลย
  useEffect(() => {
    if (!initialId) return;
    lastOpened.current = initialId;
    getHistory(initialId).then((r) => r.ok && setSelected(r.data.item));
  }, [initialId]);

  function open(item) {
    lastOpened.current = item.id;
    setSelected(item);
  }
  function back() {
    setSelected(null);
    // คืนโฟกัสให้แถวที่เพิ่งเปิด
    requestAnimationFrame(() => {
      const list = listRef.current;
      (list?.querySelector(`[data-history-item="${lastOpened.current}"]`) || list?.querySelector("[data-history-item]"))?.focus({ preventScroll: false });
    });
  }
  function changed(item) {
    setSelected(item);
    setItems((prev) => prev.map((x) => (x.id === item.id ? item : x)));
    if (counts) {
      const was = items.find((x) => x.id === item.id);
      if (was && was.starred !== item.starred) setCounts({ ...counts, starred: counts.starred + (item.starred ? 1 : -1) });
    }
  }
  function deleted(id) {
    const was = items.find((x) => x.id === id) || selected;
    setItems((prev) => prev.filter((x) => x.id !== id));
    if (counts && was) setCounts({ ...counts, all: counts.all - 1, [was.type]: counts[was.type] - 1, starred: counts.starred - (was.starred ? 1 : 0) });
    setSelected(null);
    requestAnimationFrame(() => listRef.current?.querySelector("[data-history-item], [data-history-empty]")?.focus?.());
  }
  async function clearAll() {
    setClearing(true);
    const r = await clearHistory();
    setClearing(false);
    setConfirmClear(false);
    if (!r.ok) return toast({ tone: "error", message: h.saveError });
    setItems([]);
    setCursor(null);
    setCounts((c) => (c ? Object.fromEntries(Object.keys(c).map((k) => [k, 0])) : c));
    toast({ tone: "ok", message: h.cleared });
  }

  // จัดกลุ่มตามวัน (รายการเรียงใหม่ → เก่าอยู่แล้ว)
  const groups = [];
  for (const it of items) {
    const k = dayKey(it.createdAt);
    if (!groups.length || groups[groups.length - 1].key !== k) groups.push({ key: k, label: dayLabel(it.createdAt, lang, h), items: [] });
    groups[groups.length - 1].items.push(it);
  }

  const chips = [
    { id: "all", label: h.all, n: counts?.all },
    ...HISTORY_TYPES.map((t) => ({ id: t, label: h.types[t], n: counts?.[t] })),
    { id: "starred", label: h.starred, n: counts?.starred, icon: Star },
  ];
  const nothingAtAll = counts && counts.all === 0;

  return (
    <Modal onClose={onClose} title={h.title} closeLabel={h.close} size="sm:max-w-[640px]" z="z-[65]">
      {selected ? (
        <EntryDetail key={selected.id} entry={selected} lang={lang} onBack={back} onChange={changed} onDeleted={deleted} />
      ) : (
        <div ref={listRef} data-history-list="">
          <p className="-mt-1 text-caption text-ink-soft">{h.privacy}</p>
          {!nothingAtAll && (
            <div role="group" aria-label={h.filterAria} className="themed-scroll -mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1.5 sm:-mx-6 sm:px-6">
              {chips.map((c) => (
                <Chip key={c.id} selected={filter === c.id} icon={c.icon} onClick={() => setFilter(c.id)} data-history-filter={c.id}>
                  {c.label}
                  {c.n > 0 && <span className="tabular-nums opacity-70">{c.n}</span>}
                </Chip>
              ))}
            </div>
          )}

          {state === "loading" && (
            <div role="status" className="flex items-center justify-center gap-2 py-14 text-sm2 text-ink-soft">
              <Spinner />
              {h.loading}
            </div>
          )}
          {state === "error" && (
            <div role="alert" className="flex flex-col items-center gap-3 py-12 text-center text-sm2 text-ink">
              {h.loadError}
              <Button size="sm" icon={RotateCcw} onClick={() => load(false)}>
                {h.retry}
              </Button>
            </div>
          )}

          {(state === "ready" || state === "more") && !items.length && (
            <div tabIndex={-1} data-history-empty="" className="flex flex-col items-center px-4 py-12 text-center outline-none">
              <span aria-hidden="true" className="relative flex h-16 w-16 items-center justify-center rounded-[20px] bg-inverse text-on-inverse shadow-e2">
                <History className="h-7 w-7" strokeWidth={1.8} />
              </span>
              <h3 className="mt-4 font-display text-h2 text-ink">{nothingAtAll || filter === "all" ? h.emptyTitle : h.emptyFiltered}</h3>
              {(nothingAtAll || filter === "all") && <p className="mt-1.5 max-w-[40ch] text-sm2 text-ink-soft">{h.emptyBody}</p>}
            </div>
          )}

          {groups.map((g) => (
            <section key={g.key} className="mt-4" aria-labelledby={`hday-${g.key}`}>
              <h3 id={`hday-${g.key}`} className="py-1 text-overline uppercase text-ink-soft">
                {g.label}
              </h3>
              <ol className="relative mt-1 flex flex-col gap-1 border-l border-line pl-3">
                {g.items.map((it) => {
                  const m = entryMeta(it, lang);
                  return (
                    <li key={it.id} className="relative">
                      <span aria-hidden="true" className="absolute -left-[17px] top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-line-strong" />
                      <button
                        type="button"
                        onClick={() => open(it)}
                        data-history-item={it.id}
                        data-history-type={it.type}
                        className="flex min-h-[60px] w-full items-center gap-3 rounded-[16px] px-2 py-2 text-left outline-offset-[-2px] transition-colors duration-150 hover:bg-ink/[0.05] focus-visible:bg-ink/[0.05]"
                      >
                        <DeckIcon deck={DECK_OF[it.type]} size={40} iconSize={19} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-ink">{m.title}</span>
                          <span className="block truncate text-caption text-ink-soft">{m.sub}</span>
                        </span>
                        <span className="flex flex-none items-center gap-1.5 text-caption tabular-nums text-ink-soft">
                          {it.note && <NotebookPen aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />}
                          {it.aiText && <Sparkles aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.9} />}
                          {it.starred && <Star aria-hidden="true" className="h-3.5 w-3.5 fill-current text-[#c2850f] dark:text-gold" strokeWidth={1.9} />}
                          {timeOf(it.createdAt, lang)}
                          {(it.starred || it.note) && <span className="sr-only">{[it.starred && h.starred, it.note && h.hasNote].filter(Boolean).join(", ")}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}

          {cursor && (
            <div className="mt-4 flex justify-center">
              <Button size="sm" onClick={() => load(true)} loading={state === "more"} disabled={state === "more"} data-history-more="">
                {h.loadMore}
              </Button>
            </div>
          )}

          {items.length > 0 && filter === "all" && (
            <div className="mt-8 border-t border-line pt-4">
              {confirmClear ? (
                <Confirm text={h.clearConfirm} yes={h.deleteYes} no={h.cancel} busy={clearing} onYes={clearAll} onNo={() => setConfirmClear(false)} />
              ) : (
                <div className="flex justify-center">
                  <Button variant="ghost" size="sm" icon={Trash2} onClick={() => setConfirmClear(true)} className="!text-[#b8284a] dark:!text-rev" data-history-clear="">
                    {h.clearAll}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
