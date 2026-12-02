"use client"

import SensitiveImg from "components/sensitive-img"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { SpotSearchResults } from "components/spot-search-results"
import { useStaticJson } from "components/use-static-json"
import { searchSpots, type SearchableSpot } from "lib/spot-search"
import type { ArticleSummary } from "lib/article-utils"
import { formatDate, getArticleImage, getArticleTagNames, getTagById, getTagColorClass } from "lib/article-utils"

const NO_ARTICLES: ArticleSummary[] = []
const NO_SPOTS: SearchableSpot[] = []

export function SearchResults() {
  const searchParams = useSearchParams()
  const q = searchParams.get("q")?.trim() ?? ""
  const articles = useStaticJson("/article-index.json", q !== "", NO_ARTICLES)
  const spots = useStaticJson("/spot-search-index.json", q !== "", NO_SPOTS)
  const loading = q !== "" && (!articles || !spots)

  const results = q && articles
    ? articles.filter(
        (a) =>
          a.title.includes(q) ||
          a.summary.includes(q) ||
          getArticleTagNames(a).some((t) => t.includes(q)),
      )
    : []

  return (
    <>
      {q && (
        <p className="article-filter-status">
          {loading ? `「${q}」を検索中…` : `「${q}」の検索結果: 記事${results.length}件`}
        </p>
      )}
      {!q && <p style={{ color: "#8a6f63" }}>キーワードを入力してください。</p>}
      {q && <SpotSearchResults query={q} />}
      {q && spots && results.length === 0 && searchSpots(spots, q).length === 0 && (
        <p style={{ color: "#8a6f63" }}>該当する記事・スポットが見つかりませんでした。</p>
      )}
      <ul className="article-list">
        {results.map((article) => {
          const image = getArticleImage(article)
          return (
            <li key={article.id}>
              <Link href={`/articles/${article.slug}/`} className="article-card-link">
                <article className="article-card">
                  <SensitiveImg
              sensitive={image.sensitive}
                    src={image.src}
                    alt={image.alt}
                    width={image.width}
                    height={image.height}
                    className="article-card__image"
                    loading="lazy"
                    decoding="async"
                  />
                  <div className="article-card__body">
                    <div className="article-card__tags">
                      {article.tagIds.map((tid) => {
                        const t = getTagById(tid)
                        return t ? <span key={tid} className={`article-card__tag ${getTagColorClass(t.name)}`}>{t.name}</span> : null
                      })}
                    </div>
                    <h2 className="article-card__title">{article.title}</h2>
                    <p className="article-card__summary">{article.summary}</p>
                    <time className="article-card__date" dateTime={article.publishedAt}>
                      {formatDate(article.publishedAt)}
                    </time>
                  </div>
                </article>
              </Link>
            </li>
          )
        })}
      </ul>
    </>
  )
}
