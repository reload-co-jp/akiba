import type { Article } from "lib/article-utils"

/** 「コラボ」タグ */
export const COLLAB_TAG_ID = 80

/** カフェ系タグ（カフェ / キュアメイドカフェ / メイドカフェ） */
const CAFE_TAG_IDS = [57, 64, 131, 263]

const CAFE_TITLE_RE = /カフェ|グラッテ|Gratte|cafe|Café|喫茶|Drink Stand/i

/** 「コラボ」タグが付いた記事 */
export const isCollab = (a: Pick<Article, "tagIds">) =>
  a.tagIds.includes(COLLAB_TAG_ID)

/**
 * コラボカフェ判定。「コラボ」タグ必須 + カフェ系タグ or タイトルにカフェ系語。
 * カフェ系タグだけで判定すると新店舗・リニューアル記事が混ざるため。
 */
export const isCollabCafe = (a: Pick<Article, "tagIds" | "title">) =>
  isCollab(a) &&
  (a.tagIds.some((tid) => CAFE_TAG_IDS.includes(tid)) ||
    CAFE_TITLE_RE.test(a.title))
