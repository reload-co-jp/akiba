import { getAllArticles, toArticleSummary } from "lib/articles"

export const dynamic = "force-static"

/**
 * Every article as a list item (no body, event or address), newest first.
 * The article list and site search fetch it only when the visitor filters,
 * searches or pages past the first screen, so it stays out of their HTML.
 */
export const GET = () =>
  Response.json(
    getAllArticles().map((article) => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { event, address, ...item } = toArticleSummary(article)
      return item
    }),
  )
