---
name: akiba-article-harvester
description: >
  Use this skill when asked to find, collect, or add new Akihabara-related
  articles by checking recurring source sites for events, campaigns,
  collaborations, pop-ups, store openings, closures, local news, and notable
  happenings in or around Akihabara, including "秋葉原で起こった出来事". It
  prioritizes bulk harvesting: collect many candidates, remove duplicates against
  `data/articles.json`, confirm facts, then add as many non-duplicate articles
  as can be safely verified in one pass.
metadata:
  short-description: 秋葉原記事候補を重複除外し一括記事化する
---

# Akiba Article Harvester

Find new Akihabara article candidates from a fixed set of sources, dedupe, then create verified article entries. Candidates include events and non-event "秋葉原で起こった出来事": shop openings, renewals, closures, campaigns, notable product/store launches, area changes, local services, incidents, public notices, culture/news tied to Akihabara.

Use before `$event-article-writer` when asked "秋葉原の記事を作成", "秋葉原で起こった出来事を拾う", "秋葉原ニュースを拾う", "イベントを拾う", "新規記事候補を探す", "巡回して追加", or given a source-list page instead of a specific event page.

## Copyright Rules

Follow `Copyright Rules` in the `event-article-writer` skill; they override anything below. In short: news media and aggregators (`scripts/discovery-only-hosts.json`, including AKIBA PC Hotline!) only tell you that a topic exists. Take facts from official sources, write in your own words, never save media images, and list only the official pages in `sources`. No reachable official source means no article: log it as `insufficient_facts`.

## Quick Start

1. Read [references/source-list.md](references/source-list.md).
2. Run `pnpm harvest scan` first (no agent needed): lists every primary/aggregator source, dedups each kept row (URL/slug/image tokens + short title keywords, which catches the gnews reworded-title blindspot), fetches `detail` for every `new` row in parallel, and writes `tmp/harvest-queue.json` with `status` = `new` (with `detail`), `maybe_dup` (with `matches` — open the listed slugs and compare venue/dates; also the merge-check queue), or `needs_official` (media/aggregator row: find the official page and run `detail` on it), or `needs_resolve` (gnews redirect, resolve real URL then `pnpm harvest dedup`). Source fetch errors are in `errors` — rerun with escalated network permissions. Then delegate only the X.com/news discovery and any `needs_resolve`/failed-detail URLs to `web-scraper`. Fallback / manual path: delegate to `web-scraper` agent (see [Scraping Delegation](#scraping-delegation)): run `scripts/harvest.py` (see [Harvest Script](#harvest-script)), not WebFetch — WebFetch here gets redirected/throttled by context-mode and burns tool calls before failing. `python3 .claude/skills/akiba-article-harvester/scripts/harvest.py list all` covers every primary/aggregator source in one pass. Run X.com live search and news/discovery sources separately — the script doesn't cover those.
2b. Run `pnpm -s harvest shops` for new/closed shops (spots + opening articles). See [New Shops](#new-shops).
3. Build a candidate queue. Maximize verified candidates; don't cap at 5-10. Stop only when sources are exhausted or verification is blocked.
4. Extract candidates clearly tied to Akihabara, adjacent Kanda/Ochanomizu/Iwamotocho, or venues the site already covers. Include both events and non-event local happenings.
5. Dedupe the whole queue with `harvest.py dedup "<keyword|url>" ...` (see [Duplicate Check](#duplicate-check)) BEFORE deep fact-checking — most rejections happen here. Always include the discovery/confirmation source URL so dedup can compare against `sources[].url`.
6. For each remaining candidate, delegate `harvest.py detail "<url>"` fetches to `web-scraper` (batch all URLs into one delegation): date/announcement timing, location, operator/organizer, price/user impact, reservation/ticket rules, image. Keep every source page used. **Include confirmed duplicates in the same delegation as merge-checks** (see [Merge-Check Duplicates](#merge-check-duplicates)) — a duplicate is not done until its newer source has been compared against the existing article.
7. Add all verified non-duplicate articles and all duplicate merges in one edit batch per `$event-article-writer`. Include official/reference links in `sources`. Set `authorId: 1` on every new article. Run `pnpm run validate:articles`, fix anything reported, then `pnpm build` once.

## Scraping Delegation

Fetching/extraction run on the cheap `web-scraper` agent (Haiku) — raw listing/detail output never enters the main conversation, only structured candidate JSON.

Delegate:
- **Listing sweep** (step 2): one `Agent` call, `subagent_type: "web-scraper"`, `harvest.py list all` + X.com/news sources, returning each candidate as `{source_url, title, date_text}`.
- **Detail confirmation** (step 6): one `Agent` call with all remaining candidate URLs, returning date/venue/price/official URL/image URL/summary per URL. For duplicate merge-checks, pass the existing slug + newer source URL/title and ask for only NEW or CONFLICTING facts vs the existing article (the agent can read `data/articles.json` itself).

Keep in main context (editorial/state-changing, not scraping): dedup + hold/reject decisions, `harvest.py exclude` logging, all `data/articles.json` edits, image placement, `validate:articles`, `pnpm build`.

Give the agent explicit URLs and exact fields wanted — it doesn't judge scope, duplicates, or article-worthiness.

### Avoiding the ls-noise hook

A PreToolUse hook here prepends a full directory listing to raw Bash stdout, burning context across harvest calls. Redirect script output to a temp file and Read it back instead of letting it print directly:

```
python3 .claude/skills/akiba-article-harvester/scripts/harvest.py list all > /tmp/harvest_out.txt 2>&1
```
Then `Read` `/tmp/harvest_out.txt`. Applies to every `harvest.py` call below.

### DNS / Network Failures

Sources often fail in agent sandboxes with transient DNS/network errors. The script retries automatically (3 attempts, backoff). On `FETCH FAILED after retries` or DNS errors like `Temporary failure in name resolution`, rerun the same `harvest.py` command with escalated network permissions rather than switching to manual fetching.

Images: `pnpm harvest image "<image-url>" "<slug>"` — saves `public/images/articles/<slug>.<ext>` and REFUSES if that slug already exists as an article or image file (never overwrites; a refusal means re-check dedup). Don't `curl -o`/`cp` into `public/images/articles/` directly. On DNS/sandbox failure, rerun with escalated network permissions.

## Harvest Script

`scripts/harvest.py` bakes in source-specific parsing fixes from past runs (wrong href shapes, titles hidden in `title=""` attrs, stale archived listings — see script comments). Subcommands (`pnpm harvest <subcommand>` = `python3 .claude/skills/akiba-article-harvester/scripts/harvest.py <subcommand>`):

- `scan [out.json]` — list all → dedup → detail for `new` → `tmp/harvest-queue.json`. See Quick Start step 2.
- `shops [out.json]` — new/closed shop pass → `tmp/shop-queue.json`. See [New Shops](#new-shops).
- `image "<url>" "<slug>"` — collision-safe image download.

- `list <source|all>` — candidate `(title, url)` pairs for one source (`atre`, `shosen`, `prtimes`, `walkerplus`, `kaiten_heiten`, `collabocafe`, `enjoytokyo`, `akibapc_info`, `akibapc_event`, `animate_onlyshop`, `animate_gratte`, `mogra`, `club_goodman`, `volks_akiba2`, `2k540`, `akiba_or_jp`, `gnews`, `gnews_gamers`, `gnews_amiami`, `gnews_kotobukiya`, `gnews_bellesalle`, `gnews_udx`, `gnews_gigo`, `gnews_shop`, `gnews_popup`, `gnews_exhibit`, `gnews_kandamyoujin`, `gnews_yodobashi`) or `all`. Collapses syndicated title duplicates (same story, multiple outlets — common on gnews) to one row with `(xN)`, and drops out-of-scope rows per [Candidate Rules](#candidate-rules) (crime/incident with no local-impact angle, routine stock/restock and lottery/preorder sale posts with no event/opening/closing/collab angle, Howl.link mirrors of X profiles). Also auto-skips rows whose URL (normalized) exactly matches an existing article's `sources[].url`/`image.sourceUrl`, or a URL already logged in `references/excluded-candidates.jsonl` — these are rows a prior harvest pass already turned into an article or explicitly held/rejected, so re-listing and re-researching them every pass is wasted work. Header reports `(N shown / M total, K crime-noise filtered, K stock-noise filtered, K already-in-articles.json skipped, K previously-excluded skipped)`. This URL-exact-match skip works well for primary/aggregator sources (collabocafe, kotobukiya, gamers, atre, shosen, animate, ...) since they reuse a stable per-event URL across passes; it rarely fires on the `gnews*` queries because Google News wraps a fresh redirect token per crawl (see [gnews redirect note](#duplicate-check) below) — those still need the full `dedup` batch every pass. Pass `list all --all` (or `list <source> --all`) to disable the skip and see every raw row, e.g. when you suspect the filter itself is hiding something it shouldn't. Heuristic on title text only for the noise filters — if a pass seems to miss something, rerun `list <source>` and check total vs filtered.
- `detail <url>...` — fetches detail page(s), prints `TITLE`/`OGIMG`/`OGDESC`/`FACTS` (date, venue, price, reservation lines). Use for step 6 instead of WebFetch. Warns if page mentions 神保町/グランデ (shosen Jimbocho store — out of scope).
- `dedup <candidate>...` — see [Duplicate Check](#duplicate-check). Also checks `references/excluded-candidates.jsonl` and prints `PREVIOUSLY EXCLUDED (<reason>, checked <date>)` so a held/rejected URL isn't re-researched.
- `exclude "<url>" "<reason>" "<note>"` — append one held/rejected candidate to `references/excluded-candidates.jsonl`. See [Excluded Candidates Log](#excluded-candidates-log).

If a source's HTML structure changes and extraction breaks, fix the relevant `SOURCES` entry (or `GNEWS_QUERIES`) in the script directly — keeps the fix for future runs.

## New Shops

Run `pnpm -s harvest shops > <scratchpad>/shops.txt 2>&1` on every pass, after `scan`. `scan` alone misses new shops: 開店閉店.com rows dedup as `maybe_dup` against roundup articles (the UDX renewal article names every tenant), and nothing in `scan` checks `data/spots.json`.

`shops` parses each `kaiten_heiten` row's detail page into spot-ready fields (`name`, `kind` 開店/閉店/移転, `date`, `address`, `access`, `hours`, `closed`, `phone`, `website`, `summary`). It then checks the shop against both data files:

- `spot=add`: no spot has this shop. Hand it to `$akiba-spot-adder` with the queue's `detail` and the kaiten URL. Find the official page first: kaiten pages are summaries, and its `website` is often the chain's top page.
- `spot=exists`: a spot matches by name or URL. When the match says `住所違い=別店舗の可能性`, it is usually another branch of the same chain (e.g. ローストビーフ大野 秋葉原店 vs 秋葉原UDX店). Open both and add the new branch as its own spot if the addresses differ.
- `spot=check-closed`: a 閉店 row whose shop still has a spot. Report it to the user. Don't delete the spot without asking; spots.json has no closed flag.
- `article=new`: no article names the shop. Write an opening/closing article when the shop is a standalone story: a notable chain's first Akihabara store, an otaku/electronics shop, a closure of a long-running shop, or a relocation. Skip it when a roundup (mall renewal, AKIBA PC Hotline!「最近の秋葉原」) already covers it and the shop has nothing more to say.
- `article=covered`: the listed slugs already name the shop. Merge-check them as usual (opening date, hours, price).

The `shop_news` part of the queue lists shop-related rows (開店/閉店/オープン/移転…) from `gnews_shop`, AKIBA PC Hotline!, PR TIMES and アトレ, with article dedup matches. They are title-only: read the shop name from the article, then run `spot.py dedup --name` for the spot side. Many gnews rows are syndicated press releases of shops already in `shops`.

## Excluded Candidates Log

`references/excluded-candidates.jsonl` records every researched candidate URL that was held/rejected — not a duplicate (that's `sources[].url` in `data/articles.json`), but out of scope, ended, or not worth an article. Without it, the same low-value URL gets re-fetched and re-evaluated every pass.

- One JSON object/line: `{"url": "...", "reason": "...", "note": "...", "checked": "YYYY-MM-DD"}`.
- `reason` values: `out_of_scope_venue` (e.g. shosen Jimbocho/Grande), `event_ended` (period already over), `not_akihabara_specific` (real event tied to non-Akihabara location or generic national campaign), `insufficient_facts` (source lacked confirmable core facts), `low_value` (in-scope but not worth an article).
- `dedup` auto-checks candidate URLs (and `keyword|url`) against this log and prints `PREVIOUSLY EXCLUDED` — treat as a duplicate signal: skip deep fact-checking unless something material changed (e.g. `insufficient_facts` with a new source now confirming facts, or `event_ended` that's actually a new run at a new venue/date).
- Log immediately after holding/rejecting during a pass: `python3 .claude/skills/akiba-article-harvester/scripts/harvest.py exclude "<url>" "<reason>" "<short note>"`. Do this per-candidate, not just a summary at the end.
- Don't log a candidate that turned out to be a duplicate of an existing article — `sources[].url` already covers that; `dedup`'s `SOURCE URL MATCH`/slug-token checks catch it next pass.

## X.com Discovery

- Include X.com live search in every broad pass: source-list URL plus keyword variants (`秋葉原 イベント`, `秋葉原 コラボ`, `秋葉原 ポップアップ`, `秋葉原 オープン`, `秋葉原 閉店`, `秋葉原 ニュース`, `秋葉原 出来事`, `秋葉原 話題`, `アキバ イベント`, `AKIHABARA POP UP`) and venue names.
- X.com is discovery/supporting evidence only — never write an article from an unverified tweet alone.
- Prefer official venue/shop/organizer/publisher/label/brand accounts. Drop fan accounts, repost aggregators, anonymous accounts unless linking to an official page.
- When X reveals a candidate, search the exact title/account/venue/date/domain for a primary source. Write only after confirming date, venue, price/admission, reservation/ticket rules, and usable image from official/primary sources.
- Record an X.com source only when the official post confirms a fact not covered elsewhere, or as the discovery source alongside a primary confirmation source.
- If X.com blocks browsing/login, fall back to web search targeting `x.com` and official sites; report X.com blocked only if no usable result is found.

## Bulk Harvesting Bias

- Default: maximize safe additions — add every in-scope, non-duplicate, fact-confirmed candidate, all in one pass.
- Don't ask the user to pick unless too many low-confidence options or conflicting sources.
- Favor complete facts and usable images; skip uncertain candidates rather than slowing the batch.
- Under time/quality pressure, prioritize near-future events, official/primary sources, clear Akihabara venues, distinct article variety.
- One JSON edit batch for all selected candidates, save all images, one build.

## Candidate Rules

Include:
- Events, fairs, pop-ups, collaborations, campaigns, exhibits, performances, signings, workshops, and other scheduled visitor-facing activities.
- Non-event happenings: store openings/reopenings/renewals/relocations/closures, service launches, notable local product launches, local campaigns, building/area changes, facility updates, public notices, incidents with clear public impact, culture/news with clear reader value.
- Items in or materially affecting Akihabara proper, around Akihabara Station, Suehirocho, Kanda, Awajicho/Ochanomizu, Iwamotocho, or venues already used by existing articles.
- Reservation/ticket/preorder/application pages only when the physical venue/store/pickup point/local action is in scope.

Exclude:
- Ordinary PC/electronics stock arrivals, restocks, sales (入荷・販売情報) with no collab/event angle — e.g. GPU/CPU restocks, parts sales, junk lots, price drops. Include only when tied to a collab, event, opening/closure, or other notable local happening.
- Generic national campaigns with no specific Akihabara venue.
- Pure press releases with no local action/venue/impact/Akihabara-specific reader value.
- Crime/accident/emergency items whose only value is sensational detail; include only with clear local public impact (closures, access restrictions, safety notices, major service changes).
- Items already in `data/articles.json`.
- Items with missing core facts no reliable source can confirm. Events need date + venue. Non-events need announcement/effective date, location/affected entity, and concrete user impact.

## Duplicate Check

**Title-keyword search alone under-detects duplicates.** Articles here are usually titled formally/officially (e.g. `「オタクに優しいギャルはいない!?」POP UP SHOPがボークス秋葉原ホビー天国2で開催`) while aggregators use colloquial nicknames (e.g. collabocafe's `オタギャル`) — a plain `rg` for the colloquial keyword finds nothing even if already added. Don't re-learn this the expensive way.

Before writing, for every candidate, run one batched check:

```
python3 .claude/skills/akiba-article-harvester/scripts/harvest.py dedup \
  "<keyword1>|<source-url-1>" "<keyword2>|<source-url-2>" ... > /tmp/dedup_out.txt 2>&1
```

Then `Read` `/tmp/dedup_out.txt`. Checks per candidate:
1. Japanese keyword as substring of existing `title`/`summary`/`content`.
2. Romanized tokens from the candidate's own source URL (aggregator URLs carry an English slug, e.g. `.../otagal-animal-butler-and-maid-popup-store-akihabara2026/`) against existing article `slug`s.
3. Same tokens against filenames under `public/images/articles/`.

A match is a heuristic signal, not proof — open the existing article and compare dates/venue before concluding it's a true duplicate (multi-run franchises legitimately get a new pop-up periodically at the same venue).

Additional checks:
- Compare source URLs/event IDs (WalkerPlus `/event/ar0313e.../`, LivePocket `/e/...`, Atre `/news/...`).
- Treat `SOURCE URL MATCH` as an existing article unless the source page clearly changed to a different event — don't create a new article.
- If the source URL doesn't match but the same item exists by title, slug/image token, venue/date, performer, campaign/product name, or official event ID, don't create another article.
- On a duplicate, always merge-check (see [Merge-Check Duplicates](#merge-check-duplicates)), then merge into the existing article: add any new source URL to `sources`, add newly confirmed facts to `summary`/`content`/`event` when useful, keep/replace the image only if better, preserve the existing slug unless the user asks to rename.
- Dedupe `sources` by normalized URL: strip fragments, tracking params (`utm_*`, `fbclid`, `gclid`, etc.), trailing slashes, mobile/desktop variants.
- Report merged duplicates under `重複`/`マージ` with the existing slug — not as skipped when source/content was added.
- When harvesting many items, maintain a temporary ledger: `new`/`merge`/`duplicate`/`hold`. `new` gets a new article; `merge` updates the existing article; `duplicate` = merge-checked with nothing new.
- Keyword-only `TEXT MATCH` on a franchise/series name (e.g. `刀猫`, `ヒロアカ`) often hits a *different* past event of the same IP. Compare venue + dates; a different venue or run = `new`, not duplicate.
- If dedup reveals two existing articles about the same event (same venue + dates), consolidate: keep the older slug, merge sources/facts from the newer one into it, delete the newer article and its image (`git rm`), and report it under `統合`.

## Merge-Check Duplicates

Duplicate candidates frequently carry newer info than the existing article (announcement first, details later): goods lineup/prices, menus, bonuses, added performers, ticket/reservation rules, hours, date/venue changes, official URLs. Every duplicate must be merge-checked before it is dropped.

- Send every duplicate's newer source (URL, or exact title for gnews redirect rows) to `web-scraper` in the step 6 batch, with the existing slug.
- Spot-check the agent's merge facts against the page text before writing (`harvest.py detail` or a keyword grep of the page) — agents have mixed up goods lists between two similar pop-ups in the same batch. Never add names/facts the page doesn't state.
- Merge only facts confirmed by the source: update `summary`, `content`, `en.summary`/`en.content` (and `zh.*` if present) in parallel, `event` (`price`, `performer`, dates, `reservation`), and replace placeholders like 「後日発表」/"To be announced" with the confirmed values.
- If dates/venue changed, update `event` and state the change in content. If the newer source is a clearly different run (new dates/venue), treat as `new`.
- Add the newer source to `sources` (dedupe by normalized URL; official first). Skip gnews redirect URLs — record the resolved article URL instead.
- Don't bump `publishedAt`; don't rename the slug.
- Nothing new → leave the article untouched and list it under `重複`.
- Rerun the dedup batch once more right before final edits with the full selected list, to catch late duplicates.
- Every `hold`/rejected candidate must be logged to `references/excluded-candidates.jsonl` via `harvest.py exclude` — see [Excluded Candidates Log](#excluded-candidates-log). This is what makes the next pass skip re-researching it.

## Source Recording

- Every article keeps its official confirmation sources in `sources`.
- Save the official pages actually used: official page, ticket page, venue page, press release, and official SNS page when it confirms facts. Leave out discovery and aggregator pages.
- Add official/reference/ticket/venue/SNS URLs to `sources` when they exist — the site renders these under `公式URL・参考URL`.
- Always find a primary/official URL when the candidate comes from an aggregator. If there is none, hold the candidate.
- When `image.sourceUrl` points to an official/reference page not already in `sources`, add it too.
- Order: primary/official first, then ticket/venue.
- Keep multiple `sources` entries when the same event has multiple sources — don't replace the earlier one.
- Dedupe sources by normalized URL (ignore trailing slashes, tracking params, mobile/desktop variants).
- Use clear labels: `公式サイト`, `公式ニュース`, `TIGET イベントページ`, `アトレ秋葉原 公式ニュース`, `店舗公式ブログ`, `PR TIMES プレスリリース`, etc.

## Source Priority

1. Official event/campaign/venue/shop/ticket page, official store/company announcement, public notice.
2. Official SNS or press release.
3. Aggregators and news media: discovery only, never a source of facts.

When an aggregator reveals an event but not enough facts, search the exact title/venue for a primary source.

### Per-source gotchas (already baked into `scripts/harvest.py`, matters when reading its output)

- **shosen**: `/event/` listing mixes 書泉ブックタワー (Akihabara, in scope) and 書泉グランデ (Jimbocho, out of scope) without saying which. Always run `harvest.py detail` on the event URL and check for the 神保町/グランデ warning before writing.
- **gamers / amiami / kotobukiya**: their official sites block this environment (403 / Cloudflare challenge). `gnews_gamers` / `gnews_amiami` / `gnews_kotobukiya` stand in for them; resolve each row like any gnews row and confirm facts on a reachable page (PR TIMES, official SNS). Don't try to bypass the block (UA spoofing etc.).
- **animate**: `animate_onlyshop` / `animate_gratte` list items with アニメイト秋葉原 among the target stores, but many are multi-store national runs. Confirm the Akihabara store and period on the detail page.
- **collabocafe**: `/events/tag/akihabara/` includes non-Akihabara legs of multi-city tours (Osaka, Nagoya, Shinjuku, Ikebukuro, etc). Confirm the Akihabara venue explicitly in the detail page's `OGDESC`/`FACTS` — don't assume every "akihabara"-tagged item is actually there.
- **walkerplus / enjoytokyo**: area-filtered listings are noisy — many results are Tokyo-wide, not Akihabara-specific. Low-precision; verify venue text explicitly.
- **AKIBA PC Hotline! / other impress.co.jp sites**: discovery only. The publisher asked for removal of articles based on its coverage. Read the title for the topic, then write from the shop's, maker's or organizer's own page. Never open an article from its text, image or roundup structure.
- **kaiten_heiten / gnews_shop**: shop opening/closing discovery. 開店閉店.com pages are summaries and gnews_shop often links to blocked outlets (gdm.or.jp, ryutsuu.biz). Confirm the opening/closing date and location on the press release or the shop's own page before writing. Openings inside a building that already has a roundup article (e.g. UDX DINING＆SHOP) usually go into that article as a merge, not a new one.
- **live house schedules**: include normal live events too, not only anime/game-adjacent, as long as venue is in scope and date/price/performers/visitor-facing details are clear.

## Output When Harvesting

If asked to add articles, implement directly.

Keep the response compact:
- `追加`: slugs created
- `マージ`: existing slugs updated with newer info (what was added)
- `統合`: duplicate existing articles consolidated (kept slug ← removed slug)
- `重複`: existing slugs merge-checked with no new info
- `保留`: reason (missing source, unclear venue, no image — each already logged to `references/excluded-candidates.jsonl`)
- `確認`: `pnpm run validate:articles` and `pnpm build` result

Don't list every rejected candidate — report only added, duplicate, held, and verification.

## Writing Handoff

For each selected candidate, follow `$event-article-writer`:
- Use `data/articles.json` schema.
- Save images under `public/images/articles/`.
- Use placeholder handling only when no usable image exists.
- Add official/reference source URLs in `sources`.
- Include `en` field with English translations of `title`, `summary`, `content`.
- Include `zh` field (Simplified Chinese `title`, `summary`, `content`) for articles with `event` data. Rules: `event-article-writer` skill `references/article-format.md`.
- Set `authorId: 1` on every new article.
- Add `event` data only for dated events/campaigns/openings/closures that should appear on `/events`; omit for ordinary news without a useful event-style date/location.
- Update map coordinates in `components/events-map.tsx` when the venue should appear on `/events`.
- Run `pnpm run validate:articles` after edits; fix anything reported.
- Run `pnpm build` once after the whole batch is written and validated.
