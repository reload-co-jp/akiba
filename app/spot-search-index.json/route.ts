import { getSearchableSpots } from "lib/spots"

export const dynamic = "force-static"

/**
 * The site-search spot index, built once at export time. Search pages fetch
 * it only when a query is entered, so it stays out of their HTML.
 */
export const GET = () => Response.json(getSearchableSpots())
