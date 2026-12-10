/**
 * Article helpers and types with no dependency on data/articles.json. Client
 * components import from here: anything imported from lib/articles pulls the
 * whole article dataset (5MB, every translation) into the browser bundle.
 */
import tagsData from "../data/tags.json"
import type { EditorComment } from "./editor-comment"

export type Lang = "ja" | "en" | "zh"
export type TranslatedLang = Exclude<Lang, "ja">

export type Tag = {
  id: number
  name: string
  nameEn?: string
  /** "work" = 作品・IP・アーティスト。/events/work/[id]/ の対象。 */
  kind?: "work"
  /** Amazon関連商品検索用キーワード。略称タグなどで name 以外を使いたい場合に指定。 */
  amazonKeyword?: string
  /** このタグが付いた記事に商品カードとして表示するAmazon商品。 */
  amazonItems?: AmazonItem[]
}

export type AmazonItem = {
  asin: string
  title: string
  /** 商品画像URL（m.media-amazon.com）。ウィジェット画像が出ない商品用 */
  image?: string
}

export const getAllTagsData = (): Tag[] => tagsData as Tag[]

export const getTagById = (id: number): Tag | undefined =>
  (tagsData as Tag[]).find((t) => t.id === id)

export const getTagEnName = (tag: Tag): string => tag.nameEn ?? tag.name

const SPECIAL_TAG_COLOR_CLASSES: Record<string, string> = {
  "アニメ": "tag--anime",
  "アイドル": "tag--idol",
  "コラボ": "tag--collab",
}

export const getTagColorClass = (name: string): string =>
  SPECIAL_TAG_COLOR_CLASSES[name] ?? ""

export type LocaleContent = {
  title: string
  summary: string
  content: string
}

export type Article = {
  id: number
  title: string
  seoTitle?: string
  slug: string
  summary: string
  content: string
  publishedAt: string
  tagIds: number[]
  en?: LocaleContent
  /** 簡体字中国語。 */
  zh?: LocaleContent
  image?: {
    src: string
    alt: string
    width?: number
    height?: number
    sourceLabel?: string
    sourceUrl?: string
    /** AdSenseでアダルト判定された画像。クリックするまでカバー表示する。 */
    sensitive?: boolean
  }
  sources?: {
    label: string
    url?: string
  }[]
  event?: {
    venue: string
    startDate: string
    endDate: string
    price: string
    reservation: boolean
    performer?: string
  }
  authorId?: number
  /** 編集部コメント。設定時のみ記事詳細ページに表示。 */
  editorComment?: EditorComment
}

export const getArticleTagNames = (article: Pick<Article, "tagIds">): string[] =>
  article.tagIds.map((id) => getTagById(id)?.name ?? "").filter(Boolean)

export const getLocalizedContent = (article: Article, lang: Lang): LocaleContent => {
  if (lang !== "ja" && article[lang]) return article[lang]
  return { title: article.title, summary: article.summary, content: article.content }
}

export const placeholderImage = {
  src: "/images/placeholder.jpg",
  alt: "アキバLiveの記事サムネイル",
  width: 1024,
  height: 683,
}

export type SensitiveImage = {
  src: string
  alt: string
  width?: number
  height?: number
}

// sensitive画像はHTML/OGP/フィードに実URLを出さず、クリック時のみ `sensitive` から表示する
export const getArticleImage = (
  article: Pick<Article, "image">,
): SensitiveImage & { sensitive?: SensitiveImage } => {
  const image = article.image
  if (!image) return placeholderImage
  const { src, alt, width, height, sensitive } = image
  if (sensitive)
    return { ...placeholderImage, sensitive: { src, alt, width, height } }
  return { src, alt, width, height }
}

export const formatDate = (date: string): string => date.replace(/-/g, ".")

/**
 * What list, card and map components need from an article: no body text, no
 * sources, and translations cut down to title and summary. Pages pass these
 * to client components instead of full articles.
 */
export type ArticleSummary = Pick<
  Article,
  "id" | "slug" | "title" | "summary" | "publishedAt" | "tagIds" | "image" | "event"
> & {
  en?: { title: string; summary: string }
  zh?: { title: string; summary: string }
  /** Venue street address from the article body (events only), for maps. */
  address?: string
}

/** The "- **住所**: ..." line event articles carry in their body. */
export const extractEventAddress = (content: string): string | undefined =>
  content.match(/- \*\*住所\*\*: ([^\n]+)/)?.[1]?.trim()

/** Drop image credit fields — cards only render the picture itself. */
const cardImage = ({
  src,
  alt,
  width,
  height,
  sensitive,
}: NonNullable<Article["image"]>): NonNullable<Article["image"]> => ({
  src,
  alt,
  ...(width ? { width } : {}),
  ...(height ? { height } : {}),
  ...(sensitive ? { sensitive } : {}),
})

export const toArticleSummary = (article: Article): ArticleSummary => {
  const address = article.event ? extractEventAddress(article.content) : undefined
  return {
    id: article.id,
    slug: article.slug,
    title: article.title,
    summary: article.summary,
    publishedAt: article.publishedAt,
    tagIds: article.tagIds,
    ...(article.image ? { image: cardImage(article.image) } : {}),
    ...(article.event ? { event: article.event } : {}),
    ...(article.en ? { en: { title: article.en.title, summary: article.en.summary } } : {}),
    ...(article.zh ? { zh: { title: article.zh.title, summary: article.zh.summary } } : {}),
    ...(address ? { address } : {}),
  }
}

export const getLocalizedSummary = (
  article: ArticleSummary,
  lang: Lang,
): { title: string; summary: string } =>
  (lang !== "ja" && article[lang]) || { title: article.title, summary: article.summary }

/** What the event calendar renders per event — it lists every event article. */
export type CalendarEvent = Pick<ArticleSummary, "id" | "slug" | "title" | "image"> & {
  event?: Pick<NonNullable<Article["event"]>, "venue" | "startDate" | "endDate">
}

export const toCalendarEvent = (article: Article): CalendarEvent => ({
  id: article.id,
  slug: article.slug,
  title: article.title,
  ...(article.image ? { image: cardImage(article.image) } : {}),
  ...(article.event
    ? {
        event: {
          venue: article.event.venue,
          startDate: article.event.startDate,
          endDate: article.event.endDate,
        },
      }
    : {}),
})

/** First and last day (YYYY-MM-DD) of the month `offset` months from `date`. */
const monthEdge = (date: string, offset: number, edge: "start" | "end") => {
  const [y, m] = date.split("-").map(Number)
  const d =
    edge === "start"
      ? new Date(Date.UTC(y, m - 1 + offset, 1))
      : new Date(Date.UTC(y, m + offset, 0))
  return d.toISOString().slice(0, 10)
}

/**
 * The months the calendar embeds in the page: last month through two months
 * ahead of `today` (YYYY-MM-DD). The site is rebuilt daily, so this always
 * covers what visitors open first; other months come from
 * /calendar-events.json on demand.
 */
export const getCalendarWindow = (today: string) => ({
  start: monthEdge(today, -1, "start"),
  end: monthEdge(today, 2, "end"),
})

export const isInCalendarWindow = (
  event: { startDate: string; endDate: string },
  window: { start: string; end: string },
) => event.startDate <= window.end && event.endDate >= window.start
