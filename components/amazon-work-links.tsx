import type { Article, Lang, Tag } from "lib/articles"
import { getTagEnName } from "lib/articles"
import {
  getAmazonImageUrl,
  getArticleAmazonItems,
  getAmazonProductUrl,
  getAmazonSearchKeyword,
  getAmazonSearchUrl,
  getArticleWorkTags,
  isAmazonAffiliateEnabled,
} from "lib/amazon"

const copy: Record<
  Lang,
  {
    title: string
    linkLabel: (name: string) => string
    buy: string
    disclosure: string
  }
> = {
  ja: {
    title: "関連商品",
    linkLabel: (name) => `「${name}」の関連商品をAmazonで探す`,
    buy: "Amazonで見る",
    disclosure:
      "Amazonのアソシエイトとして、アキバLiveは適格販売により収入を得ています。",
  },
  en: {
    title: "Related Merchandise",
    linkLabel: (name) => `Shop "${name}" items on Amazon.co.jp`,
    buy: "View on Amazon",
    disclosure:
      "As an Amazon Associate, Akiba Live earns from qualifying purchases.",
  },
  zh: {
    title: "相关商品",
    linkLabel: (name) => `在Amazon.co.jp查找「${name}」相关商品`,
    buy: "在Amazon查看",
    disclosure: "作为亚马逊联盟成员，Akiba Live 从符合条件的购买中获得收入。",
  },
}

const displayName = (tag: Tag, lang: Lang) =>
  lang === "ja" ? tag.name : getTagEnName(tag)

type Props = {
  article: Article
  lang?: Lang
}

/**
 * 記事のタグに紐づく amazonItems を商品カードで、作品タグ付き記事はその作品の関連商品（Amazon検索）への
 * アフィリエイトリンクを表示する。
 */
export const AmazonWorkLinks = ({ article, lang = "ja" }: Props) => {
  if (!isAmazonAffiliateEnabled()) return null
  const items = getArticleAmazonItems(article)
  const workTags = getArticleWorkTags(article)
  if (items.length === 0 && workTags.length === 0) return null
  const t = copy[lang]

  return (
    <section
      className="amazon-work-links"
      aria-labelledby="amazon-work-links-title"
    >
      <h2 id="amazon-work-links-title">{t.title}</h2>
      {items.length > 0 && (
        <ul className="amazon-product-cards">
          {items.map((item) => (
            <li key={item.asin}>
              <a
                href={getAmazonProductUrl(item.asin)}
                rel="sponsored noopener noreferrer"
                target="_blank"
                className="amazon-product-card"
              >
                <img
                  src={item.image ?? getAmazonImageUrl(item.asin)}
                  alt=""
                  loading="lazy"
                  className="amazon-product-card__image"
                />
                <span className="amazon-product-card__title">{item.title}</span>
                <span className="amazon-product-card__button">{t.buy}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <ul className="amazon-work-links__list">
        {workTags.map((tag) => (
          <li key={tag.id}>
            <a
              href={getAmazonSearchUrl(getAmazonSearchKeyword(tag))}
              rel="sponsored noopener noreferrer"
              target="_blank"
              className="amazon-work-links__item"
            >
              {t.linkLabel(displayName(tag, lang))}
            </a>
          </li>
        ))}
      </ul>
      <p className="amazon-work-links__disclosure">{t.disclosure}</p>
    </section>
  )
}
