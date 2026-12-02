/**
 * The slice of a spot the site search needs on the client. Only spots with
 * a detail page are searchable — a result has to link somewhere.
 */
export type SearchableSpot = {
  slug: string
  name: string
  category: string
  /** Genre shown on the card, e.g. "ラーメン" or the category itself. */
  label: string
  access?: string
  image: { src: string; alt: string }
  /** Name and aliases, normalised — matched first and ranked highest. */
  names: string
  /** Everything else worth matching, normalised. */
  text: string
}

/**
 * Fold full-width/half-width and case so "ＵＤＸ", "udx" and "UDX" all match,
 * and drop whitespace so "やまと 式" still finds "やまと式".
 */
export const normalizeQuery = (value: string): string =>
  value.normalize("NFKC").toLowerCase().replace(/\s+/g, "")

/**
 * Every whitespace-separated term must match somewhere. Spots whose name
 * matches come first, so searching a shop name puts that shop on top.
 */
export const searchSpots = (
  spots: SearchableSpot[],
  query: string,
): SearchableSpot[] => {
  const terms = query
    .split(/\s+/)
    .map(normalizeQuery)
    .filter(Boolean)
  if (terms.length === 0) return []

  return spots
    .map((spot) => {
      let score = 0
      for (const term of terms) {
        if (spot.names.includes(term)) score += 2
        else if (spot.text.includes(term)) score += 1
        else return null
      }
      return { spot, score }
    })
    .filter((r): r is { spot: SearchableSpot; score: number } => r !== null)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.spot)
}
