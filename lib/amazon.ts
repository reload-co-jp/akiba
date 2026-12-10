import { getTagById, type AmazonItem, type Article, type Tag } from "./articles"

/**
 * AmazonアソシエイトのトラッキングID。
 * NEXT_PUBLIC_AMAZON_ASSOCIATE_TAG で上書き可能。空文字にするとリンクを表示しない。
 */
export const amazonAssociateTag = (
  process.env.NEXT_PUBLIC_AMAZON_ASSOCIATE_TAG ?? "kixixixixi00-22"
).trim()

export const isAmazonAffiliateEnabled = () => amazonAssociateTag !== ""

export const getAmazonSearchKeyword = (tag: Tag): string =>
  tag.amazonKeyword ?? tag.name

/** Amazon.co.jp の検索結果ページへのアフィリエイトリンク。 */
export const getAmazonSearchUrl = (keyword: string): string => {
  const params = new URLSearchParams({ k: keyword, tag: amazonAssociateTag })
  return `https://www.amazon.co.jp/s?${params.toString()}`
}

/** Amazon.co.jp の商品ページへのアフィリエイトリンク。 */
export const getAmazonProductUrl = (asin: string): string =>
  `https://www.amazon.co.jp/dp/${asin}?tag=${encodeURIComponent(amazonAssociateTag)}`

/** アソシエイト公式の商品画像ウィジェット。PA-APIなしでASINから画像を出せる。 */
export const getAmazonImageUrl = (asin: string): string => {
  const params = new URLSearchParams({
    _encoding: "UTF8",
    ASIN: asin,
    Format: "_SL250_",
    ID: "AsinImage",
    MarketPlace: "JP",
    ServiceVersion: "20070822",
    WS: "1",
    tag: amazonAssociateTag,
    language: "ja_JP",
  })
  return `https://ws-fe.amazon-adsystem.com/widgets/q?${params.toString()}`
}

/** 記事が扱う作品（kind: "work" のタグ）。 */
export const getArticleWorkTags = (article: Article): Tag[] =>
  article.tagIds
    .map((tid) => getTagById(tid))
    .filter((tag): tag is Tag => tag?.kind === "work")

/** 記事の全タグに紐づくAmazon商品（ASIN重複は除く）。 */
export const getArticleAmazonItems = (article: Article): AmazonItem[] => {
  const items = article.tagIds.flatMap((tid) => getTagById(tid)?.amazonItems ?? [])
  return items.filter((item, i) => items.findIndex((x) => x.asin === item.asin) === i)
}
