import { absoluteUrl } from "./site"
import {
  distanceFromStation,
  getCuisineLabel,
  getGourmetSpots,
  hasDetailPage,
  sortGourmetSpots,
  type Spot,
} from "./spots"

/**
 * Time ranges ("11:00〜14:00", "17:00〜翌1:00", "Mo-Fr 07:00-22:00") pulled
 * out of a free-text `hours` string, in minutes from midnight. A range that
 * ends past midnight gets 24h added to its end so "closes after midnight" is
 * simply `end >= 1440`.
 */
export const parseHourRanges = (hours?: string): [number, number][] => {
  if (!hours) return []
  const re =
    /(\d{1,2})[:：](\d{2})\s*[〜~～\-–]\s*(翌)?\s*(\d{1,2})[:：](\d{2})/g
  return [...hours.matchAll(re)].map(([, sh, sm, next, eh, em]) => {
    const start = Number(sh) * 60 + Number(sm)
    let end = Number(eh) * 60 + Number(em)
    if (next || end <= start) end += 24 * 60
    return [start, end]
  })
}

const isOpenAllDay = (hours?: string) => !!hours && /24時間|24\/7/.test(hours)

/** Nightlife venues — not what someone searching for a meal wants listed. */
const NIGHTLIFE = new Set(["girls_bar", "concept_cafe"])

/** Drinks-and-dessert places that don't serve a proper meal. */
const NON_MEAL = new Set([
  ...NIGHTLIFE,
  "bar",
  "cafe",
  "maid_cafe",
  "cat_cafe",
  "collab_cafe",
  "sweets",
])

/** Genres where eating alone is the norm — counters, quick turnover. */
const SOLO_FRIENDLY = new Set([
  "ramen",
  "noodle",
  "soba",
  "udon",
  "toshomen",
  "curry",
  "beef_bowl",
  "donburi",
  "tonkatsu",
  "kebab",
  "burger",
  "gyoza",
])

const hasAny = (spot: Spot, keys: Set<string>) =>
  (spot.cuisine ?? []).some((c) => keys.has(c))

const servesMeals = (spot: Spot) =>
  (spot.cuisine?.length ?? 0) > 0 && !hasAny(spot, NON_MEAL)

export type GourmetScene = {
  slug: string
  /** Short label for nav chips, e.g. "ランチ". */
  label: string
  title: string
  heading: string
  description: (count: number) => string
  lead: string[]
  /** How the list was built — shown on the page so the criteria are honest. */
  criteria: string
  faqs: (spots: Spot[]) => { q: string; a: string }[]
  match: (spot: Spot) => boolean
}

const names = (spots: Spot[], n = 3) =>
  spots
    .slice(0, n)
    .map((s) => s.name)
    .join("、")

const HOURS_NOTE =
  "営業時間は変更される場合があるため、来店前に公式情報をご確認ください。"

/**
 * Search-intent pages ("秋葉原 ランチ", "秋葉原 深夜 ご飯", "秋葉原 個室") built
 * from data we already hold. Every scene is derived from hours or tags, never
 * hand-curated, so the lists stay correct as spots.json is updated.
 */
export const gourmetScenes: GourmetScene[] = [
  {
    slug: "lunch",
    label: "ランチ",
    title: "秋葉原のランチおすすめ店",
    heading: "秋葉原ランチガイド",
    description: (n) =>
      `秋葉原駅周辺でランチ営業している飲食店${n}件を駅から近い順に紹介。ラーメン・定食・カレー・焼肉・寿司など、電気街めぐりの合間や平日のお昼に使える店を地図と営業時間つきで探せます。`,
    lead: [
      "秋葉原は電気街やパーツ街をめぐる買い物客と、昭和通り口・岩本町側のオフィスで働く人が集まる街。昼どきはラーメン店や定食屋、カレー店などに行列ができることもあります。",
      "電気街口側はショップめぐりの合間に、昭和通り口・岩本町側は平日ランチに使いやすい店が中心。ジャンルと駅からの距離で選べるよう、昼の営業時間を確認できた店をまとめました。",
    ],
    criteria:
      "掲載基準：営業時間に正午〜13時30分を含む飲食店（カフェ・バー業態を除く）。",
    faqs: (spots) => [
      {
        q: "秋葉原でランチ営業している店は何件ありますか？",
        a: `アキバLiveでは、昼の営業時間を確認できた秋葉原駅周辺の飲食店を${spots.length}件掲載しています。${HOURS_NOTE}`,
      },
      {
        q: "秋葉原駅からすぐのランチは？",
        a: `一覧は秋葉原駅から近い順に並べています。${names(spots)}などが駅から近い店です。`,
      },
    ],
    match: (spot) =>
      servesMeals(spot) &&
      parseHourRanges(spot.hours).some(([s, e]) => s <= 12 * 60 && e >= 13 * 60 + 30),
  },
  {
    slug: "morning",
    label: "モーニング",
    title: "秋葉原の朝食・モーニングができる店",
    heading: "秋葉原 朝ごはん・モーニングガイド",
    description: (n) =>
      `秋葉原駅周辺で朝8時までに開店する飲食店・カフェ${n}件を紹介。出勤前の朝食やイベント待機前のモーニングに使える店を、開店時間と駅からの距離で探せます。`,
    lead: [
      "秋葉原の飲食店は昼前から開く店が多く、朝早くから営業している店は限られます。始発後の朝食や、イベント・物販の待機前に一息つける店を探す人向けに、朝8時までに開店する店をまとめました。",
    ],
    criteria: "掲載基準：営業時間の開始が朝8時以前の飲食店・カフェ。",
    faqs: (spots) => [
      {
        q: "秋葉原で朝早くから開いている店は？",
        a: `朝8時までに開店する店を${spots.length}件掲載しています。${names(spots)}などがあります。${HOURS_NOTE}`,
      },
    ],
    match: (spot) =>
      !hasAny(spot, NIGHTLIFE) &&
      !hasAny(spot, new Set(["bar"])) &&
      (isOpenAllDay(spot.hours) ||
        parseHourRanges(spot.hours).some(([s]) => s <= 8 * 60)),
  },
  {
    slug: "late-night",
    label: "深夜営業",
    title: "秋葉原の深夜営業の飲食店（夜0時まで営業）",
    heading: "秋葉原 深夜営業の飲食店ガイド",
    description: (n) =>
      `秋葉原駅周辺で深夜0時以降まで営業している飲食店${n}件を紹介。終電前後の食事や二次会に使える居酒屋・ラーメン店などを、営業時間と駅からの距離つきで探せます。`,
    lead: [
      "電気街の店は20時前後に閉まるところが多い一方、駅周辺や昭和通り口側には深夜まで開いている居酒屋・ラーメン店があります。イベント後の食事や終電前の一杯に使える店をまとめました。",
    ],
    criteria:
      "掲載基準：営業時間の終了が深夜0時以降、または24時間営業の飲食店（曜日限定を含む）。",
    faqs: (spots) => [
      {
        q: "秋葉原で深夜0時まで開いている飲食店は？",
        a: `深夜0時以降まで営業している店を${spots.length}件掲載しています。${names(spots)}などが駅から近い店です。曜日によって閉店時間が異なる店もあります。${HOURS_NOTE}`,
      },
    ],
    match: (spot) =>
      !hasAny(spot, NIGHTLIFE) &&
      (isOpenAllDay(spot.hours) ||
        parseHourRanges(spot.hours).some(([, e]) => e >= 24 * 60)),
  },
  {
    slug: "dinner",
    label: "ディナー",
    title: "秋葉原のディナー・夜ご飯におすすめの店",
    heading: "秋葉原 ディナー・夜ご飯ガイド",
    description: (n) =>
      `秋葉原駅周辺で夜19時〜21時に営業している飲食店${n}件を駅から近い順に紹介。焼肉・居酒屋・寿司・中華・ラーメンなど、買い物やイベント帰りの夕食に使える店を地図と営業時間つきで探せます。`,
    lead: [
      "秋葉原の電気街は20時前後に閉まる店が多く、買い物やイベントのあとに夕食の店を探すと選択肢が分かりにくくなりがちです。駅周辺や昭和通り口・岩本町側には、夜まで営業している焼肉店・居酒屋・中華料理店などが集まっています。",
      "夕食どき（19時〜21時）の営業を確認できた店を、ジャンルと駅からの距離で選べるようにまとめました。",
    ],
    criteria:
      "掲載基準：営業時間に19時〜21時を含む飲食店（カフェ・バー業態を除く。曜日限定を含む）。",
    faqs: (spots) => [
      {
        q: "秋葉原で夜ご飯を食べられる店は何件ありますか？",
        a: `夜19時〜21時の営業を確認できた秋葉原駅周辺の飲食店を${spots.length}件掲載しています。${HOURS_NOTE}`,
      },
      {
        q: "秋葉原駅から近いディナーの店は？",
        a: `一覧は秋葉原駅から近い順に並べています。${names(spots)}などが駅から近い店です。`,
      },
    ],
    match: (spot) =>
      servesMeals(spot) &&
      parseHourRanges(spot.hours).some(([s, e]) => s <= 19 * 60 && e >= 21 * 60),
  },
  {
    slug: "near-station",
    label: "駅近",
    title: "秋葉原駅近くのご飯・飲食店",
    heading: "秋葉原駅近くのご飯・飲食店ガイド",
    description: (n) =>
      `秋葉原駅から直線300m以内（徒歩約5分）の飲食店${n}件を駅から近い順に紹介。待ち合わせや乗り換えの合間、雨の日にもすぐ入れるラーメン・定食・居酒屋などを地図つきで探せます。`,
    lead: [
      "秋葉原駅は電気街口・中央改札口・昭和通り口の3方向に出口があり、どの改札からも数分で入れる飲食店が集まっています。待ち合わせや乗り換えの合間、時間がないときに便利な駅近の店をまとめました。",
      "距離は秋葉原駅からの直線距離です。実際の徒歩時間は改札口や道順によって変わります。",
    ],
    criteria:
      "掲載基準：秋葉原駅から直線300m以内（徒歩約5分が目安）の飲食店（カフェ・バー業態を除く）。",
    faqs: (spots) => [
      {
        q: "秋葉原駅の近くでご飯を食べられる店は？",
        a: `秋葉原駅から直線300m以内の飲食店を${spots.length}件掲載しています。${names(spots)}などが駅から特に近い店です。`,
      },
      {
        q: "距離はどこから測っていますか？",
        a: "秋葉原駅を起点にした直線距離です。改札口や道順によって実際の徒歩時間は変わります。",
      },
    ],
    match: (spot) => {
      const d = distanceFromStation(spot)
      return servesMeals(spot) && d != null && d <= 300
    },
  },
  {
    slug: "solo",
    label: "一人飯",
    title: "秋葉原で一人ご飯におすすめの店",
    heading: "秋葉原 一人飯・おひとりさまご飯ガイド",
    description: (n) =>
      `秋葉原駅周辺で一人でも入りやすいラーメン・つけ麺・そば・カレー・牛丼・とんかつなどの店${n}件を駅から近い順に紹介。電気街めぐりの合間にサッと食べられる店を地図と営業時間つきで探せます。`,
    lead: [
      "秋葉原は一人で買い物やイベントに来る人が多い街で、カウンター中心のラーメン店や立ち食いそば、カレー店、牛丼店など、一人でも気軽に入れる店がそろっています。",
      "一人客の利用が多いジャンルの店を、駅からの距離で選べるようにまとめました。",
    ],
    criteria:
      "掲載基準：ラーメン・麺類・そば・うどん・カレー・牛丼・丼もの・とんかつ・ケバブ・ハンバーガー・餃子のいずれかを提供する店。席の形式は店舗によって異なります。",
    faqs: (spots) => [
      {
        q: "秋葉原で一人でも入りやすい店は？",
        a: `ラーメン・そば・カレー・牛丼など、一人客の多いジャンルの店を${spots.length}件掲載しています。${names(spots)}などが駅から近い店です。`,
      },
      {
        q: "秋葉原で一人飯の定番ジャンルは？",
        a: "ラーメン・つけ麺の店が特に多く、電気街口側・昭和通り口側のどちらにも点在しています。手早く済ませたいときは立ち食いそばや牛丼、カレーも選択肢になります。",
      },
    ],
    match: (spot) => hasAny(spot, SOLO_FRIENDLY) && !hasAny(spot, NIGHTLIFE),
  },
  {
    slug: "private-room",
    label: "個室",
    title: "秋葉原の個室がある飲食店",
    heading: "秋葉原 個室ありの飲食店ガイド",
    description: (n) =>
      `秋葉原駅周辺で個室を備えた居酒屋・焼肉店など${n}件を紹介。会社の飲み会や接待、少人数の集まりに使える店を、駅からの距離と営業時間つきで探せます。`,
    lead: [
      "秋葉原駅周辺には、会社帰りの飲み会や宴会向けに個室を用意した居酒屋が集まっています。周りを気にせず話したい集まりや接待に使える店をまとめました。",
    ],
    criteria:
      "掲載基準：店舗情報で個室の用意を確認できた店。個室の数や人数、予約条件は店舗にご確認ください。",
    faqs: (spots) => [
      {
        q: "秋葉原で個室がある飲食店は？",
        a: `個室を確認できた店を${spots.length}件掲載しています。${names(spots)}などがあります。個室は予約制の場合が多いため、事前に店舗へご確認ください。`,
      },
    ],
    match: (spot) => !!spot.tags?.includes("個室"),
  },
  {
    slug: "all-you-can-drink",
    label: "飲み放題",
    title: "秋葉原の飲み放題がある居酒屋・飲食店",
    heading: "秋葉原 飲み放題ありの店ガイド",
    description: (n) =>
      `秋葉原駅周辺で飲み放題プランがある居酒屋・飲食店${n}件を紹介。歓送迎会や忘年会、オフ会に使える店を地図と営業時間つきで探せます。`,
    lead: [
      "秋葉原駅周辺の居酒屋チェーンや宴会向けの店では、コース料理とセットにした飲み放題プランを用意している店が多くあります。人数の多い集まりに使える店をまとめました。",
    ],
    criteria:
      "掲載基準：店舗情報で飲み放題プランを確認できた店。料金・時間・対象メニューは店舗にご確認ください。",
    faqs: (spots) => [
      {
        q: "秋葉原で飲み放題がある店は？",
        a: `飲み放題プランを確認できた店を${spots.length}件掲載しています。${names(spots)}などがあります。プラン内容は変わることがあるため、予約時に店舗へご確認ください。`,
      },
    ],
    match: (spot) => !!spot.tags?.includes("飲み放題"),
  },
  {
    slug: "all-you-can-eat",
    label: "食べ放題",
    title: "秋葉原の食べ放題がある店",
    heading: "秋葉原 食べ放題ガイド",
    description: (n) =>
      `秋葉原駅周辺で食べ放題を楽しめる店${n}件を駅から近い順に紹介。焼肉・しゃぶしゃぶ・寿司・餃子など、しっかり食べたい日に使える店を地図と営業時間つきで探せます。`,
    lead: [
      "秋葉原には焼肉やしゃぶしゃぶを中心に、食べ放題メニューを用意する店が集まっています。イベント帰りの打ち上げや、グループでしっかり食べたいときに使える店をまとめました。",
    ],
    criteria:
      "掲載基準：店舗情報で食べ放題を確認できた店。料金・制限時間・対象メニューは店舗にご確認ください。",
    faqs: (spots) => {
      const yakiniku = spots.filter((s) => s.cuisine?.includes("yakiniku"))
      return [
        {
          q: "秋葉原で焼肉食べ放題ができる店は？",
          a: `食べ放題を確認できた焼肉店を${yakiniku.length}件掲載しています。${names(yakiniku)}などがあります。`,
        },
        {
          q: "秋葉原駅から近い食べ放題の店は？",
          a: `一覧は秋葉原駅から近い順です。${names(spots)}などが駅から近い店です。`,
        },
      ]
    },
    match: (spot) => !!spot.tags?.includes("食べ放題"),
  },
  {
    slug: "banquet",
    label: "宴会",
    title: "秋葉原で宴会・飲み会に使える店",
    heading: "秋葉原 宴会・飲み会ガイド",
    description: (n) =>
      `秋葉原駅周辺で宴会・飲み会に対応する居酒屋・飲食店${n}件を紹介。忘年会・新年会・歓送迎会・オフ会の会場探しに、駅からの距離と営業時間つきで探せます。`,
    lead: [
      "秋葉原は複数の路線が乗り入れ、勤務先や住まいが違うメンバーでも集まりやすい街です。会社の宴会から趣味のオフ会まで、グループで使える店をまとめました。",
    ],
    criteria:
      "掲載基準：店舗情報で宴会への対応を確認できた店。人数・貸切・コース内容は店舗にご確認ください。",
    faqs: (spots) => {
      const rooms = spots.filter((s) => s.tags?.includes("個室"))
      return [
        {
          q: "秋葉原で宴会に使える店は？",
          a: `宴会対応を確認できた店を${spots.length}件掲載しています。${names(spots)}などが駅から近い店です。`,
        },
        ...(rooms.length
          ? [
              {
                q: "秋葉原で個室のある宴会向けの店は？",
                a: `このうち個室を確認できた店は${rooms.length}件で、${names(rooms)}などがあります。`,
              },
            ]
          : []),
      ]
    },
    match: (spot) => !!spot.tags?.includes("宴会"),
  },
  {
    slug: "daytime-drinking",
    label: "昼飲み",
    title: "秋葉原で昼飲みできる店",
    heading: "秋葉原 昼飲みガイド",
    description: (n) =>
      `秋葉原駅周辺で昼飲みができる居酒屋・大衆酒場${n}件を紹介。買い物やイベントの合間に昼から一杯飲める店を、営業時間と地図つきで探せます。`,
    lead: [
      "秋葉原には昼から営業する大衆酒場や焼き鳥の店があり、買い物の合間やイベント後の早い時間から飲み始められます。昼飲みに使える店をまとめました。",
    ],
    criteria:
      "掲載基準：店舗情報で昼飲みへの対応を確認できた店。曜日によって開店時間が異なる場合があります。",
    faqs: (spots) => [
      {
        q: "秋葉原で昼から飲める店は？",
        a: `${names(spots, 5)}などがあります。${HOURS_NOTE}`,
      },
    ],
    match: (spot) => !!spot.tags?.includes("昼飲み"),
  },
  {
    slug: "takeout",
    label: "テイクアウト",
    title: "秋葉原でテイクアウトできる店",
    heading: "秋葉原 テイクアウトガイド",
    description: (n) =>
      `秋葉原駅周辺でテイクアウトできる飲食店・カフェ${n}件を駅から近い順に紹介。丼もの・揚げ物・カレー・ドリンクなど、持ち帰りに使える店を地図と営業時間つきで探せます。`,
    lead: [
      "昼どきの混雑を避けたいときや、ホテル・職場でゆっくり食べたいときに便利なのがテイクアウトです。秋葉原駅周辺で持ち帰りに対応する店をまとめました。",
    ],
    criteria:
      "掲載基準：店舗情報でテイクアウト・持ち帰りへの対応を確認できた店。対象メニューは店舗にご確認ください。",
    faqs: (spots) => [
      {
        q: "秋葉原駅の近くでテイクアウトできる店は？",
        a: `テイクアウト対応を確認できた店を${spots.length}件掲載しています。${names(spots)}などが駅から近い店です。`,
      },
    ],
    match: (spot) =>
      !!spot.tags?.some((t) => t === "テイクアウト" || t === "持ち帰り"),
  },
  {
    slug: "wifi-power",
    label: "電源・Wi-Fi",
    title: "秋葉原の電源・Wi-Fiが使えるカフェ・飲食店",
    heading: "秋葉原 電源・Wi-Fiが使えるカフェガイド",
    description: (n) =>
      `秋葉原駅周辺で電源またはWi-Fiが使えるカフェ・飲食店${n}件を紹介。作業やスマホの充電、イベント待ちの休憩に使える店を駅からの距離と営業時間つきで探せます。`,
    lead: [
      "イベントや買い物で歩き回る日は、スマートフォンの充電や調べものができる休憩場所があると安心です。電源かWi-Fiのどちらかを使える店をまとめました。",
    ],
    criteria:
      "掲載基準：店舗情報で電源またはWi-Fiの提供を確認できた店。片方のみの店を含みます。席数や利用時間の制限は店舗にご確認ください。",
    faqs: (spots) => {
      const power = spots.filter((s) => s.tags?.includes("電源"))
      return [
        {
          q: "秋葉原で電源が使えるカフェ・飲食店は？",
          a: `電源を確認できた店は${power.length}件で、${names(power, 5)}などがあります。`,
        },
      ]
    },
    match: (spot) =>
      !!spot.tags?.some((t) => t === "Wi-Fi" || t === "電源"),
  },
  {
    slug: "smoking",
    label: "喫煙可",
    title: "秋葉原の喫煙できる飲食店",
    heading: "秋葉原 喫煙可の飲食店ガイド",
    description: (n) =>
      `秋葉原駅周辺でたばこを吸える居酒屋・カフェなど飲食店${n}件を紹介。喫煙できる店を駅からの距離と営業時間つきで探せます。`,
    lead: [
      "飲食店は原則屋内禁煙となり、秋葉原でも喫煙できる店は限られています。店舗情報で喫煙可を確認できた店をまとめました。",
      "全席で吸える店と、喫煙室・喫煙席だけの店があります。加熱式たばこのみの場合もあるため、来店前の確認をおすすめします。",
    ],
    criteria:
      "掲載基準：店舗情報で喫煙可（喫煙席・喫煙室を含む）を確認できた店。",
    faqs: (spots) => {
      const cafes = spots.filter((s) => s.cuisine?.includes("cafe"))
      return [
        {
          q: "秋葉原でたばこを吸える飲食店は？",
          a: `喫煙可を確認できた店を${spots.length}件掲載しています。${names(spots)}などが駅から近い店です。喫煙の条件は変わることがあるため、店舗にご確認ください。`,
        },
        ...(cafes.length
          ? [
              {
                q: "秋葉原で喫煙できるカフェは？",
                a: `${names(cafes)}で喫煙可を確認しています。`,
              },
            ]
          : []),
      ]
    },
    match: (spot) => !!spot.tags?.includes("喫煙可"),
  },
  {
    slug: "iekei-ramen",
    label: "家系ラーメン",
    title: "秋葉原の家系ラーメン",
    heading: "秋葉原 家系ラーメンガイド",
    description: (n) =>
      `秋葉原駅周辺で家系ラーメンを食べられる店${n}件を駅から近い順に紹介。豚骨醤油スープに太麺の一杯を、電気街口側・昭和通り口側のどちらからも探せるよう地図と営業時間つきで掲載。`,
    lead: [
      "豚骨醤油のスープに太めの麺、海苔とほうれん草をのせた家系ラーメン。味の濃さ・脂の量・麺の硬さを好みで頼めるのも特徴です。秋葉原駅周辺で家系を食べられる店をまとめました。",
    ],
    criteria: "掲載基準：家系ラーメンを提供する店。",
    faqs: (spots) => [
      {
        q: "秋葉原駅から近い家系ラーメンの店は？",
        a: `一覧は秋葉原駅から近い順です。${names(spots)}などが駅から近い店です。`,
      },
    ],
    match: (spot) => !!spot.tags?.includes("家系"),
  },
  {
    slug: "tsukemen",
    label: "つけ麺",
    title: "秋葉原のつけ麺",
    heading: "秋葉原 つけ麺ガイド",
    description: (n) =>
      `秋葉原駅周辺でつけ麺を食べられる店${n}件を駅から近い順に紹介。電気街めぐりの合間やランチに寄れる店を地図と営業時間つきで探せます。`,
    lead: [
      "ラーメン激戦区の秋葉原では、つけ麺を看板にする店も選択肢が豊富です。濃いめのつけ汁に太麺をくぐらせて食べる一杯を、駅からの距離で選べるようにまとめました。",
    ],
    criteria: "掲載基準：店舗情報でつけ麺の提供を確認できた店。",
    faqs: (spots) => [
      {
        q: "秋葉原駅から近いつけ麺の店は？",
        a: `一覧は秋葉原駅から近い順です。${names(spots)}などが駅から近い店です。`,
      },
    ],
    match: (spot) => !!spot.tags?.includes("つけ麺"),
  },
]

export const MIN_SPOTS_PER_SCENE_PAGE = 5

export const getSpotsByScene = (scene: GourmetScene): Spot[] =>
  sortGourmetSpots(getGourmetSpots().filter(scene.match))

/** Scenes with enough spots behind them to publish. */
export const getPagedScenes = (): GourmetScene[] =>
  gourmetScenes.filter(
    (scene) => getSpotsByScene(scene).length >= MIN_SPOTS_PER_SCENE_PAGE,
  )

export const getSceneBySlug = (slug: string): GourmetScene | undefined =>
  getPagedScenes().find((scene) => scene.slug === slug)

/** Scenes a given spot appears in — used to cross-link from detail pages. */
export const getScenesForSpot = (spot: Spot): GourmetScene[] =>
  getPagedScenes().filter((scene) => scene.match(spot))

/**
 * schema.org `openingHours` must be in the "Mo-Fr 09:00-17:00" form. Japanese
 * free text ("月〜金 11:00〜22:00") is not, and invalid values only earn
 * structured-data warnings, so pass it through only when it already fits.
 */
export const schemaOpeningHours = (hours?: string): string | undefined =>
  hours &&
  /^(Mo|Tu|We|Th|Fr|Sa|Su|PH)[\w ,\-:;]*\d{2}:\d{2}-\d{2}:\d{2}[\w ,\-:;]*$/.test(
    hours.trim(),
  )
    ? hours.trim()
    : undefined

/**
 * Ward taken from the address itself. Spots straddle 千代田区 and 台東区, so a
 * hard-coded locality would be wrong for a good share of them.
 */
export const addressLocality = (address?: string): string | undefined =>
  address?.match(/(千代田区|台東区|中央区|文京区)/)?.[1]

/** The ItemList of Restaurant entries every gourmet index page publishes. */
export const gourmetItemListLd = ({
  name,
  description,
  url,
  spots,
}: {
  name: string
  description: string
  url: string
  spots: Spot[]
}) => ({
  "@context": "https://schema.org",
  "@type": "ItemList",
  name,
  description,
  url,
  numberOfItems: spots.length,
  itemListElement: spots.map((spot, i) => {
    const openingHours = schemaOpeningHours(spot.hours)
    return {
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "Restaurant",
        name: spot.name,
        ...(spot.image?.src ? { image: absoluteUrl(spot.image.src) } : {}),
        ...(spot.cuisine?.length
          ? { servesCuisine: spot.cuisine.map(getCuisineLabel) }
          : {}),
        ...(openingHours ? { openingHours } : {}),
        ...(spot.address
          ? {
              address: {
                "@type": "PostalAddress",
                streetAddress: spot.address,
                ...(addressLocality(spot.address)
                  ? { addressLocality: addressLocality(spot.address) }
                  : {}),
                addressRegion: "東京都",
                addressCountry: "JP",
              },
            }
          : {}),
        ...(spot.lat && spot.lng
          ? {
              geo: {
                "@type": "GeoCoordinates",
                latitude: spot.lat,
                longitude: spot.lng,
              },
            }
          : {}),
        ...(hasDetailPage(spot)
          ? { url: absoluteUrl(`/spots/${spot.slug}/`) }
          : {}),
      },
    }
  }),
})
