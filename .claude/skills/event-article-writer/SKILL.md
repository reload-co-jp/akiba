---
name: event-article-writer
description: Use this skill when adding or updating event articles for the Akiba site from source pages such as official event sites, ticket pages, event listings, or press releases. It covers researching the event, extracting facts and image URLs, updating `data/articles.json`, saving article thumbnails under `public/images/articles/`, and verifying the site build.
---

# Event Article Writer

Create or refresh event articles for this repository's Akiba event media.

Read [references/article-format.md](references/article-format.md) before editing article data.

## Workflow

Delegate the fetching steps (2 and 5) to the `web-scraper` agent — it runs on a cheap model and returns structured JSON, keeping raw page output out of this context. Everything else (dedup, editorial judgement, `data/articles.json` edits, verification) stays here.

1. Identify every event source used for discovery and fact confirmation.
2. Confirm the event facts from primary or clearly attributable sources — delegate the page fetches to `web-scraper`, batching all source URLs into one call.
3. Before drafting, check `data/articles.json` for duplicates using source URLs and event identity (see [Duplicate Handling](#duplicate-handling)).
4. If a duplicate exists, merge the new source/facts into the existing article instead of creating another entry.
5. Download a usable thumbnail image when available — `web-scraper` may fetch it to a path you specify.
6. Add or update the article entry in `data/articles.json`, including the `en` translation field (and `zh` for event articles).
7. Run `pnpm run validate:articles` for a fast structural check (see [Verification](#verification)); fix anything it reports.
8. Verify the article route and metadata with `pnpm build` once the batch is done.

## Copyright Rules

These override every other instruction in this skill.

- News media and aggregators (hosts in `scripts/discovery-only-hosts.json`: AKIBA PC Hotline! and all other impress.co.jp sites, ASCII.jp, エルミタージュ秋葉原, 電撃ホビーウェブ, Collabo Cafe, 開店閉店.com, etc.) are for discovery only. Take the topic (who, what), nothing else.
- Take every fact from an official source: the shop, organizer, venue, maker or public body's own site, official SNS, ticket page or press release. If no official source can be reached, do not write the article.
- Never copy or closely paraphrase a source, including its headline, structure or word order. Write from the confirmed facts in your own sentences. This applies to official pages and press releases too.
- Do not quote source text as a blockquote. A short official product, menu or event name is fine.
- Never save an image from a media or aggregator page. Use an image the official source released for publicity (press release material, official event page), or omit `image`; a placeholder is shown.
- `sources` lists the official pages the facts came from. Do not list a media page, and do not write 「〇〇によると」 to relay its reporting.
- Impress asked for removal of articles based on AKIBA PC Hotline! in December 2026. Do not recreate those pages from its coverage. `validate:articles` rejects any article that cites it.

## Source Rules

- Browse the web for event details. Event dates, prices, venues, and reservation rules are time-sensitive.
- Prefer official event sites, official ticketing pages, official SNS, venue pages, and primary press releases.
- If the official source blocks scraping, look for another official page (press release, official SNS, venue page). Do not fall back to a news article.
- Keep every official page used to confirm the article in `sources`. Do not list discovery-only pages.
- Add every available official link to `sources`: event/campaign pages, ticket/reservation pages, venue/shop pages, official SNS posts and primary press releases. The article detail page renders `sources` under `公式URL・参考URL`.
- When starting from an aggregator or press article, find the official event/shop/venue page and write only from that.
- If `image.sourceUrl` points to an official/reference page that is not already listed, add the same URL to `sources` too.
- When updating an existing article because a duplicate was found from a new source, append the new source to `sources` if absent and merge any newly confirmed useful facts into `summary`/`content`/`event`. Do not create a second article for the same event/news item.
- Keep dates explicit in `YYYY-MM-DD` format inside JSON.
- Do not invent missing facts. Omit or soften claims when the source is unclear.

## Duplicate Handling

- Before creating an article, compare every discovery/confirmation URL against existing `sources[].url` and `image.sourceUrl` in `data/articles.json`.
- Normalize URLs before comparing: remove fragments, common tracking parameters (`utm_*`, `fbclid`, `gclid`, etc.), trailing slashes, and obvious mobile/desktop variants.
- A source URL match means the article already exists unless the source page clearly refers to a different event. Merge into the existing article.
- If source URLs do not match, still check for duplicates by title/keyword, slug and image filename tokens, official event IDs, venue/date, performer/work name, campaign name, and product/shop name.
- When the same event/news item exists, preserve the existing `id` and `slug`; add new `sources`, merge newly confirmed facts, and update the image only when the new source provides a better or more official image.
- If an existing article lacks details that the new source confirms, update `summary`, `content`, `event`, and `en` so the article contains the combined best information.
- If a duplicate article already exists as a separate entry, merge useful information into the chosen canonical article, remove the duplicate entry, and delete any now-unreferenced image files.

## Writing Rules

- Match the existing article voice in `data/articles.json`: concise, factual, and event-guide oriented.
- Keep the JSON entry shaped like the existing article schema in the reference file.
- Use a short summary that works in cards and metadata.
- Do not quote or reuse source sentences, taglines or descriptions. State the facts in your own words.
- Structure `content` with these sections unless the event genuinely needs a variation:
  - `## 概要`
  - `## 内容`
  - `## 開催情報`
  - `## こんな人におすすめ`
- **Section writing guidance:**
  - `## 概要`: 2〜3文の prose で書く。何のイベントか・どこが特徴か・なぜ注目かを文章で説明する。箇条書き禁止。
  - `## 内容`: 最初に 1〜2文の prose で全体像を説明し、続けて公式情報で確認した展示物・メニュー・グッズ・特典などを箇条書きにする。商品名・メニュー名・演者名などの固有名詞は正確に書き、説明文は自分の言葉で書く。ソースの文章・構成・並び順をなぞらず、読者に必要な項目を選ぶ。prose なしで箇条書きだけで始めない。
  - `## 開催情報`: 日時・会場・料金・予約可否など構造化された箇条書きで書く。
  - `## こんな人におすすめ`: 2〜3の短い箇条書き、または 1〜2文の prose。
- Put actionable event facts in both `content` and `event`.
- Add `sources` for every article. Use the clearest human-readable label you can. Order primary/official sources first, then ticket/venue pages.
- Use labels that clarify link type, such as `公式サイト`, `公式ニュース`, `チケットページ`, `会場公式サイト`, `公式X`, `PR TIMES プレスリリース`.
- Set `authorId` to `1` on every new article.

## Translation Rules

Every new article must include an `en` field. Event articles must also include a `zh` (Simplified Chinese) field. See the section heading mapping and rules in [references/article-format.md](references/article-format.md).

- Translate all facts accurately; do not omit or invent details.
- Keep bullet structure and formatting consistent with the Japanese `content`.
- Do not translate `tags`, `event.*`, `image.alt`, or `sources`.

## Image Rules

- Save article images under `public/images/articles/`.
- Name files from the slug, for example `public/images/articles/my-event-2026.webp`.
- Use only images the official source released for publicity. Never use an image from a media or aggregator page; omit `image` instead.
- After download, check the actual file type with `file` and rename the extension if needed.
- Set `image.src` to the site path, `image.alt` to a factual description, and `image.sourceLabel` / `image.sourceUrl` when known.

## Editing Checklist

- Pick the next numeric `id` in `data/articles.json`.
- Create a stable slug in English lowercase with hyphens.
- Set `publishedAt` to the article publish date used by the site.
- Keep `tags` short and scannable.
- Set `event.reservation` to `true` only when reservation, ticket purchase, or advance registration is actually required or strongly indicated.
- Include `en` field with translated `title`, `summary`, and `content`.
- Include `zh` field (Simplified Chinese) for articles with `event` data.
- Include `authorId: 1`.

## Verification

- After every `data/articles.json` edit, run `pnpm run validate:articles` (or `python3 scripts/validate-articles.py`) first. It checks JSON syntax, required fields, duplicate id/slug, unknown `tagIds`/`authorId`, date formats, `event.startDate <= endDate`, and `image.src` pointing at a file that actually exists under `public/images/articles/` — in well under a second, without invoking Next.js. Fix everything it reports before moving on.
- Only run `pnpm build` once, after the validator is clean and all articles in the batch are written — not after every single edit. It's the one check that confirms actual route generation and OGP wiring, which the validator can't see.
- Confirm the generated route appears in `pnpm build` output.
- If an image was added, make sure the file exists under `public/images/articles/`.
- If the article includes `image`, the detail page should emit the OGP image automatically through existing app code.
