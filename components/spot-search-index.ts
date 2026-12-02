"use client"

import { useEffect, useState } from "react"
import type { SearchableSpot } from "lib/spot-search"

let cache: Promise<SearchableSpot[]> | undefined

const loadIndex = (): Promise<SearchableSpot[]> => {
  cache ??= fetch("/spot-search-index.json")
    .then((res) => (res.ok ? (res.json() as Promise<SearchableSpot[]>) : []))
    .catch(() => {
      cache = undefined
      return []
    })
  return cache
}

/**
 * The spot search index, fetched the first time `enabled` is true and shared
 * by every caller. Returns undefined while loading.
 */
export const useSpotSearchIndex = (
  enabled: boolean,
): SearchableSpot[] | undefined => {
  const [spots, setSpots] = useState<SearchableSpot[]>()
  useEffect(() => {
    if (!enabled || spots) return
    let active = true
    loadIndex().then((data) => {
      if (active) setSpots(data)
    })
    return () => {
      active = false
    }
  }, [enabled, spots])
  return spots
}
