// Amazon Creators API の SearchItems で作品タグごとの関連商品を取得し、
// tmp/amazon-products.json に書き出す。記事ページはビルド時にこのファイルを読む。
//
// 必要な環境変数（未設定なら何もせず終了し、記事側は検索リンクにフォールバックする）:
//   AMAZON_CREATORS_CREDENTIAL_ID     Creators API の Credential ID
//   AMAZON_CREATORS_CREDENTIAL_SECRET Creators API の Credential Secret
// 任意:
//   NEXT_PUBLIC_AMAZON_ASSOCIATE_TAG  トラッキングID（既定: kixixixixi00-22）
//   AMAZON_CREATORS_TOKEN_URL         トークンURL（既定: v3.3 / FE リージョン）

/* global process, console, setTimeout */
import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const outputPath = path.join(root, "tmp", "amazon-products.json")

const credentialId = process.env.AMAZON_CREATORS_CREDENTIAL_ID?.trim()
const credentialSecret = process.env.AMAZON_CREATORS_CREDENTIAL_SECRET?.trim()
const partnerTag = (
  process.env.NEXT_PUBLIC_AMAZON_ASSOCIATE_TAG ?? "kixixixixi00-22"
).trim()
const tokenUrl =
  process.env.AMAZON_CREATORS_TOKEN_URL?.trim() ||
  "https://api.amazon.co.jp/auth/o2/token"
const searchUrl = "https://creatorsapi.amazon/catalog/v1/searchItems"
const marketplace = "www.amazon.co.jp"
const itemCount = 4
// 初期レート制限は 1 TPS
const requestIntervalMs = 1100

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const getAccessToken = async () => {
  const res = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "client_credentials",
      client_id: credentialId,
      client_secret: credentialSecret,
      scope: "creatorsapi::default",
    }),
  })
  if (!res.ok) {
    throw new Error(`token request failed: ${res.status} ${await res.text()}`)
  }
  const json = await res.json()
  return json.access_token
}

const toProduct = (item) => {
  const image = item.images?.primary?.medium
  const listing = item.offersV2?.listings?.[0]
  const title = item.itemInfo?.title?.displayValue
  if (!item.detailPageURL || !title || !image?.url) return undefined
  return {
    asin: item.asin,
    title,
    url: item.detailPageURL,
    image: { url: image.url, width: image.width, height: image.height },
    price: listing?.price?.money?.displayAmount,
  }
}

const searchItems = async (token, keywords) => {
  const res = await fetch(searchUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-marketplace": marketplace,
    },
    body: JSON.stringify({
      partnerTag,
      marketplace,
      keywords,
      itemCount,
      resources: [
        "itemInfo.title",
        "images.primary.medium",
        "offersV2.listings.price",
      ],
    }),
  })
  if (!res.ok) {
    throw new Error(`searchItems failed: ${res.status} ${await res.text()}`)
  }
  const json = await res.json()
  return (json.searchResult?.items ?? []).map(toProduct).filter(Boolean)
}

const main = async () => {
  if (!credentialId || !credentialSecret || !partnerTag) {
    console.log(
      "[amazon] Creators API credentials not set; skipping product fetch."
    )
    return
  }

  const tags = JSON.parse(
    await readFile(path.join(root, "data", "tags.json"), "utf8")
  )
  const workTags = tags.filter((tag) => tag.kind === "work")

  // 取得に失敗しても前回の結果やビルド自体は壊さない
  const products = {}
  let token
  try {
    token = await getAccessToken()
  } catch (error) {
    console.warn(`[amazon] ${error.message}`)
    return
  }

  for (const [i, tag] of workTags.entries()) {
    const keyword = tag.amazonKeyword ?? tag.name
    try {
      const items = await searchItems(token, keyword)
      if (items.length > 0) products[tag.id] = items
    } catch (error) {
      console.warn(`[amazon] ${tag.name}: ${error.message}`)
    }
    if (i < workTags.length - 1) await sleep(requestIntervalMs)
  }

  await mkdir(path.dirname(outputPath), { recursive: true })
  await writeFile(
    outputPath,
    `${JSON.stringify({ fetchedAt: new Date().toISOString(), products }, null, 2)}\n`
  )
  console.log(
    `[amazon] Saved products for ${Object.keys(products).length}/${workTags.length} work tags.`
  )
}

await main()
