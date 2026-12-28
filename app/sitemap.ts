import type { MetadataRoute } from "next"
import {
  getAllArticles,
  getAllAuthors,
  getAllMonths,
  getAllTags,
  getArticleImage,
  getArticlePublishedDate,
  getArticlesByAuthorId,
  getArticlesByMonth,
  getArticlesByTagId,
  type Article,
} from "lib/articles"
import {
  areaSlugs,
  getDetailPageSpots,
  getPagedAreas,
  getPagedCuisines,
  getPagedGourmetAreas,
} from "lib/spots"
import { getPagedScenes } from "lib/gourmet"
import { getPagedGuides } from "lib/spot-guides"
import { absoluteUrl } from "lib/site"
import { getVenueLandingSpots, getWorkLandingTags } from "lib/event-landings"

export const dynamic = "force-static"

const articleAlternates = (article: Article) => ({
  ja: absoluteUrl(`/articles/${article.slug}/`),
  ...(article.en && { en: absoluteUrl(`/en/articles/${article.slug}/`) }),
  ...(article.zh && { "zh-Hans": absoluteUrl(`/zh/articles/${article.slug}/`) }),
  "x-default": absoluteUrl(`/articles/${article.slug}/`),
})

export default function sitemap(): MetadataRoute.Sitemap {
  const articles = getAllArticles()
  const latestDate = new Date(
    Math.max(...articles.map((a) => getArticlePublishedDate(a).getTime())),
  )
  const months = getAllMonths()
  const spots = getDetailPageSpots()
  const cuisines = getPagedCuisines()
  const tags = getAllTags()

  return [
    { url: absoluteUrl("/"), lastModified: latestDate, changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/articles/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/akiba-today/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.95 },
    { url: absoluteUrl("/events/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.7 },
    { url: absoluteUrl("/events/today/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/events/tomorrow/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.85 },
    { url: absoluteUrl("/events/this-week/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/events/this-weekend/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/events/monthly/"), lastModified: latestDate, changeFrequency: "weekly", priority: 0.7 },
    { url: absoluteUrl("/events/collab-cafe/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/events/popup/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/events/vtuber/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/events/signing/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/events/anime/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/events/game/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/events/exhibition/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/events/free/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/events/live/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/events/calendar/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.7 },
    { url: absoluteUrl("/en/events/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.6 },
    { url: absoluteUrl("/en/events/today/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.7 },
    { url: absoluteUrl("/en/events/this-week/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.6 },
    { url: absoluteUrl("/en/events/monthly/"), lastModified: latestDate, changeFrequency: "weekly", priority: 0.6 },
    { url: absoluteUrl("/en/events/collab-cafe/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.6 },
    { url: absoluteUrl("/en/events/popup/"), lastModified: latestDate, changeFrequency: "daily", priority: 0.6 },
    { url: absoluteUrl("/spots/"), lastModified: latestDate, changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteUrl("/spots/gourmet/"), lastModified: latestDate, changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteUrl("/about/"), changeFrequency: "monthly", priority: 0.6 },
    { url: absoluteUrl("/terms/"), changeFrequency: "monthly", priority: 0.3 },
    { url: absoluteUrl("/privacy/"), changeFrequency: "monthly", priority: 0.3 },
    { url: absoluteUrl("/articles/month/"), lastModified: latestDate, changeFrequency: "monthly", priority: 0.6 },
    ...months.map(({ month }) => {
      const monthArticles = getArticlesByMonth(month)
      const monthLatest = new Date(
        Math.max(...monthArticles.map((a) => getArticlePublishedDate(a).getTime())),
      )
      return {
        url: absoluteUrl(`/articles/month/${month}/`),
        lastModified: monthLatest,
        changeFrequency: "monthly" as const,
        priority: 0.7,
      }
    }),
    ...articles.map((article) => ({
      url: absoluteUrl(`/articles/${article.slug}/`),
      lastModified: getArticlePublishedDate(article),
      changeFrequency: "weekly" as const,
      priority: 0.8,
      images: [absoluteUrl(getArticleImage(article).src)],
      ...(article.en || article.zh
        ? { alternates: { languages: articleAlternates(article) } }
        : {}),
    })),
    ...(["en", "zh"] as const).flatMap((lang) =>
      articles
        .filter((a) => a[lang])
        .map((article) => ({
          url: absoluteUrl(`/${lang}/articles/${article.slug}/`),
          lastModified: getArticlePublishedDate(article),
          changeFrequency: "weekly" as const,
          priority: 0.8,
          images: [absoluteUrl(getArticleImage(article).src)],
          alternates: { languages: articleAlternates(article) },
        })),
    ),
    ...spots.map((spot) => ({
      url: absoluteUrl(`/spots/${spot.slug}/`),
      ...(spot.lastVerified ? { lastModified: spot.lastVerified } : {}),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    { url: absoluteUrl("/events/venue/"), lastModified: latestDate, changeFrequency: "weekly", priority: 0.7 },
    { url: absoluteUrl("/events/work/"), lastModified: latestDate, changeFrequency: "weekly", priority: 0.7 },
    ...getVenueLandingSpots().map((spot) => ({
      url: absoluteUrl(`/events/venue/${spot.slug}/`),
      lastModified: latestDate,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...getWorkLandingTags().map((tag) => ({
      url: absoluteUrl(`/events/work/${tag.id}/`),
      lastModified: latestDate,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...getPagedGuides().map((guide) => ({
      url: absoluteUrl(`/spots/guide/${guide.slug}/`),
      changeFrequency: "weekly" as const,
      priority: 0.75,
    })),
    ...getPagedScenes().map((scene) => ({
      url: absoluteUrl(`/spots/gourmet/scene/${scene.slug}/`),
      changeFrequency: "weekly" as const,
      priority: 0.75,
    })),
    ...getPagedGourmetAreas().map((area) => ({
      url: absoluteUrl(`/spots/gourmet/area/${areaSlugs[area]}/`),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...getPagedAreas().map((area) => ({
      url: absoluteUrl(`/spots/area/${areaSlugs[area]}/`),
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    ...cuisines.map((cuisine) => ({
      url: absoluteUrl(`/spots/gourmet/${cuisine}/`),
      changeFrequency: "weekly" as const,
      priority: 0.75,
    })),
    ...tags.map((tag) => {
      const tagArticles = getArticlesByTagId(tag.id)
      const tagLatest =
        tagArticles.length > 0
          ? new Date(Math.max(...tagArticles.map((a) => getArticlePublishedDate(a).getTime())))
          : undefined
      return {
        url: absoluteUrl(`/tags/${tag.id}/`),
        ...(tagLatest ? { lastModified: tagLatest } : {}),
        changeFrequency: "weekly" as const,
        priority: 0.6,
      }
    }),
    ...getAllAuthors().map((author) => {
      const authorArticles = getArticlesByAuthorId(author.id)
      const authorLatest =
        authorArticles.length > 0
          ? new Date(Math.max(...authorArticles.map((a) => getArticlePublishedDate(a).getTime())))
          : undefined
      return {
        url: absoluteUrl(`/authors/${author.id}/`),
        ...(authorLatest ? { lastModified: authorLatest } : {}),
        changeFrequency: "weekly" as const,
        priority: 0.7,
      }
    }),
  ]
}
