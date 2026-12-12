/* =====================================================================
   /shop/[slug] — หน้าร้านสาธารณะ (เรนเดอร์ฝั่ง server แชร์ลิงก์ได้ ค้นเจอใน Google)
   ข้อมูลจาก /api/market/public/shops/:slug — เฉพาะร้านที่อนุมัติแล้ว + สินค้า active
   ===================================================================== */

import { notFound } from "next/navigation";
import PublicShell, { Glass, MoonMark, OpenInApp, PublicMessage, Stars, Tokens } from "@/components/public/PublicShell";
import Reviews from "@/components/public/Reviews";
import { LANG_META, tr } from "@/lib/i18n";
import { PUBLIC_CATEGORY, PUBLIC_TEXT } from "@/lib/publicText";
import { alternatesFor, appLink, clip, decodeParam, fetchPublicShop, pageLang, publicImage, siteUrl } from "@/lib/publicMarket";

const pathOf = (slug) => `/shop/${encodeURIComponent(slug)}`;

export async function generateMetadata({ params }) {
  const slug = decodeParam((await params).slug);
  const lang = await pageLang();
  const T = PUBLIC_TEXT[lang];
  const r = await fetchPublicShop(slug);
  if (!r.ok) return { title: "Selene", robots: { index: false } };
  const { shop, products } = r.data;
  const title = `${T.shopTitle(shop.name)} | Selene`;
  const description = clip(shop.description) || T.shopDescription(shop.name, products.length);
  const alternates = alternatesFor(pathOf(shop.slug), lang);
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

function ProductCard({ p, lang }) {
  const T = PUBLIC_TEXT[lang];
  const img = publicImage(p.images[0]);
  return (
    <li>
      <a
        href={`/product/${encodeURIComponent(p.id)}?lang=${lang}`}
        className="group flex h-full flex-col overflow-hidden rounded-[18px] border border-cream-deep bg-card-bg shadow-chip transition-transform duration-150 hover:-translate-y-0.5"
      >
        {img ? (
          <img src={img} alt="" loading="lazy" className="aspect-square w-full object-cover" />
        ) : (
          <span aria-hidden="true" className="flex aspect-square w-full items-center justify-center bg-deck-back text-[2.4rem] text-gold">
            ✦
          </span>
        )}
        <span className="flex flex-1 flex-col gap-1 p-3">
          <span className="line-clamp-2 text-[.95rem] font-medium leading-snug text-ink group-hover:text-accent-deep">{p.title}</span>
          <span className="text-[.78rem] text-ink-soft">{tr(PUBLIC_CATEGORY[p.category], lang)}</span>
          <span className="mt-auto flex items-center justify-between gap-2 pt-1">
            <Tokens n={p.price} className="font-semibold text-ink" />
            {!p.inStock && <span className="text-[.76rem] text-rev">{T.outOfStock}</span>}
            {p.inStock && p.ratingCount > 0 && <Stars value={p.ratingAvg} label={T.ratingOf(p.ratingAvg, p.ratingCount)} />}
          </span>
        </span>
      </a>
    </li>
  );
}

export default async function ShopPage({ params }) {
  const slug = decodeParam((await params).slug);
  const lang = await pageLang();
  const T = PUBLIC_TEXT[lang];
  const r = await fetchPublicShop(slug);
  if (!r.ok && r.status === 404) notFound();
  if (!r.ok) {
    return (
      <PublicShell lang={lang} path={pathOf(slug)}>
        <PublicMessage lang={lang} title="Selene" body={T.unavailable} />
      </PublicShell>
    );
  }

  const { shop, products, reviews } = r.data;
  const since = shop.createdAt ? new Intl.DateTimeFormat(LANG_META[lang].locale, { year: "numeric", month: "long" }).format(new Date(shop.createdAt)) : "";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Store",
    name: shop.name,
    description: clip(shop.description, 500),
    url: `${siteUrl()}${pathOf(shop.slug)}`,
    // คะแนนรีวิว — ใส่เฉพาะเมื่อมีรีวิวจริง
    ...(shop.ratingCount > 0 && {
      aggregateRating: { "@type": "AggregateRating", ratingValue: shop.ratingAvg, reviewCount: shop.ratingCount, bestRating: 5, worstRating: 1 },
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
    <PublicShell lang={lang} path={pathOf(shop.slug)}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <Glass className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:p-7">
        <MoonMark size="h-16 w-16" glyph="text-[2rem]" />
        <div className="min-w-0 flex-1">
          <span className="rounded-full bg-card-bg px-3 py-1 text-[.8rem] text-ink-soft shadow-chip">{tr(PUBLIC_CATEGORY[shop.category], lang)}</span>
          <h1 className="mt-2.5 break-words font-display text-[1.8rem] font-semibold leading-tight text-ink sm:text-[2.1rem]">{shop.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[.9rem] text-ink-soft">
            {shop.ratingCount > 0 ? (
              <>
                <Stars value={shop.ratingAvg} label={T.ratingOf(shop.ratingAvg, shop.ratingCount)} />
                <span>{T.ratingOf(shop.ratingAvg, shop.ratingCount)}</span>
              </>
            ) : (
              <span>{T.noRating}</span>
            )}
            {since && <span>· {T.since(since)}</span>}
          </div>
          {shop.description && <p className="mt-3 whitespace-pre-line break-words leading-relaxed text-ink">{shop.description}</p>}
        </div>
        <div className="sm:w-[240px]">
          <OpenInApp href={appLink("shop", shop.slug, lang)} lang={lang} />
        </div>
      </Glass>

      <section aria-labelledby="products-h" className="flex flex-col gap-3">
        <h2 id="products-h" className="px-1 font-display text-[1.25rem] font-semibold text-ink">
          {T.products} <span className="text-[.95rem] font-normal text-ink-soft">({products.length})</span>
        </h2>
        {products.length === 0 ? (
          <Glass className="p-6 text-ink-soft">{T.noProducts}</Glass>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {products.map((p) => (
              <ProductCard key={p.id} p={p} lang={lang} />
            ))}
          </ul>
        )}
      </section>

      <Reviews reviews={reviews} lang={lang} />
    </PublicShell>
  );
}
