import { getAllArticles, toCalendarEvent } from "lib/articles"

export const dynamic = "force-static"

/**
 * Every event for the event calendar. Calendar pages embed only the months
 * around today and fetch this when the visitor browses further.
 */
export const GET = () =>
  Response.json(
    getAllArticles()
      .filter((a) => a.event != null)
      .map(toCalendarEvent),
  )
