import { jsonLdScript } from "lib/json-ld"
import Link from "next/link"
import AdsenseDisplayAd from "components/adsense-display-ad"
import { EventsMap } from "components/events-map"
import { getArticleImage, getOngoingEvents, getTagById } from "lib/articles"
import { fmtRange } from "lib/format"
import { EventCard } from "components/event-card"
import { EventSection } from "components/event-section"
import { absoluteUrl, siteName } from "lib/site"
import { toArticleSummary } from "lib/article-utils"

export const metadata = {
  title: "秋葉原イベント情報【開催中一覧】アニメ・ゲーム・コラボカフェ・POPUP",
  description:
    "秋葉原のイベント情報を毎日更新。今開催中のアニメ・ゲーム・コラボカフェ・POPUPストアを会場・期間・料金付きで一覧掲載。今日・今週末のイベントも探せます。",
  alternates: { canonical: "/events/" },
  openGraph: {
    title:
      "秋葉原イベント情報【開催中一覧】アニメ・ゲーム・コラボカフェ・POPUP",
    description:
      "秋葉原のイベント情報を毎日更新。今開催中のアニメ・ゲーム・コラボカフェ・POPUPストアを会場・期間・料金付きで一覧掲載。今日・今週末のイベントも探せます。",
    url: "/events/",
    type: "website",
  },
}

const Page = () => {
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Tokyo",
  })
  const events = getOngoingEvents(today)
  const pageUrl = absoluteUrl("/events/")
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      "@id": pageUrl,
      url: pageUrl,
      name: "秋葉原の開催中イベント一覧",
      description:
        "秋葉原で現在開催中のイベントを一覧で紹介。アニメ・ゲーム・コラボカフェ・POPUPストアなどを会場・期間付きで確認できます。",
      inLanguage: "ja",
      dateModified: today,
      publisher: {
        "@type": "Organization",
        name: siteName,
        url: absoluteUrl("/"),
      },
      about: [
        { "@type": "Place", name: "秋葉原" },
        { "@type": "Place", name: "神田" },
        { "@type": "Thing", name: "秋葉原イベント" },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "秋葉原 開催中イベント",
      url: pageUrl,
      numberOfItems: events.length,
      itemListElement: events.slice(0, 30).map((article, i) => ({
        "@type": "ListItem",
        position: i + 1,
        item: {
          "@type": "Event",
          name: article.title,
          description: article.summary,
          startDate: article.event!.startDate,
          endDate: article.event!.endDate,
          eventStatus: "https://schema.org/EventScheduled",
          eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
          url: absoluteUrl(`/articles/${article.slug}/`),
          image: absoluteUrl(getArticleImage(article).src),
          location: {
            "@type": "Place",
            name: article.event!.venue,
            address: {
              "@type": "PostalAddress",
              addressLocality: "千代田区",
              addressRegion: "東京都",
              addressCountry: "JP",
            },
          },
          organizer: {
            "@type": "Organization",
            name: siteName,
            url: absoluteUrl("/"),
          },
        },
      })),
    },
  ]

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />
      <section style={{ margin: "0 auto", maxWidth: "1080px" }}>
        <div
          style={{
            borderBottom: "1px solid rgba(96, 120, 111, 0.16)",
            margin: "0 0 1.5rem",
            padding: "2.5rem 0 0.875rem",
          }}
        >
          <p className="events-page__kicker">Ongoing events</p>
          <h1
            style={{
              color: "#24312f",
              fontSize: "1.5rem",
              fontWeight: "700",
              lineHeight: "1.4",
              margin: "0",
            }}
          >
            秋葉原のイベント（開催中）
          </h1>
          <p className="events-page__lead">
            秋葉原・神田エリアで{today.replace(/-/g, "/")}時点で開催中のイベント
            {events.length}
            件を掲載。アニメ・ゲームのコラボカフェ、POPUPストア、展示会などを会場・期間付きで毎日更新しています。
          </p>
          <div
            style={{
              alignItems: "center",
              display: "flex",
              flexWrap: "wrap",
              gap: "0.75rem",
              marginTop: "0.75rem",
            }}
          >
            <Link href="/events/today/" className="cal__today-btn">
              今日のイベントを見る →
            </Link>
            <Link
              href="/events/this-weekend/"
              style={{
                color: "#3f5851",
                fontSize: "0.8125rem",
                textDecoration: "underline",
              }}
            >
              今週末のイベントを見る
            </Link>
            <Link
              href="/events/calendar/"
              style={{
                color: "#3f5851",
                fontSize: "0.8125rem",
                textDecoration: "underline",
              }}
            >
              イベントカレンダーで見る
            </Link>
          </div>
        </div>

        {events.length === 0 ? (
          <p className="events-page__empty">
            現在開催中のイベントはありません。
          </p>
        ) : (
          <div className="events-page__grid">
            <EventsMap events={events.map(toArticleSummary)} />
            <ul className="events-list events-list--grid">
              {events.map((article) => (
                <EventCard
                  key={article.id}
                  href={`/articles/${article.slug}/`}
                  image={getArticleImage(article)}
                  title={article.title}
                  venue={article.event!.venue}
                  dateRange={fmtRange(
                    article.event!.startDate,
                    article.event!.endDate
                  )}
                  price={article.event!.price}
                  tags={article.tagIds.flatMap((tid) => {
                    const t = getTagById(tid)
                    return t ? [t.name] : []
                  })}
                  headingAs="h2"
                  layout="grid"
                />
              ))}
            </ul>
          </div>
        )}

        <AdsenseDisplayAd />

        <EventSection id="related-heading" kicker="Related" title="関連リンク">
          <ul
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "0.5rem",
              listStyle: "none",
              margin: "0",
              padding: "0",
            }}
          >
            <li>
              <Link href="/events/popup/" className="today-related__link">
                POPUPストア特集 →
              </Link>
            </li>
            <li>
              <Link href="/events/vtuber/" className="today-related__link">
                VTuberイベント特集 →
              </Link>
            </li>
            <li>
              <Link href="/events/signing/" className="today-related__link">
                サイン会特集 →
              </Link>
            </li>
            <li>
              <Link href="/events/anime/" className="today-related__link">
                アニメイベント特集 →
              </Link>
            </li>
            <li>
              <Link href="/events/game/" className="today-related__link">
                ゲームイベント特集 →
              </Link>
            </li>
            <li>
              <Link href="/events/exhibition/" className="today-related__link">
                展示・原画展特集 →
              </Link>
            </li>
            <li>
              <Link href="/events/free/" className="today-related__link">
                無料イベント特集 →
              </Link>
            </li>
            <li>
              <Link href="/events/live/" className="today-related__link">
                ライブスケジュール →
              </Link>
            </li>
            <li>
              <Link href="/events/collab-cafe/" className="today-related__link">
                秋葉原のコラボ・コラボカフェ特集 →
              </Link>
            </li>
            <li>
              <Link href="/events/this-week/" className="today-related__link">
                今週の秋葉原イベント →
              </Link>
            </li>
            <li>
              <Link href="/events/venue/" className="today-related__link">
                会場別イベント一覧 →
              </Link>
            </li>
            <li>
              <Link href="/events/work/" className="today-related__link">
                作品別イベント一覧 →
              </Link>
            </li>
            <li>
              <Link href="/events/monthly/" className="today-related__link">
                月別イベントカレンダー →
              </Link>
            </li>
          </ul>
        </EventSection>

        <AdsenseDisplayAd />
      </section>
    </>
  )
}

export default Page
