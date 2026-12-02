import { Suspense } from "react"
import { getAllArticles } from "lib/articles"
import { getSearchableSpots } from "lib/spots"
import { SearchResults } from "./search-results"

export const metadata = {
  title: "記事・スポットを検索",
  description: "アキバLiveの記事と秋葉原のスポット・お店をキーワードで検索",
  alternates: { canonical: "/search/" },
  robots: { index: false },
}

const Page = () => {
  const articles = getAllArticles()

  return (
    <section style={{ margin: "0 auto", maxWidth: "1080px" }}>
      <div className="home-articles__header">
        <p className="home-articles__kicker">Search</p>
        <h1 className="home-articles__title">記事・スポットを検索</h1>
      </div>
      <Suspense fallback={null}>
        <SearchResults articles={articles} spots={getSearchableSpots()} />
      </Suspense>
    </section>
  )
}

export default Page
