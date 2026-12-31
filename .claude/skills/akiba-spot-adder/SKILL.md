---
name: akiba-spot-adder
description: Use this skill when the user gives one or more URLs (official shop site, Tabelog/Hot Pepper/Google Maps listing, press release, news article, SNS profile) or a shop name and asks to add it as a spot (スポット追加, 店を登録, スポットに載せて) to `data/spots.json`. It covers fetching the page, checking for an existing spot (including tier B OSM records to promote), filling every field in the house style, area tags, geocoding, saving the spot image under `public/images/spots/`, and validating.
---

# Akiba Spot Adder

Add a shop / venue / landmark in or around Akihabara to `data/spots.json` from the URL(s) the user gives.

Helper script (stdlib only): `python3 .claude/skills/akiba-spot-adder/scripts/spot.py <command>`

- `fetch <url>...` — title, og:image, description, JSON-LD and address/hours/access-like lines
- `dedup --url U --name N --address A --lat X --lng Y` — existing-spot check (URL / name+aliases / address / 40 m radius)
- `geocode "<address>"` — GSI lat/lng, rejected outside the Akihabara box
- `area "<address>"` — suggested area tag
- `next-id` — next free id
- `image "<image-url>" <slug>` — save to `public/images/spots/<slug>.<ext>` (never overwrites) and print width/height

Redirect long output to a file under the scratchpad and read it if a hook eats stdout.

## Batch From The Shop Queue

When asked to add new shops without URLs (「新規店舗をスポットに」「新店を登録」), run the harvester's shop pass first:

```bash
pnpm -s harvest shops > <scratchpad>/shops.txt 2>&1
```

It writes `tmp/shop-queue.json`. Take every `shops[]` entry with `spot: "add"` (and `spot: "exists"` entries flagged `住所違い=別店舗の可能性` after checking the address), and run the workflow below for each. The entry's `detail` already holds the 開店閉店.com address, access, hours, closed days, phone and website. Treat those values as leads: confirm them on the official page and use the 開店閉店.com URL only when nothing better exists. Skip entries whose opening date is still in the future unless the official page confirms the address. Report `spot: "check-closed"` entries to the user instead of editing them.

## Workflow

1. **Collect facts.** Run `spot.py fetch` on every URL the user gave. If the URL is a listing/aggregator (食べログ, ホットペッパー, Retty, news article), search for the official site or official SNS and fetch it too. If a fetch is blocked or JS-only, delegate to the `web-scraper` agent with the exact fields: name, address (with building/floor), hours, closed days, access, website, og:image, genre, price/admission.
2. **Check duplicates** before writing anything:
   ```bash
   python3 .claude/skills/akiba-spot-adder/scripts/spot.py dedup --url "<official>" --url "<listing>" --name "<name>" --name "<short/romaji name>" --address "<address>"
   ```
   Run again with `--lat/--lng` after geocoding. Judge each hit:
   - Same shop already **tier A / untiered** → update that entry (merge missing fields, add aliases, refresh `lastVerified`). Do not create a second spot.
   - Same shop as a **tier B** (usually `dataSource: "osm"`, slug `osm-node-…`) → promote it in place: keep `id`, `slug`, `osmId`, `dataSource`, `addressSource`; set `tier: "A"`, rewrite `name`/`description`, add `address`/`access`/`hours`/`closed`/`website`/`tags`/`aliases`/`lastVerified`. Put the old name in `aliases` if it changes.
   - Same address but a different floor/tenant → it is a different spot; add it.
   - The shop has **closed / moved out of the area** → do not add; tell the user.
3. **Geocode** with `spot.py geocode "<address>"`. Use the official map pin / JSON-LD `geo` when present instead. Round to 6 decimals. If only the town matches (warning), say so in the summary and keep it unless clearly wrong.
4. **Area tag** with `spot.py area "<address>"` (see Area Tags). Cross-check against the `NEARBY` spots from dedup.
5. **Image**: use the official site's og:image or a storefront/lead image from the official site. Save with `spot.py image`. Skip the image when the only candidate is a logo-less banner of unrelated content, a third-party user photo, or anything clearly copyrighted by someone else unrelated to the shop (`image` is optional; a placeholder is shown).
6. **Write the entry** (see Entry Format). New spots go at the end of the array with `next-id`.
7. **Validate**: `pnpm run validate:spots 2>&1 | grep -E "<slug>|<id>|FATAL"`. The data already has unrelated errors (old tier A spots without `access`), so the exit code is not a signal: fix every error that names your slug, and do not touch other spots unless asked. Review warnings mentioning your slug (same-address warnings are fine for different tenants). Run `pnpm build` only if the user asks or several spots were added in one batch.
8. **Report** to the user: added/updated spot (id, slug, `/spots/<slug>/`), the facts you could not confirm, and the image source.

## Source Rules

- Facts (hours, closed days, prices) are time-sensitive: always fetch, never write from memory.
- Prefer official site > official SNS > Google Maps / 食べログ / ホットペッパー > news articles.
- Do not invent facts. Omit `hours`, `closed`, `admission` rather than guessing. `access` is required for tier A — derive it from the address/official access text (e.g. `JR秋葉原駅 電気街口 徒歩3分`); if no official walking time exists, write `徒歩約N分` estimated from the map distance (80 m/min).
- `website` must be the shop's own page (official site, or official X/Instagram if no site). Not a listing site, unless nothing else exists.
- Chain stores: `website` should be the Akihabara branch page when one exists.

## Entry Format

Match existing entries. Key order:

```json
{
  "id": 866,
  "name": "店名 秋葉原店",
  "slug": "shop-name-akihabara",
  "category": "グルメ・カフェ",
  "description": "2〜4文。何の店か・特徴・看板メニューや取り扱い商品・使い方。",
  "address": "東京都千代田区外神田3-1-12 ○○ビル2F",
  "access": "JR秋葉原駅 電気街口 徒歩3分",
  "hours": "11:00〜22:00（L.O.21:30）",
  "closed": "無休",
  "website": "https://example.com/akihabara/",
  "tier": "A",
  "dataSource": "manual",
  "lastVerified": "2026-12-09",
  "cuisine": ["ramen"],
  "tags": ["ラーメン", "電気街"],
  "aliases": ["店名", "Shop Name"],
  "lat": 35.699981,
  "lng": 139.770307,
  "image": {
    "src": "/images/spots/shop-name-akihabara.jpg",
    "alt": "店名の外観",
    "width": 1200,
    "height": 630,
    "sourceLabel": "店名 公式サイト",
    "sourceUrl": "https://example.com/akihabara/"
  }
}
```

Field rules:

- `name`: official name. Include the branch (`秋葉原店` etc.) when the official name has one.
- `slug`: lowercase kebab-case romaji/English + area suffix (`-akihabara`, `-kandasakumacho`, `-yodobashi-akiba`). Must be unique.
- `category`: one of `電気街・PCパーツ` / `アニメ・マンガ・同人` / `ゲーム・フィギュア` / `グルメ・カフェ` / `ショッピング` / `フィギュア・模型` / `イベント・ライブ` / `観光・名所` / `ホテル・宿泊`. Maid/concept cafés and bars are `グルメ・カフェ`.
- `description`: Japanese, plain 常体 (〜する / 〜がある), factual, 2〜4 sentences, no superlatives that the source doesn't back. Include what makes it worth visiting (menu, floor layout, products, price level).
- `hours` format: `11:00〜22:00`, multiple ranges joined with ` / ` or `、`, `翌2:00` past midnight, `（L.O.21:30）`. Days: `平日 …・土日祝 …`.
- `closed`: `無休` / `不定休` / `日曜・祝日` etc.
- `admission`: only for venues/facilities (`無料`, `入場料 1,000円` …).
- `tier`: `"A"` for anything added with this skill (it gets a detail page and needs `address` + `access`).
- `dataSource`: `"manual"` for new spots. Keep the existing value when promoting.
- `lastVerified`: today (`YYYY-MM-DD`).
- `cuisine`: only for `グルメ・カフェ`. Keys from `cuisineLabels` in `lib/spot-utils.ts` (e.g. `ramen`, `izakaya`, `cafe`, `maid_cafe`, `concept_cafe`, `bar`, `yakiniku`, `curry`, `sushi`, `chinese`, `japanese`). Use an existing key; most specific first (`["yakitori", "izakaya"]`).
- `tags`: 2〜5 short Japanese tags — genre/feature tags already used in the data (`ラーメン`, `コンカフェ`, `メイドカフェ`, `個室`, `飲み放題`, `深夜営業`, `ランチ`, `喫煙可`, `TCG`, `中古`, `PCパーツ` …) plus exactly one area tag (two when `UDX` / `パーツ街・ジャンク街` also applies). Check spelling against existing tags:
  ```bash
  python3 -c "import json,collections;print(collections.Counter(t for s in json.load(open('data/spots.json')) for t in s.get('tags',[])).most_common(120))"
  ```
- `aliases`: other spellings people / articles use (short name, without branch, katakana/English). Needed so article venues (`event.venue`) link to the spot.
- `image.alt`: factual (`○○の外観`, `○○の店内`, `○○の公式ビジュアル`). `sourceLabel` = `店名 公式サイト` / `公式X` etc. Add `"copyrightRisk": true` when the image is not from the shop itself (e.g. a media article or listing site photo).
- `en`: optional. Add `{name, description, access, hours, closed}` only when the user asks or the spot is a major landmark/shop that tourists look up.
- `menu` / `facilities`: add for `グルメ・カフェ` when a fetched page lists dishes, prices, budget, seats, payment etc. Format and rules are in README.md ("Menu and facilities"). Copy names and prices from the page, never from memory, and set `sourceUrl` and `checkedAt`.
- `editorComment`: never add unless the user explicitly gives the comment.

## Area Tags

`spot.py area` encodes these rules (from the existing data):

- `神田花岡町` (ヨドバシAkiba・駅中央口) → `中央口`
- `外神田1〜4丁目` → `電気街`; back streets of 外神田1丁目/3丁目 (パーツ店・ジャンク店の多い裏通り) → also or instead `パーツ街・ジャンク街`; inside 秋葉原UDX → add `UDX`
- `外神田5・6丁目` → `末広町`
- `神田佐久間町` / `神田和泉町` / 台東区 `秋葉原` → `昭和通り`
- `神田岩本町` / `岩本町` / `神田平河町` / `神田松永町` / `神田練塀町` → `岩本町`
- `神田須田町` / `神田淡路町` (万世橋側) → `電気街`

Outside these (上野・御徒町・神保町 etc.) add no area tag and confirm with the user that the spot belongs on the site.

## Checklist

- [ ] All user URLs fetched; official URL found
- [ ] `dedup` run (with name variants and coordinates); tier B promoted instead of duplicated
- [ ] `address` + `access` present, coordinates inside Akihabara
- [ ] `cuisine` keys exist in `cuisineLabels`; tags reuse existing spellings; one area tag
- [ ] Image saved via `spot.py image` (or intentionally omitted) and `width`/`height` set
- [ ] `pnpm run validate:spots` shows no error for the new/updated slug
