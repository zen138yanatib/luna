"use client";

/* รีวิวสินค้า — ใช้ร่วมกันหลายหน้า
   • ProductReviews   หน้าสินค้า: สรุปคะแนน + ฮิสโตแกรม + รายการ (เรียง/แบ่งหน้า) + รายงาน
   • OrderReviews     หน้าออเดอร์: ผู้ซื้อเขียน/แก้/ลบรีวิวทีละรายการ · ผู้ขายตอบกลับ
   • SellerReviews    แดชบอร์ดผู้ขาย: รีวิวของร้าน + กล่องตอบกลับ
   • AdminReviews     คอนโซลแอดมิน: คิวรีวิวที่ถูกรายงาน / ที่ซ่อนอยู่ → ซ่อน / คืน / ปิดรายงาน
   ชื่อผู้รีวิวถูกปิดบังมาจากเซิร์ฟเวอร์แล้ว (เช่น "ส***ย") — หน้าเว็บไม่เคยได้อีเมล */

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { BadgeCheck, ChevronLeft, ChevronRight, CornerDownRight, EyeOff, Flag, ImagePlus, Inbox, MessageSquare, Pencil, Star, Trash2, X } from "lucide-react";
import { imageUrl } from "@/lib/marketApi";
import { reviews as api, uploadReviewPhoto } from "@/lib/reviewApi";
import { REVIEW_TEXT, reviewError } from "@/lib/reviewText";
import { useMarket, useMarketText } from "@/context/MarketContext";
import { Badge, Button, Card, ConfirmButton, Empty, Input, Loading, Notice, Sheet, Stars, Tabs, Textarea, fmtDate, shortId } from "./ui";

const MAX_COMMENT = 1000;
const MAX_PHOTOS = 3;

export function useReviewText() {
  const { lang } = useMarketText();
  return { t: REVIEW_TEXT[lang] || REVIEW_TEXT.en, lang };
}

const fmtAvg = (n) => (Math.round((Number(n) || 0) * 10) / 10).toFixed(1);

// ---------------------------------------------------------------- คะแนนย่อบนการ์ดสินค้า: ★ 4.6 (12)
export function CompactRating({ avg, count }) {
  const { t } = useReviewText();
  return (
    <span role="img" aria-label={t.summaryLabel(fmtAvg(avg), count)} className="inline-flex flex-none items-center gap-0.5 text-caption tabular-nums text-ink-soft" data-card-rating="">
      <Star aria-hidden="true" className="h-3.5 w-3.5 fill-gold text-gold" strokeWidth={1.8} />
      <span aria-hidden="true" className="font-medium text-ink">
        {fmtAvg(avg)}
      </span>
      <span aria-hidden="true">({count})</span>
    </span>
  );
}

// ---------------------------------------------------------------- สรุปคะแนน + ฮิสโตแกรม
export function RatingSummary({ summary }) {
  const { t } = useReviewText();
  if (!summary?.count) return null;
  const max = Math.max(1, ...Object.values(summary.histogram));
  return (
    <div className="grid items-center gap-4 rounded-[20px] bg-card-bg p-4 shadow-e1 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-6 sm:p-5" data-review-summary="">
      <div className="flex flex-col items-start gap-1 sm:items-center sm:px-2">
        <p className="flex items-baseline gap-1.5">
          <span className="font-display text-[2.4rem] font-semibold leading-none tabular-nums text-ink">{fmtAvg(summary.average)}</span>
          <span className="text-sm2 text-ink-soft">{t.outOf5}</span>
        </p>
        <Stars value={summary.average} />
        <span className="text-caption text-ink-soft">{t.countLabel(summary.count)}</span>
        <span className="sr-only">{t.summaryLabel(fmtAvg(summary.average), summary.count)}</span>
      </div>
      <ul aria-label={t.histTitle} className="flex flex-col gap-1.5">
        {[5, 4, 3, 2, 1].map((star) => {
          const n = summary.histogram[star] || 0;
          const pct = Math.round((n / summary.count) * 100);
          return (
            <li key={star} className="grid grid-cols-[2.4rem_minmax(0,1fr)_2.2rem] items-center gap-2 text-caption" aria-label={t.histRow(star, n, pct)}>
              <span aria-hidden="true" className="inline-flex items-center justify-end gap-0.5 tabular-nums text-ink-soft">
                {star}
                <Star className="h-3 w-3 fill-gold text-gold" strokeWidth={1.8} />
              </span>
              <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-line">
                <span className="block h-full rounded-full bg-gold transition-[width] duration-500" style={{ width: `${(n / max) * 100}%` }} />
              </span>
              <span aria-hidden="true" className="tabular-nums text-ink-soft">
                {n}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- รูปในรีวิว (กดดูใหญ่)
function ReviewPhotos({ photos }) {
  const { t } = useReviewText();
  const [open, setOpen] = useState(-1);
  if (!photos?.length) return null;
  return (
    <>
      <ul className="mt-2 flex gap-2">
        {photos.map((p, i) => (
          <li key={p}>
            <button
              type="button"
              onClick={() => setOpen(i)}
              aria-label={t.openPhoto(i + 1)}
              className="block h-16 w-16 overflow-hidden rounded-[12px] shadow-e1 outline-none transition-transform hover:scale-[1.03] focus-visible:ring-[3px] focus-visible:ring-[#7c4ddf]/40 sm:h-20 sm:w-20"
            >
              <img src={imageUrl(p)} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          </li>
        ))}
      </ul>
      {open >= 0 && (
        <Sheet title={t.photo(open + 1)} onClose={() => setOpen(-1)}>
          <img src={imageUrl(photos[open])} alt={t.photo(open + 1)} className="mx-auto max-h-[65vh] w-auto rounded-[16px] object-contain" />
          {photos.length > 1 && (
            <div className="mt-3 flex justify-center gap-2">
              <Button size="sm" variant="soft" icon={ChevronLeft} disabled={open === 0} onClick={() => setOpen(open - 1)}>
                {t.prev}
              </Button>
              <Button size="sm" variant="soft" iconRight={ChevronRight} disabled={open === photos.length - 1} onClick={() => setOpen(open + 1)}>
                {t.next}
              </Button>
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}

// ---------------------------------------------------------------- รีวิว 1 อัน
export function ReviewItem({ r, onReport, showProduct = false, children, as: Tag = "li" }) {
  const { t, lang } = useReviewText();
  return (
    <Tag className="rounded-[20px] bg-card-bg p-4 text-left shadow-e1" data-review-id={r.id}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <Stars value={r.rating} />
        <span className="text-caption text-ink-soft">
          {r.buyer} · {fmtDate(r.createdAt, lang)}
          {r.editedAt && <> · {t.edited}</>}
        </span>
      </div>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-caption text-ink-soft">
        <span className="inline-flex items-center gap-1 text-ok">
          <BadgeCheck aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
          {t.verified}
        </span>
        {showProduct && r.productTitle && <span className="truncate">· {r.productTitle}</span>}
        {r.variant && (
          <span>
            · {t.option}: {r.variant}
          </span>
        )}
      </p>
      {r.comment && <p className="mt-2 whitespace-pre-line break-words text-sm2 text-ink">{r.comment}</p>}
      <ReviewPhotos photos={r.photos} />
      {r.reply && (
        <div className="mt-3 flex gap-2 rounded-[16px] bg-raised/70 p-3 text-sm2">
          <CornerDownRight aria-hidden="true" className="mt-0.5 h-4 w-4 flex-none text-ink-soft" strokeWidth={1.9} />
          <div className="min-w-0">
            <p className="text-caption font-medium text-ink-soft">
              {t.sellerReply}
              {r.reply.at && <span className="font-normal"> · {fmtDate(r.reply.at, lang)}</span>}
            </p>
            <p className="mt-0.5 whitespace-pre-line break-words text-ink">{r.reply.text}</p>
          </div>
        </div>
      )}
      {children}
      {onReport && (
        <div className="mt-1 flex justify-end">
          <Button variant="ghost" size="sm" icon={Flag} onClick={() => onReport(r)} className="-mr-2 !text-ink-soft" aria-label={t.reportReview}>
            {t.report}
          </Button>
        </div>
      )}
    </Tag>
  );
}

// ---------------------------------------------------------------- รายงานรีวิว
function ReportSheet({ review, onClose }) {
  const { t, lang } = useReviewText();
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState("");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const name = useId();
  async function send() {
    setBusy(true);
    const r = await api.report(review.id, { reason, detail });
    setBusy(false);
    if (r.ok) {
      setMsg({ type: "ok", text: t.reportSent });
      setTimeout(onClose, 1200);
    } else setMsg({ type: "error", text: reviewError(lang, r) });
  }
  return (
    <Sheet
      title={t.reportReview}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" className="flex-1" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button variant="danger" className="flex-1" disabled={!reason || busy} loading={busy} onClick={send}>
            {t.send}
          </Button>
        </>
      }
    >
      <fieldset className="flex flex-col gap-1">
        <legend className="sr-only">{t.reportReview}</legend>
        {Object.entries(t.reportReasons).map(([k, label]) => (
          <label key={k} className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[14px] px-2 text-sm2 text-ink hover:bg-hover">
            <input type="radio" name={name} value={k} checked={reason === k} onChange={() => setReason(k)} className="h-4 w-4 accent-[#7c4ddf]" />
            {label}
          </label>
        ))}
      </fieldset>
      <label className="mt-3 flex flex-col gap-1.5">
        <span className="text-caption font-medium text-ink-soft">{t.reportDetail}</span>
        <Textarea maxLength={500} value={detail} onChange={(e) => setDetail(e.target.value)} />
      </label>
      <div className="mt-3">
        <Notice type={msg?.type}>{msg?.text}</Notice>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- แบ่งหน้า
function Pager({ page, pages, onPage }) {
  const { t } = useReviewText();
  if (pages <= 1) return null;
  return (
    <nav aria-label={t.pagination} className="flex items-center justify-center gap-2 pt-1">
      <Button size="sm" variant="soft" icon={ChevronLeft} disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {t.prev}
      </Button>
      <span className="px-2 text-caption tabular-nums text-ink-soft" aria-live="polite">
        {t.pageOf(page, pages)}
      </span>
      <Button size="sm" variant="soft" iconRight={ChevronRight} disabled={page >= pages} onClick={() => onPage(page + 1)}>
        {t.next}
      </Button>
    </nav>
  );
}

// ---------------------------------------------------------------- หน้าสินค้า
// initial = ข้อมูลหน้าแรกที่มากับ GET /products/:id (ไม่ต้องยิงซ้ำ) · canReport = ไม่ใช่เจ้าของร้าน
export function ProductReviews({ productId, initial, summary: initialSummary, pages: initialPages = 1, canReport = true }) {
  const { t, lang } = useReviewText();
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ reviews: initial || [], pages: initialPages, summary: initialSummary });
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [reporting, setReporting] = useState(null);
  const top = useRef(null);
  const first = useRef(true);

  useEffect(() => {
    // หน้าแรกแบบใหม่สุดมากับข้อมูลสินค้าแล้ว — โหลดเองเฉพาะตอนผู้ใช้เปลี่ยนการเรียง/หน้า
    if (first.current) {
      first.current = false;
      return;
    }
    let alive = true;
    setLoading(true);
    api.forProduct(productId, { sort, page }).then((r) => {
      if (!alive) return;
      setLoading(false);
      if (r.ok) {
        setData({ reviews: r.data.reviews, pages: r.data.pages, summary: r.data.summary });
        setErr("");
      } else setErr(reviewError(lang, r));
    });
    return () => {
      alive = false;
    };
  }, [productId, sort, page, lang]);

  const summary = data.summary;
  const total = summary?.count || 0;
  const go = (p) => {
    setPage(p);
    top.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  return (
    <section className="flex flex-col gap-3" aria-labelledby="product-reviews-h" data-product-reviews="">
      <h3 id="product-reviews-h" ref={top} className="flex scroll-mt-24 items-baseline gap-2 font-display text-h2 text-ink">
        {t.reviews}
        {total > 0 && <span className="text-sm2 font-normal tabular-nums text-ink-soft">({total})</span>}
      </h3>
      {total === 0 ? (
        <p className="text-left text-sm2 text-ink-soft">{t.noReviews}</p>
      ) : (
        <>
          <RatingSummary summary={summary} />
          <Tabs
            label={t.sortLabel}
            value={sort}
            onChange={(s) => {
              setSort(s);
              setPage(1);
            }}
            tabs={["newest", "highest", "lowest", "photos"].map((k) => [k, t.sort[k], k === "photos" ? summary.withPhotos : 0])}
          />
          <Notice type="error">{err}</Notice>
          {loading ? (
            <Loading text={t.reviews} rows={2} />
          ) : data.reviews.length ? (
            <ul className="flex flex-col gap-2.5">
              {data.reviews.map((r) => (
                <ReviewItem key={r.id} r={r} onReport={canReport ? setReporting : null} />
              ))}
            </ul>
          ) : (
            <p className="text-left text-sm2 text-ink-soft">{t.noMatches}</p>
          )}
          <Pager page={page} pages={data.pages} onPage={go} />
        </>
      )}
      {reporting && <ReportSheet review={reporting} onClose={() => setReporting(null)} />}
    </section>
  );
}

// ---------------------------------------------------------------- เลือกดาว
function StarPicker({ value, onChange, labelId }) {
  const { t } = useReviewText();
  const refs = useRef([]);
  // ปุ่มลูกศรเลื่อนดาว (แบบ radio group มาตรฐาน)
  const onKey = (e, n) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = Math.min(5, Math.max(1, n + d));
    onChange(next);
    refs.current[next - 1]?.focus();
  };
  return (
    <div className="flex flex-wrap items-center gap-x-3">
      <div className="-ml-2 flex" role="radiogroup" aria-labelledby={labelId}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            ref={(el) => (refs.current[n - 1] = el)}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${t.starN(n)} · ${t.ratingWords[n - 1]}`}
            tabIndex={value ? (value === n ? 0 : -1) : n === 1 ? 0 : -1}
            onClick={() => onChange(n)}
            onKeyDown={(e) => onKey(e, n)}
            className="flex h-11 w-11 items-center justify-center rounded-full outline-none transition-transform hover:scale-110 focus-visible:ring-[3px] focus-visible:ring-[#7c4ddf]/40"
          >
            <Star aria-hidden="true" className={`h-7 w-7 ${n <= value ? "fill-gold text-gold" : "text-line-strong"}`} strokeWidth={1.6} />
          </button>
        ))}
      </div>
      {value > 0 && <span className="text-sm2 font-medium text-ink">{t.ratingWords[value - 1]}</span>}
    </div>
  );
}

// ---------------------------------------------------------------- เขียน / แก้รีวิว
export function ReviewComposer({ orderId, item, existing, onDone, onCancel }) {
  const { t, lang } = useReviewText();
  const [rating, setRating] = useState(existing?.rating || 0);
  const [comment, setComment] = useState(existing?.comment || "");
  const [photos, setPhotos] = useState(existing?.photos || []);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const ratingId = useId();
  const commentId = useId();

  async function addPhotos(e) {
    const files = [...e.target.files].slice(0, MAX_PHOTOS - photos.length);
    e.target.value = "";
    setUploading(true);
    setErr("");
    for (const file of files) {
      const r = await uploadReviewPhoto(file);
      if (r.ok) setPhotos((s) => (s.length < MAX_PHOTOS ? [...s, r.data.path] : s));
      else setErr(reviewError(lang, r));
    }
    setUploading(false);
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const body = { rating, comment, photos };
    const r = existing ? await api.update(existing.id, body) : await api.create(orderId, { ...body, itemId: item.id });
    setBusy(false);
    if (r.ok) onDone?.(r.data.review);
    else setErr(reviewError(lang, r));
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" data-review-form={item?.id || existing?.id}>
      <div className="flex flex-col gap-1">
        <span id={ratingId} className="text-caption font-medium text-ink-soft">
          {t.yourRating}
        </span>
        <StarPicker value={rating} onChange={setRating} labelId={ratingId} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={commentId} className="text-caption font-medium text-ink-soft">
          {t.commentLabel}
        </label>
        <Textarea id={commentId} rows={4} maxLength={MAX_COMMENT} placeholder={t.commentPh} value={comment} onChange={(e) => setComment(e.target.value)} />
        <span className="self-end text-caption tabular-nums text-ink-soft" aria-hidden="true">
          {t.chars(comment.length, MAX_COMMENT)}
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap gap-2">
          {photos.map((p, i) => (
            <div key={p} className="relative h-20 w-20 overflow-hidden rounded-[14px] shadow-e1">
              <img src={imageUrl(p)} alt={t.photo(i + 1)} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => setPhotos((s) => s.filter((x) => x !== p))}
                aria-label={t.removePhoto(i + 1)}
                className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-[rgba(10,6,30,.65)] text-white outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <X aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-[14px] border-2 border-dashed border-line-strong text-center text-caption text-ink-soft transition-colors focus-within:border-[#4f46e5] hover:bg-hover">
              <ImagePlus aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
              {uploading ? t.uploading : t.addPhoto}
              <input type="file" accept="image/png,image/jpeg,image/webp" multiple className="sr-only" onChange={addPhotos} disabled={uploading} />
            </label>
          )}
        </div>
        <span className="text-caption text-ink-soft">{t.photosHint(MAX_PHOTOS)}</span>
      </div>
      <Notice type="error">{err}</Notice>
      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            {t.cancel}
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={!rating || busy || uploading} loading={busy}>
          {existing ? t.save : t.submit}
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- กล่องตอบกลับของผู้ขาย
function ReplyBox({ review, onSaved }) {
  const { t, lang } = useReviewText();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(review.reply?.text || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const id = useId();

  async function save() {
    setBusy(true);
    const r = await api.reply(review.id, text);
    setBusy(false);
    if (r.ok) {
      setOpen(false);
      setErr("");
      onSaved?.(r.data.review);
    } else setErr(reviewError(lang, r));
  }
  async function remove() {
    setBusy(true);
    const r = await api.removeReply(review.id);
    setBusy(false);
    if (r.ok) {
      setText("");
      onSaved?.(r.data.review);
    } else setErr(reviewError(lang, r));
  }

  if (!open)
    return (
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        {review.reply && (
          <ConfirmButton size="sm" variant="danger" icon={Trash2} disabled={busy} confirmText={t.deleteReply + "?"} onConfirm={remove}>
            {t.deleteReply}
          </ConfirmButton>
        )}
        <Button size="sm" variant={review.reply ? "soft" : "primary"} icon={review.reply ? Pencil : MessageSquare} onClick={() => setOpen(true)}>
          {review.reply ? t.editReply : t.reply}
        </Button>
        {err && (
          <div className="w-full">
            <Notice type="error">{err}</Notice>
          </div>
        )}
      </div>
    );
  return (
    <div className="mt-3 flex flex-col gap-1.5" data-reply-box={review.id}>
      <label htmlFor={id} className="text-caption font-medium text-ink-soft">
        {t.replyLabel}
      </label>
      <Textarea id={id} rows={3} maxLength={MAX_COMMENT} placeholder={t.replyPh} value={text} onChange={(e) => setText(e.target.value)} data-autofocus="" />
      <span className="text-caption text-ink-soft">{t.replyHint}</span>
      <Notice type="error">{err}</Notice>
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          {t.cancel}
        </Button>
        <Button size="sm" variant="primary" disabled={!text.trim() || busy} loading={busy} onClick={save}>
          {t.reply}
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- รีวิวของตัวเอง (ในหน้าออเดอร์)
function OwnReview({ order, review, item, onChanged }) {
  const { t, lang } = useReviewText();
  const [editing, setEditing] = useState(false);
  const [err, setErr] = useState("");
  async function remove() {
    const r = await api.remove(review.id);
    if (r.ok) onChanged?.();
    else setErr(reviewError(lang, r));
  }
  if (editing)
    return (
      <Card className="p-4 sm:p-5">
        <p className="mb-2 font-medium text-ink">{item?.title}</p>
        <ReviewComposer
          orderId={order.id}
          item={item}
          existing={review}
          onCancel={() => setEditing(false)}
          onDone={() => {
            setEditing(false);
            onChanged?.();
          }}
        />
      </Card>
    );
  return (
    <ReviewItem r={review} as="div">
      <p className="mt-2 text-caption text-ink-soft">
        {t.yourReview} · {item?.title}
      </p>
      {review.status === "hidden" && (
        <div className="mt-2">
          <Notice type="error">{t.hiddenNotice}</Notice>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
        <span className="mr-auto text-caption text-ink-soft">{review.canEdit ? t.editableUntil(fmtDate(review.editableUntil, lang)) : review.status === "visible" ? t.editClosed : ""}</span>
        <ConfirmButton size="sm" variant="danger" icon={Trash2} confirmText={t.deleteConfirm} onConfirm={remove}>
          {t.delete}
        </ConfirmButton>
        {review.canEdit && (
          <Button size="sm" icon={Pencil} onClick={() => setEditing(true)}>
            {t.edit}
          </Button>
        )}
      </div>
      <Notice type="error">{err}</Notice>
    </ReviewItem>
  );
}

// ---------------------------------------------------------------- หน้าออเดอร์
export function OrderReviews({ order, onChanged }) {
  const { t } = useReviewText();
  const [posted, setPosted] = useState(false);
  const isBuyer = order.roles?.includes("buyer");
  const isSeller = order.roles?.includes("seller");
  const items = new Map(order.items.map((i) => [i.id, i]));
  const reviewable = (order.reviewable || []).map((id) => items.get(id)).filter(Boolean);
  const list = order.reviews || [];
  if (!reviewable.length && !list.length) return null;
  const done = () => {
    setPosted(true);
    onChanged?.();
  };

  return (
    <section className="flex flex-col gap-3" aria-labelledby={`order-reviews-${order.id}`} data-order-reviews="">
      <h3 id={`order-reviews-${order.id}`} className="font-display text-h3 text-ink">
        {isBuyer && reviewable.length ? t.rateItems : t.reviews}
      </h3>
      {posted && <Notice type="ok">{t.posted}</Notice>}
      {isBuyer &&
        reviewable.map((it) => (
          <Card key={it.id} className="flex flex-col gap-2 p-4 sm:p-5">
            <div>
              <p className="font-medium text-ink">
                {it.title}
                {it.variantName && <span className="text-ink-soft"> · {it.variantName}</span>}
              </p>
              <p className="text-caption text-ink-soft">{t.rateItemsHint}</p>
            </div>
            <ReviewComposer orderId={order.id} item={it} onDone={done} />
          </Card>
        ))}
      {list.map((r) =>
        isBuyer ? (
          <OwnReview key={r.id} order={order} review={r} item={items.get(r.orderItemId)} onChanged={onChanged} />
        ) : (
          <ReviewItem key={r.id} r={r} as="div" showProduct>
            {isSeller && <ReplyBox review={r} onSaved={onChanged} />}
          </ReviewItem>
        )
      )}
    </section>
  );
}

// ---------------------------------------------------------------- แดชบอร์ดผู้ขาย
export function SellerReviews({ onCount }) {
  const { t, lang } = useReviewText();
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const r = await api.mine({ filter: filter === "unreplied" ? "unreplied" : undefined, page });
    if (r.ok) {
      setData(r.data);
      setErr("");
      onCount?.(r.data.unreplied);
    } else setErr(reviewError(lang, r));
  }, [filter, page, lang, onCount]);
  useEffect(() => {
    load();
  }, [load]);

  if (err && !data) return <Notice type="error">{err}</Notice>;
  if (!data) return <Loading text={t.shopReviews} />;
  return (
    <div className="flex flex-col gap-3" data-seller-reviews="">
      <RatingSummary summary={data.summary} />
      <Tabs
        value={filter}
        onChange={(f) => {
          setFilter(f);
          setPage(1);
        }}
        tabs={[
          ["all", t.filterAll],
          ["unreplied", t.filterUnreplied, data.unreplied],
        ]}
      />
      <Notice type="error">{err}</Notice>
      {!data.reviews.length ? (
        <Empty icon={MessageSquare}>{filter === "unreplied" && data.summary.count ? t.allReplied : t.noReviews}</Empty>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {data.reviews.map((r) => (
            <ReviewItem key={r.id} r={r} showProduct>
              {r.hidden ? (
                <p className="mt-2 flex items-center gap-1.5 text-caption text-rev">
                  <EyeOff aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
                  {t.hiddenBadge}
                </p>
              ) : (
                <ReplyBox review={r} onSaved={load} />
              )}
            </ReviewItem>
          ))}
        </ul>
      )}
      <Pager page={data.page} pages={data.pages} onPage={setPage} />
    </div>
  );
}

// ---------------------------------------------------------------- คอนโซลแอดมิน
function AdminDecide({ review, onDone }) {
  const { t, lang } = useReviewText();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function act(action) {
    setBusy(true);
    const r = await api.moderate(review.id, action, reason);
    setBusy(false);
    if (r.ok) onDone?.();
    else setErr(reviewError(lang, r));
  }
  const hidden = review.status === "hidden";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input className="min-w-[180px] flex-1" placeholder={t.reasonPh} aria-label={t.reasonPh} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
        {hidden ? (
          <Button variant="primary" disabled={busy || !reason.trim()} onClick={() => act("restore")}>
            {t.restore}
          </Button>
        ) : (
          <>
            <Button disabled={busy} onClick={() => act("dismiss")}>
              {t.dismiss}
            </Button>
            <Button variant="danger" icon={EyeOff} disabled={busy || !reason.trim()} onClick={() => act("hide")}>
              {t.hide}
            </Button>
          </>
        )}
      </div>
      <Notice type="error">{err}</Notice>
    </div>
  );
}

export function AdminReviews({ onChange }) {
  const { t, lang } = useReviewText();
  const { m } = useMarketText();
  const { go } = useMarket();
  const [queue, setQueue] = useState("open");
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const r = await api.queue(queue);
    if (r.ok) {
      setRows(r.data.reviews);
      setErr("");
    } else setErr(reviewError(lang, r));
  }, [queue, lang]);
  useEffect(() => {
    setRows(null);
    load();
  }, [load]);

  return (
    <div className="flex flex-col gap-3" data-admin-reviews="">
      <Tabs
        value={queue}
        onChange={setQueue}
        tabs={[
          ["open", t.queueOpen],
          ["hidden", t.queueHidden],
        ]}
      />
      <Notice type="error">{err}</Notice>
      {!rows ? (
        <Loading text={m.loading} />
      ) : !rows.length ? (
        <Empty icon={Inbox}>{t.noQueue}</Empty>
      ) : (
        rows.map((r) => (
          <Card key={r.id} className="flex flex-col gap-2 p-4 text-left">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => r.productId && go("product", r.productId)} className="font-display text-ink hover:underline">
                {r.productTitle || r.productId}
              </button>
              {r.status === "hidden" ? <Badge status="cancelled">{t.hiddenInfo}</Badge> : <Badge status="disputed">{t.reportsN(r.reports.filter((x) => x.status === "open").length)}</Badge>}
              <span className="text-caption text-ink-soft">
                {t.inShop}: {r.shopName} · {r.buyerEmail} · #{shortId(r.orderId)}
              </span>
            </div>
            <ReviewItem r={r} as="div" />
            {r.reports.length > 0 && (
              <ul className="flex flex-col gap-1 rounded-[16px] bg-raised/70 p-3 text-sm2">
                {r.reports.map((x) => (
                  <li key={x.id} className={x.status === "open" ? "text-ink" : "text-ink-soft"}>
                    <Flag aria-hidden="true" className="mr-1 inline h-3.5 w-3.5 text-rev" strokeWidth={2} />
                    {t.reportReasons[x.reason] || x.reason}
                    {x.detail && <> — “{x.detail}”</>}
                    <span className="text-caption text-ink-soft">
                      {" "}
                      · {x.reporterEmail} · {fmtDate(x.createdAt, lang)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {r.status === "hidden" && (r.hiddenReason || r.hiddenBy) && (
              <p className="rounded-[16px] bg-raised/70 px-3 py-2 text-sm2 text-ink-soft">
                {t.hiddenInfo} {t.by} <span className="text-ink">{r.hiddenBy}</span>
                {r.hiddenAt && <> · {fmtDate(r.hiddenAt, lang)}</>}
                {r.hiddenReason && <span className="block italic">“{r.hiddenReason}”</span>}
              </p>
            )}
            <AdminDecide
              review={r}
              onDone={() => {
                load();
                onChange?.();
              }}
            />
          </Card>
        ))
      )}
    </div>
  );
}
