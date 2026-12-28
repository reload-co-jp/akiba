import Link from "next/link"
import { notFound } from "next/navigation"
import {
  getGuideBySlug,
  getPagedGuides,
  getSpotsByGuide,
} from "lib/spot-guides"
import { areaSlugs, spotAreas } from "lib/spots"
import { absoluteUrl } from "lib/site"
import { jsonLdScript } from "lib/json-ld"
import { GourmetSpotList } from "components/gourmet-spot-list"
import { GourmetSpotMap } from "components/gourmet-spot-map"
import { GourmetFaq } from "components/gourmet-faq"
import { SpotGuideNav } from "components/spot-guide-nav"
import AdsenseFluidAd from "components/adsense-fluid-ad"

type Props = {
  params: Promise<{ guide: string }>
}

export const generateStaticParams = () =>
  getPagedGuides().map((guide) => ({ guide: guide.slug }))

const h2Style = {
  color: "#24312f",
  fontSize: "1.125rem",
  fontWeight: "700",
  margin: "2rem 0 1rem",
} as const

const pStyle = {
  color: "#5c5148",
  fontSize: "0.9375rem",
  lineHeight: "1.8",
  margin: "0 0 0.75rem",
} as const

export const generateMetadata = async ({ params }: Props) => {
  const { guide: slug } = await params
  const guide = getGuideBySlug(slug)
  if (!guide) return {}

  const count = getSpotsByGuide(guide).length
  const title = `${guide.title}${count}選`
  const description = guide.description(count)
  const path = `/spots/guide/${slug}/`

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: `${title} | アキバLive`,
      description,
      url: path,
      type: "website",
      images: [{ url: "/images/hero.jpg", width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | アキバLive`,
      description,
      images: ["/images/hero.jpg"],
    },
  }
}

const Page = async ({ params }: Props) => {
  const { guide: slug } = await params
  const guide = getGuideBySlug(slug)
  if (!guide) notFound()

  const spots = getSpotsByGuide(guide)
  const title = `${guide.title}${spots.length}選`
  const pageUrl = absoluteUrl(`/spots/guide/${slug}/`)
  const areas = spotAreas
    .map((area) => ({
      area,
      count: spots.filter((s) => s.tags?.includes(area)).length,
    }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count)

  const itemListLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: title,
    description: guide.description(spots.length),
    url: pageUrl,
    numberOfItems: spots.length,
    itemListElement: spots.map((spot, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: spot.name,
      url: absoluteUrl(`/spots/${spot.slug}/`),
    })),
  }

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "ホーム", item: absoluteUrl("/") },
      {
        "@type": "ListItem",
        position: 2,
        name: "観光スポット",
        item: absoluteUrl("/spots/"),
      },
      { "@type": "ListItem", position: 3, name: guide.label, item: pageUrl },
    ],
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript([itemListLd, breadcrumbLd]),
        }}
      />
      <section
        style={{ maxWidth: "900px", margin: "0 auto", padding: "1rem 0" }}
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
            <li
              className="breadcrumb__item breadcrumb__item--current"
              aria-current="page"
            >
              {guide.label}
            </li>
          </ol>
        </nav>

        <div className="home-articles__header">
          <p className="home-articles__kicker">Akihabara guide</p>
          <h1 className="home-articles__title">{guide.heading}</h1>
        </div>

        {guide.lead.map((text) => (
          <p key={text} className="gourmet-lead">
            {text}
          </p>
        ))}
        <p style={{ ...pStyle, fontSize: "0.8125rem" }}>
          {guide.criteria}
          掲載{spots.length}件、秋葉原駅から近い順。
        </p>

        <GourmetSpotMap
          spots={spots}
          kicker="Spot map"
          title="地図で見る"
          mapLabel={`${guide.title}の地図`}
        />

        {areas.length > 0 && (
          <>
            <h2 style={h2Style}>エリア別の内訳</h2>
            <p style={pStyle}>
              {areas.map(({ area, count }, i) => (
                <span key={area}>
                  {i > 0 && "、"}
                  <Link href={`/spots/area/${areaSlugs[area]}/`}>{area}</Link>
                  {count}件
                </span>
              ))}
              。
            </p>
          </>
        )}

        <h2 style={h2Style}>
          {guide.title}一覧（{spots.length}件）
        </h2>
        <GourmetSpotList spots={spots} />

        <GourmetFaq faqs={guide.faqs(spots)} />

        {guide.related && (
          <>
            <h2 style={h2Style}>あわせて見たいページ</h2>
            <nav aria-label="関連ページ" className="spots-areas">
              {guide.related.map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  className="gourmet-cuisine-nav__link"
                >
                  {label}
                </Link>
              ))}
            </nav>
          </>
        )}

        <h2 style={h2Style}>ほかの目的から探す</h2>
        <SpotGuideNav current={guide.slug} />

        <p className="gourmet-attribution">
          駅からの距離はJR秋葉原駅電気街口からの直線距離で、実際の歩行距離とは
          異なります。営業時間や取扱商品は変更されている場合があります。
          来店前に店頭・公式情報をご確認ください。
        </p>

        <AdsenseFluidAd />
      </section>
    </>
  )
}

export default Page
