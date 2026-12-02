/**
 * Spot helpers with no dependency on data/spots.json. Client components
 * import from here: importing them from lib/spots pulls the whole spot
 * dataset (tier B included) into the browser bundle.
 */
import type { Spot } from "./spots"

/** Whether the spot has a detail page of its own (tier A or untiered). */
export const hasDetailPage = (spot: Pick<Spot, "tier">): boolean =>
  spot.tier !== "B"

/**
 * Japanese shop-type nouns for each cuisine key. Each value has to read
 * naturally on its own as a page heading ("秋葉原のラーメン店").
 * Mirrors CUISINE_SHOP_LABELS in scripts/merge-osm-gourmet.py.
 */
export const cuisineLabels: Record<string, string> = {
  maid_cafe: "メイドカフェ",
  concept_cafe: "コンセプトカフェ",
  girls_bar: "ガールズバー",
  collab_cafe: "コラボカフェ",
  cat_cafe: "猫カフェ",
  cafe: "カフェ",
  izakaya: "居酒屋",
  bar: "バー",
  ramen: "ラーメン店",
  noodle: "麺類店",
  toshomen: "刀削麺店",
  soba: "そば店",
  udon: "うどん店",
  sushi: "寿司店",
  japanese: "和食店",
  chinese: "中華料理店",
  curry: "カレー店",
  italian: "イタリアン",
  french: "フレンチ",
  korean: "韓国料理店",
  indian: "インド料理店",
  thai: "タイ料理店",
  vietnamese: "ベトナム料理店",
  mexican: "メキシコ料理店",
  spanish: "スペイン料理店",
  american: "アメリカン料理店",
  asian: "アジア料理店",
  international: "各国料理店",
  turkish: "トルコ料理店",
  buffet: "ビュッフェ",
  bento: "弁当店",
  regional: "郷土料理店",
  yakiniku: "焼肉店",
  tonkatsu: "とんかつ店",
  chicken: "鶏料理店",
  yakitori: "焼き鳥店",
  chanko: "ちゃんこ鍋店",
  takoyaki: "たこ焼き店",
  fried_food: "揚げ物店",
  western: "洋食店",
  tempura: "天ぷら店",
  steak: "ステーキ店",
  seafood: "海鮮料理店",
  fish: "魚料理店",
  unagi: "うなぎ店",
  donburi: "丼もの店",
  beef_bowl: "牛丼店",
  gyoza: "餃子店",
  okonomiyaki: "お好み焼き店",
  yakisoba: "焼きそば店",
  shabu_shabu: "しゃぶしゃぶ店",
  sukiyaki: "すき焼き店",
  teppanyaki: "鉄板焼き店",
  hot_pot: "鍋料理店",
  oden: "おでん店",
  pizza: "ピザ店",
  burger: "ハンバーガー店",
  sandwich: "サンドイッチ店",
  kebab: "ケバブ店",
  sweets: "スイーツ店",
  crepe: "クレープ店",
  donut: "ドーナツ店",
  bubble_tea: "タピオカ店",
}

export const getCuisineLabel = (cuisine: string): string =>
  cuisineLabels[cuisine] ?? cuisine

/** Placeholder description bulk-imported spots carry ("秋葉原エリアの居酒屋"). */
export const GENERIC_DESCRIPTION = /^秋葉原エリアの\S+$/
