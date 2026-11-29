import type { Article, Lang, Tag } from "lib/articles"
import { getTagEnName } from "lib/articles"
import {
  getAmazonProducts,
  getAmazonProductsFetchedAt,
  getAmazonSearchKeyword,
  getAmazonSearchUrl,
  getArticleWorkTags,
  isAmazonAffiliateEnabled,
} from "lib/amazon"

const copy: Record<
  Lang,
  {
    title: string
    heading: (name: string) => string
    linkLabel: (name: string) => string
    moreLabel: (name: string) => string
    priceNote: (fetchedAt: string) => string
    disclosure: string
  }
> = {
  ja: {
    title: "関連商品",
    heading: (name) => `「${name}」の関連商品`,
    linkLabel: (name) => `「${name}」の関連商品をAmazonで探す`,
    moreLabel: (name) => `「${name}」の商品をAmazonでもっと見る`,
    priceNote: (fetchedAt) =>
      `価格は${fetchedAt}時点のものです。最新の価格・在庫はAmazonでご確認ください。`,
    disclosure:
      "Amazonのアソシエイトとして、アキバLiveは適格販売により収入を得ています。",
  },
  en: {
    title: "Related Merchandise",
    heading: (name) => `"${name}" Merchandise`,
    linkLabel: (name) => `Shop "${name}" items on Amazon.co.jp`,
    moreLabel: (name) => `See more "${name}" items on Amazon.co.jp`,
    priceNote: (fetchedAt) =>
      `Prices as of ${fetchedAt} (JST). Check Amazon for current prices and availability.`,
    disclosure:
      "As an Amazon Associate, Akiba Live earns from qualifying purchases.",
  },
  zh: {
    title: "相关商品",
    heading: (name) => `「${name}」相关商品`,
    linkLabel: (name) => `在Amazon.co.jp查找「${name}」相关商品`,
    moreLabel: (name) => `在Amazon.co.jp查看更多「${name}」商品`,
    priceNote: (fetchedAt) =>
      `价格为${fetchedAt}（日本时间）时的信息，最新价格及库存请以Amazon为准。`,
    disclosure: "作为亚马逊联盟成员，Akiba Live 从符合条件的购买中获得收入。",
  },
}

const displayName = (tag: Tag, lang: Lang) =>
  lang === "ja" ? tag.name : getTagEnName(tag)

const formatFetchedAt = (iso: string) =>
  new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso))

type Props = {
  article: Article
  lang?: Lang
}

/**
 * 作品タグ付き記事に、その作品の関連商品（Amazon）を表示する。
 * ビルド時に取得した商品があれば商品カード、無ければ検索結果へのリンクを出す。
 */
export const AmazonWorkLinks = ({ article, lang = "ja" }: Props) => {
  if (!isAmazonAffiliateEnabled()) return null
  const workTags = getArticleWorkTags(article)
  if (workTags.length === 0) return null
  const t = copy[lang]
  const fetchedAt = getAmazonProductsFetchedAt()
  const hasPrice = workTags.some((tag) =>
    getAmazonProducts(tag.id).some((product) => product.price)
  )

  return (
    <section
      className="amazon-work-links"
      aria-labelledby="amazon-work-links-title"
    >
      <h2 id="amazon-work-links-title">{t.title}</h2>
      {workTags.map((tag) => {
        const name = displayName(tag, lang)
        const products = getAmazonProducts(tag.id)
        const searchUrl = getAmazonSearchUrl(getAmazonSearchKeyword(tag))

        if (products.length === 0) {
          return (
            <a
              key={tag.id}
              href={searchUrl}
              rel="sponsored noopener noreferrer"
              target="_blank"
              className="amazon-work-links__item"
            >
              {t.linkLabel(name)}
            </a>
          )
        }

        return (
          <div key={tag.id} className="amazon-work-links__group">
            {workTags.length > 1 && <h3>{t.heading(name)}</h3>}
            <ul className="amazon-work-links__products">
              {products.map((product) => (
                <li key={product.asin}>
                  <a
                    href={product.url}
                    rel="sponsored noopener noreferrer"
                    target="_blank"
                    className="amazon-work-links__product"
                  >
                    <img
                      src={product.image.url}
                      alt=""
                      width={product.image.width}
                      height={product.image.height}
                      loading="lazy"
                      decoding="async"
                    />
                    <span className="amazon-work-links__product-title">
                      {product.title}
                    </span>
                    {product.price && (
                      <span className="amazon-work-links__product-price">
                        {product.price}
                      </span>
                    )}
                  </a>
                </li>
              ))}
            </ul>
            <a
              href={searchUrl}
              rel="sponsored noopener noreferrer"
              target="_blank"
              className="amazon-work-links__more"
            >
              {t.moreLabel(name)}
            </a>
          </div>
        )
      })}
      {hasPrice && fetchedAt && (
        <p className="amazon-work-links__note">
          {t.priceNote(formatFetchedAt(fetchedAt))}
        </p>
      )}
      <p className="amazon-work-links__disclosure">{t.disclosure}</p>
    </section>
  )
}
