import Link from "next/link"
import { notFound } from "next/navigation"
import {
  getAllSpotSlugs,
  getSpotBySlug,
  getSpotImage,
  getSpotSeoKeywords,
  getSpotHeadline,
  getSpotAccess,
  getNearbySpots,
  getCuisineLabel,
  getPagedCuisines,
  distanceFromStation,
  spotAreas,
  type Spot,
} from "lib/spots"
import {
  getArticlesBySpotName,
  getAllTagsData,
  formatDate,
  getArticleImage,
} from "lib/articles"
import { absoluteUrl } from "lib/site"
import { jsonLdScript } from "lib/json-ld"
import { hasVenueLanding } from "lib/event-landings"
import {
  addressLocality,
  getScenesForSpot,
  parseHourRanges,
  schemaOpeningHours,
} from "lib/gourmet"
import { getGuidesForSpot } from "lib/spot-guides"
import AdsenseFluidAd from "components/adsense-fluid-ad"
import { ArticleVenueMap } from "components/article-venue-map"
import { EditorCommentBlock } from "components/editor-comment"
import { SpotFacilitiesBlock, SpotMenuBlock } from "components/spot-menu"

type Props = {
  params: Promise<{ slug: string }>
}

export const generateStaticParams = () =>
  getAllSpotSlugs().map((slug) => ({ slug }))

export const generateMetadata = async ({ params }: Props) => {
  const { slug } = await params
  const spot = getSpotBySlug(slug)
  if (!spot) return {}
  const image = getSpotImage(spot)
  const keywords = getSpotSeoKeywords(spot)
  const { title: seoTitle, description } = getSpotHeadline(spot)
  return {
    title: seoTitle,
    description,
    keywords,
    alternates: { canonical: `/spots/${slug}/` },
    openGraph: {
      title: seoTitle,
      description,
      url: `/spots/${slug}/`,
      images: [{ url: image.src, alt: image.alt }],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: seoTitle,
      description,
      images: [image.src],
    },
  }
}

const formatMinutes = (m: number) => {
  const h = Math.floor(m / 60)
  const min = String(m % 60).padStart(2, "0")
  return h >= 24 ? `翌${h - 24}:${min}` : `${h}:${min}`
}

/**
 * A factual summary built only from fields we hold (genre, area, distance,
 * hours). Gives thin bulk-imported pages a paragraph that answers the
 * questions people search with — "どこ", "何時まで", "ランチある？" — without
 * inventing anything about the food.
 */
const buildEateryOverview = (spot: Spot): string | undefined => {
  const genres = (spot.cuisine ?? []).map(getCuisineLabel)
  const area = spotAreas.find((a) => spot.tags?.includes(a))
  const distance = distanceFromStation(spot)
  const ranges = parseHourRanges(spot.hours)
  const sentences: string[] = []

  const where = [
    area && `${area}エリア`,
    distance != null && `秋葉原駅から直線約${distance}m`,
  ]
    .filter(Boolean)
    .join("、")
  if (where || genres.length) {
    sentences.push(
      `${spot.name}は${where ? `${where}にある` : "秋葉原の"}${
        genres.length ? genres.join("・") : "飲食店"
      }。`,
    )
  }
  if (ranges.length) {
    const open = Math.min(...ranges.map(([s]) => s))
    const close = Math.max(...ranges.map(([, e]) => e))
    const notes = [
      ranges.some(([s, e]) => s <= 12 * 60 && e >= 13 * 60 + 30) &&
        "昼の時間帯も営業",
      close >= 24 * 60 && "日付が変わるまで営業する日あり",
    ].filter(Boolean)
    const span = `${formatMinutes(open)}〜${formatMinutes(close)}`
    sentences.push(
      `${
        ranges.length === 1
          ? `営業時間は${span}`
          : `営業時間は曜日・時間帯により異なり、おおむね${span}の間`
      }${notes.length ? `（${notes.join("、")}）` : ""}。`,
    )
  }
  if (spot.closed) sentences.push(`定休日は${spot.closed}。`)
  if (spot.tags?.includes("個室")) sentences.push("個室あり。")
  if (spot.tags?.includes("飲み放題")) sentences.push("飲み放題プランあり。")
  if (sentences.length < 2) return undefined
  sentences.push("最新の営業時間・メニューは公式情報をご確認ください。")
  return sentences.join("")
}

/** "チェックイン 15:00／チェックアウト 11:00" → schema.org Hotel times. */
const hotelTimes = (hours?: string) => {
  const checkin = hours?.match(/チェックイン\s*(\d{1,2}:\d{2})/)?.[1]
  const checkout = hours?.match(/チェックアウト\s*(\d{1,2}:\d{2})/)?.[1]
  return {
    ...(checkin ? { checkinTime: checkin } : {}),
    ...(checkout ? { checkoutTime: checkout } : {}),
  }
}

const Page = async ({ params }: Props) => {
  const { slug } = await params
  const spot = getSpotBySlug(slug)
  if (!spot) notFound()

  const spotUrl = absoluteUrl(`/spots/${slug}/`)
  // Link shop pages up to their genre LP (e.g. /spots/gourmet/ramen/)
  const pagedCuisines = getPagedCuisines()
  const cuisine = spot.cuisine?.find((c) => pagedCuisines.includes(c))
  const crumbs = cuisine
    ? [
        { name: "グルメ", path: "/spots/gourmet/" },
        { name: getCuisineLabel(cuisine), path: `/spots/gourmet/${cuisine}/` },
      ]
    : []
  const spotImage = getSpotImage(spot)
  const spotNames = [spot.name, ...(spot.aliases ?? [])]
  const sameNameTag = getAllTagsData().find((t) => spotNames.includes(t.name))
  const relatedArticles = getArticlesBySpotName(
    spot.name,
    spot.aliases,
    sameNameTag?.id
  ).slice(0, 10)
  const spotKeywords = getSpotSeoKeywords(spot)
  const otherCategorySpots = getNearbySpots(spot)

  // Restaurant is a subtype of LocalBusiness, so eating places get the richer
  // type (servesCuisine / priceRange) without losing the generic properties.
  const isEatery = spot.category === "グルメ・カフェ"
  const isHotel = spot.category === "ホテル・宿泊"
  const scenes = isEatery ? getScenesForSpot(spot) : []
  const guides = getGuidesForSpot(spot)
  const overview = isEatery ? buildEateryOverview(spot) : undefined

  const priceRange =
    spot.priceRange ??
    spot.facilities?.budget?.dinner ??
    spot.facilities?.budget?.lunch

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": isEatery
      ? ["Restaurant", "Place", "LocalBusiness"]
      : isHotel
        ? ["Hotel", "Place", "LocalBusiness"]
        : ["TouristAttraction", "Place", "LocalBusiness"],
    "@id": `${spotUrl}#place`,
    name: spot.name,
    description: spot.description,
    url: spotUrl,
    keywords: spotKeywords.join(", "),
    category: spot.category,
    address: {
      "@type": "PostalAddress",
      ...(spot.address ? { streetAddress: spot.address } : {}),
      ...(addressLocality(spot.address)
        ? { addressLocality: addressLocality(spot.address) }
        : {}),
      addressRegion: "東京都",
      addressCountry: "JP",
    },
    areaServed: [
      { "@type": "Place", name: "秋葉原" },
      { "@type": "Place", name: "神田" },
      { "@type": "Place", name: "末広町" },
    ],
    ...(!isHotel && schemaOpeningHours(spot.hours)
      ? { openingHours: schemaOpeningHours(spot.hours) }
      : {}),
    ...(isHotel ? hotelTimes(spot.hours) : {}),
    ...(isEatery && spot.cuisine?.length
      ? { servesCuisine: spot.cuisine.map(getCuisineLabel) }
      : {}),
    ...(priceRange ? { priceRange } : {}),
    ...(spot.facilities?.payment
      ? { paymentAccepted: spot.facilities.payment.join(", ") }
      : {}),
    ...(spot.facilities?.smoking
      ? { smokingAllowed: spot.facilities.smoking !== "全席禁煙" }
      : {}),
    ...(spot.menu
      ? {
          hasMenu: {
            "@type": "Menu",
            name: `${spot.name}のおすすめメニュー`,
            url: spot.menu.sourceUrl,
            hasMenuItem: spot.menu.items.map((item) => ({
              "@type": "MenuItem",
              name: item.name,
              ...(item.note ? { description: item.note } : {}),
              // "◯◯円〜" is a floor, not an offer price, so leave it out.
              ...(item.price != null && !item.priceFrom
                ? {
                    offers: {
                      "@type": "Offer",
                      price: item.price,
                      priceCurrency: "JPY",
                    },
                  }
                : {}),
            })),
          },
        }
      : {}),
    publicAccess: true,
    isAccessibleForFree: spot.admission === "無料" || spot.admission == null,
    amenityFeature: [
      {
        "@type": "LocationFeatureSpecification",
        name: spot.category,
        value: true,
      },
      ...(spot.tags ?? []).map((tag) => ({
        "@type": "LocationFeatureSpecification",
        name: tag,
        value: true,
      })),
    ],
    ...(spot.lat && spot.lng
      ? {
          geo: {
            "@type": "GeoCoordinates",
            latitude: spot.lat,
            longitude: spot.lng,
          },
        }
      : {}),
    ...(spot.website ? { sameAs: spot.website } : {}),
    image: {
      "@type": "ImageObject",
      url: absoluteUrl(spotImage.src),
      ...(spotImage.width && { width: spotImage.width }),
      ...(spotImage.height && { height: spotImage.height }),
    },
    subjectOf: relatedArticles.map((article, i) => ({
      "@type": article.event ? "Event" : "NewsArticle",
      position: i + 1,
      name: article.title,
      url: absoluteUrl(`/articles/${article.slug}/`),
      ...(article.event
        ? {
            startDate: article.event.startDate,
            endDate: article.event.endDate,
          }
        : {}),
    })),
  }

  const relatedEventsLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${spot.name}の関連イベント・ニュース`,
    url: spotUrl,
    numberOfItems: relatedArticles.length,
    itemListElement: relatedArticles.map((article, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: article.title,
      url: absoluteUrl(`/articles/${article.slug}/`),
    })),
  }

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "ホーム",
        item: absoluteUrl("/"),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "観光スポット",
        item: absoluteUrl("/spots/"),
      },
      ...crumbs.map((c, i) => ({
        "@type": "ListItem",
        position: 3 + i,
        name: c.name,
        item: absoluteUrl(c.path),
      })),
      {
        "@type": "ListItem",
        position: 3 + crumbs.length,
        name: spot.name,
        item: spotUrl,
      },
    ],
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript([jsonLd, relatedEventsLd]),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbLd) }}
      />
      <article
        style={{ maxWidth: "800px", margin: "0 auto", padding: "1rem 0" }}
      >
        <nav aria-label="パンくずリスト" className="breadcrumb">
          <ol
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "0.25rem",
              listStyle: "none",
              padding: "0",
            }}
          >
            <li className="breadcrumb__item">
              <Link href="/">ホーム</Link>
            </li>
            <li className="breadcrumb__item">
              <Link href="/spots/">観光スポット</Link>
            </li>
            {crumbs.map((c) => (
              <li key={c.path} className="breadcrumb__item">
                <Link href={c.path}>{c.name}</Link>
              </li>
            ))}
            <li
              className="breadcrumb__item breadcrumb__item--current"
              aria-current="page"
            >
              {spot.name}
            </li>
          </ol>
        </nav>

        <div
          style={{
            display: "flex",
            gap: ".5rem",
            flexWrap: "wrap",
            marginBottom: ".75rem",
          }}
        >
          <span className="article-tag">{spot.category}</span>
          {spot.tags?.map((tag) => (
            <span key={tag} className="article-tag">
              {tag}
            </span>
          ))}
        </div>

        <h1
          style={{
            fontSize: "1.5rem",
            fontWeight: "bold",
            color: "#24312f",
            margin: "0 0 1.5rem",
            lineHeight: "1.4",
          }}
        >
          {getSpotHeadline(spot).heading}
        </h1>

        <figure className="article-hero-image">
          <img
            src={spotImage.src}
            alt={spotImage.alt}
            width={spotImage.width}
            height={spotImage.height}
            fetchPriority="high"
            decoding="async"
          />
          {spot.image?.sourceLabel && (
            <figcaption>
              画像:&nbsp;
              {spot.image.sourceUrl ? (
                <a
                  href={spot.image.sourceUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {spot.image.sourceLabel}
                </a>
              ) : (
                spot.image.sourceLabel
              )}
            </figcaption>
          )}
        </figure>

        <div
          style={{
            backgroundColor: "#fffdf8",
            border: "1px solid rgba(96, 120, 111, 0.14)",
            borderRadius: "8px",
            padding: "1rem",
            marginBottom: "1.5rem",
            fontSize: ".875rem",
          }}
        >
          <h2
            style={{
              fontSize: ".875rem",
              fontWeight: "bold",
              color: "#b94a3a",
              margin: "0 0 .75rem",
            }}
          >
            スポット情報
          </h2>
          <dl
            style={{
              margin: 0,
              display: "grid",
              gridTemplateColumns: "auto 1fr",
              gap: ".25rem .75rem",
            }}
          >
            {spot.address && (
              <>
                <dt style={{ color: "#8a6f63" }}>住所</dt>
                <dd style={{ color: "#24312f", margin: 0 }}>{spot.address}</dd>
              </>
            )}
            {getSpotAccess(spot) && (
              <>
                <dt style={{ color: "#8a6f63" }}>アクセス</dt>
                <dd style={{ color: "#24312f", margin: 0 }}>
                  {getSpotAccess(spot)}
                </dd>
              </>
            )}
            {spot.hours && (
              <>
                <dt style={{ color: "#8a6f63" }}>
                  {isHotel ? "チェックイン・アウト" : "営業時間"}
                </dt>
                <dd style={{ color: "#24312f", margin: 0 }}>{spot.hours}</dd>
              </>
            )}
            {spot.closed && (
              <>
                <dt style={{ color: "#8a6f63" }}>定休日</dt>
                <dd style={{ color: "#24312f", margin: 0 }}>{spot.closed}</dd>
              </>
            )}
            {spot.admission && (
              <>
                <dt style={{ color: "#8a6f63" }}>料金</dt>
                <dd style={{ color: "#24312f", margin: 0 }}>
                  {spot.admission}
                </dd>
              </>
            )}
            {spot.website && (
              <>
                <dt style={{ color: "#8a6f63" }}>公式サイト</dt>
                <dd style={{ color: "#24312f", margin: 0 }}>
                  <a
                    href={spot.website}
                    rel="noopener noreferrer"
                    target="_blank"
                    style={{ color: "#b94a3a" }}
                  >
                    {spot.website}
                  </a>
                </dd>
              </>
            )}
          </dl>
        </div>

        {spot.lat && spot.lng && (
          <div style={{ marginBottom: "1.5rem" }}>
            <ArticleVenueMap
              venue={spot.name}
              lat={spot.lat}
              lng={spot.lng}
              query={
                spot.address
                  ? `${spot.name} ${spot.address}`
                  : `${spot.name} 秋葉原`
              }
            />
          </div>
        )}

        <div className="article-content">
          <p>{spot.description}</p>
        </div>

        {spot.menu && <SpotMenuBlock spotName={spot.name} menu={spot.menu} />}
        {spot.facilities && <SpotFacilitiesBlock facilities={spot.facilities} />}

        {overview && (
          <section aria-labelledby="spot-overview-title">
            <h2
              id="spot-overview-title"
              style={{
                fontSize: "1rem",
                fontWeight: "bold",
                color: "#b94a3a",
                margin: "1.5rem 0 .75rem",
              }}
            >
              {spot.name}の特徴
            </h2>
            <div className="article-content">
              <p>{overview}</p>
            </div>
            {(cuisine || scenes.length > 0) && (
              <p style={{ fontSize: ".875rem", margin: ".5rem 0 0" }}>
                この店が載っている特集：
                {[
                  ...(cuisine
                    ? [
                        {
                          href: `/spots/gourmet/${cuisine}/`,
                          label: `秋葉原の${getCuisineLabel(cuisine)}`,
                        },
                      ]
                    : []),
                  ...scenes.map((s) => ({
                    href: `/spots/gourmet/scene/${s.slug}/`,
                    label: s.title,
                  })),
                ].map((link, i) => (
                  <span key={link.href}>
                    {i > 0 && "／"}
                    <Link href={link.href} style={{ color: "#b94a3a" }}>
                      {link.label}
                    </Link>
                  </span>
                ))}
              </p>
            )}
          </section>
        )}

        {guides.length > 0 && (
          <p style={{ fontSize: ".875rem", margin: "1rem 0 0" }}>
            このスポットが載っている特集：
            {guides.map((guide, i) => (
              <span key={guide.slug}>
                {i > 0 && "／"}
                <Link
                  href={`/spots/guide/${guide.slug}/`}
                  style={{ color: "#b94a3a" }}
                >
                  {guide.title}
                </Link>
              </span>
            ))}
          </p>
        )}

        {spot.editorComment && (
          <EditorCommentBlock comment={spot.editorComment} />
        )}

        <AdsenseFluidAd />

        {relatedArticles.length > 0 && (
          <section
            aria-labelledby="spot-events-title"
            style={{ marginTop: "2rem" }}
          >
            <h2
              id="spot-events-title"
              style={{
                fontSize: "1rem",
                fontWeight: "bold",
                color: "#b94a3a",
                marginBottom: ".75rem",
              }}
            >
              {spot.category === "グルメ・カフェ"
                ? "この店舗の関連ニュース"
                : "この会場のイベント"}
            </h2>
            {hasVenueLanding(spot.slug) && (
              <p style={{ margin: "0 0 .75rem" }}>
                <Link
                  href={`/events/venue/${spot.slug}/`}
                  className="today-related__link"
                >
                  {spot.name}のイベント情報（開催中・開催予定）→
                </Link>
              </p>
            )}
            <ul
              className="article-list"
              style={{ listStyle: "none", padding: 0, margin: 0 }}
            >
              {relatedArticles.map((article) => {
                const articleImage = getArticleImage(article)
                return (
                  <li key={article.id}>
                    <Link
                      href={`/articles/${article.slug}/`}
                      className="article-card-link"
                    >
                      <article className="article-card">
                        <img
                          src={articleImage.src}
                          alt={articleImage.alt}
                          width={articleImage.width}
                          height={articleImage.height}
                          className="article-card__image"
                          loading="lazy"
                          decoding="async"
                        />
                        <h3 className="article-card__title">{article.title}</h3>
                        <time
                          className="article-card__date"
                          dateTime={
                            article.event?.startDate ?? article.publishedAt
                          }
                        >
                          {article.event
                            ? `${formatDate(article.event.startDate)}〜${formatDate(article.event.endDate)}`
                            : formatDate(article.publishedAt)}
                        </time>
                      </article>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {otherCategorySpots.length > 0 && (
          <section
            aria-labelledby="spot-nearby-title"
            style={{ marginTop: "2rem" }}
          >
            <h2
              id="spot-nearby-title"
              style={{
                fontSize: "1rem",
                fontWeight: "bold",
                color: "#b94a3a",
                marginBottom: ".75rem",
              }}
            >
              近くの{spot.category}スポット
            </h2>
            <ul
              style={{
                listStyle: "none",
                margin: 0,
                padding: 0,
                display: "flex",
                flexWrap: "wrap",
                gap: ".5rem",
              }}
            >
              {otherCategorySpots.map((nearby) => (
                <li key={nearby.id}>
                  <Link
                    href={`/spots/${nearby.slug}/`}
                    style={{
                      display: "inline-block",
                      fontSize: ".8125rem",
                      color: "#24312f",
                      textDecoration: "none",
                      padding: ".4rem .75rem",
                      borderRadius: "999px",
                      border: "1px solid rgba(96, 120, 111, 0.14)",
                    }}
                  >
                    {nearby.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div style={{ marginTop: "2rem", textAlign: "center" }}>
          <Link
            href="/spots/"
            style={{
              fontSize: ".875rem",
              color: "#b94a3a",
              textDecoration: "underline",
            }}
          >
            ← 観光スポット一覧に戻る
          </Link>
        </div>
      </article>
    </>
  )
}

export default Page
