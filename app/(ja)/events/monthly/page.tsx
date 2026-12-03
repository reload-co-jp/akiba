import { jsonLdScript } from "lib/json-ld"
import Link from "next/link"
import AdsenseDisplayAd from "components/adsense-display-ad"
import { getAllArticles, getArticleImage } from "lib/articles"
import { absoluteUrl } from "lib/site"
import { fmtRange } from "lib/format"
import { Breadcrumb } from "components/breadcrumb"
import { EventSection } from "components/event-section"
import { EventCard } from "components/event-card"

export const metadata = {
  title: "秋葉原イベントカレンダー【月別】アニメ・ゲーム・コラボカフェまとめ",
  description:
    "秋葉原で開催されるイベントを月別に一覧で確認。アニメ・ゲーム・コラボカフェ・POPUPなど多彩なイベントの開催日程をまとめています。",
  alternates: { canonical: "/events/monthly/" },
  openGraph: {
    title: "秋葉原イベントカレンダー【月別】アニメ・ゲーム・コラボカフェまとめ",
    description:
      "秋葉原で開催されるイベントを月別に一覧で確認。アニメ・ゲーム・コラボカフェ・POPUPなど多彩なイベントの開催日程をまとめています。",
    url: "/events/monthly/",
    type: "website",
  },
}

const fmtMonthLabel = (ym: string) => {
  const [y, m] = ym.split("-")
  return `${y}年${parseInt(m)}月`
}

const Page = () => {
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Tokyo",
  })
  const currentMonth = today.slice(0, 7)

  const allEvents = getAllArticles().filter((a) => a.event != null)

  const monthMap = new Map<string, typeof allEvents>()
  for (const a of allEvents) {
    const month = a.event!.startDate.slice(0, 7)
    if (month >= currentMonth) {
      if (!monthMap.has(month)) monthMap.set(month, [])
      monthMap.get(month)!.push(a)
    }
  }

  const months = Array.from(monthMap.entries()).sort((a, b) =>
    a[0].localeCompare(b[0])
  )

  const pageUrl = absoluteUrl("/events/monthly/")

  const jsonLd = [
    {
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
          name: "イベント",
          item: absoluteUrl("/events/"),
        },
        {
          "@type": "ListItem",
          position: 3,
          name: "月別イベント",
          item: pageUrl,
        },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      url: pageUrl,
      name: "秋葉原イベントカレンダー【月別】",
      description:
        "秋葉原で開催されるイベントを月別に一覧で確認。アニメ・ゲーム・コラボカフェ・POPUPなど多彩なイベントの開催日程をまとめています。",
      inLanguage: "ja",
    },
  ]

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />
      <div style={{ margin: "0 auto", maxWidth: "1080px" }}>
        <Breadcrumb
          items={[
            { label: "ホーム", href: "/" },
            { label: "イベント", href: "/events/" },
            { label: "月別イベント" },
          ]}
        />

        <header
          style={{
            borderBottom: "1px solid rgba(96, 120, 111, 0.16)",
            margin: "0 0 1.5rem",
            padding: "2.5rem 0 0.875rem",
          }}
        >
          <p className="events-page__kicker">Monthly Event Calendar</p>
          <h1
            style={{
              color: "#24312f",
              fontSize: "1.5rem",
              fontWeight: "700",
              lineHeight: "1.4",
              margin: "0",
            }}
          >
            秋葉原イベントカレンダー【月別】
          </h1>
          <p className="cal__subtitle">
            <Link href="/events/calendar/">カレンダー形式で見る</Link>
          </p>
        </header>

        {months.length === 0 ? (
          <p className="events-page__empty">今後のイベント情報はありません。</p>
        ) : (
          months.map(([ym, events]) => (
            <EventSection
              key={ym}
              id={`month-${ym}`}
              title={
                <>
                  {fmtMonthLabel(ym)}
                  <span
                    style={{
                      color: "#8a6f63",
                      fontSize: "0.875rem",
                      fontWeight: "400",
                      marginLeft: "0.375rem",
                    }}
                  >
                    （{events.length}件）
                  </span>
                </>
              }
            >
              <ul className="events-list events-list--grid">
                {events.map((a) => (
                  <EventCard
                    key={a.id}
                    href={`/articles/${a.slug}/`}
                    image={getArticleImage(a)}
                    title={a.title}
                    venue={a.event!.venue}
                    dateRange={fmtRange(a.event!.startDate, a.event!.endDate)}
                    layout="grid"
                  />
                ))}
              </ul>
            </EventSection>
          ))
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
              <Link href="/events/today/" className="today-related__link">
                今日のイベント →
              </Link>
            </li>
            <li>
              <Link href="/events/this-week/" className="today-related__link">
                今週のイベント →
              </Link>
            </li>
            <li>
              <Link
                href="/events/this-weekend/"
                className="today-related__link"
              >
                今週末のイベント →
              </Link>
            </li>
            <li>
              <Link href="/events/collab-cafe/" className="today-related__link">
                秋葉原のコラボ・コラボカフェ特集 →
              </Link>
            </li>
            <li>
              <Link href="/events/popup/" className="today-related__link">
                POPUPストア特集 →
              </Link>
            </li>
            <li>
              <Link href="/events/calendar/" className="today-related__link">
                イベントカレンダー →
              </Link>
            </li>
          </ul>
        </EventSection>
      </div>
    </>
  )
}

export default Page
