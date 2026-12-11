/* รายการรีวิวบนหน้าสาธารณะ (ชื่อผู้รีวิวถูกปิดบังมาจาก backend แล้ว เช่น "ส***") */

import { LANG_META } from "@/lib/i18n";
import { PUBLIC_TEXT } from "@/lib/publicText";
import { Glass, Stars } from "./PublicShell";

export default function Reviews({ reviews, lang }) {
  const T = PUBLIC_TEXT[lang];
  const fmt = new Intl.DateTimeFormat(LANG_META[lang].locale, { dateStyle: "medium" });
  return (
    <Glass className="p-5 sm:p-6" aria-labelledby="reviews-h">
      <h2 id="reviews-h" className="font-display text-[1.2rem] font-semibold text-ink">
        {T.reviews}
      </h2>
      {reviews.length === 0 ? (
        <p className="mt-2 text-ink-soft">{T.noReviews}</p>
      ) : (
        <ul className="mt-3 flex flex-col divide-y divide-cream-deep">
          {reviews.map((r, i) => (
            <li key={i} className="flex flex-col gap-1 py-3">
              <div className="flex flex-wrap items-center gap-2 text-[.88rem]">
                <Stars value={r.rating} label={`${r.rating} / 5`} />
                <span className="text-ink-soft">{r.buyer}</span>
                {r.createdAt && <time dateTime={r.createdAt} className="text-ink-soft">· {fmt.format(new Date(r.createdAt))}</time>}
              </div>
              {r.comment && <p className="whitespace-pre-line text-[.96rem] leading-relaxed text-ink">{r.comment}</p>}
            </li>
          ))}
        </ul>
      )}
    </Glass>
  );
}
