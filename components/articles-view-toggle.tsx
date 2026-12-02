"use client"

import SensitiveImg from "components/sensitive-img"
import { useState, Fragment } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import type { ArticleSummary } from "lib/article-utils"
import {
  formatDate,
  getArticleImage,
  getArticleTagNames,
  getLocalizedSummary,
  getTagById,
  getTagColorClass,
} from "lib/article-utils"
import { useLang } from "./language-provider"
import AdsenseFluidAd from "./adsense-fluid-ad"
import { SpotSearchResults } from "./spot-search-results"
import { useStaticJson } from "./use-static-json"

const ITEMS_PER_PAGE = 50
const NO_ARTICLES: ArticleSummary[] = []

export function ArticlesViewToggle({
  articles: initialArticles,
  totalCount,
}: {
  /**
   * Articles to show. With `totalCount`, this is only the first page and
   * the full list is fetched from /article-index.json once the visitor
   * searches, filters by tag or pages forward.
   */
  articles: ArticleSummary[]
  totalCount?: number
}) {
  const searchParams = useSearchParams()
  const { lang } = useLang()
  const selectedTag = searchParams.get("tag")
  const [view, setView] = useState<"grid" | "list">("list")
  const [searchQuery, setSearchQuery] = useState(
    searchParams.get("q")?.trim() ?? ""
  )
  const [pagination, setPagination] = useState({ filterKey: "", page: 1 })

  const q = searchQuery.trim()
  const isPartial = totalCount != null && totalCount > initialArticles.length
  const [wantsAll, setWantsAll] = useState(false)
  const fullIndex = useStaticJson(
    "/article-index.json",
    isPartial && (wantsAll || q !== "" || selectedTag != null),
    NO_ARTICLES,
  )
  const articles = isPartial ? (fullIndex ?? initialArticles) : initialArticles
  const loading = isPartial && !fullIndex && (q !== "" || selectedTag != null)
  const visibleArticles = articles.filter((article) => {
    const tagMatch = selectedTag
      ? article.tagIds.some((id) => getTagById(id)?.name === selectedTag)
      : true
    const searchMatch = q
      ? article.title.includes(q) ||
        article.summary.includes(q) ||
        getArticleTagNames(article).some((t) => t.includes(q))
      : true
    return tagMatch && searchMatch
  })

  const filterKey = `${q}\u0000${selectedTag ?? ""}`
  const page = pagination.filterKey === filterKey ? pagination.page : 1
  const setPage = (getNextPage: (page: number) => number) => {
    setPagination((current) => {
      const currentPage = current.filterKey === filterKey ? current.page : 1
      return { filterKey, page: getNextPage(currentPage) }
    })
  }
  const unfiltered = q === "" && selectedTag == null
  const totalPages = Math.ceil(
    (unfiltered && totalCount != null ? totalCount : visibleArticles.length) /
      ITEMS_PER_PAGE
  )
  const pageLoading = isPartial && !fullIndex && page > 1
  const pagedArticles = visibleArticles.slice(
    (page - 1) * ITEMS_PER_PAGE,
    page * ITEMS_PER_PAGE
  )

  return (
    <>
      <form
        style={{ marginBottom: "1.5rem" }}
        onSubmit={(e) => e.preventDefault()}
      >
        <input
          type="search"
          className="search-form__input"
          placeholder="キーワードで絞り込む"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value)
            setPagination({
              filterKey: `${e.target.value.trim()}\u0000${selectedTag ?? ""}`,
              page: 1,
            })
          }}
          aria-label="記事・スポットを検索"
        />
      </form>
      {(selectedTag || q) && (
        <div className="article-filter-status">
          {selectedTag && <span>「{selectedTag}」の記事</span>}
          {q && (
            <span>
              {loading
                ? `「${q}」を検索中…`
                : `「${q}」の検索結果: 記事${visibleArticles.length}件`}
            </span>
          )}
          <Link
            href="/articles/"
            className="article-filter-status__reset"
            onClick={() => setSearchQuery("")}
          >
            すべて表示
          </Link>
        </div>
      )}
      {q && <SpotSearchResults query={q} />}
      <div className="articles-view-toggle">
        <button
          className={`articles-view-toggle__btn${view === "grid" ? " articles-view-toggle__btn--active" : ""}`}
          onClick={() => setView("grid")}
          aria-label="グリッド表示"
          aria-pressed={view === "grid"}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="currentColor"
            aria-hidden="true"
          >
            <rect x="1" y="1" width="6" height="6" rx="1" />
            <rect x="9" y="1" width="6" height="6" rx="1" />
            <rect x="1" y="9" width="6" height="6" rx="1" />
            <rect x="9" y="9" width="6" height="6" rx="1" />
          </svg>
        </button>
        <button
          className={`articles-view-toggle__btn${view === "list" ? " articles-view-toggle__btn--active" : ""}`}
          onClick={() => setView("list")}
          aria-label="リスト表示"
          aria-pressed={view === "list"}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="currentColor"
            aria-hidden="true"
          >
            <rect x="1" y="2" width="14" height="2" rx="1" />
            <rect x="1" y="7" width="14" height="2" rx="1" />
            <rect x="1" y="12" width="14" height="2" rx="1" />
          </svg>
        </button>
      </div>
      {pageLoading && (
        <p style={{ color: "#8a6f63" }} role="status">
          記事を読み込み中…
        </p>
      )}
      <ul
        className={`article-list${view === "list" ? " article-list--list" : ""}`}
      >
        {pagedArticles.map((article, i) => {
          const localized = getLocalizedSummary(article, lang)
          const image = getArticleImage(article)
          return (
            <Fragment key={article.id}>
              <li>
                <Link
                  href={`/articles/${article.slug}/`}
                  className="article-card-link"
                >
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
                          return t ? (
                            <span
                              key={tid}
                              className={`article-card__tag ${getTagColorClass(t.name)}`}
                            >
                              {t.name}
                            </span>
                          ) : null
                        })}
                      </div>
                      <h2 className="article-card__title">{localized.title}</h2>
                      <p className="article-card__summary">
                        {localized.summary}
                      </p>
                      <time
                        className="article-card__date"
                        dateTime={article.publishedAt}
                      >
                        {formatDate(article.publishedAt)}
                      </time>
                    </div>
                  </article>
                </Link>
              </li>
              {i % 10 === 9 && (
                <li>
                  <AdsenseFluidAd />
                </li>
              )}
            </Fragment>
          )
        })}
      </ul>
      {totalPages > 1 && (
        <nav className="pagination" aria-label="ページナビゲーション">
          <button
            className="pagination__btn"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            aria-label="前のページ"
          >
            ‹ 前へ
          </button>
          <span className="pagination__info">
            {page} / {totalPages}
          </span>
          <button
            className="pagination__btn"
            onClick={() => {
              setWantsAll(true)
              setPage((p) => Math.min(totalPages, p + 1))
            }}
            disabled={page === totalPages}
            aria-label="次のページ"
          >
            次へ ›
          </button>
        </nav>
      )}
    </>
  )
}
