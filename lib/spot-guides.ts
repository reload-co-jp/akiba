import { parseHourRanges } from "./gourmet"
import {
  distanceFromStation,
  getDetailPageSpots,
  sortGourmetSpots,
  type Spot,
} from "./spots"

export type SpotGuide = {
  slug: string
  /** Short label for nav chips and breadcrumbs, e.g. "トレカ". */
  label: string
  /** Reads naturally before "27選", e.g. "秋葉原のトレカショップ". */
  title: string
  heading: string
  description: (count: number) => string
  lead: string[]
  /** How the list was built — shown on the page so the criteria are honest. */
  criteria: string
  faqs: (spots: Spot[]) => { q: string; a: string }[]
  /** Event indexes a visitor of this page is likely to want next. */
  related?: { href: string; label: string }[]
  match: (spot: Spot) => boolean
}

const names = (spots: Spot[], n = 3) =>
  spots
    .slice(0, n)
    .map((s) => s.name)
    .join("、")

const HOURS_NOTE =
  "営業時間は変更される場合があるため、来店前に公式情報をご確認ください。"

const hasTag = (spot: Spot, ...tags: string[]) =>
  tags.some((t) => spot.tags?.includes(t))

const SHOP_CATEGORIES = new Set([
  "電気街・PCパーツ",
  "アニメ・マンガ・同人",
  "ゲーム・フィギュア",
  "フィギュア・模型",
  "ショッピング",
])

const isShop = (spot: Spot) => SHOP_CATEGORIES.has(spot.category)

const isAllDay = (spot: Spot) => /24時間/.test(spot.hours ?? "")

const isLiveVenue = (spot: Spot) =>
  spot.category === "イベント・ライブ" &&
  (hasTag(spot, "ライブハウス", "劇場") ||
    /ライブハウス|ライブカフェ|ライブスペース|ライブ・(イベント|エンタメ)/.test(
      spot.description,
    ))

const nearestFaq = (q: string, spots: Spot[]) => {
  const distance = distanceFromStation(spots[0])
  return {
    q,
    a: `${spots[0].name}が${
      distance == null
        ? ""
        : distance < 50
          ? "駅のすぐそばで"
          : `秋葉原駅から直線約${distance}mで`
    }最も近く、${names(spots.slice(1), 2)}が続きます。一覧は駅から近い順に並べています。`,
  }
}

/** "◯◯は夜何時まで" answered from the hours we hold; omitted when unknown. */
const lateFaq = (q: string, spots: Spot[]) => {
  const late = spots.filter((s) =>
    parseHourRanges(s.hours).some(([, e]) => e >= 21 * 60),
  )
  return late.length
    ? [
        {
          q,
          a: `21時以降まで営業している掲載店は${late.length}件で、${names(late)}${late.length > 3 ? "など" : ""}があります（曜日限定を含む）。${HOURS_NOTE}`,
        },
      ]
    : []
}

/**
 * Search-intent pages for everything that isn't food ("秋葉原 トレカ",
 * "秋葉原 ライブハウス"). Like gourmetScenes, each list is derived from fields
 * in spots.json rather than hand-curated, so it stays correct as spots change.
 * The copy sticks to what those records support.
 */
export const spotGuides: SpotGuide[] = [
  {
    slug: "trading-card",
    label: "トレカ",
    title: "秋葉原のトレカショップ",
    heading: "秋葉原トレカショップガイド",
    description: (n) =>
      `秋葉原のトレーディングカードショップ${n}件を駅から近い順に紹介。ポケモンカード・ワンピースカード・MTGなどの販売・買取店や、対戦できるデュエルスペースのある店を地図と営業時間つきで探せます。`,
    lead: [
      "秋葉原は電気街口から中央通り周辺にトレーディングカード専門店が密集し、数軒をはしごして在庫や買取条件を比べられる街です。秋葉原ラジオ会館やラオックス秋葉原本店のように、1つの建物に複数のカードショップが入る場所もあります。",
      "販売・買取だけの店と、対戦できるデュエルスペースを備えた店があります。対戦が目的なら「対戦スペース」のタグを目印に選んでください。",
    ],
    criteria: "掲載基準：トレーディングカードを取り扱う店舗・専門モール。",
    faqs: (spots) => {
      const duel = spots.filter((s) => hasTag(s, "対戦スペース"))
      const pokemon = spots.filter((s) =>
        /ポケモンカード/.test(`${s.tags?.join()} ${s.description}`),
      )
      return [
        {
          q: "秋葉原で対戦スペースのあるカードショップは？",
          a: `掲載店のうち${duel.length}件に対戦スペースがあります。${names(duel)}などです。利用料金や大会での貸切は店舗にご確認ください。`,
        },
        {
          q: "秋葉原でポケモンカードを買える店は？",
          a: `ポケモンカードの取り扱いを確認できた店は、${names(pokemon, 5)}などです。在庫や抽選販売の有無は店舗の公式情報をご確認ください。`,
        },
        nearestFaq("秋葉原駅から近いトレカショップは？", spots),
        ...lateFaq("秋葉原で夜遅くまで開いているカードショップは？", spots),
      ]
    },
    related: [{ href: "/events/game/", label: "ゲーム系イベント" }],
    match: (s) => isShop(s) && hasTag(s, "トレーディングカード", "TCG", "トレカ"),
  },
  {
    slug: "figure",
    label: "フィギュア",
    title: "秋葉原のフィギュア・プラモデルショップ",
    heading: "秋葉原フィギュアショップガイド",
    description: (n) =>
      `秋葉原でフィギュア・プラモデルを買える店${n}件を駅から近い順に紹介。メーカー直営店、専門店、中古ショップを地図と営業時間つきで探せます。`,
    lead: [
      "秋葉原には、コトブキヤ・海洋堂・ボークスのようなメーカー直営店、あみあみのような新品中心の専門店、中古フィギュアを扱うホビーショップがそろっています。",
      "新作や限定品を探すなら直営店・専門店、絶版品や価格重視なら中古店と、目的で回る順番を決めると効率的です。複数の店が入る秋葉原ラジオ会館から始めるのも手です。",
    ],
    criteria: "掲載基準：フィギュア・プラモデル・模型を取り扱う店舗。",
    faqs: (spots) => {
      const used = spots.filter((s) => /中古/.test(`${s.tags?.join()} ${s.description}`))
      return [
        {
          q: "秋葉原で中古フィギュアを買える店は？",
          a: `掲載店のうち中古品を扱うのは${used.length}件で、${names(used)}などがあります。`,
        },
        nearestFaq("秋葉原駅から近いフィギュアショップは？", spots),
        ...lateFaq("秋葉原で夜まで開いているフィギュアショップは？", spots),
      ]
    },
    related: [
      { href: "/events/popup/", label: "POP UP SHOP" },
      { href: "/events/exhibition/", label: "展示・企画展" },
    ],
    match: (s) =>
      s.category === "フィギュア・模型" ||
      (isShop(s) && hasTag(s, "フィギュア", "プラモデル")),
  },
  {
    slug: "retro-game",
    label: "レトロゲーム",
    title: "秋葉原のレトロゲーム・中古ゲームショップ",
    heading: "秋葉原レトロゲームガイド",
    description: (n) =>
      `秋葉原でレトロゲーム・中古ゲームを探せる店${n}件を紹介。ファミコンなどのソフトやハード、レトロPC、アーケード基板の専門店から、往年の名作が遊べるゲームセンターまで地図つきで掲載。`,
    lead: [
      "ファミコンやスーパーファミコンのソフト、往年のハード、レトロPCやアーケード基板まで、秋葉原にはレトロゲームの専門店が集まっています。海外からの観光客にも人気のジャンルです。",
      "買うだけでなく、実際に遊べる場所もあります。専門店で掘り出し物を探したあとに、レトロゲームを置くゲームセンターへ寄るコースもおすすめです。",
    ],
    criteria: "掲載基準：レトロゲームまたは中古ゲームを扱う店舗・ゲームセンター。",
    faqs: (spots) => {
      const playable = spots.filter(
        (s) =>
          hasTag(s, "ゲームセンター") || /遊べるレトロゲーム/.test(s.description),
      )
      return [
        ...(playable.length
          ? [
              {
                q: "秋葉原でレトロゲームを遊べる場所は？",
                a: `${names(playable)}で遊べます。設置タイトルは入れ替わるため、公式情報をご確認ください。`,
              },
            ]
          : []),
        nearestFaq("秋葉原駅から近いレトロゲームショップは？", spots),
        ...lateFaq("秋葉原で夜まで開いているレトロゲームの店は？", spots),
      ]
    },
    related: [{ href: "/events/game/", label: "ゲーム系イベント" }],
    match: (s) => hasTag(s, "レトロゲーム", "中古ゲーム"),
  },
  {
    slug: "game-center",
    label: "ゲームセンター",
    title: "秋葉原のゲームセンター",
    heading: "秋葉原ゲームセンターガイド",
    description: (n) =>
      `秋葉原のゲームセンター${n}件を駅から近い順に紹介。クレーンゲーム・音楽ゲーム・レトロアーケードなど、各店の特徴と営業時間を地図つきでまとめました。`,
    lead: [
      "秋葉原のゲームセンターは中央通り沿いを中心に点在し、どの店も駅から歩いて回れます。クレーンゲームや音楽ゲームに強い店、シューティングなど往年のアーケードゲームに強い店と、店ごとに個性があります。",
      "電気街の物販店より遅くまで営業している店が多く、買い物やイベントのあとにも立ち寄れます。",
    ],
    criteria: "掲載基準：ゲームセンター・アミューズメント施設。",
    faqs: (spots) => [
      {
        q: "秋葉原のゲームセンターは何時まで営業していますか？",
        a: `${spots
          .filter((s) => parseHourRanges(s.hours).length)
          .map((s) => `${s.name}は${s.hours}`)
          .join("、")}です。${HOURS_NOTE}`,
      },
      nearestFaq("秋葉原駅から近いゲームセンターは？", spots),
    ],
    related: [{ href: "/events/game/", label: "ゲーム系イベント" }],
    match: (s) =>
      hasTag(s, "ゲームセンター", "アミューズメント") || /^GiGO/.test(s.name),
  },
  {
    slug: "pc-parts",
    label: "PCパーツ",
    title: "秋葉原のPCパーツ・パソコンショップ",
    heading: "秋葉原PCパーツ・パソコンショップガイド",
    description: (n) =>
      `秋葉原のPCパーツ・パソコンショップ${n}件を駅から近い順に紹介。自作PC向けパーツ専門店、BTO・ゲーミングPC、中古パソコンの店を地図と営業時間つきで探せます。`,
    lead: [
      "自作PCの聖地と呼ばれる秋葉原には、パーツ専門店からBTOパソコンの直営店、家電量販店、中古専門店までが徒歩圏内に集まっています。",
      "CPUやグラフィックボードは店ごとに在庫と価格が異なるため、数軒を見比べるのが定番の回り方です。",
    ],
    criteria: "掲載基準：PCパーツ、パソコン本体、中古PCのいずれかを扱う店舗。",
    faqs: (spots) => {
      const used = spots.filter((s) => hasTag(s, "中古PC", "中古パーツ"))
      return [
        {
          q: "秋葉原で中古パソコンを買える店は？",
          a: `${names(used, 5)}で中古パソコンを扱っています。`,
        },
        nearestFaq("秋葉原駅から近いパソコンショップは？", spots),
        ...lateFaq("秋葉原で21時以降まで開いているパソコンショップは？", spots),
      ]
    },
    // LIFORK is tagged for the PC events it hosts, but sells nothing itself.
    match: (s) =>
      isShop(s) &&
      s.slug !== "lifork-akihabara-2" &&
      hasTag(s, "PCパーツ", "自作PC", "パソコン", "中古PC"),
  },
  {
    slug: "electronic-parts",
    label: "電子部品・ジャンク",
    title: "秋葉原の電子部品・ジャンクショップ",
    heading: "秋葉原 電子部品・ジャンク品ガイド",
    description: (n) =>
      `秋葉原の電子部品店・ジャンクショップ${n}件を紹介。電子工作キットやマイコンボード、真空管、無線機器、ジャンク品を探せる店を地図と営業時間つきで掲載。`,
    lead: [
      "戦後の露店から始まった秋葉原電気街の原点が、電子部品の店です。駅前の高架下や専門デパートには、いまも小さな部品店がひしめいています。",
      "電子工作を始めるなら、キットやマイコンボードをそろえる大型の部品店が便利です。修理や改造の素材を探すなら、ジャンク品を扱う店ものぞいてみてください。",
    ],
    criteria: "掲載基準：電子部品またはジャンク品を扱う店舗・専門商業施設。",
    faqs: (spots) => [
      {
        q: "秋葉原で電子工作の部品を買える店は？",
        a: `${names(
          spots.filter((s) => hasTag(s, "電子部品")),
          5,
        )}などがあります。`,
      },
      {
        q: "秋葉原でジャンク品を扱う店は？",
        a: `${names(
          spots.filter((s) => hasTag(s, "ジャンク")),
          5,
        )}で扱っています。ジャンク品は動作保証がないのが一般的なため、購入条件を店頭でご確認ください。`,
      },
    ],
    match: (s) => isShop(s) && hasTag(s, "電子部品", "ジャンク"),
  },
  {
    slug: "anime-shop",
    label: "アニメショップ",
    title: "秋葉原のアニメショップ",
    heading: "秋葉原アニメショップガイド",
    description: (n) =>
      `秋葉原のアニメショップ${n}件を駅から近い順に紹介。アニメグッズ・声優関連商品・コミック・同人誌を扱う大型店、公式ストア、中古グッズ店を地図と営業時間つきで探せます。`,
    lead: [
      "秋葉原のアニメショップは、新刊と特典がそろう大型専門店、メーカーやコンテンツの公式ストア、過去のグッズが見つかる中古店の3タイプに分けられます。",
      "駅ビルや電気街口の目の前にも店があるので、短い滞在でも立ち寄れます。購入特典やフェアは店ごとに異なるため、目当ての作品がある場合は事前の確認がおすすめです。",
    ],
    criteria: "掲載基準：アニメ・マンガ・同人関連の商品を主に扱う店舗・施設。",
    faqs: (spots) => {
      const used = spots.filter((s) => hasTag(s, "中古"))
      return [
        nearestFaq("秋葉原駅から近いアニメショップは？", spots),
        {
          q: "秋葉原で中古のアニメグッズを買える店は？",
          a: `${names(used, 5)}などで中古グッズを扱っています。`,
        },
        ...lateFaq("秋葉原のアニメショップは何時まで開いていますか？", spots),
      ]
    },
    related: [
      { href: "/events/anime/", label: "アニメ系イベント" },
      { href: "/events/popup/", label: "POP UP SHOP" },
      { href: "/events/signing/", label: "サイン会" },
    ],
    match: (s) => s.category === "アニメ・マンガ・同人",
  },
  {
    slug: "doujinshi",
    label: "同人誌",
    title: "秋葉原で同人誌を買える店",
    heading: "秋葉原 同人誌ショップガイド",
    description: (n) =>
      `秋葉原で同人誌を買える店${n}件を紹介。新刊を扱う同人ショップから中古同人誌の専門店まで、駅からの距離と営業時間つきで探せます。`,
    lead: [
      "秋葉原では、即売会に行けなかった新刊を扱う同人ショップと、過去の作品が見つかる中古店の両方を回れます。同人誌だけでなく、同人ソフトや同人グッズを置く店もあります。",
    ],
    criteria: "掲載基準：同人誌の取り扱いを確認できた店舗・施設。",
    faqs: (spots) => {
      const used = spots.filter((s) => hasTag(s, "中古"))
      return [
        {
          q: "秋葉原で中古の同人誌を扱う店は？",
          a: `${names(used, 5)}などがあります。`,
        },
        nearestFaq("秋葉原駅から近い同人ショップは？", spots),
      ]
    },
    related: [{ href: "/events/signing/", label: "サイン会" }],
    match: (s) =>
      s.category === "アニメ・マンガ・同人" &&
      (hasTag(s, "同人誌") || /同人誌/.test(s.description)),
  },
  {
    slug: "used-shop",
    label: "中古・買取",
    title: "秋葉原の中古ショップ",
    heading: "秋葉原 中古ショップガイド",
    description: (n) =>
      `秋葉原の中古ショップ${n}件をまとめて紹介。フィギュア・アニメグッズ・ゲーム・パソコン・オーディオ・古本など、中古品を探せる店を地図と営業時間つきで掲載。`,
    lead: [
      "秋葉原は中古品の街でもあります。フィギュアやアニメグッズ、ゲームソフトから、パソコン、イヤホン、楽器まで、専門の中古店がそろっています。",
      "同じ商品でも状態や付属品で価格が変わるため、急ぎでなければ数軒を見比べるのがおすすめです。買取の受付時間は営業時間より短い店があるので注意してください。",
    ],
    criteria:
      "掲載基準：中古品の販売を確認できた店舗。買取の対象や受付時間は店舗ごとに異なります。",
    faqs: (spots) => {
      const buyback = spots.filter((s) =>
        /買取/.test(`${s.hours ?? ""} ${s.description}`),
      )
      return [
        {
          q: "秋葉原で買取をしている店は？",
          a: `買取対応を確認できた掲載店には、${names(buyback, 5)}などがあります。対象ジャンルや必要書類は店舗にご確認ください。`,
        },
        nearestFaq("秋葉原駅から近い中古ショップは？", spots),
        ...lateFaq("秋葉原で夜まで開いている中古ショップは？", spots),
      ]
    },
    match: (s) =>
      isShop(s) &&
      hasTag(s, "中古", "中古ホビー", "中古ゲーム", "中古PC", "リユース", "古本"),
  },
  {
    slug: "shopping-mall",
    label: "商業施設・家電量販店",
    title: "秋葉原の商業施設・家電量販店",
    heading: "秋葉原の商業施設・家電量販店ガイド",
    description: (n) =>
      `秋葉原周辺の商業施設・大型家電量販店${n}件を駅から近い順に紹介。駅直結のアトレ秋葉原やヨドバシカメラ、高架下の2k540・SEEKBASE、マーチエキュート神田万世橋などを地図と営業時間つきで探せます。`,
    lead: [
      "秋葉原には専門店だけでなく、駅直結のショッピングセンターや大型家電量販店、鉄道の高架下を使った個性的な商業施設もあります。買い物と食事を1か所で済ませたいときや、雨の日に便利です。",
      "駅からすぐの大型店で用事を済ませるならアトレ秋葉原やヨドバシカメラ、作家ものやレコードなどをゆっくり見て回るなら御徒町方面の高架下施設と、目的で行き先を選べます。",
    ],
    criteria: "掲載基準：複数の店が入る商業施設と、大型の家電量販店。",
    faqs: (spots) => {
      const underTracks = spots.filter((s) => /高架下/.test(s.description))
      return [
        nearestFaq("秋葉原駅から近い商業施設は？", spots),
        ...(underTracks.length
          ? [
              {
                q: "秋葉原の高架下にある商業施設は？",
                a: `${names(underTracks)}があります。いずれも秋葉原駅と御徒町駅の間です。`,
              },
            ]
          : []),
        ...lateFaq("秋葉原で夜まで開いている商業施設は？", spots),
      ]
    },
    related: [
      { href: "/events/popup/", label: "POP UP SHOP" },
      { href: "/spots/gourmet/", label: "秋葉原のグルメ" },
    ],
    // 「商業施設「◯◯」1階」のように、施設の中に入る店は除く
    match: (s) =>
      isShop(s) &&
      (hasTag(s, "家電量販店") ||
        /商業施設(?!「)|ショッピング(センター|施設)|家電量販店。/.test(
          s.description,
        )),
  },
  {
    slug: "bookstore",
    label: "書店",
    title: "秋葉原の書店・本屋",
    heading: "秋葉原の書店・本屋ガイド",
    description: (n) =>
      `秋葉原の書店・本屋${n}件を駅から近い順に紹介。駅ビルの総合書店、趣味系に強い専門書店、コミック・同人誌の専門店、中古書店を地図と営業時間つきで探せます。`,
    lead: [
      "秋葉原の書店は、駅ビルの総合書店から、趣味系ジャンルに強い大型専門書店、コミック・同人誌の専門店、中古書店まで、それぞれ品ぞろえの方向がはっきり分かれています。",
      "一般書や雑誌なら総合書店、鉄道・アイドル・ミリタリーなどの趣味の本なら専門書店、コミックをまとめ買いするなら中古書店と、探す本に合わせて選んでください。",
    ],
    criteria: "掲載基準：書籍・コミック・同人誌の販売を主とする書店。",
    faqs: (spots) => [
      nearestFaq("秋葉原駅から近い本屋は？", spots),
      ...lateFaq("秋葉原で夜まで開いている本屋は？", spots),
    ],
    related: [{ href: "/spots/guide/doujinshi/", label: "同人誌を買える店" }],
    match: (s) =>
      isShop(s) && (hasTag(s, "書店") || /専門書店/.test(s.description)),
  },
  {
    slug: "live-house",
    label: "ライブハウス",
    title: "秋葉原のライブハウス・ライブ会場",
    heading: "秋葉原ライブハウス・ライブ会場ガイド",
    description: (n) =>
      `秋葉原のライブハウス・ライブ会場${n}件を駅から近い順に紹介。アイドルライブ、アニソンイベント、バンド公演などが開かれる会場の場所と特徴を地図つきで確認できます。`,
    lead: [
      "秋葉原には、アイドルの定期公演やアニソンDJイベント、バンドの対バンまで、さまざまなライブが開かれる会場が集まっています。ビルの地下や上層階にある会場も多いので、初めて行くときは場所を先に確認しておくと安心です。",
      "開場・開演時間は公演ごとに異なります。チケットや入場方法は、各公演の公式情報をご確認ください。",
    ],
    criteria: "掲載基準：ライブ公演の会場として使われているライブハウス・劇場・スペース。",
    faqs: (spots) => {
      const idol = spots.filter((s) =>
        /アイドル/.test(`${s.tags?.join()} ${s.description}`),
      )
      return [
        {
          q: "秋葉原でアイドルライブが開かれる会場は？",
          a: `${names(idol, 5)}などがアイドルライブの会場として使われています。`,
        },
      ]
    },
    related: [
      { href: "/events/live/", label: "ライブスケジュール" },
      { href: "/events/venue/", label: "会場別イベント" },
    ],
    match: isLiveVenue,
  },
  {
    slug: "event-space",
    label: "イベント会場",
    title: "秋葉原のイベントスペース・展示会場",
    heading: "秋葉原イベントスペース・展示会場ガイド",
    description: (n) =>
      `秋葉原のイベントスペース・展示会場${n}件を紹介。POP UP SHOP、企画展、原画展、トークイベント、展示会が開かれる会場の場所とアクセスを地図つきで確認できます。`,
    lead: [
      "秋葉原では、作品のPOP UP SHOPや企画展、原画展、企業の展示会が毎週のように開かれています。常設店ではないため、同じ会場でも時期によって内容がまったく変わります。",
      "会場名は知っていても場所が分からない、というときに使えるよう、秋葉原駅からの距離と地図をまとめました。",
    ],
    criteria:
      "掲載基準：展示・物販・トークイベント等の会場として使われるスペース（ライブハウスを除く）。",
    faqs: (spots) => {
      const popup = spots.filter((s) =>
        /POP ?UP|ポップアップ/i.test(`${s.tags?.join()} ${s.description}`),
      )
      return [
        {
          q: "秋葉原でPOP UP SHOPがよく開かれる会場は？",
          a: `${names(popup, 5)}などがPOP UP SHOPの会場として使われています。`,
        },
        nearestFaq("秋葉原駅から近いイベント会場は？", spots),
      ]
    },
    related: [
      { href: "/events/popup/", label: "POP UP SHOP" },
      { href: "/events/exhibition/", label: "展示・企画展" },
      { href: "/events/venue/", label: "会場別イベント" },
    ],
    match: (s) =>
      s.category === "イベント・ライブ" &&
      !isLiveVenue(s) &&
      /イベントスペース|イベントホール|イベント会場|ポップアップスペース|ギャラリー|展示|ホール|セミナースペース|スタジオ。/.test(
        s.description,
      ),
  },
  {
    slug: "hotel",
    label: "ホテル",
    title: "秋葉原のホテル",
    heading: "秋葉原ホテルガイド",
    description: (n) =>
      `秋葉原駅周辺のホテル${n}件を駅から近い順に紹介。駅直結、大浴場・サウナ付き、カプセル型、グループ向けなど特徴別に、チェックイン時間と地図つきで比較できます。`,
    lead: [
      "秋葉原駅はJR・日比谷線・つくばエクスプレスが使え、都内の移動にも便利な宿泊地です。早朝の物販待機や夜のライブがある日は、歩いて戻れる距離に泊まると余裕ができます。",
      "駅直結のホテルのほか、大浴場のあるホテル、コンパクトな客室のホテル、大人数で泊まれるアパートメントホテルなど、選択肢は幅広くあります。",
    ],
    criteria:
      "掲載基準：秋葉原駅から歩ける宿泊施設。料金と空室は公式サイトでご確認ください。",
    faqs: (spots) => {
      const bath = spots.filter((s) =>
        /大浴場|温泉/.test(`${s.tags?.join()} ${s.description}`),
      )
      const direct = spots.filter((s) => hasTag(s, "駅直結"))
      return [
        ...(direct.length
          ? [
              {
                q: "秋葉原駅直結のホテルは？",
                a: `${names(direct)}が駅直結です。`,
              },
            ]
          : []),
        {
          q: "秋葉原で大浴場のあるホテルは？",
          a: `${names(bath, 5)}に大浴場があります。利用時間は施設にご確認ください。`,
        },
        nearestFaq("秋葉原駅から近いホテルは？", spots),
      ]
    },
    match: (s) => s.category === "ホテル・宿泊",
  },
  {
    slug: "shrine-history",
    label: "神社・歴史",
    title: "秋葉原周辺の神社・歴史スポット",
    heading: "秋葉原周辺の神社・歴史スポットガイド",
    description: (n) =>
      `秋葉原から歩いて行ける神社・歴史スポット${n}件を紹介。神田明神、湯島聖堂、ニコライ堂、万世橋など、電気街めぐりとあわせて回りたい名所を地図つきでまとめました。`,
    lead: [
      "電気街のイメージが強い秋葉原ですが、少し歩けば江戸から昭和にかけての歴史を感じる場所が点在しています。北西の御茶ノ水方面には神田明神・湯島聖堂・ニコライ堂、南の神田川沿いには万世橋や柳森神社があります。",
      "ショップが開く前の午前中に参拝し、昼から電気街へ向かう回り方もおすすめです。",
    ],
    criteria: "掲載基準：神社・教会・史跡・歴史的建造物。",
    faqs: (spots) => [
      nearestFaq("秋葉原駅から近い歴史スポットは？", spots),
      {
        q: "秋葉原の近くにある神社は？",
        a: `${names(
          spots.filter((s) => hasTag(s, "神社")),
          5,
        )}があります。`,
      },
    ],
    match: (s) =>
      s.category !== "グルメ・カフェ" &&
      hasTag(s, "神社", "教会", "史跡", "歴史的建造物", "歴史的建物"),
  },
  {
    slug: "open-late",
    label: "夜も営業",
    title: "秋葉原で夜22時以降も開いている店・遊び場",
    heading: "秋葉原で夜遅くまで開いている店ガイド",
    description: (n) =>
      `秋葉原で夜22時以降も営業しているショップ・ゲームセンター${n}件を紹介。仕事帰りやイベント後に買い物・ゲーム・カード対戦ができる店を営業時間と地図つきで探せます。`,
    lead: [
      "秋葉原の物販店は20時前後に閉まるところが多く、夜に着くと開いている店が限られます。一方で、ゲームセンターや一部のカードショップ、ディスカウントストアは22時を過ぎても営業しています。",
      "仕事帰りやライブのあとに寄れる店を、営業時間から抽出しました。",
    ],
    criteria:
      "掲載基準：営業時間の終了が22時以降、または24時間営業の店舗（飲食店を除く。曜日限定を含む）。",
    faqs: (spots) => {
      const allDay = spots.filter(isAllDay)
      return [
        ...(allDay.length
          ? [
              {
                q: "秋葉原に24時間営業の店はありますか？",
                a: `物販店では${names(allDay)}が24時間営業です。${HOURS_NOTE}`,
              },
            ]
          : []),
        nearestFaq("秋葉原駅から近く、夜も開いている店は？", spots),
      ]
    },
    related: [
      { href: "/spots/gourmet/scene/late-night/", label: "深夜営業の飲食店" },
    ],
    match: (s) =>
      isShop(s) &&
      (isAllDay(s) || parseHourRanges(s.hours).some(([, e]) => e >= 22 * 60)),
  },
  {
    slug: "open-early",
    label: "朝から営業",
    title: "秋葉原で朝10時までに開く店",
    heading: "秋葉原で朝から開いている店ガイド",
    description: (n) =>
      `秋葉原で朝10時までに開店するショップ・ゲームセンター${n}件を紹介。11時以降に開く店が多い秋葉原で、午前中から買い物や遊びを始められる店を営業時間と地図つきで探せます。`,
    lead: [
      "秋葉原は11時や12時に開く店が多く、早く着くと時間を持て余しがちです。朝から動きたい人向けに、10時までに開店する店をまとめました。",
      "平日と土日祝で開店時間が違う店もあります。土日祝だけ10時に開く店も含むため、各店の営業時間を確認してください。",
    ],
    criteria:
      "掲載基準：開店時刻が10時以前、または24時間営業の店舗（飲食店を除く。曜日限定を含む）。",
    faqs: (spots) => [
      {
        q: "秋葉原の店は何時に開きますか？",
        a: `11時〜12時開店の店が多めですが、${names(spots, 5)}など、10時までに開く店も${spots.length}件掲載しています。${HOURS_NOTE}`,
      },
    ],
    related: [
      { href: "/spots/gourmet/scene/morning/", label: "朝食・モーニング" },
    ],
    match: (s) =>
      isShop(s) &&
      (isAllDay(s) || parseHourRanges(s.hours).some(([start]) => start <= 10 * 60)),
  },
]

export const MIN_SPOTS_PER_GUIDE_PAGE = 5

// Computed once: every spot page cross-links its guides, and the spot data
// never changes within a build.
const spotsByGuide = new Map(
  spotGuides.map((guide) => [
    guide.slug,
    sortGourmetSpots(getDetailPageSpots().filter(guide.match)),
  ]),
)

export const getSpotsByGuide = (guide: SpotGuide): Spot[] =>
  spotsByGuide.get(guide.slug) ?? []

const pagedGuides = spotGuides.filter(
  (guide) => getSpotsByGuide(guide).length >= MIN_SPOTS_PER_GUIDE_PAGE,
)

/** Guides with enough spots behind them to publish. */
export const getPagedGuides = (): SpotGuide[] => pagedGuides

export const getGuideBySlug = (slug: string): SpotGuide | undefined =>
  getPagedGuides().find((guide) => guide.slug === slug)

/** Guides a given spot appears in — used to cross-link from detail pages. */
export const getGuidesForSpot = (spot: Spot): SpotGuide[] =>
  getPagedGuides().filter((guide) => guide.match(spot))
