/* รายการรีวิวบนหน้าสาธารณะ (server component ไม่มี JS ฝั่งเบราว์เซอร์)
   ชื่อผู้รีวิวถูกปิดบังมาจาก backend แล้ว (เช่น "ส***ย")
   • summary  → คะแนนเฉลี่ย + ฮิสโตแกรมดาว (หน้าสินค้า)
   • paging + hrefFor(sort, page) → แท็บเรียง / ปุ่มหน้าถัดไป เป็นลิงก์ธรรมดา (เครื่องมือค้นหาตามได้) */

import { LANG_META } from "@/lib/i18n";
import { PUBLIC_TEXT } from "@/lib/publicText";
import { REVIEW_TEXT } from "@/lib/reviewText";
import { publicImage } from "@/lib/publicMarket";
import { Glass, Stars } from "./PublicShell";

const fmtAvg = (n) => (Math.round((Number(n) || 0) * 10) / 10).toFixed(1);
const SORTS = ["newest", "highest", "lowest", "photos"];

function Summary({ summary, lang }) {
  const R = REVIEW_TEXT[lang];
  const max = Math.max(1, ...Object.values(summary.histogram));
  return (
    <div className="mt-3 grid items-center gap-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-6">
      <div className="flex flex-col gap-1 sm:items-center sm:px-2">
        <p className="flex items-baseline gap-1.5">
          <span className="font-display text-[2.2rem] font-semibold leading-none text-ink">{fmtAvg(summary.average)}</span>
          <span className="text-[.86rem] text-ink-soft">{R.outOf5}</span>
        </p>
        <Stars value={summary.average} label={R.summaryLabel(fmtAvg(summary.average), summary.count)} />
        <span className="text-[.82rem] text-ink-soft">{R.countLabel(summary.count)}</span>
      </div>
      <ul aria-label={R.histTitle} className="flex flex-col gap-1.5">
        {[5, 4, 3, 2, 1].map((star) => {
          const n = summary.histogram[star] || 0;
          const pct = Math.round((n / summary.count) * 100);
          return (
            <li key={star} aria-label={R.histRow(star, n, pct)} className="grid grid-cols-[2.2rem_minmax(0,1fr)_2rem] items-center gap-2 text-[.8rem] text-ink-soft">
              <span aria-hidden="true" className="text-right">
                {star} <span className="text-gold">★</span>
              </span>
              <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-cream-deep">
                <span className="block h-full rounded-full bg-gold" style={{ width: `${(n / max) * 100}%` }} />
              </span>
              <span aria-hidden="true">{n}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function Reviews({ reviews, lang, summary, paging, hrefFor }) {
  const T = PUBLIC_TEXT[lang];
  const R = REVIEW_TEXT[lang];
  const fmt = new Intl.DateTimeFormat(LANG_META[lang].locale, { dateStyle: "medium" });
  const total = summary ? summary.count : reviews.length;
  return (
    <Glass id="reviews" className="scroll-mt-4 p-5 sm:p-6" aria-labelledby="reviews-h">
      <h2 id="reviews-h" className="font-display text-[1.2rem] font-semibold text-ink">
        {T.reviews}
        {summary?.count > 0 && <span className="ml-1.5 text-[.9rem] font-normal text-ink-soft">({summary.count})</span>}
      </h2>
      {total === 0 ? (
        <p className="mt-2 text-ink-soft">{T.noReviews}</p>
      ) : (
        <>
          {summary?.count > 0 && <Summary summary={summary} lang={lang} />}
          {paging && hrefFor && (
            <nav aria-label={R.sortLabel} className="mt-4 flex flex-wrap gap-1.5">
              {SORTS.map((s) => (
                <a
                  key={s}
                  href={hrefFor(s, 1)}
                  aria-current={paging.sort === s ? "true" : undefined}
                  className={`inline-flex min-h-[40px] items-center rounded-full border px-4 text-[.86rem] ${
                    paging.sort === s ? "border-transparent bg-accent-fill text-white" : "border-cream-deep bg-card-bg text-ink hover:bg-hover"
                  }`}
                >
                  {R.sort[s]}
                </a>
              ))}
            </nav>
          )}
          {reviews.length === 0 ? (
            <p className="mt-3 text-ink-soft">{R.noMatches}</p>
          ) : (
            <ul className="mt-3 flex flex-col divide-y divide-cream-deep">
              {reviews.map((r, i) => (
                <li key={r.id || i} className="flex flex-col gap-1 py-3">
                  <div className="flex flex-wrap items-center gap-2 text-[.88rem]">
                    <Stars value={r.rating} label={`${r.rating} / 5`} />
                    <span className="text-ink-soft">{r.buyer}</span>
                    {r.createdAt && (
                      <time dateTime={r.createdAt} className="text-ink-soft">
                        · {fmt.format(new Date(r.createdAt))}
                      </time>
                    )}
                    <span className="text-[.8rem] text-ok">✓ {R.verified}</span>
                  </div>
                  {r.variant && (
                    <p className="text-[.82rem] text-ink-soft">
                      {R.option}: {r.variant}
                    </p>
                  )}
                  {r.comment && <p className="whitespace-pre-line break-words text-[.96rem] leading-relaxed text-ink">{r.comment}</p>}
                  {r.photos?.length > 0 && (
                    <ul className="mt-1 flex gap-2">
                      {r.photos.map((p, j) => {
                        const src = publicImage(p);
                        return src ? (
                          <li key={p}>
                            <a href={src} target="_blank" rel="noopener noreferrer" aria-label={R.openPhoto(j + 1)}>
                              <img src={src} alt={R.photo(j + 1)} loading="lazy" className="h-20 w-20 rounded-[12px] object-cover shadow-chip" />
                            </a>
                          </li>
                        ) : null;
                      })}
                    </ul>
                  )}
                  {r.reply?.text && (
                    <div className="mt-1.5 rounded-[14px] border border-cream-deep bg-card-bg px-3.5 py-2.5 text-[.92rem]">
                      <p className="text-[.8rem] font-medium text-ink-soft">↳ {R.sellerReply}</p>
                      <p className="mt-0.5 whitespace-pre-line break-words text-ink">{r.reply.text}</p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {paging && hrefFor && paging.pages > 1 && (
            <nav aria-label={R.pagination} className="mt-3 flex items-center justify-center gap-3 text-[.9rem]">
              {paging.page > 1 ? (
                <a rel="prev" href={hrefFor(paging.sort, paging.page - 1)} className="rounded-full border border-cream-deep bg-card-bg px-4 py-2 text-ink hover:bg-hover">
                  ← {R.prev}
                </a>
              ) : null}
              <span className="text-ink-soft">{R.pageOf(paging.page, paging.pages)}</span>
              {paging.page < paging.pages ? (
                <a rel="next" href={hrefFor(paging.sort, paging.page + 1)} className="rounded-full border border-cream-deep bg-card-bg px-4 py-2 text-ink hover:bg-hover">
                  {R.next} →
                </a>
              ) : null}
            </nav>
          )}
        </>
      )}
    </Glass>
  );
}
