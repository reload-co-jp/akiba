"use client"

import { useEffect, useState } from "react"

const cache = new Map<string, Promise<unknown>>()

const load = <T,>(url: string, fallback: T): Promise<T> => {
  let pending = cache.get(url) as Promise<T> | undefined
  if (!pending) {
    pending = fetch(url)
      .then((res) => (res.ok ? (res.json() as Promise<T>) : fallback))
      .catch(() => {
        cache.delete(url)
        return fallback
      })
    cache.set(url, pending)
  }
  return pending
}

/**
 * A JSON file generated at build time (e.g. /article-index.json), fetched the
 * first time `enabled` is true and shared by every caller on the page.
 * Returns undefined until it has loaded.
 */
export const useStaticJson = <T,>(
  url: string,
  enabled: boolean,
  fallback: T,
): T | undefined => {
  const [data, setData] = useState<T>()
  useEffect(() => {
    if (!enabled || data) return
    let active = true
    load(url, fallback).then((value) => {
      if (active) setData(value)
    })
    return () => {
      active = false
    }
  }, [url, enabled, data, fallback])
  return data
}
