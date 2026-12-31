import spotsData from "../data/spots.json"
import type { EditorComment } from "./editor-comment"
import { unique } from "./format"
import { normalizeQuery, type SearchableSpot } from "./spot-search"
import { cuisineLabels, getCuisineLabel, hasDetailPage } from "./spot-utils"

export { cuisineLabels, getCuisineLabel }

export type SpotCategory = "電気街・PCパーツ" | "アニメ・マンガ・同人" | "ゲーム・フィギュア" | "グルメ・カフェ" | "ショッピング" | "フィギュア・模型" | "イベント・ライブ" | "観光・名所" | "ホテル・宿泊"

export type SpotLocalizedContent = {
  name: string
  description: string
  access?: string
  hours?: string
  closed?: string
  admission?: string
}

/**
 * "A" spots get their own detail page: we know enough about them (address,
 * opening hours, or a first-party source) for the page to stand on its own.
 * "B" spots are name + location only — they appear in the gourmet index
 * pages but never get a detail page of their own, so we don't publish
 * hundreds of near-empty pages. Missing tier means "A" for the hand-written
 * spots that predate this field.
 */
export type SpotTier = "A" | "B"

export type SpotDataSource =
  | "manual"
  | "osm"
  | "taito-opendata"
  | "akiba-or"
  /** Town-level address derived from coordinates — no block or building number. */
  | "gsi-reverse"

export type SpotMenuItem = {
  name: string
  /** Yen. Omitted when the source lists the dish without a price. */
  price?: number
  /** true = "◯◯円〜" (varies by size or branch). */
  priceFrom?: boolean
  note?: string
}

export const formatMenuPrice = ({ price, priceFrom }: SpotMenuItem) =>
  price == null
    ? undefined
    : `${price.toLocaleString("ja-JP")}円${priceFrom ? "〜" : ""}`

/** 代表的なメニューの抜粋。価格は変わるため、出典と確認日を必ず持たせる。 */
export type SpotMenu = {
  items: SpotMenuItem[]
  /** Omitted when the source doesn't say, or mixes both. */
  tax?: "included" | "excluded"
  sourceLabel: string
  sourceUrl: string
  /** Date the source itself says its menu was last updated. */
  sourceUpdated?: string
  /** ISO date we last checked the source. */
  checkedAt: string
}

/** 予算・席・支払い方法など、来店前に知りたい情報。 */
export type SpotFacilities = {
  budget?: { lunch?: string; dinner?: string }
  seats?: number
  smoking?: "全席禁煙" | "分煙" | "全席喫煙可"
  privateRoom?: boolean
  payment?: string[]
  kids?: boolean
  wifi?: boolean
  sourceLabel: string
  sourceUrl: string
  checkedAt: string
}

export type Spot = {
  id: number
  name: string
  slug: string
  category: SpotCategory
  description: string
  /** Optional: bulk-imported spots often only have coordinates. */
  address?: string
  access?: string
  hours?: string
  closed?: string
  admission?: string
  website?: string
  lat?: number
  lng?: number
  image?: {
    src: string
    alt: string
    width?: number
    height?: number
    sourceLabel?: string
    sourceUrl?: string
    /** true = 第三者投稿写真・メディア記事等、権利関係が明確でないソース。要差し替え検討。 */
    copyrightRisk?: boolean
  }
  en?: SpotLocalizedContent
  tags?: string[]
  aliases?: string[]
  /** Cuisine keys, roughly following the OSM `cuisine` tag (ramen, curry, …). */
  cuisine?: string[]
  priceRange?: string
  menu?: SpotMenu
  facilities?: SpotFacilities
  tier?: SpotTier
  /** OSM element id (e.g. "node/1234567"), used to re-match on refresh. */
  osmId?: string
  /** Where the record itself came from. Drives ODbL attribution for "osm". */
  dataSource?: SpotDataSource
  /**
   * Set only when the address was filled in from somewhere other than
   * dataSource — kept separate so enriching an address never erases the
   * record's origin, and with it the reason we owe an attribution.
   */
  addressSource?: SpotDataSource
  /** ISO date the details were last checked against a source. */
  lastVerified?: string
  /** 編集部コメント。設定時のみスポット詳細ページに表示。 */
  editorComment?: EditorComment
}

export const placeholderSpotImage = {
  src: "/images/placeholder.jpg",
  alt: "アキバLiveのスポット画像",
  width: 1024,
  height: 683,
}

export const getSpotImage = (spot: Spot) => spot.image ?? placeholderSpotImage

export const getSpotSeoKeywords = (spot: Spot): string[] => {
  const features = [spot.category, ...(spot.tags ?? [])]

  return unique([
    "秋葉原",
    "アキバ",
    "神田",
    "末広町",
    "御茶ノ水",
    "東京都千代田区",
    "秋葉原 観光",
    "秋葉原 スポット",
    "秋葉原 イベント会場",
    `${spot.name} アクセス`,
    `${spot.name} 営業時間`,
    `${spot.name} イベント`,
    `秋葉原 ${spot.name}`,
    `神田 ${spot.name}`,
    ...features,
    ...features.flatMap((feature) => [
      `秋葉原 ${feature}`,
      `神田 ${feature}`,
      `${spot.name} ${feature}`,
    ]),
  ]).slice(0, 30)
}

/** Every spot, including tier B ones that have no detail page. */
export const getAllSpots = (): Spot[] => spotsData as Spot[]

/**
 * Whether this spot gets its own /spots/[slug]/ page. Everything that links
 * to a detail page must go through here, or we end up linking to 404s.
 */
export { hasDetailPage }

/** Spots with a detail page — what the /spots/ index should list. */
export const getDetailPageSpots = (): Spot[] =>
  (spotsData as Spot[]).filter(hasDetailPage)

export const getSpotBySlug = (slug: string): Spot | undefined =>
  (spotsData as Spot[]).find((s) => s.slug === slug)

/** Detail-page spot whose name or alias equals `name` (e.g. a same-name tag). */
export const getSpotByName = (name: string): Spot | undefined =>
  getDetailPageSpots().find(
    (s) => s.name === name || (s.aliases ?? []).includes(name)
  )

export const getAllSpotSlugs = (): string[] =>
  getDetailPageSpots().map((s) => s.slug)

export const getSpotsByCategory = (category: SpotCategory): Spot[] =>
  getDetailPageSpots().filter((s) => s.category === category)

export const getAllSpotCategories = (): SpotCategory[] =>
  Array.from(new Set(getDetailPageSpots().map((s) => s.category)))

/**
 * How a spot's own page describes itself. Spots started out as event venues,
 * but the directory now includes restaurants and shops, and calling a ramen
 * shop an イベント会場 is simply wrong.
 */
export const getSpotHeadline = (spot: Spot) => {
  // Each page's own facts go into the snippet: a shared template description
  // makes every spot a near-duplicate in search results.
  const isHotel = spot.category === "ホテル・宿泊"
  const facts = [
    getSpotAccess(spot),
    spot.hours && (isHotel ? spot.hours : `営業時間${spot.hours}`),
    spot.closed && `定休日${spot.closed}`,
  ]
    .filter(Boolean)
    .join("、")
  const description = [spot.description, facts && `${facts}。`]
    .filter(Boolean)
    .join(" ")
    .slice(0, 160)
  if (spot.category === "グルメ・カフェ") {
    // Searchers type the genre ("秋葉原 ラーメン"), not "グルメ".
    const genre =
      spot.cuisine?.map((c) => cuisineLabels[c]).find(Boolean) ?? "グルメ"
    return {
      heading: `${spot.name}｜秋葉原の${genre}・アクセス`,
      title: `${spot.name}（秋葉原の${genre}）${
        spot.menu ? "メニュー・" : ""
      }営業時間・アクセス`,
      description,
    }
  }
  if (isHotel) {
    // Hotel searches ask about check-in, not 営業時間.
    return {
      heading: `${spot.name}｜秋葉原のホテル・アクセス`,
      title: `${spot.name}｜秋葉原のホテル・アクセス・チェックイン時間`,
      description,
    }
  }
  // Shops (ヨドバシ etc.) aren't event venues; name their actual category.
  const kind =
    spot.category === "イベント・ライブ" ? "イベント会場" : spot.category
  return {
    heading: `${spot.name}｜秋葉原の${kind}・アクセス`,
    title: `${spot.name}｜秋葉原の${kind}・アクセス・営業時間`,
    description,
  }
}

/**
 * Hand-written access text, else the straight-line distance from the station
 * so bulk-imported spots still answer "◯◯ アクセス".
 */
export const getSpotAccess = (spot: Spot): string | undefined => {
  if (spot.access) return spot.access
  const d = distanceFromStation(spot)
  return d == null ? undefined : `秋葉原駅から直線約${d}m`
}

/**
 * A cuisine needs enough places behind it to be worth its own page — one or
 * two entries makes a page with nothing on it. Everything below the bar still
 * appears on the main gourmet index.
 */
export const MIN_SPOTS_PER_CUISINE_PAGE = 5

/**
 * Genres people search by name even though few places serve them. They get a
 * page from three entries up, and must have their own intro in
 * lib/gourmet-guides.ts so the page isn't just a short list.
 */
const SMALL_CUISINE_PAGES = new Set([
  "korean",
  "unagi",
  "udon",
  "beef_bowl",
  "chicken",
  "fried_food",
  "bubble_tea",
])
const MIN_SPOTS_PER_SMALL_CUISINE_PAGE = 3

/** Gourmet spots of every tier — the source for the gourmet index pages. */
export const getGourmetSpots = (): Spot[] =>
  (spotsData as Spot[]).filter((s) => s.category === "グルメ・カフェ")

export const getSpotsByCuisine = (cuisine: string): Spot[] =>
  getGourmetSpots().filter((s) => s.cuisine?.includes(cuisine))

export const getAllCuisines = (): string[] =>
  Array.from(new Set(getGourmetSpots().flatMap((s) => s.cuisine ?? []))).sort()

/** Cuisines that get their own /spots/gourmet/[cuisine]/ page. */
export const getPagedCuisines = (): string[] =>
  getAllCuisines()
    .filter(
      (c) =>
        cuisineLabels[c] !== undefined &&
        getSpotsByCuisine(c).length >=
          (SMALL_CUISINE_PAGES.has(c)
            ? MIN_SPOTS_PER_SMALL_CUISINE_PAGE
            : MIN_SPOTS_PER_CUISINE_PAGE),
    )
    .sort((a, b) => getSpotsByCuisine(b).length - getSpotsByCuisine(a).length)

/** Gourmet spots tagged with the given sub-area — the source for /spots/gourmet/area/[area]/. */
export const getGourmetSpotsByArea = (area: string): Spot[] =>
  getGourmetSpots().filter((s) => s.tags?.includes(area))

/** Sub-areas that have at least one gourmet spot, most populous first. */
export const getPagedGourmetAreas = (): SpotArea[] =>
  spotAreas
    .filter((area) => getGourmetSpotsByArea(area).length > 0)
    .sort((a, b) => getGourmetSpotsByArea(b).length - getGourmetSpotsByArea(a).length)

/** JR Akihabara Station, Electric Town exit. */
export const AKIHABARA_STATION = { lat: 35.698383, lng: 139.773071 }

/**
 * Straight-line distance from Akihabara Station, in metres, rounded to 10m to
 * avoid implying more precision than a point-to-point measure deserves.
 *
 * Deliberately not converted to walking minutes: the Japanese convention for
 * "徒歩◯分" is road distance at 80m/min, and quoting a straight-line figure
 * that way would understate every entry. Pages label this as 直線距離.
 */
export const distanceFromStation = (spot: Spot): number | undefined =>
  distanceBetween(spot, AKIHABARA_STATION)

export const distanceBetween = (
  a: { lat?: number; lng?: number },
  b: { lat?: number; lng?: number }
): number | undefined => {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null)
    return undefined
  const meanLat = ((a.lat + b.lat) / 2) * (Math.PI / 180)
  const x = (a.lng - b.lng) * (Math.PI / 180) * Math.cos(meanLat)
  const y = (a.lat - b.lat) * (Math.PI / 180)
  const metres = Math.hypot(x, y) * 6371000
  return Math.round(metres / 10) * 10
}

/**
 * Detail-page spots of the same category, nearest first — "近くの◯◯" links
 * are what a visitor on a shop page actually wants, and they spread internal
 * links across the directory instead of always pointing at the first 8.
 */
export const getNearbySpots = (spot: Spot, limit = 8): Spot[] =>
  getDetailPageSpots()
    .filter((s) => s.slug !== spot.slug && s.category === spot.category)
    .map((s) => ({ s, d: distanceBetween(spot, s) ?? Infinity }))
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
    .map(({ s }) => s)

/**
 * Spots with their own page lead — they are the ones with an image, a written
 * description and related coverage. Everything else follows by how close it is
 * to the station, which is the most useful ordering for a directory.
 */
export const sortGourmetSpots = (spots: Spot[]): Spot[] =>
  [...spots].sort((a, b) => {
    const aLinkable = hasDetailPage(a) ? 0 : 1
    const bLinkable = hasDetailPage(b) ? 0 : 1
    if (aLinkable !== bLinkable) return aLinkable - bLinkable

    const aDist = distanceFromStation(a)
    const bDist = distanceFromStation(b)
    if (aDist != null && bDist != null && aDist !== bDist) return aDist - bDist
    if (aDist == null && bDist != null) return 1
    if (aDist != null && bDist == null) return -1

    return a.name.localeCompare(b.name, "ja")
  })

/** Named sub-areas within Akihabara that a spot's `tags` may include. */
export const spotAreas = [
  "電気街",
  "中央口",
  "昭和通り",
  "岩本町",
  "末広町",
  "パーツ街・ジャンク街",
  "UDX",
] as const

export type SpotArea = (typeof spotAreas)[number]

/** URL-safe slug for each area, used by /spots/area/[area]/. */
export const areaSlugs: Record<SpotArea, string> = {
  電気街: "electric-town",
  中央口: "chuo-guchi",
  昭和通り: "showa-dori",
  岩本町: "iwamotocho",
  末広町: "suehirocho",
  "パーツ街・ジャンク街": "parts-junk-district",
  UDX: "udx",
}

export const getAreaBySlug = (slug: string): SpotArea | undefined =>
  spotAreas.find((area) => areaSlugs[area] === slug)

/** Spots of every tier tagged with the given area — mirrors getGourmetSpots. */
export const getSpotsByArea = (area: string): Spot[] =>
  getAllSpots().filter((s) => s.tags?.includes(area))

/** Areas that have at least one tagged spot, most populous first. */
export const getPagedAreas = (): SpotArea[] =>
  spotAreas
    .filter((area) => getSpotsByArea(area).length > 0)
    .sort((a, b) => getSpotsByArea(b).length - getSpotsByArea(a).length)

export const getSpotByVenueName = (venue: string): Spot | undefined => {
  // Only tier A: an article linking to a tier B spot would 404.
  return getDetailPageSpots().find(
    (spot) =>
      venue.includes(spot.name) ||
      spot.name.includes(venue) ||
      spot.aliases?.some(
        (alias) => venue.includes(alias) || alias.includes(venue),
      ),
  )
}

/**
 * Same idea as getSpotByVenueName but for articles without an event.venue —
 * matches on a plain-text mention of the spot's name in the title/body so
 * closures, one-off news, etc. still link back to their spot page.
 */
export const getSpotForArticle = (article: {
  title: string
  content: string
  event?: { venue: string }
}): Spot | undefined => {
  if (article.event) {
    const bySpot = getSpotByVenueName(article.event.venue)
    if (bySpot) return bySpot
  }
  const text = `${article.title} ${article.content}`
  return getDetailPageSpots().find((spot) => {
    const names = [spot.name, ...(spot.aliases ?? [])]
    return names.some((name) => name.length >= 3 && text.includes(name))
  })
}

/** Detail-page spots in the shape the client-side site search uses. */
const toSearchable = (spot: Spot): SearchableSpot => {
  const cuisines = (spot.cuisine ?? []).map(getCuisineLabel)
  const image = getSpotImage(spot)
  return {
    slug: spot.slug,
    name: spot.name,
    category: spot.category,
    label: cuisines[0] ?? spot.category,
    ...(spot.access ? { access: spot.access } : {}),
    image: { src: image.src, alt: image.alt },
    names: normalizeQuery([spot.name, ...(spot.aliases ?? [])].join("\n")),
    text: normalizeQuery(
      [
        spot.category,
        ...cuisines,
        ...(spot.tags ?? []),
        ...(spot.menu?.items.map((item) => item.name) ?? []),
        spot.address ?? "",
        spot.description,
      ].join("\n"),
    ),
  }
}

export const getSearchableSpots = (): SearchableSpot[] =>
  getDetailPageSpots().map(toSearchable)
