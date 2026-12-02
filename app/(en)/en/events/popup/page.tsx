import { jsonLdScript } from "lib/json-ld"
import Link from "next/link"
import AdsenseDisplayAd from "components/adsense-display-ad"
import {
  getAllArticles,
  getArticleImage,
  getEnglishEventVenue,
  getEnglishEventPrice,
} from "lib/articles"
import { absoluteUrl } from "lib/site"
import { fmtRange } from "lib/format"
import { Breadcrumb } from "components/breadcrumb"
import { EventSection } from "components/event-section"
import { EventCard } from "components/event-card"
import { EventsMap } from "components/events-map"
import { toArticleSummary } from "lib/article-utils"

const POPUP_TAG_IDS = [17, 128, 129, 196, 54, 62]

const EN_LABELS = { venue: "Venue", dates: "Dates", price: "Price" }

export const metadata = {
  title: "Akihabara Popup Stores | Ongoing & Upcoming Limited Shops",
  description:
    "Popup stores and limited shops currently open and upcoming in Akihabara. Anime, games, and character-themed pop-up shops with exclusive merchandise.",
  alternates: {
    canonical: "/en/events/popup/",
    languages: {
      "x-default": "/en/events/popup/",
      ja: "/events/popup/",
      "ja-JP": "/events/popup/",
      en: "/en/events/popup/",
      "en-US": "/en/events/popup/",
    },
  },
  openGraph: {
    title: "Akihabara Popup Stores | Ongoing & Upcoming Limited Shops",
    description:
      "Popup stores and limited shops currently open and upcoming in Akihabara.",
    url: "/en/events/popup/",
    type: "website",
    locale: "en_US",
  },
}

const Page = () => {
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Tokyo",
  })

  const allPopup = getAllArticles().filter(
    (a) =>
      a.event && a.en && a.tagIds.some((tid) => POPUP_TAG_IDS.includes(tid))
  )

  const ongoing = allPopup.filter(
    (a) => a.event!.startDate <= today && a.event!.endDate >= today
  )
  const upcoming = allPopup.filter((a) => a.event!.startDate > today)

  const pageUrl = absoluteUrl("/en/events/popup/")

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: absoluteUrl("/en/"),
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Events",
          item: absoluteUrl("/en/events/"),
        },
        {
          "@type": "ListItem",
          position: 3,
          name: "Popup Stores",
          item: pageUrl,
        },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      url: pageUrl,
      name: "Akihabara Popup Stores",
      description:
        "Popup stores and limited shops currently open and upcoming in Akihabara.",
      inLanguage: "en",
    },
    ...(ongoing.length > 0
      ? [
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "Ongoing Popup Stores in Akihabara",
            url: pageUrl,
            numberOfItems: ongoing.length,
            itemListElement: ongoing.slice(0, 10).map((a, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: a.en!.title,
              url: absoluteUrl(`/en/articles/${a.slug}/`),
            })),
          },
        ]
      : []),
    ...ongoing.slice(0, 5).map((a) => ({
      "@context": "https://schema.org",
      "@type": "Event",
      name: a.en!.title,
      startDate: a.event!.startDate,
      endDate: a.event!.endDate,
      inLanguage: "en",
      url: absoluteUrl(`/en/articles/${a.slug}/`),
      location: {
        "@type": "Place",
        name: getEnglishEventVenue(a),
        address: {
          "@type": "PostalAddress",
          addressLocality: "Akihabara",
          addressRegion: "Tokyo",
          addressCountry: "JP",
        },
      },
      organizer: {
        "@type": "Organization",
        name: "Akiba Live",
        url: absoluteUrl("/"),
      },
      performer: a.event!.performer
        ? { "@type": "PerformingGroup", name: a.event!.performer }
        : {
            "@type": "Organization",
            name: "Akiba Live",
            url: absoluteUrl("/"),
          },
    })),
  ]

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />
      <div style={{ margin: "0 auto", maxWidth: "1080px" }}>
        <Breadcrumb
          ariaLabel="Breadcrumb"
          items={[
            { label: "Home", href: "/" },
            { label: "Events", href: "/en/events/" },
            { label: "Popup Stores" },
          ]}
        />

        <header
          style={{
            borderBottom: "1px solid rgba(96, 120, 111, 0.16)",
            margin: "0 0 1.5rem",
            padding: "2.5rem 0 0.875rem",
          }}
        >
          <p className="events-page__kicker">Popup Store in Akihabara</p>
          <h1
            style={{
              color: "#24312f",
              fontSize: "1.5rem",
              fontWeight: "700",
              lineHeight: "1.4",
              margin: "0",
            }}
          >
            Akihabara Popup Stores
          </h1>
        </header>

        <p className="today-lead">
          Akihabara hosts a constant stream of limited-run popup stores themed
          around anime, games, and idol properties. Exclusive merchandise,
          original illustrations, and venue-only items make these time-limited
          shops essential for collectors. Browse ongoing and upcoming popup
          stores below.
        </p>

        <EventSection
          id="ongoing-heading"
          kicker="Ongoing"
          title={`Ongoing Popup Stores (${ongoing.length})`}
        >
          {ongoing.length === 0 ? (
            <p className="events-page__empty">
              No popup stores currently open.
            </p>
          ) : (
            <ul className="events-list events-list--grid">
              {ongoing.map((a) => (
                <EventCard
                  key={a.id}
                  href={`/en/articles/${a.slug}/`}
                  image={getArticleImage(a)}
                  title={a.en!.title}
                  venue={getEnglishEventVenue(a) ?? a.event!.venue}
                  dateRange={fmtRange(
                    a.event!.startDate,
                    a.event!.endDate,
                    "–"
                  )}
                  price={getEnglishEventPrice(a) ?? a.event!.price}
                  sourceUrl={a.sources?.[0]?.url}
                  sourceLabel={a.sources?.[0]?.label}
                  labels={EN_LABELS}
                  layout="grid"
                />
              ))}
            </ul>
          )}
        </EventSection>

        <AdsenseDisplayAd />

        <EventSection
          id="upcoming-heading"
          kicker="Upcoming"
          title={`Upcoming Popup Stores (${upcoming.length})`}
        >
          {upcoming.length === 0 ? (
            <p className="events-page__empty">No upcoming popup stores.</p>
          ) : (
            <ul className="events-list events-list--grid">
              {upcoming.map((a) => (
                <EventCard
                  key={a.id}
                  href={`/en/articles/${a.slug}/`}
                  image={getArticleImage(a)}
                  title={a.en!.title}
                  venue={getEnglishEventVenue(a) ?? a.event!.venue}
                  dateRange={fmtRange(
                    a.event!.startDate,
                    a.event!.endDate,
                    "–"
                  )}
                  labels={EN_LABELS}
                  layout="grid"
                />
              ))}
            </ul>
          )}
        </EventSection>

        {allPopup.length > 0 && (
          <EventSection id="popup-map-heading" kicker="Map" title="Venue Map">
            <div className="events-page__bottom-map">
              <EventsMap events={allPopup.map(toArticleSummary)} />
            </div>
          </EventSection>
        )}

        <AdsenseDisplayAd />

        <EventSection
          id="related-heading"
          kicker="Related"
          title="Related Pages"
        >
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
              <Link href="/en/events/today/" className="today-related__link">
                Today&apos;s events →
              </Link>
            </li>
            <li>
              <Link
                href="/en/events/this-week/"
                className="today-related__link"
              >
                This week&apos;s events →
              </Link>
            </li>
            <li>
              <Link
                href="/en/events/collab-cafe/"
                className="today-related__link"
              >
                Collab cafe guide →
              </Link>
            </li>
            <li>
              <Link href="/en/events/" className="today-related__link">
                All ongoing events →
              </Link>
            </li>
          </ul>
        </EventSection>
      </div>
    </>
  )
}

export default Page
