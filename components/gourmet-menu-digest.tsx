import Link from "next/link"
import { cuisineMenuPatterns } from "lib/gourmet-guides"
import { formatMenuPrice, hasDetailPage, type Spot } from "lib/spots"

const MAX_SHOPS = 10
const ITEMS_PER_SHOP = 2

/**
 * "What do people eat here, and for how much" across a whole genre. Only shops
 * whose menu we hold appear, and genres with a pattern only show dishes that
 * belong to it — a ダーツバー's オムライス says nothing on the pizza page.
 */
export const GourmetMenuDigest = ({
  cuisine,
  label,
  spots,
}: {
  cuisine: string
  label: string
  spots: Spot[]
}) => {
  const pattern = cuisineMenuPatterns[cuisine]
  const rows = spots
    .filter(hasDetailPage)
    .map((spot) => ({
      spot,
      items: (spot.menu?.items ?? [])
        .filter((item) => !pattern || pattern.test(item.name))
        .slice(0, ITEMS_PER_SHOP),
    }))
    .filter((row) => row.items.length > 0)
    .slice(0, MAX_SHOPS)
  if (rows.length === 0) return null

  return (
    <section aria-labelledby="gourmet-menu-title">
      <h2
        id="gourmet-menu-title"
        style={{
          color: "#24312f",
          fontSize: "1.125rem",
          fontWeight: "700",
          margin: "2rem 0 1rem",
        }}
      >
        {label}の人気・定番メニューと価格
      </h2>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {rows.map(({ spot, items }) => (
          <li
            key={spot.id}
            style={{
              borderBottom: "1px solid rgba(96, 120, 111, 0.14)",
              padding: ".6rem 0",
              fontSize: ".9375rem",
              color: "#24312f",
            }}
          >
            <Link href={`/spots/${spot.slug}/`} style={{ color: "inherit", fontWeight: "700" }}>
              {spot.name}
            </Link>
            {items.map((item) => {
              const price = formatMenuPrice(item)
              return (
                <div
                  key={item.name}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: "1rem",
                    marginTop: ".25rem",
                  }}
                >
                  <span>{item.name}</span>
                  {price && (
                    <span style={{ whiteSpace: "nowrap" }}>
                      {price}
                      {spot.menu?.tax === "included" && "（税込）"}
                      {spot.menu?.tax === "excluded" && "（税別）"}
                    </span>
                  )}
                </div>
              )
            })}
          </li>
        ))}
      </ul>
      <p style={{ fontSize: ".75rem", color: "#8a6f63", margin: ".5rem 0 0" }}>
        メニューを確認できた店のみ、駅から近い順に掲載。出典と確認日は各店のページに記載しています。税表記のない価格は、税込・税別の区分を出典で確認できなかったものです。
      </p>
    </section>
  )
}
