import Link from "next/link"
import { getPagedGuides, getSpotsByGuide } from "lib/spot-guides"

/** Chips linking every /spots/guide/ page, so each one links to the rest. */
export const SpotGuideNav = ({ current }: { current?: string }) => (
  <nav aria-label="目的別ガイド" className="spots-areas">
    {getPagedGuides()
      .filter((guide) => guide.slug !== current)
      .map((guide) => (
        <Link
          key={guide.slug}
          href={`/spots/guide/${guide.slug}/`}
          className="gourmet-cuisine-nav__link"
        >
          {guide.label}
          <span className="gourmet-cuisine-nav__count">
            {getSpotsByGuide(guide).length}
          </span>
        </Link>
      ))}
  </nav>
)
