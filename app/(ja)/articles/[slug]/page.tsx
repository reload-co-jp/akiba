import SensitiveImg from "components/sensitive-img"
import { jsonLdScript } from "lib/json-ld"
import Link from "next/link"
import { Fragment } from "react"
import { notFound } from "next/navigation"
import AdsenseFluidAd from "components/adsense-fluid-ad"
import AdsenseInArticleAd from "components/adsense-in-article-ad"
import RakutenWidget from "components/rakuten-widget"
import { AmazonWorkLinks } from "components/amazon-work-links"
import { marked } from "marked"
import { ArticleImagePreview } from "components/article-image-preview"
import { ArticleVenueMap } from "components/article-venue-map"
import { EditorCommentBlock } from "components/editor-comment"
import { ShareButtons } from "components/share-buttons"
import { WantToGoButton } from "components/want-to-go-button"
import {
  formatDate,
  formatDateTime,
  getArticleLinkSources,
  getRelatedArticles,
  getAllSlugs,
  getArticleBySlug,
  getArticleImage,
  getArticlePublishedIso,
  getArticleTagNames,
  getAuthorById,
  getTagById,
  getTagColorClass,
  placeholderImage,
  addAkihabaraSeoTitle,
  getSeoTitle,
  getJapaneseSeoKeywords,
} from "lib/articles"
import { getSpotForArticle } from "lib/spots"
import { hasVenueLanding, hasWorkLanding } from "lib/event-landings"
import { absoluteUrl } from "lib/site"
import { getVenuePoint } from "lib/venue-points"
import { isCollab } from "lib/collab"

type Props = {
  params: Promise<{ slug: string }>
}

export const generateStaticParams = () => {
  return getAllSlugs().map((slug) => ({ slug }))
}

export const generateMetadata = async ({ params }: Props) => {
  const { slug } = await params
  const article = getArticleBySlug(slug)
  if (!article) return {}
  const image = getArticleImage(article)
  const publishedAt = getArticlePublishedIso(article)
  const seoTitle = getSeoTitle(article)
  const keywords = getJapaneseSeoKeywords(article)
  return {
    title: seoTitle,
    description: article.summary,
    keywords,
    alternates: {
      canonical: `/articles/${slug}/`,
      ...((article.en || article.zh) && {
        languages: {
          "x-default": `/articles/${slug}/`,
          ja: `/articles/${slug}/`,
          ...(article.en && { en: `/en/articles/${slug}/` }),
          ...(article.zh && { "zh-Hans": `/zh/articles/${slug}/` }),
        },
      }),
    },
    openGraph: {
      title: seoTitle,
      description: article.summary,
      url: `/articles/${slug}/`,
      images: [
        {
          url: image.src,
          alt: image.alt,
          ...(image.width && { width: image.width }),
          ...(image.height && { height: image.height }),
        },
      ],
      type: "article",
      publishedTime: publishedAt,
      modifiedTime: publishedAt,
      tags: getArticleTagNames(article),
    },
    twitter: {
      card: "summary_large_image",
      title: seoTitle,
      description: article.summary,
      images: [image.src],
    },
    other: {
      news_keywords: keywords.slice(0, 10).join(", "),
    },
  }
}

const Page = async ({ params }: Props) => {
  const { slug } = await params
  const article = getArticleBySlug(slug)
  if (!article) notFound()

  const contentHtml = await marked(article.content)
  // 本文は必ず ## 始まり。2・4・6つ目の見出し直前に記事内広告を挟む
  const sections = contentHtml.split(/(?=<h2)/)
  const contentChunks: string[] = []
  sections.forEach((section, i) => {
    if (i === 0 || (i % 2 === 1 && contentChunks.length < 4))
      contentChunks.push(section)
    else contentChunks[contentChunks.length - 1] += section
  })
  const relatedArticles = getRelatedArticles(article, "ja")

  const author = article.authorId ? getAuthorById(article.authorId) : undefined
  const relatedSpot = getSpotForArticle(article)
  // 会場別・作品別イベントページへの内部リンク
  const eventLandingLinks = [
    ...(relatedSpot && hasVenueLanding(relatedSpot.slug)
      ? [
          {
            href: `/events/venue/${relatedSpot.slug}/`,
            label: `${relatedSpot.name}のイベント`,
          },
        ]
      : []),
    ...article.tagIds.filter(hasWorkLanding).map((tid) => ({
      href: `/events/work/${tid}/`,
      label: `${getTagById(tid)!.name}のイベント`,
    })),
  ]
  const spotPoint =
    relatedSpot?.lat && relatedSpot.lng
      ? { lat: relatedSpot.lat, lng: relatedSpot.lng }
      : undefined
  const venuePoint = article.event
    ? (spotPoint ?? getVenuePoint(article.event.venue))
    : undefined
  const primaryTag = article.tagIds.map((tid) => getTagById(tid)).find(Boolean)
  const nextLinks = [
    article.event
      ? {
          href: "/events/today/",
          label: "今日行ける秋葉原イベント",
          description: "開催中のイベントを日付で探す",
        }
      : primaryTag
        ? {
            href: `/tags/${primaryTag.id}/`,
            label: `「${primaryTag.name}」の関連記事`,
            description: "同じテーマの記事をまとめて読む",
          }
        : null,
    article.event
      ? {
          href: "/events/this-week/",
          label: "今週の秋葉原イベント",
          description: "週末までの予定をまとめて確認",
        }
      : {
          href: "/articles/",
          label: "秋葉原の新着記事",
          description: "最新ニュースから次に見る記事を探す",
        },
    relatedSpot
      ? {
          href: `/spots/${relatedSpot.slug}/`,
          label: `${relatedSpot.name}のスポット情報`,
          description: "会場の場所や周辺情報を見る",
        }
      : {
          href: "/articles/month/",
          label: "月別アーカイブ",
          description: "過去の秋葉原ニュースを月ごとに探す",
        },
  ].filter(
    (link): link is { href: string; label: string; description: string } =>
      link != null
  )
  // Inline CTA (right after the body) reuses the same link set as the
  // end-of-article "next steps" section, just trimmed and without the
  // description — avoids showing two different-looking link lists for the
  // same choices.
  const articleCtaLinks = nextLinks.slice(0, 2)
  const articleUrl = absoluteUrl(`/articles/${slug}/`)
  const articleImage = getArticleImage(article)
  const publishedAt = getArticlePublishedIso(article)
  const isPlaceholderImage = articleImage.src === placeholderImage.src
  const tagNames = getArticleTagNames(article)
  const seoKeywords = getJapaneseSeoKeywords(article)
  const articleLinkSources = getArticleLinkSources(article, "画像出典")
  const sourceUrls = articleLinkSources
    .map((source) => source.url)
    .filter((url): url is string => Boolean(url))
  const mentions = [
    ...tagNames.map((name) => ({ "@type": "Thing", name })),
    ...(article.event ? [{ "@type": "Place", name: article.event.venue }] : []),
    ...(relatedSpot
      ? [
          {
            "@type": "Place",
            name: relatedSpot.name,
            url: absoluteUrl(`/spots/${relatedSpot.slug}/`),
          },
        ]
      : []),
  ]

  const eventLocation = article.event
    ? {
        "@type": "Place",
        name: article.event.venue,
        ...(relatedSpot
          ? { url: absoluteUrl(`/spots/${relatedSpot.slug}/`) }
          : {}),
        ...(relatedSpot?.website ? { sameAs: relatedSpot.website } : {}),
        address: {
          "@type": "PostalAddress",
          streetAddress: relatedSpot?.address ?? article.event.venue,
          addressLocality: relatedSpot ? "千代田区" : "秋葉原",
          addressRegion: "東京都",
          addressCountry: "JP",
        },
        ...(relatedSpot?.lat && relatedSpot.lng
          ? {
              geo: {
                "@type": "GeoCoordinates",
                latitude: relatedSpot.lat,
                longitude: relatedSpot.lng,
              },
              hasMap: `https://www.google.com/maps/search/?api=1&query=${relatedSpot.lat},${relatedSpot.lng}`,
            }
          : {}),
      }
    : null

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    mainEntityOfPage: { "@type": "WebPage", "@id": articleUrl },
    headline: addAkihabaraSeoTitle(article.title),
    description: article.summary,
    keywords: seoKeywords.join(", "),
    inLanguage: "ja",
    datePublished: publishedAt,
    dateModified: publishedAt,
    isAccessibleForFree: true,
    url: articleUrl,
    author: author
      ? { "@type": author.schemaType ?? "Person", name: author.name }
      : { "@type": "Organization", name: "アキバLive", url: absoluteUrl("/") },
    publisher: {
      "@type": "Organization",
      name: "アキバLive",
      url: absoluteUrl("/"),
      logo: {
        "@type": "ImageObject",
        url: absoluteUrl("/apple-icon.png"),
        width: 180,
        height: 180,
      },
    },
    image: {
      "@type": "ImageObject",
      url: absoluteUrl(articleImage.src),
      ...(articleImage.width && { width: articleImage.width }),
      ...(articleImage.height && { height: articleImage.height }),
    },
    about: [
      { "@type": "Place", name: "秋葉原" },
      { "@type": "Place", name: "神田" },
      { "@type": "Thing", name: "秋葉原イベント" },
      { "@type": "Thing", name: "秋葉原エンタメ" },
      ...tagNames.map((name) => ({ "@type": "Thing", name })),
    ],
    mentions,
    contentLocation: {
      "@type": "Place",
      name: "秋葉原",
      address: {
        "@type": "PostalAddress",
        addressLocality: "千代田区",
        addressRegion: "東京都",
        addressCountry: "JP",
      },
    },
    ...(sourceUrls.length > 0 ? { citation: sourceUrls } : {}),
  }

  const eventJsonLd = article.event
    ? {
        "@context": "https://schema.org",
        "@type": "Event",
        name: addAkihabaraSeoTitle(article.title),
        description: article.summary,
        startDate: article.event.startDate,
        endDate: article.event.endDate,
        eventStatus: "https://schema.org/EventScheduled",
        eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
        isAccessibleForFree: article.event.price === "無料",
        url: articleUrl,
        image: absoluteUrl(articleImage.src),
        keywords: seoKeywords.join(", "),
        location: eventLocation,
        offers: {
          "@type": "Offer",
          url: articleUrl,
          availability: "https://schema.org/InStock",
          ...(article.event.price === "無料"
            ? { price: "0", priceCurrency: "JPY" }
            : {
                priceSpecification: {
                  "@type": "PriceSpecification",
                  priceCurrency: "JPY",
                  description: article.event.price,
                },
              }),
        },
        organizer: {
          "@type": "Organization",
          name: "アキバLive",
          url: absoluteUrl("/"),
        },
        performer: article.event.performer
          ? { "@type": "PerformingGroup", name: article.event.performer }
          : {
              "@type": "Organization",
              name: "アキバLive",
              url: absoluteUrl("/"),
            },
      }
    : null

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
      ...(article.event
        ? [
            {
              "@type": "ListItem",
              position: 2,
              name: "秋葉原イベント",
              item: absoluteUrl("/events/"),
            },
          ]
        : []),
      {
        "@type": "ListItem",
        position: article.event ? 3 : 2,
        name: addAkihabaraSeoTitle(article.title),
        item: articleUrl,
      },
    ],
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbLd) }}
      />
      {eventJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdScript(eventJsonLd) }}
        />
      )}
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
            <li
              className="breadcrumb__item breadcrumb__item--current"
              aria-current="page"
            >
              {article.title}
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
          {article.tagIds.map((tid) => {
            const t = getTagById(tid)
            return t ? (
              <Link
                key={tid}
                href={`/tags/${tid}/`}
                className={`article-tag ${getTagColorClass(t.name)}`}
              >
                {t.name}
              </Link>
            ) : null
          })}
        </div>

        {(article.en || article.zh) && (
          <div
            style={{
              display: "flex",
              gap: ".5rem",
              justifyContent: "flex-end",
              marginBottom: ".75rem",
            }}
          >
            {article.en && (
              <Link href={`/en/articles/${slug}/`} className="language-toggle">
                Read in English
              </Link>
            )}
            {article.zh && (
              <Link href={`/zh/articles/${slug}/`} className="language-toggle">
                阅读简体中文版
              </Link>
            )}
          </div>
        )}

        <h1
          style={{
            fontSize: "1.5rem",
            fontWeight: "bold",
            color: "#24312f",
            margin: "0 0 .5rem",
            lineHeight: "1.4",
          }}
        >
          {article.title}
        </h1>

        <time
          dateTime={publishedAt}
          style={{
            fontSize: ".75rem",
            color: "#8a6f63",
            display: "block",
            marginBottom: ".75rem",
          }}
        >
          {formatDateTime(article)}
        </time>

        <div
          style={{
            alignItems: "center",
            display: "flex",
            flexWrap: "wrap",
            gap: ".75rem",
            margin: "0 0 1.25rem",
          }}
        >
          <WantToGoButton
            article={{
              id: article.id,
              slug: article.slug,
              title: article.title,
              image: { src: articleImage.src, alt: articleImage.alt },
              ...(article.event
                ? {
                    event: {
                      venue: article.event.venue,
                      startDate: article.event.startDate,
                      endDate: article.event.endDate,
                    },
                  }
                : {}),
            }}
          />
          <ShareButtons slug={slug} url={articleUrl} title={article.title} />
        </div>

        <figure className="article-hero-image">
          {isPlaceholderImage ? (
            <SensitiveImg
              sensitive={articleImage.sensitive}
              src={articleImage.src}
              alt={articleImage.alt}
              width={articleImage.width}
              height={articleImage.height}
              fetchPriority="high"
              decoding="async"
            />
          ) : (
            <ArticleImagePreview
              src={articleImage.src}
              alt={articleImage.alt}
              width={articleImage.width}
              height={articleImage.height}
            />
          )}
          {article.image?.sourceLabel && (
            <figcaption>
              画像:{" "}
              {article.image.sourceUrl ? (
                <a
                  href={article.image.sourceUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {article.image.sourceLabel}
                </a>
              ) : (
                article.image.sourceLabel
              )}
            </figcaption>
          )}
        </figure>

        {article.event && (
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
              イベント情報
            </h2>
            <dl
              style={{
                margin: 0,
                display: "grid",
                gridTemplateColumns: "auto 1fr",
                gap: ".25rem .75rem",
              }}
            >
              <dt style={{ color: "#8a6f63" }}>会場</dt>
              <dd style={{ color: "#24312f", margin: 0 }}>
                {relatedSpot ? (
                  <Link
                    href={`/spots/${relatedSpot.slug}/`}
                    style={{ color: "#b94a3a" }}
                  >
                    {article.event.venue}
                  </Link>
                ) : (
                  article.event.venue
                )}
              </dd>
              <dt style={{ color: "#8a6f63" }}>期間</dt>
              <dd style={{ color: "#24312f", margin: 0 }}>
                {article.event.startDate} 〜 {article.event.endDate}
              </dd>
              {eventLandingLinks.length > 0 && (
                <>
                  <dt style={{ color: "#8a6f63" }}>関連</dt>
                  <dd
                    style={{
                      margin: 0,
                      display: "flex",
                      flexWrap: "wrap",
                      gap: ".25rem .75rem",
                    }}
                  >
                    {eventLandingLinks.map((l) => (
                      <Link
                        key={l.href}
                        href={l.href}
                        style={{ color: "#b94a3a" }}
                      >
                        {l.label}一覧
                      </Link>
                    ))}
                  </dd>
                </>
              )}
              <dt style={{ color: "#8a6f63" }}>料金</dt>
              <dd style={{ color: "#24312f", margin: 0 }}>
                {article.event.price}
              </dd>
              <dt style={{ color: "#8a6f63" }}>予約</dt>
              <dd style={{ color: "#24312f", margin: 0 }}>
                {article.event.reservation ? "要予約" : "不要"}
              </dd>
            </dl>
            <p style={{ margin: ".75rem 0 0", fontSize: ".8125rem" }}>
              <Link href="/events/today/" style={{ color: "#3f5851" }}>
                → 今日開催の秋葉原イベント一覧を見る
              </Link>
              {" ／ "}
              <Link href="/events/popup/" style={{ color: "#3f5851" }}>
                → POPUPストア特集を見る
              </Link>
              {isCollab(article) && (
                <>
                  {" ／ "}
                  <Link
                    href="/events/collab-cafe/"
                    style={{ color: "#3f5851" }}
                  >
                    → 秋葉原で開催中のコラボ一覧を見る
                  </Link>
                </>
              )}
            </p>
          </div>
        )}

        {contentChunks.map((chunk, i) => (
          <Fragment key={i}>
            {i > 0 && (
              <aside
                aria-label="広告"
                style={{ maxWidth: "480px", margin: "1.5rem auto" }}
              >
                <AdsenseInArticleAd />
              </aside>
            )}
            <div
              className="article-content"
              dangerouslySetInnerHTML={{ __html: chunk }}
            />
          </Fragment>
        ))}

        {article.editorComment && (
          <EditorCommentBlock comment={article.editorComment} />
        )}

        <div style={{ margin: "1.5rem 0" }}>
          <ShareButtons
            slug={slug}
            url={articleUrl}
            title={article.title}
            showLabel
          />
        </div>

        {venuePoint && article.event && (
          <div style={{ marginBottom: "1.5rem" }}>
            <ArticleVenueMap
              venue={article.event.venue}
              lat={venuePoint.lat}
              lng={venuePoint.lng}
              query={
                relatedSpot?.address
                  ? `${article.event.venue} ${relatedSpot.address}`
                  : `${article.event.venue} 秋葉原`
              }
            />
          </div>
        )}

        <aside
          className="article-inline-cta"
          aria-labelledby="article-inline-cta-title"
        >
          <div>
            <p className="home-articles__kicker">Next Action</p>
            <h2 id="article-inline-cta-title">次に行く場所を探す</h2>
          </div>
          <div className="article-inline-cta__links">
            {articleCtaLinks.map((link) => (
              <Link key={link.href} href={link.href}>
                {link.label}
              </Link>
            ))}
          </div>
        </aside>

        {articleLinkSources.length > 0 && (
          <section
            aria-labelledby="article-sources-title"
            style={{
              backgroundColor: "#fffdf8",
              border: "1px solid rgba(96, 120, 111, 0.14)",
              borderRadius: "8px",
              marginTop: "2rem",
              padding: "1rem",
            }}
          >
            <h2
              id="article-sources-title"
              style={{
                fontSize: ".875rem",
                fontWeight: "bold",
                color: "#b94a3a",
                margin: "0 0 .75rem",
              }}
            >
              公式URL・参考URL
            </h2>
            <ul
              style={{
                color: "#3f5851",
                fontSize: ".875rem",
                lineHeight: "1.7",
                margin: 0,
                paddingLeft: "1.25rem",
              }}
            >
              {articleLinkSources.map((source) => (
                <li key={`${source.label}-${source.url ?? "text"}`}>
                  {source.url ? (
                    <a
                      href={source.url}
                      rel="noopener noreferrer"
                      target="_blank"
                      style={{ color: "#b94a3a" }}
                    >
                      {source.label}
                    </a>
                  ) : (
                    source.label
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {author && (
          <div
            style={{
              borderTop: "1px solid rgba(96, 120, 111, 0.14)",
              marginTop: "2rem",
              paddingTop: "1rem",
              fontSize: ".875rem",
              color: "#8a6f63",
            }}
          >
            <span>執筆: </span>
            <Link
              href={`/authors/${article.authorId}/`}
              style={{ color: "#24312f", fontWeight: "500" }}
            >
              {author.name}
            </Link>
          </div>
        )}
        <AdsenseFluidAd />

        <section
          className="article-next-steps"
          aria-labelledby="article-next-steps-title"
        >
          <div>
            <p className="home-articles__kicker">Next</p>
            <h2 id="article-next-steps-title">次に見る</h2>
          </div>
          <div
            style={{
              display: "grid",
              gap: "0.75rem",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            }}
          >
            {nextLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="article-next-steps__item"
              >
                <span>{link.label}</span>
                <small>{link.description}</small>
              </Link>
            ))}
          </div>
        </section>

        <section
          className="article-tags-nav"
          aria-labelledby="article-tags-title"
        >
          <h2 id="article-tags-title">タグ</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            {article.tagIds.map((tid) => {
              const t = getTagById(tid)
              return t ? (
                <Link
                  key={tid}
                  href={`/tags/${tid}/`}
                  className={`article-tags-nav__item ${getTagColorClass(t.name)}`}
                >
                  {t.name}
                </Link>
              ) : null
            })}
          </div>
        </section>

        <AmazonWorkLinks article={article} />
        <RakutenWidget />
        {relatedArticles.length > 0 && (
          <section
            className="related-articles"
            aria-labelledby="related-articles-title"
          >
            <div className="home-articles__header">
              <p className="home-articles__kicker">Related</p>
              <h2 id="related-articles-title" className="home-articles__title">
                類似記事
              </h2>
            </div>
            <ul className="article-list related-articles__list">
              {relatedArticles.map((relatedArticle, i) => {
                const image = getArticleImage(relatedArticle)
                return (
                  <Fragment key={relatedArticle.id}>
                    {/* インフィード広告はカード列に混ぜた方が単独配置よりクリックされやすい */}
                    {i === Math.min(2, relatedArticles.length - 1) && (
                      <li>
                        <AdsenseFluidAd />
                      </li>
                    )}
                    <li>
                      <Link
                        href={`/articles/${relatedArticle.slug}/`}
                        className="article-card-link"
                      >
                        <article className="article-card">
                          <SensitiveImg
                            sensitive={image.sensitive}
                            src={image.src}
                            alt={image.alt}
                            width={image.width}
                            height={image.height}
                            className="article-card__image"
                            loading="lazy"
                            decoding="async"
                          />
                          <div className="article-card__tags">
                            {relatedArticle.tagIds.map((tid) => {
                              const t = getTagById(tid)
                              return t ? (
                                <span
                                  key={tid}
                                  className={`article-card__tag ${getTagColorClass(t.name)}`}
                                >
                                  {t.name}
                                </span>
                              ) : null
                            })}
                          </div>
                          <h3 className="article-card__title">
                            {relatedArticle.title}
                          </h3>
                          <time
                            className="article-card__date"
                            dateTime={relatedArticle.publishedAt}
                          >
                            {formatDate(relatedArticle.publishedAt)}
                          </time>
                        </article>
                      </Link>
                    </li>
                  </Fragment>
                )
              })}
            </ul>
          </section>
        )}
      </article>
    </>
  )
}

export default Page
