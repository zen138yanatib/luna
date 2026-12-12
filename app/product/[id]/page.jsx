/* =====================================================================
   /product/[id] — หน้าสินค้าสาธารณะ (เรนเดอร์ฝั่ง server แชร์ลิงก์ได้ ค้นเจอใน Google)
   ข้อมูลจาก /api/market/public/products/:id — เฉพาะสินค้า active ของร้านที่อนุมัติแล้ว
   ปุ่ม "เปิดใน Selene" → /?product=<id> → หน้าล็อกอิน → หน้าสินค้าในแอป (ซื้อด้วยโทเคน)
   ===================================================================== */

import { notFound } from "next/navigation";
import PublicShell, { Glass, OpenInApp, PublicMessage, Stars, Tokens } from "@/components/public/PublicShell";
import Reviews from "@/components/public/Reviews";
import { LANG_META, tr } from "@/lib/i18n";
import { PUBLIC_CATEGORY, PUBLIC_TEXT } from "@/lib/publicText";
import { alternatesFor, appLink, clip, decodeParam, fetchPublicProduct, pageLang, publicImage, siteUrl } from "@/lib/publicMarket";

const pathOf = (id) => `/product/${encodeURIComponent(id)}`;

export async function generateMetadata({ params }) {
  const id = decodeParam((await params).id);
  const lang = await pageLang();
  const T = PUBLIC_TEXT[lang];
  const r = await fetchPublicProduct(id);
  if (!r.ok) return { title: "Selene", robots: { index: false } };
  const { product, shop } = r.data;
  const title = `${T.productTitle(product.title, shop.name)} | Selene`;
  const description = clip(product.description) || T.shopDescription(shop.name, 1);
  const alternates = alternatesFor(pathOf(id), lang);
  return {
    title,
    description,
    alternates,
    openGraph: {
      type: "website",
      siteName: "Selene",
      title,
      description,
      url: alternates.canonical,
      locale: LANG_META[lang].locale.replace("-", "_"),
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

function Gallery({ images, title, category }) {
  const urls = images.map(publicImage).filter(Boolean);
  if (!urls.length) {
    return (
      <div aria-hidden="true" className="flex aspect-[4/3] w-full items-center justify-center rounded-[20px] bg-deck-back md:aspect-square text-[4rem] text-gold shadow-chip">
        ✦
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2.5">
      <img src={urls[0]} alt={title} className="aspect-[4/3] w-full rounded-[20px] object-cover shadow-chip md:aspect-square" />
      {urls.length > 1 && (
        <ul className="grid grid-cols-4 gap-2">
          {urls.slice(1, 5).map((u, i) => (
            <li key={u}>
              <img src={u} alt={`${title} (${i + 2})`} loading="lazy" className="aspect-square w-full rounded-[12px] object-cover shadow-chip" />
            </li>
          ))}
        </ul>
      )}
      <span className="sr-only">{category}</span>
    </div>
  );
}

export default async function ProductPage({ params, searchParams }) {
  const id = decodeParam((await params).id);
  const sp = (await searchParams) || {};
  const lang = await pageLang();
  const T = PUBLIC_TEXT[lang];
  const r = await fetchPublicProduct(id, { rsort: sp.rsort, rpage: sp.rpage });
  if (!r.ok && r.status === 404) notFound();
  if (!r.ok) {
    return (
      <PublicShell lang={lang} path={pathOf(id)}>
        <PublicMessage lang={lang} title="Selene" body={T.unavailable} />
      </PublicShell>
    );
  }

  const { product: p, shop, reviews, reviewSummary, reviewPaging } = r.data;
  const rating = reviewSummary || { average: p.ratingAvg, count: p.ratingCount };
  // ลิงก์เรียง/แบ่งหน้ารีวิว (คงภาษาไว้ · หน้าแรกแบบใหม่สุด = URL หลัก)
  const reviewHref = (sort, page) => {
    const q = new URLSearchParams({ lang });
    if (sort && sort !== "newest") q.set("rsort", sort);
    if (page > 1) q.set("rpage", String(page));
    return `${pathOf(p.id)}?${q}#reviews`;
  };
  const category = tr(PUBLIC_CATEGORY[p.category], lang) || p.category;
  const shopHref = `/shop/${encodeURIComponent(shop.slug)}?lang=${lang}`;

  // ข้อมูลโครงสร้างสำหรับเครื่องมือค้นหา (ราคาเป็นโทเคน ไม่ใช่สกุลเงิน จึงไม่ใส่ offers)
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.title,
    description: clip(p.description, 500),
    category,
    url: `${siteUrl()}${pathOf(p.id)}`,
    image: p.images.map(publicImage).filter(Boolean),
    brand: { "@type": "Brand", name: shop.name },
    // คะแนนรีวิว — ใส่เฉพาะเมื่อมีรีวิวจริง (Google ไม่รับ aggregateRating ที่นับได้ 0)
    ...(rating.count > 0 && {
      aggregateRating: { "@type": "AggregateRating", ratingValue: rating.average, reviewCount: rating.count, bestRating: 5, worstRating: 1 },
      review: reviews.slice(0, 5).map((rv) => ({
        "@type": "Review",
        reviewRating: { "@type": "Rating", ratingValue: rv.rating, bestRating: 5, worstRating: 1 },
        author: { "@type": "Person", name: rv.buyer },
        ...(rv.createdAt && { datePublished: rv.createdAt.slice(0, 10) }),
        ...(rv.comment && { reviewBody: clip(rv.comment, 500) }),
      })),
    }),
  };

  return (
    <PublicShell lang={lang} path={pathOf(p.id)}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <nav aria-label="Breadcrumb" className="text-[.86rem] text-ink-soft">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- โหลดเต็มหน้า: แอปต้องได้ <html lang> ของตัวเองใหม่ */}
            <a href="/" className="hover:text-accent-deep">
              {T.breadcrumbHome}
            </a>
          </li>
          <li aria-hidden="true">›</li>
          <li>
            <a href={shopHref} className="hover:text-accent-deep">
              {shop.name}
            </a>
          </li>
          <li aria-hidden="true">›</li>
          <li aria-current="page" className="max-w-[60vw] truncate text-ink">
            {p.title}
          </li>
        </ol>
      </nav>

      <Glass as="article" className="grid gap-6 p-4 sm:p-6 md:grid-cols-2">
        <Gallery images={p.images} title={p.title} category={category} />

        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap gap-1.5 text-[.8rem]">
            <span className="rounded-full bg-card-bg px-3 py-1 text-ink-soft shadow-chip">{category}</span>
            <span className="rounded-full bg-card-bg px-3 py-1 text-ink-soft shadow-chip">{T.type[p.type] || p.type}</span>
          </div>

          <h1 className="break-words font-display text-[1.7rem] font-semibold leading-tight text-ink sm:text-[2rem]">{p.title}</h1>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[.9rem] text-ink-soft">
            {p.ratingCount > 0 ? (
              <a href="#reviews" className="inline-flex items-center gap-2 hover:text-accent-deep">
                <Stars value={p.ratingAvg} label={T.ratingOf(p.ratingAvg, p.ratingCount)} />
                <span>{T.ratingOf(p.ratingAvg, p.ratingCount)}</span>
              </a>
            ) : (
              <span>{T.noRating}</span>
            )}
            {p.soldCount > 0 && <span>· {T.sold(p.soldCount)}</span>}
          </div>

          <div className="flex flex-wrap items-baseline gap-2">
            {p.hasVariants && <span className="text-[.9rem] text-ink-soft">{T.from}</span>}
            <Tokens n={p.price} className="font-display text-[2rem] font-semibold text-ink" />
            <span className="text-[.9rem] text-ink-soft">{T.tokens}</span>
            <span className={`ml-auto rounded-full px-3 py-1 text-[.82rem] ${p.inStock ? "bg-ok-bg text-ok" : "bg-rev-bg text-rev"}`}>
              {p.inStock ? T.inStock : T.outOfStock}
            </span>
          </div>

          {p.variants.length > 0 && (
            <div>
              <h2 className="mb-1.5 text-[.86rem] text-ink-soft">{T.options}</h2>
              <ul className="flex flex-wrap gap-1.5">
                {p.variants.map((v) => (
                  <li
                    key={v.id}
                    className={`rounded-full border border-cream-deep bg-card-bg px-3 py-1.5 text-[.88rem] ${v.inStock ? "text-ink" : "text-ink-soft line-through"}`}
                  >
                    {v.name} · <Tokens n={v.price} />
                  </li>
                ))}
              </ul>
            </div>
          )}

          <OpenInApp href={appLink("product", p.id, lang)} lang={lang} />

          {p.description && <p className="whitespace-pre-line break-words text-[1rem] leading-relaxed text-ink">{p.description}</p>}
        </div>
      </Glass>

      <ShopCard shop={shop} lang={lang} href={shopHref} />
      <Reviews reviews={reviews} lang={lang} summary={reviewSummary} paging={reviewPaging} hrefFor={reviewHref} />
    </PublicShell>
  );
}

function ShopCard({ shop, lang, href }) {
  const T = PUBLIC_TEXT[lang];
  return (
    <Glass className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:p-6">
      <div className="min-w-0 flex-1">
        <p className="text-[.82rem] text-ink-soft">{T.soldBy}</p>
        <h2 className="truncate font-display text-[1.25rem] font-semibold text-ink">{shop.name}</h2>
        <div className="mt-0.5 flex items-center gap-2 text-[.86rem] text-ink-soft">
          {shop.ratingCount > 0 ? (
            <>
              <Stars value={shop.ratingAvg} label={T.ratingOf(shop.ratingAvg, shop.ratingCount)} />
              <span>{T.ratingOf(shop.ratingAvg, shop.ratingCount)}</span>
            </>
          ) : (
            <span>{T.noRating}</span>
          )}
        </div>
        {shop.description && <p className="mt-1.5 line-clamp-2 text-[.92rem] text-ink-soft">{shop.description}</p>}
      </div>
      <a href={href} className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-cream-deep bg-card-bg px-5 text-[.95rem] text-ink hover:bg-hover">
        {T.visitShop} →
      </a>
    </Glass>
  );
}
