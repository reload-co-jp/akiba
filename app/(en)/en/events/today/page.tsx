import { jsonLdScript } from "lib/json-ld"
import Link from "next/link"
import AdsenseDisplayAd from "components/adsense-display-ad"
import {
  getOngoingEvents,
  getEndingSoonEvents,
  getUpcomingThisWeekEvents,
  getTopVenues,
  getArticleImage,
  getEnglishEventVenue,
  getEnglishEventPrice,
  getTagById,
  getTagEnName,
} from "lib/articles"
import { absoluteUrl, siteName } from "lib/site"
import { fmtRange } from "lib/format"
import { Breadcrumb } from "components/breadcrumb"
import { EventSection } from "components/event-section"
import { EventCard } from "components/event-card"
import { EventsMap } from "components/events-map"
import { TodayVenueFilter } from "components/today-venue-filter"
import { TodayCategoryFilter } from "components/today-category-filter"
import { toArticleSummary } from "lib/article-utils"

const CATEGORY_GROUPS: Array<{ id: string; name: string; tagIds: number[] }> = [
  { id: "anime", name: "Anime & Manga", tagIds: [47, 49, 78, 79, 203] },
  { id: "game", name: "Games & Cards", tagIds: [74, 75, 100, 104] },
  { id: "collab-cafe", name: "Collabs & Collab Cafes", tagIds: [80, 57, 131, 263] },
  {
    id: "popup",
    name: "Popup & Limited Shops",
    tagIds: [17, 128, 129, 196, 54],
  },
  { id: "hobby", name: "Hobby & Figures", tagIds: [126, 113, 119, 127] },
  {
    id: "voice-idol",
    name: "Voice Actors & Idols",
    tagIds: [167, 168, 42, 146],
  },
  {
    id: "exhibition",
    name: "Exhibition & Art",
    tagIds: [177, 178, 179, 130, 200],
  },
  {
    id: "conference",
    name: "Technology & Conference",
    tagIds: [60, 109, 122, 201],
  },
]

export const generateMetadata = () => {
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Tokyo",
  })
  const [, month, day] = today.split("-")
  const dateLabel = `${parseInt(month)}/${parseInt(day)}`
  const ongoingCount = getOngoingEvents(today).filter((a) => a.en).length
  const title = `Akihabara Events Today (${dateLabel}) — ${ongoingCount} Events Ongoing`
  const description = `Events happening in Akihabara today, ${dateLabel}. Anime, games, collab cafes, popup stores, voice actors, and hobby events — ${ongoingCount} ongoing. Filter by venue or category.`
  return {
    title,
    description,
    alternates: {
      canonical: "/en/events/today/",
      languages: {
        "x-default": "/en/events/today/",
        ja: "/events/today/",
        "ja-JP": "/events/today/",
        en: "/en/events/today/",
        "en-US": "/en/events/today/",
      },
    },
    openGraph: {
      title,
      description,
      url: "/en/events/today/",
      type: "website",
      locale: "en_US",
    },
  }
}

const Page = () => {
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Tokyo",
  })
  const [year, month, day] = today.split("-")
  const todayLabel = `${year}/${parseInt(month)}/${parseInt(day)}`

  const allOngoing = getOngoingEvents(today)
  const ongoingEvents = allOngoing.filter((a) => a.en)
  const endingSoonEvents = getEndingSoonEvents(today, 3).filter((a) => a.en)
  const upcomingEvents = getUpcomingThisWeekEvents(today, 7).filter((a) => a.en)
  const topVenues = getTopVenues(15)

  const venueFilterEvents = ongoingEvents.map((a) => ({
    id: a.id,
    slug: a.slug,
    title: a.en!.title,
    image: getArticleImage(a),
    tags: a.tagIds.flatMap((tid) => {
      const t = getTagById(tid)
      return t ? [getTagEnName(t)] : []
    }),
    event: {
      venue: getEnglishEventVenue(a) ?? a.event!.venue,
      startDate: a.event!.startDate,
      endDate: a.event!.endDate,
      price: getEnglishEventPrice(a) ?? a.event!.price,
    },
    sourceUrl: a.sources?.[0]?.url,
    sourceLabel: a.sources?.[0]?.label,
  }))

  const categorized = CATEGORY_GROUPS.map((group) => ({
    id: group.id,
    name: group.name,
    events: ongoingEvents
      .filter((e) => e.tagIds.some((id) => group.tagIds.includes(id)))
      .map((a) => ({
        id: a.id,
        slug: a.slug,
        title: a.en!.title,
        image: getArticleImage(a),
        event: {
          venue: getEnglishEventVenue(a) ?? a.event!.venue,
          startDate: a.event!.startDate,
          endDate: a.event!.endDate,
        },
      })),
  })).filter((g) => g.events.length > 0)

  const pageUrl = absoluteUrl("/en/events/today/")

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "@id": `${pageUrl}#breadcrumb`,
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
        name: "Today's Events",
        item: pageUrl,
      },
    ],
  }

  const firstImage = ongoingEvents[0]
    ? absoluteUrl(getArticleImage(ongoingEvents[0]).src)
    : undefined

  const collectionPageJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": pageUrl,
    url: pageUrl,
    name: "Akihabara Events Today",
    description:
      "Events happening in Akihabara today. Anime, games, collab cafes, popup stores, and more.",
    dateModified: today,
    inLanguage: "en",
    breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
    publisher: {
      "@type": "Organization",
      name: siteName,
      url: absoluteUrl("/"),
    },
    ...(firstImage ? { image: firstImage } : {}),
  }

  const eventJsonLds = ongoingEvents.slice(0, 10).map((a) => ({
    "@context": "https://schema.org",
    "@type": "Event",
    name: a.en!.title,
    description: a.en!.summary,
    startDate: a.event!.startDate,
    endDate: a.event!.endDate,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    url: absoluteUrl(`/en/articles/${a.slug}/`),
    image: absoluteUrl(getArticleImage(a).src),
    inLanguage: "en",
    location: {
      "@type": "Place",
      name: getEnglishEventVenue(a),
      address: {
        "@type": "PostalAddress",
        streetAddress: a.event!.venue,
        addressLocality: "Chiyoda-ku",
        addressRegion: "Tokyo",
        addressCountry: "JP",
      },
    },
    organizer: {
      "@type": "Organization",
      name: siteName,
      url: absoluteUrl("/"),
    },
    performer: a.event!.performer
      ? { "@type": "PerformingGroup", name: a.event!.performer }
      : { "@type": "Organization", name: siteName, url: absoluteUrl("/") },
  }))

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript([
            breadcrumbJsonLd,
            collectionPageJsonLd,
            ...eventJsonLds,
          ]),
        }}
      />

      <div style={{ margin: "0 auto", maxWidth: "1080px" }}>
        <Breadcrumb
          ariaLabel="Breadcrumb"
          items={[
            { label: "Home", href: "/" },
            { label: "Events", href: "/en/events/" },
            { label: "Today's Events" },
          ]}
        />

        <header
          style={{
            borderBottom: "1px solid rgba(96, 120, 111, 0.16)",
            margin: "0 0 1.5rem",
            padding: "2.5rem 0 0.875rem",
          }}
        >
          <p className="events-page__kicker">
            Today&apos;s Events in Akihabara
          </p>
          <h1
            style={{
              color: "#24312f",
              fontSize: "1.5rem",
              fontWeight: "700",
              lineHeight: "1.4",
              margin: "0",
            }}
          >
            Akihabara Events Today
          </h1>
          <p
            style={{
              color: "#8a6f63",
              fontSize: "0.75rem",
              marginTop: "0.5rem",
            }}
          >
            {todayLabel} · {ongoingEvents.length} events ongoing
          </p>
        </header>

        <p className="today-lead">
          Every day in Akihabara, a wide variety of events are held — anime and
          manga, games and trading cards, collab cafes, popup stores, voice
          actor and idol events, and hobby and figure exhibitions. This page
          lists all events ongoing on {todayLabel}, organized by venue and
          category.
        </p>

        <EventSection
          id="today-events-heading"
          kicker="Ongoing Today"
          title="Events in Akihabara Today"
        >
          <TodayVenueFilter
            events={venueFilterEvents}
            hrefPrefix="/en/articles/"
            locale="en"
            mapSlot={
              <div className="events-page__bottom-map">
                <EventsMap events={ongoingEvents.map(toArticleSummary)} />
              </div>
            }
          />
        </EventSection>

        <AdsenseDisplayAd />

        <EventSection
          id="category-heading"
          kicker="By Category"
          title="Events by Category"
        >
          <TodayCategoryFilter
            groups={categorized}
            hrefPrefix="/en/articles/"
            locale="en"
          />
        </EventSection>

        <AdsenseDisplayAd />

        <EventSection
          id="ending-soon-heading"
          kicker="Ending Soon"
          title="Ending Soon"
        >
          {endingSoonEvents.length === 0 ? (
            <p className="events-page__empty">
              No events ending within 3 days.
            </p>
          ) : (
            <ul className="events-list events-list--grid">
              {endingSoonEvents.map((a) => (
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
                  layout="grid"
                />
              ))}
            </ul>
          )}
        </EventSection>

        <EventSection
          id="upcoming-heading"
          kicker="Coming This Week"
          title="Starting This Week"
        >
          {upcomingEvents.length === 0 ? (
            <p className="events-page__empty">No events starting this week.</p>
          ) : (
            <ul className="events-list events-list--grid">
              {upcomingEvents.map((a) => (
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
                  layout="grid"
                />
              ))}
            </ul>
          )}
        </EventSection>

        <AdsenseDisplayAd />

        <EventSection
          id="venues-heading"
          kicker="Popular Venues"
          title="Popular Venues in Akihabara"
        >
          <ul
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "0.5rem",
              listStyle: "none",
              margin: "0",
              padding: "0",
            }}
            aria-label="Event venues in Akihabara"
          >
            {topVenues.map(({ venue }) => (
              <li
                key={venue}
                style={{
                  background: "#fffdf8",
                  border: "1px solid rgba(96, 120, 111, 0.14)",
                  borderRadius: "999px",
                  color: "#3f5851",
                  fontSize: "0.8125rem",
                  padding: "0.375rem 0.875rem",
                }}
              >
                {venue}
              </li>
            ))}
          </ul>
        </EventSection>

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
              <Link
                href="/en/events/this-week/"
                className="today-related__link"
              >
                This week&apos;s events →
              </Link>
            </li>
            <li>
              <Link href="/en/events/monthly/" className="today-related__link">
                Monthly event calendar →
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
              <Link href="/en/events/popup/" className="today-related__link">
                Popup store guide →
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
