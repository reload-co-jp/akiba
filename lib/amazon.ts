import { getTagById, type Article, type Tag } from "./articles"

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

/** 記事が扱う作品（kind: "work" のタグ）。 */
export const getArticleWorkTags = (article: Article): Tag[] =>
  article.tagIds
    .map((tid) => getTagById(tid))
    .filter((tag): tag is Tag => tag?.kind === "work")
