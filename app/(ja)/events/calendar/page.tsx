import AdsenseDisplayAd from "components/adsense-display-ad"
import { jsonLdScript } from "lib/json-ld"
import { getAllArticles } from "lib/articles"
import { absoluteUrl } from "lib/site"
import { Breadcrumb } from "components/breadcrumb"
import { CalendarView } from "./calendar-view"
import {
  getCalendarWindow,
  isInCalendarWindow,
  toCalendarEvent,
} from "lib/article-utils"

const TITLE = "秋葉原のイベントカレンダー｜月別開催スケジュール一覧"
const DESCRIPTION =
  "秋葉原で開催されるアニメ・ゲーム・コラボカフェ・POPUPストアなどのイベントを月別カレンダーで確認。日付ごとの開催イベント一覧をまとめて掲載。"

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/events/calendar/" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/events/calendar/",
    type: "website",
  },
}

const Page = () => {
  const events = getAllArticles().filter((a) => a.event != null)
  const calendarWindow = getCalendarWindow(
    new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" }),
  )
  const pageUrl = absoluteUrl("/events/calendar/")
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "ホーム", item: absoluteUrl("/") },
      { "@type": "ListItem", position: 2, name: "イベント", item: absoluteUrl("/events/") },
      { "@type": "ListItem", position: 3, name: "イベントカレンダー", item: pageUrl },
    ],
  }
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />
      <Breadcrumb
        items={[
          { label: "ホーム", href: "/" },
          { label: "イベント", href: "/events/" },
          { label: "イベントカレンダー" },
        ]}
      />
      <CalendarView
        events={events
          .filter((a) => isInCalendarWindow(a.event!, calendarWindow))
          .map(toCalendarEvent)}
        window={calendarWindow}
      />
      <AdsenseDisplayAd />
    </>
  )
}

export default Page
