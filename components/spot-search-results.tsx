"use client"

import Link from "next/link"
import { useState } from "react"
import { searchSpots, type SearchableSpot } from "lib/spot-search"
import { useStaticJson } from "./use-static-json"

const NO_SPOTS: SearchableSpot[] = []

const INITIAL_COUNT = 6

/**
 * Spots matching the site-search query, shown above the article results so
 * searching a shop or venue name ("UDX", "ラーメン") finds its page too.
 */
export function SpotSearchResults({ query }: { query: string }) {
  const [expandedFor, setExpandedFor] = useState("")
  const spots = useStaticJson("/spot-search-index.json", query !== "", NO_SPOTS)
  const results = spots ? searchSpots(spots, query) : []
  if (results.length === 0) return null

  const expanded = expandedFor === query
  const shown = expanded ? results : results.slice(0, INITIAL_COUNT)

  return (
    <section
      aria-labelledby="spot-search-title"
      style={{ marginBottom: "2rem" }}
    >
      <h2
        id="spot-search-title"
        style={{
          color: "#24312f",
          fontSize: "1.125rem",
          fontWeight: "700",
          margin: "0 0 1rem",
        }}
      >
        スポット・お店（{results.length}件）
      </h2>
      <ul className="spots-grid">
        {shown.map((spot) => (
          <li key={spot.slug}>
            <Link href={`/spots/${spot.slug}/`} className="spots-card">
              <figure className="spots-card__media">
                <img
                  src={spot.image.src}
                  alt={spot.image.alt}
                  loading="lazy"
                  decoding="async"
                />
              </figure>
              <div className="spots-card__body">
                <div className="article-card__tags">
                  <span className="article-card__tag">{spot.label}</span>
                </div>
                <h3 className="spots-card__name">{spot.name}</h3>
                {spot.access && (
                  <p className="spots-card__access">{spot.access}</p>
                )}
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {!expanded && results.length > INITIAL_COUNT && (
        <button
          type="button"
          className="pagination__btn"
          style={{ marginTop: "1rem" }}
          onClick={() => setExpandedFor(query)}
        >
          スポットをすべて表示（{results.length}件）
        </button>
      )}
    </section>
  )
}
