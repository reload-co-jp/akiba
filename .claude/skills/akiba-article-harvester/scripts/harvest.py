#!/usr/bin/env python3
"""
Akiba article harvester helper.

Why this exists: WebFetch in this environment gets redirected/throttled by the
context-mode MCP plugin, and naive regex against listing pages breaks silently
(wrong href shape, title hidden in nested tags, stale dates). This script bakes
in the fixes found the hard way so each harvest run doesn't re-derive them.

Usage:
  python3 harvest.py list <source|all>      # candidate (title, url) pairs
                                             # auto-skips rows whose URL already
                                             # matches an existing article's
                                             # sources[]/image.sourceUrl, or a
                                             # previously-logged excluded URL —
                                             # counts show up in the header, e.g.
                                             # "(12 shown / 40 total, 20
                                             # already-in-articles.json skipped,
                                             # 8 previously-excluded skipped)".
                                             # Pass --all to disable this and see
                                             # every raw row (gnews URLs wrap
                                             # a fresh Google News redirect token
                                             # per crawl, so this filter rarely
                                             # catches anything there — see
                                             # SKILL.md's gnews redirect note).
  python3 harvest.py scan [out.json]         # list all -> dedup -> detail for NEW,
                                             # writes tmp/harvest-queue.json
  python3 harvest.py shops [out.json]        # new/closed shops -> tmp/shop-queue.json,
                                             # checked against spots.json AND articles.json
  python3 harvest.py image "<img-url>" "<slug>"
                                             # save to public/images/articles/<slug>.<ext>;
                                             # refuses if slug/image already exists
  python3 harvest.py detail <url>           # TITLE/OGIMG/OGDESC/FACTS for one page
  python3 harvest.py dedup "<kw1>" "<kw2>"   # check candidates against existing data + excluded log
  python3 harvest.py exclude "<url>" "<reason>" "<note>"
                                             # log a held/rejected candidate so future
                                             # dedup runs skip re-researching it. reason is a
                                             # short tag: out_of_scope_venue, event_ended,
                                             # not_akihabara_specific, insufficient_facts, low_value

Run with output redirected to a file and read the file back, e.g.:
  python3 harvest.py list all > /tmp/harvest_out.txt 2>&1
Then use the Read tool on /tmp/harvest_out.txt. A PreToolUse hook in this
environment prepends a directory listing to raw Bash stdout; redirecting to a
file and reading it back is the only reliable way to avoid that noise.
"""
import html
import json
import re
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from pathlib import Path

UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}
REPO_ROOT = Path(__file__).resolve().parents[4]
ARTICLES_JSON = REPO_ROOT / "data" / "articles.json"
IMAGES_DIR = REPO_ROOT / "public" / "images" / "articles"

DISCOVERY_ONLY_HOSTS = json.loads(
    (REPO_ROOT / "scripts" / "discovery-only-hosts.json").read_text(encoding="utf-8"))["hosts"]


def is_discovery_only(url):
    """News media / aggregators: usable to learn a topic exists, never as a
    source of text, facts or images (copyright)."""
    host = (urllib.parse.urlsplit(url).hostname or "").lower()
    return any(host == h or host.endswith("." + h) for h in DISCOVERY_ONLY_HOSTS)
EXCLUDED_JSONL = Path(__file__).resolve().parent.parent / "references" / "excluded-candidates.jsonl"


def load_excluded():
    """Load previously-held/rejected candidate URLs so dedup runs don't
    re-research the same non-article every harvest pass. Keyed by normalized
    URL; last entry for a given URL wins if it was logged more than once."""
    if not EXCLUDED_JSONL.exists():
        return {}
    out = {}
    for line in EXCLUDED_JSONL.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            rec = json.loads(line)
        except json.JSONDecodeError:
            continue
        norm = normalize_source_url(rec.get("url", ""))
        if norm:
            out[norm] = rec
    return out


def cmd_exclude(args):
    """Append one held/rejected candidate to the excluded-candidates log.
    Usage: python3 harvest.py exclude "<url>" "<reason>" "<note>"
    reason is a short machine-friendly tag, e.g. out_of_scope_venue,
    event_ended, not_akihabara_specific, insufficient_facts, low_value."""
    if len(args) < 2:
        print('Usage: python3 harvest.py exclude "<url>" "<reason>" ["<note>"]')
        return
    url = args[0]
    reason = args[1]
    note = args[2] if len(args) > 2 else ""
    rec = {
        "url": url,
        "reason": reason,
        "note": note,
        "checked": time.strftime("%Y-%m-%d"),
    }
    EXCLUDED_JSONL.parent.mkdir(parents=True, exist_ok=True)
    with EXCLUDED_JSONL.open("a", encoding="utf-8") as f:
        f.write(json.dumps(rec, ensure_ascii=False) + "\n")
    print(f"Logged excluded candidate: {url} ({reason})")


def is_transient_network_error(exc):
    # HTTPError subclasses URLError: retry rate-limit/server errors only. 404s
    # and Cloudflare 403s (kotobukiya, amiami) never recover on retry.
    if isinstance(exc, urllib.error.HTTPError):
        return exc.code == 429 or exc.code >= 500
    if isinstance(exc, (socket.gaierror, TimeoutError, urllib.error.URLError)):
        return True
    msg = str(exc).lower()
    return any(
        marker in msg
        for marker in [
            "temporary failure in name resolution",
            "nodename nor servname provided",
            "name or service not known",
            "timed out",
            "network is unreachable",
        ]
    )


def fetch(url, timeout=20, retries=3, retry_delay=2):
    req = urllib.request.Request(url, headers=UA)
    last_error = None
    for attempt in range(1, retries + 1):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read().decode(r.headers.get_content_charset() or "utf-8", errors="ignore")
        except Exception as exc:
            last_error = exc
            if attempt >= retries or not is_transient_network_error(exc):
                break
            print(
                f"FETCH RETRY {attempt}/{retries}: {url} ({type(exc).__name__}: {exc})",
                file=sys.stderr,
            )
            time.sleep(retry_delay * attempt)
    print(
        "FETCH FAILED after retries. If this is DNS/network sandboxing, rerun the same "
        f"harvest.py command with escalated network permissions. URL: {url}",
        file=sys.stderr,
    )
    raise last_error


def dec(s):
    return html.unescape(s)


def trunc(s, n):
    s = s.strip()
    return s[:n] + "..." if len(s) > n else s


class LinkExtractor(HTMLParser):
    """Collects (href, text-or-title-attr) for <a> tags matching href_filter."""

    def __init__(self, href_filter):
        super().__init__()
        self.href_filter = href_filter
        self.items = []
        self.cur_href = None
        self.cur_text = []
        self.cur_has_title_attr = False
        self.depth = 0

    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        if tag == "a":
            href = d.get("href", "")
            if self.href_filter(href):
                self.cur_href = href
                # many sites (shosen) put the real title in title="", not inner text
                self.cur_has_title_attr = bool(d.get("title"))
                self.cur_text = [d["title"]] if self.cur_has_title_attr else []
                self.depth = 1
            elif self.cur_href is not None:
                self.depth += 1
        elif tag == "img" and self.cur_href is not None:
            alt = d.get("alt")
            if alt:
                self.cur_text.append(alt)

    def handle_endtag(self, tag):
        if tag == "a" and self.cur_href is not None:
            self.depth -= 1
            if self.depth <= 0:
                text = " ".join(t.strip() for t in self.cur_text if t.strip())
                self.items.append((self.cur_href, text))
                self.cur_href = None
                self.cur_has_title_attr = False

    def handle_data(self, data):
        if self.cur_href is not None and not self.cur_has_title_attr:
            t = data.strip()
            if t:
                self.cur_text.append(t)


def extract(url, href_filter, base=""):
    text = fetch(url)
    p = LinkExtractor(href_filter)
    p.feed(text)
    out_by_url = {}
    for href, t in p.items:
        full = href if href.startswith("http") else base + href
        title = dec(t)
        if full not in out_by_url or (not out_by_url[full] and title):
            out_by_url[full] = title
    return [(t, href) for href, t in out_by_url.items()]


# --- per-source extraction -------------------------------------------------
# Gotchas baked in here (each cost a debugging round the first time):
#   - atre / shosen hrefs on the live site are ABSOLUTE URLs, not "/path"-relative.
#     A leading-^ relative-path regex silently matches zero links.
#   - shosen's visible title text is NOT inside the <a> ... it's the title="" attribute.
#   - prtimes listing text is wrapped in nested spans; pull the <title> from each
#     press-release page instead of the listing page.
#   - shosen events can be at 書泉ブックタワー (Akihabara) OR 書泉グランデ (Jimbocho).
#     The listing page doesn't say which — check the detail page body for
#     "神保町" / "グランデ" and exclude those.
#   - collabocafe's "/events/tag/akihabara/" page includes non-Akihabara legs of
#     multi-city tours (Osaka, Nagoya, Shinjuku, etc). Confirm the Akihabara venue
#     in the detail page's og:description before writing an article.
#   - walkerplus dropped its station-area filter (event_list/ar0313/sc309922d/ and
#     top/ar0313/sc309922d/ both 404 as of 2026-09). list_source("walkerplus")
#     now pages through the 千代田区 list (event_list/ar0313101/chiyoda/) and keeps rows whose card text
#     (title/区/venue) mentions an Akihabara-area keyword — see WALKER_AREA_RE.
#   - enjoytokyo area listings are noisy: many results are Tokyo-wide, not
#     Akihabara-specific, despite the area filter. Verify venue text explicitly.
#   - gamers.co.jp, realstore.amiami.jp and kotobukiya.co.jp block this client
#     (403 / Cloudflare challenge), so they are not in SOURCES. Their Akihabara
#     stores are covered by the gnews_gamers / gnews_amiami / gnews_kotobukiya
#     Google News queries (see GNEWS_QUERIES).

SOURCES = {
    "atre": dict(
        url="https://www.atre.co.jp/akihabara/news/",
        href_filter=lambda h: bool(re.search(r"/akihabara/news/\d+$", h or "")),
        base="",
    ),
    "shosen": dict(
        url="https://www.shosen.co.jp/event/",
        href_filter=lambda h: bool(re.search(r"/event/\d+/?$", h or "")),
        base="",
    ),
    "prtimes": dict(
        url="https://prtimes.jp/topics/keywords/%E7%A7%8B%E8%91%89%E5%8E%9F",
        href_filter=lambda h: bool(re.match(r"^/main/html/rd/p/", h or "")),
        base="https://prtimes.jp",
    ),
    "collabocafe": dict(
        url="https://collabo-cafe.com/events/tag/akihabara/",
        href_filter=lambda h: "/events/collabo/" in (h or ""),
        base="",
    ),
    "enjoytokyo": dict(
        url="https://www.enjoytokyo.jp/event/list/area1319/",
        href_filter=lambda h: bool(re.search(r"/event/\d{6,7}/$", h or "")),
        base="",
    ),
    "akibapc_info": dict(
        url="https://akiba-pc.watch.impress.co.jp/category/info/",
        href_filter=lambda h: bool(re.search(r"/docs/news/news/\d+\.html$", h or "")),
        base="https://akiba-pc.watch.impress.co.jp",
    ),
    "akibapc_event": dict(
        url="https://akiba-pc.watch.impress.co.jp/category/event/",
        href_filter=lambda h: bool(re.search(r"/docs/news/news/\d+\.html$", h or "")),
        base="https://akiba-pc.watch.impress.co.jp",
    ),
    # animate-onlineshop.jp (fair_event) answers this client with an
    # "アクセス制限" 403 page. The official store-site lists on animate.co.jp,
    # filtered to アニメイト秋葉原 (relation_shop:218), are reachable and carry
    # the title in the card link's title="" attribute.
    "animate_onlyshop": dict(
        url="https://www.animate.co.jp/onlyshop/search/relation_shop:218/",
        href_filter=lambda h: bool(re.search(r"/onlyshop/\d+/?$", h or "")),
        base="https://www.animate.co.jp",
    ),
    "animate_gratte": dict(
        url="https://www.animate.co.jp/gratte/search/relation_shop:218/",
        href_filter=lambda h: bool(re.search(r"/gratte/\d+/?$", h or "")),
        base="https://www.animate.co.jp",
    ),
    "mogra": dict(
        url="https://club-mogra.jp/event/",
        href_filter=lambda h: bool(re.search(r"/20\d{2}/\d{2}/\d{2}/", h or "")),
        base="https://club-mogra.jp",
    ),
    # NOTE: goodman2020.com/schedule/ 404s; the live schedule moved to the
    # club.goodman2020.com subdomain with numeric /events/{id} pages.
    "club_goodman": dict(
        url="https://club.goodman2020.com/events",
        href_filter=lambda h: bool(re.search(r"^/events/\d+$", h or "")),
        base="https://club.goodman2020.com",
    ),
    # ボークス秋葉原ホビー天国2 store blog: primary source for its POP UP SHOP /
    # event-floor announcements (titles carry a category prefix and the date).
    "volks_akiba2": dict(
        url="https://www.volks.co.jp/blog_sr/akiba2/",
        href_filter=lambda h: bool(re.search(r"^/blog_sr/akiba2/20\d\d/\d\d/\d\d/\d+\.html$", h or "")),
        base="https://www.volks.co.jp",
    ),
    # jrtk.jp was in maintenance (every page redirected to notice.png) around
    # 2026-11-20; listing works again as of 2026-12-22.
    "2k540": dict(
        url="https://www.jrtk.jp/2k540/",
        href_filter=lambda h: bool(re.search(r"^/2k540/info/detail_\d+/$", h or "")),
        base="https://www.jrtk.jp",
    ),
}


CRIME_NOISE_RE = re.compile(r"逮捕|容疑|殺人予備|通り魔|無差別殺傷|殺傷事件")
ELECTRONICS_STOCK_RE = re.compile(
    r"(円|台)(が|など|から|、).{0,15}(セール|入荷|発売|中古|未使用品|特価|割引|引き)"
)
# Shop sales posts with no event angle: gnews_amiami was mostly
# 「あみあみ秋葉原にて<kit>の抽選販売」/ 予約開始予定 roundups. サイン本
# lottery posts (shosen) and 福袋 sales stay listed: both can be articles.
SALES_NOISE_RE = re.compile(r"^(?!.*(サイン|福袋|福耳袋|福箱)).*(抽選販売|予約開始予定|買取)")
# Google News also indexes Howl.link mirrors of X profiles
# ("<name> (@id) on X - Howl.link"): no facts, never a source.
SOCIAL_NOISE_RE = re.compile(r"Howl\.[Ll]ink|\) on X\b")
AKIBA_EVENT_KEYWORDS_RE = re.compile(
    r"開店|閉店|閉業|オープン|移転|解体|コラボ|イベント|キャンペーン|フェア|POP ?UP|ポップアップ|開催|リニューアル"
)


def noise_reason(title):
    """Classify obviously-out-of-scope rows so they can be collapsed to a
    count instead of printed in full. Two big offenders drove /tmp/harvest_out.txt
    past 500 lines in one pass: gnews syndicate the same story across dozens
    of outlets, and akibapc_info's routine used-electronics price posts are
    excluded by SKILL.md's candidate rules anyway. Keep this conservative —
    anything that also looks like an opening/closing/collab/event is never
    filtered, since that's exactly the non-event 出来事 this skill wants."""
    if CRIME_NOISE_RE.search(title):
        return "crime"
    if SOCIAL_NOISE_RE.search(title):
        return "social"
    if not AKIBA_EVENT_KEYWORDS_RE.search(title) and (
        ELECTRONICS_STOCK_RE.search(title) or SALES_NOISE_RE.search(title)
    ):
        return "stock"
    return None


def normalize_news_title(title):
    """Collapse '<same story> - Outlet A' / '<same story> - Outlet B' into one
    grouping key so syndicated reposts (common on gnews) count once."""
    t = re.sub(r"\s*[\|\-–—]\s*[^\|\-–—]{1,30}$", "", title).strip()
    t = re.sub(r"\s+", "", t)
    t = re.sub(r"[「」『』（）()]", "", t)
    return t


def strip_fragment(url):
    return url.split("#")[0]


def print_items(name, rows, limit, skip_known=True):
    """rows: iterable of (extra_or_None, title, url). Applies noise filtering
    (see noise_reason) and duplicate-title grouping (see normalize_news_title)
    before printing, so callers reading the redirected output file don't pay
    for reading past dozens of reposts of the same story or routine PC-parts
    sale posts that SKILL.md excludes anyway.

    When skip_known is True (the default), also drops any row whose URL
    (normalized) exactly matches an existing article's sources[].url/
    image.sourceUrl, or a previously-logged excluded-candidates.jsonl entry.
    This is a repeat-pass optimization: primary/aggregator sources
    (collabocafe, kotobukiya, gamers, atre, shosen, animate, ...) reuse the
    same stable URL for an event page across harvest runs, so once an item
    has been written or explicitly held/rejected, re-listing it every pass
    was pure waste. gnews URLs wrap a fresh Google News redirect token
    per crawl and so rarely match here — pass --all to see everything
    unfiltered (e.g. when checking whether this filter itself is hiding
    something it shouldn't)."""
    kept, total, suffix = filter_rows(rows, skip_known)
    print(f"\n=== {name} ({len(kept)} shown / {total} total{suffix}) ===")
    for count, extra, title, url in kept[:limit]:
        dup = f" (x{count})" if count > 1 else ""
        prefix = f"{extra} | " if extra else ""
        print(f"{prefix}{trunc(title, 70)}{dup} | {url}")


def filter_rows(rows, skip_known=True):
    """Shared by print_items and scan: returns (kept [count, extra, title, url]
    entries, total row count, header suffix describing what was dropped)."""
    noise_counts = {}
    seen_keys = {}
    kept = []
    known_skipped = 0
    excluded_skipped = 0
    existing_urls = load_existing_source_urls() if skip_known else set()
    excluded = load_excluded() if skip_known else {}
    for extra, title, url in rows:
        reason = noise_reason(title)
        if reason:
            noise_counts[reason] = noise_counts.get(reason, 0) + 1
            continue
        clean_url = strip_fragment(url)
        if skip_known:
            norm = normalize_source_url(clean_url)
            if norm in existing_urls:
                known_skipped += 1
                continue
            if norm in excluded:
                excluded_skipped += 1
                continue
        key = normalize_news_title(title)
        if key in seen_keys:
            seen_keys[key][0] += 1
            continue
        entry = [1, extra, title, clean_url]
        seen_keys[key] = entry
        kept.append(entry)

    suffix = ""
    if noise_counts.get("crime"):
        suffix += f", {noise_counts['crime']} crime-noise filtered"
    if noise_counts.get("social"):
        suffix += f", {noise_counts['social']} social-mirror filtered"
    if noise_counts.get("stock"):
        suffix += f", {noise_counts['stock']} stock-noise filtered"
    if known_skipped:
        suffix += f", {known_skipped} already-in-articles.json skipped"
    if excluded_skipped:
        suffix += f", {excluded_skipped} previously-excluded skipped"
    return kept, len(rows), suffix


WALKER_AREA_RE = re.compile(
    r"秋葉原|アキバ|AKIBA|Akihabara|外神田|神田|お茶の水|御茶ノ水|淡路町|岩本町|末広町|UDX"
)


def list_walkerplus(max_pages=15):
    """千代田区 WalkerPlus list (Tokyo-wide list had ~2 Akiba hits per 225 cards), filtered to Akihabara-area cards.

    Each card spans several <a href="/event/ar0313eNNN/"> anchors (image, title,
    ...), so text is merged per URL before matching. Card text is
    title | status | dates | catch | 東京都 | 区 | venue | genre."""
    cards = {}
    for page in range(1, max_pages + 1):
        url = "https://www.walkerplus.com/event_list/ar0313101/chiyoda/" + ("" if page == 1 else f"{page}.html")
        try:
            text = fetch(url)
        except Exception:
            if page == 1:
                raise
            break
        segs = re.split(r'(?=<a[^>]+href="/event/ar0313e\d+/")', text)[1:]
        if not segs:
            break
        for seg in segs:
            href = re.match(r'<a[^>]+href="(/event/ar0313e\d+/)"', seg).group(1)
            parts = [dec(t.strip()) for t in re.sub(r"<[^>]+>", "\n", seg).split("\n") if t.strip()]
            cards.setdefault(href, []).extend(p for p in parts[:15] if "googletag" not in p)
    rows = []
    for href, parts in cards.items():
        if not parts or not WALKER_AREA_RE.search(" ".join(parts)):
            continue
        date = next((p for p in parts if re.search(r"\d{4}年\d{1,2}月", p)), "")
        ward = next((i for i, p in enumerate(parts) if p.endswith("区")), None)
        venue = parts[ward + 1] if ward is not None and ward + 1 < len(parts) else ""
        rows.append((date, f"{parts[0]} @ {venue}" if venue else parts[0], "https://www.walkerplus.com" + href))
    return rows


def list_source(name, limit=80, skip_known=True):
    print_items(name, source_rows(name), limit, skip_known=skip_known)


# Google News RSS searches. "gnews" is the broad 秋葉原 sweep. The store-specific
# ones stand in for official listings that block this client outright:
# gamers.co.jp (403 for every page), realstore.amiami.jp and kotobukiya.co.jp
# (Cloudflare challenge 403). Do not try to get past those blocks — use these
# feeds (or collabocafe / WebSearch) instead. when:30d keeps old items out.
GNEWS_QUERIES = {
    "gnews": "秋葉原",
    "gnews_gamers": '"AKIHABARAゲーマーズ" when:30d',
    "gnews_amiami": '"あみあみ秋葉原" when:30d',
    "gnews_kotobukiya": '"コトブキヤ秋葉原館" when:30d',
    # Venue queries: these big event venues have no usable static listing of
    # their own (bellesalle.co.jp/event/ has no per-venue links, udx.jp lists
    # almost nothing, gigo.co.jp redirects).
    "gnews_bellesalle": '"ベルサール秋葉原" when:30d',
    "gnews_udx": '"秋葉原UDX" when:30d',
    "gnews_gigo": '"GiGO秋葉原" when:30d',
    # Shop openings/closings/relocations. The broad "秋葉原" sweep mixes these
    # with event and incident news and caps at ~100 rows, so store news drops
    # out. This query surfaces 流通ニュース / エルミタージュ「アキバ取材班」/
    # AKIBA PC Hotline! shop items directly (gdm.or.jp and ryutsuu.biz pages
    # 403 here, so confirm on PR TIMES, the shop's own site or kaiten_heiten).
    "gnews_shop": '秋葉原 (開店 OR オープン OR 新店舗 OR 閉店 OR 閉業 OR 移転) when:30d',
    # Added 2026-12-22. Pop-ups outside collabocafe's akihabara tag (コトブキヤ,
    # ベルファイン, 灯白社, ボークス announcements on game/anime news sites).
    "gnews_popup": '秋葉原 (POP UP OR ポップアップ) when:14d',
    # Exhibitions / hands-on events (バンプレスト展覧会, 特設展, 体験会).
    # Mixed with ポタフェス syndication and figure-preorder roundups.
    "gnews_exhibit": '秋葉原 (展示会 OR 展覧会 OR 特設展 OR 体験会 OR 体験イベント) when:30d',
    # 神田明神 (外神田2) and its 文化交流館 EDOCCO / 神田明神ホール host anime
    # collabs, concerts and festivals; kandamyoujin.or.jp/news/ lists almost
    # nothing. Drop rows that are only sightseeing / 初詣 roundups.
    "gnews_kandamyoujin": '"神田明神" when:30d',
    # ヨドバシAkiba in-store demo / talk events (yodobashi.com has no event list).
    "gnews_yodobashi": '"ヨドバシAkiba" when:30d',
}

# 秋葉原電気街振興会 (akiba.or.jp): the home page links only the newest post,
# so read the WordPress feed (10 posts, a few per month).
AKIBA_OR_JP_FEED = "https://akiba.or.jp/feed"
AKIBA_OR_JP_MAX_AGE_DAYS = 120

# 開店閉店.com (kaiten-heiten.com) covers new/closed shops nationwide. Its
# category pages are prefecture-wide (category/tokyo/ is ~10 Tokyo items per
# page, almost none in Akihabara), but WordPress search RSS works and is
# precise: "?s=秋葉原" returns only Akihabara-area shops (UDX tenants,
# 外神田, 末広町). Titles are "【開店】<shop>" / "【閉店】<shop>". Pages are
# summaries — confirm opening date and details on the shop's own site or
# press release before writing.
KAITEN_HEITEN_QUERIES = [("秋葉原", 2), ("末広町", 1), ("岩本町", 1)]
KAITEN_HEITEN_MAX_AGE_DAYS = 45
# The search also matches body text such as related-post links (湘南藤沢 on
# page 2) and same-named towns (栃木県那須塩原市末広町). Keep a row only when
# the title names the area or the RSS <description> (which carries the
# shop's 住所) has a 千代田区 address.
KAITEN_HEITEN_TITLE_RE = re.compile(r"秋葉原|アキバ|UDX")


def gnews_rows(query):
    text = fetch(
        "https://news.google.com/rss/search?q="
        + urllib.parse.quote(query)
        + "&hl=ja&gl=JP&ceid=JP:ja"
    )
    rows = []
    for it in re.findall(r"<item>(.*?)</item>", text, re.S):
        title = dec(re.search(r"<title>(.*?)</title>", it, re.S).group(1))
        link = re.search(r"<link>(.*?)</link>", it, re.S).group(1)
        pub = re.search(r"<pubDate>(.*?)</pubDate>", it, re.S)
        pub = pub.group(1)[:16] if pub else ""
        rows.append((pub, title, link))
    return rows


def list_kaiten_heiten():
    """開店閉店.com search-RSS rows for the Akihabara area, newest first.
    Each search feed holds 10 items per page; rows older than
    KAITEN_HEITEN_MAX_AGE_DAYS are dropped (岩本町 search mixes in old posts)."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=KAITEN_HEITEN_MAX_AGE_DAYS)
    rows, seen = [], set()
    for query, pages in KAITEN_HEITEN_QUERIES:
        for page in range(1, pages + 1):
            url = ("https://kaiten-heiten.com/?s=" + urllib.parse.quote(query)
                   + "&feed=rss2" + ("" if page == 1 else f"&paged={page}"))
            try:
                text = fetch(url)
            except Exception:
                if page == 1:
                    raise
                break
            for it in re.findall(r"<item>(.*?)</item>", text, re.S):
                link = re.search(r"<link>(.*?)</link>", it, re.S).group(1).strip()
                if link in seen:
                    continue
                pub = re.search(r"<pubDate>(.*?)</pubDate>", it, re.S)
                if pub:
                    try:
                        if parsedate_to_datetime(pub.group(1)) < cutoff:
                            continue
                    except (TypeError, ValueError):
                        pass
                seen.add(link)
                title = dec(re.search(r"<title>(.*?)</title>", it, re.S).group(1))
                desc = re.search(r"<description>(.*?)</description>", it, re.S)
                desc = html.unescape(desc.group(1)) if desc else ""
                if not (KAITEN_HEITEN_TITLE_RE.search(title) or "東京都千代田区" in desc):
                    continue
                rows.append((pub.group(1)[:16] if pub else "", title, link))
    return rows


def list_akiba_or_jp():
    cutoff = datetime.now(timezone.utc) - timedelta(days=AKIBA_OR_JP_MAX_AGE_DAYS)
    rows = []
    for it in re.findall(r"<item>(.*?)</item>", fetch(AKIBA_OR_JP_FEED), re.S):
        pub = re.search(r"<pubDate>(.*?)</pubDate>", it, re.S)
        if pub:
            try:
                if parsedate_to_datetime(pub.group(1)) < cutoff:
                    continue
            except (TypeError, ValueError):
                pass
        title = dec(re.search(r"<title>(.*?)</title>", it, re.S).group(1))
        link = re.search(r"<link>(.*?)</link>", it, re.S).group(1).strip()
        rows.append((pub.group(1)[:16] if pub else "", title, link))
    return rows


EXTRA_SOURCES = ["walkerplus", "kaiten_heiten", "akiba_or_jp"]


def source_rows(name):
    """Raw (extra_or_None, title, url) rows for one source, unfiltered."""
    if name in GNEWS_QUERIES:
        return gnews_rows(GNEWS_QUERIES[name])
    if name == "kaiten_heiten":
        return list_kaiten_heiten()
    if name == "akiba_or_jp":
        return list_akiba_or_jp()
    if name == "walkerplus":
        rows = list_walkerplus()
        return rows
    cfg = SOURCES[name]
    items = extract(cfg["url"], cfg["href_filter"], cfg["base"])
    return [(None, t, href) for t, href in items]


def cmd_list(args):
    skip_known = "--all" not in args
    args = [a for a in args if a != "--all"]
    target = args[0] if args else "all"
    if target == "all":
        for name in list(SOURCES) + EXTRA_SOURCES + list(GNEWS_QUERIES):
            try:
                list_source(name, skip_known=skip_known)
            except Exception as e:
                print(f"\n=== {name} ERROR: {e}")
    else:
        list_source(target, limit=200, skip_known=skip_known)


def cmd_detail(args):
    """Fetch one detail page and print TITLE/OGIMG/OGDESC/FACTS — use before
    writing any article to confirm venue, dates, price, reservation rules."""
    for url in args:
        try:
            d = detail_facts(url)
            print(f"\n=== {url} ===")
            print("TITLE:", d["title"])
            print("OGIMG:", d["ogimg"])
            print("OGDESC:", d["ogdesc"])
            print("FACTS:", " | ".join(d["facts"]))
            if d["warning"]:
                print("WARNING:", d["warning"])
        except Exception as e:
            print(f"\n=== {url} ERROR: {e}")


def detail_facts(url):
    text = fetch(url)
    title = re.search(r"<title>(.*?)</title>", text, re.S)
    if is_discovery_only(url):
        return {
            "title": dec(title.group(1)).strip() if title else "",
            "ogimg": "", "ogdesc": "", "facts": [],
            "warning": "DISCOVERY ONLY — do not write from this page. Find the official source and run detail on that.",
        }
    ogimg = re.search(r'<meta property="og:image" content="([^"]+)"', text)
    ogdesc = re.search(r'<meta property="og:description" content="([^"]+)"', text)
    body = re.sub(r"<script[\s\S]*?</script>", " ", text)
    body = re.sub(r"<style[\s\S]*?</style>", " ", body)
    plain = dec(re.sub(r"<[^>]+>", "\n", body))
    lines = [l.strip() for l in plain.split("\n") if l.strip()]
    keep = [
        l
        for l in lines
        if re.search(r"\d{1,2}月\d{1,2}日|\d{4}年|期間|会場|住所|店舗|価格|円|予約|無料|有料|時間|開催|神保町|グランデ", l)
    ]
    warning = ""
    if any("神保町" in l or "グランデ" in l for l in keep):
        warning = "page mentions 神保町/グランデ — confirm this is NOT the Jimbocho store before writing."
    return {
        "title": dec(title.group(1)).strip() if title else "",
        "ogimg": ogimg.group(1) if ogimg else "",
        "ogdesc": dec(ogdesc.group(1))[:300] if ogdesc else "",
        "facts": keep[:30],
        "warning": warning,
    }


GENERIC_SLUG_TOKENS = {
    "popup", "pop", "store", "shop", "shops", "akihabara", "akiba", "tokyo", "japan",
    "event", "events", "collabo", "collaboration", "fair", "cafe", "campaign",
    "exhibition", "exhibit", "anime", "anniversary", "tour", "festival", "the",
}


def slug_tokens(url_or_slug):
    """Pull distinctive lowercase tokens out of a URL path or slug. Aggregator
    URLs (collabocafe, gamers, ...) already carry a romanized hint of the title
    — e.g. .../otagal-animal-butler-and-maid-popup-store-akihabara2026/ — which
    is the only practical way to cross-check a Japanese aggregator title against
    this repo's English article slugs without doing real translation."""
    s = re.sub(r"^https?://[^/]+", "", url_or_slug)
    s = re.sub(r"\.(html?|jpe?g|png|php.*)$", "", s)
    s = re.sub(r"\d+$", "", s)  # trailing year, e.g. ...2026
    parts = re.split(r"[/_\-?=&]+", s)
    out = []
    for p in parts:
        p = p.lower()
        if len(p) >= 4 and p.isalpha() and p not in GENERIC_SLUG_TOKENS:
            out.append(p)
    return out


TRACKING_QUERY_PREFIXES = ("utm_",)
TRACKING_QUERY_KEYS = {
    "fbclid", "gclid", "yclid", "mc_cid", "mc_eid", "igshid", "ref", "ref_src",
    "spm", "feature", "si",
}


def normalize_source_url(url):
    """Normalize source/reference URLs for duplicate detection. This keeps
    source identity stable while ignoring tracking noise."""
    if not url:
        return ""
    parsed = urllib.parse.urlsplit(url.strip())
    scheme = parsed.scheme.lower() or "https"
    netloc = parsed.netloc.lower()
    if netloc.startswith("www."):
        netloc = netloc[4:]
    path = re.sub(r"/+$", "", parsed.path) or "/"
    query_items = []
    for key, value in urllib.parse.parse_qsl(parsed.query, keep_blank_values=True):
        key_l = key.lower()
        if key_l in TRACKING_QUERY_KEYS or any(key_l.startswith(p) for p in TRACKING_QUERY_PREFIXES):
            continue
        query_items.append((key_l, value))
    query = urllib.parse.urlencode(sorted(query_items))
    return urllib.parse.urlunsplit((scheme, netloc, path, query, ""))


def load_existing_source_urls():
    """Normalized set of every sources[].url and image.sourceUrl already in
    articles.json. Used by list_source to auto-skip candidates that were
    already harvested under this exact URL, so a repeat pass over the same
    primary/aggregator sources doesn't re-surface hundreds of already-written
    items (collabocafe/kotobukiya/gamers/atre/etc. reuse stable URLs across
    passes; gnews do NOT because they wrap a fresh Google News redirect
    token each crawl, so this optimization mainly helps the non-news sources)."""
    if not ARTICLES_JSON.exists():
        return set()
    articles = json.loads(ARTICLES_JSON.read_text(encoding="utf-8"))
    urls = set()
    for a in articles:
        for src in a.get("sources", []) or []:
            norm = normalize_source_url(src.get("url", ""))
            if norm:
                urls.add(norm)
        img = a.get("image") or {}
        norm = normalize_source_url(img.get("sourceUrl", ""))
        if norm:
            urls.add(norm)
    return urls


def dedup_index():
    """Lookup tables for dedup_check. Candidates are checked against existing articles. Each candidate is either:
      - a Japanese keyword/title fragment -> substring-matched against
        title/summary/content (works when the aggregator's wording matches
        this repo's wording — often does NOT, since this repo tends to use
        formal/official titles while aggregators use colloquial ones), or
      - a source URL (collabocafe/gamers/atre/...) -> first checked exactly
        against existing sources[].url and image.sourceUrl after URL
        normalization, then its path tokens are cross-checked against existing
        slugs AND image filenames under public/images/articles/. This catches
        both direct source reuse and the common case where a candidate looks
        "new" by title-keyword search alone but was already harvested under
        different Japanese wording in a prior pass.
      - "keyword|url" to run both checks for one candidate at once.
    Token matches are a heuristic, not proof — always open the existing
    article and compare dates/venue before concluding it's a true duplicate.
    """
    articles = json.loads(ARTICLES_JSON.read_text(encoding="utf-8"))
    existing_slugs = [a["slug"] for a in articles]
    image_stems = [p.stem for p in IMAGES_DIR.glob("*")] if IMAGES_DIR.exists() else []
    slug_to_article = {a["slug"]: a for a in articles}
    source_url_index = {}
    for a in articles:
        for src in a.get("sources", []) or []:
            norm = normalize_source_url(src.get("url", ""))
            if norm:
                source_url_index.setdefault(norm, {})[a["slug"]] = a
        img = a.get("image") or {}
        norm = normalize_source_url(img.get("sourceUrl", ""))
        if norm:
            source_url_index.setdefault(norm, {})[a["slug"]] = a

    excluded = load_excluded()
    return articles, existing_slugs, image_stems, slug_to_article, source_url_index, excluded


KEYWORD_RE = re.compile(r"[「『【](.{2,30}?)[」』】]|([A-Za-z][A-Za-z0-9'&.\- ]{3,}[A-Za-z0-9])|([ァ-ヴー・]{4,})")


def title_keywords(title):
    """Short proper-noun-ish fragments of a long title: bracketed names,
    latin words, katakana runs. Full aggregator titles almost never substring-
    match this repo's reworded titles (the gnews blindspot), but their
    store/IP names do."""
    kws = []
    for m in KEYWORD_RE.finditer(title):
        k = next(g for g in m.groups() if g).strip()
        if k not in kws:
            kws.append(k)
    return kws


def keyword_hits(title, articles, max_hits=5, max_body_hits=15):
    """Keywords that hit 1..max_hits article titles/slugs. A word that also
    shows up in many article bodies is generic (スタート, システム, ...) and
    is dropped as noise."""
    if len(title) < 15:
        return []
    out = []
    for k in title_keywords(title):
        kl = k.lower()
        if sum(kl in a.get("content", "").lower() for a in articles) > max_body_hits:
            continue
        hits = [a for a in articles if kl in a.get("title", "").lower() or kl in a.get("slug", "")]
        if 0 < len(hits) <= max_hits:
            out.append(f"  KEYWORD MATCH ({k}):")
            out += [f"    {a['slug']} | {a['title']} | {a['publishedAt']}" for a in hits]
    return out


def dedup_check(cand, idx):
    """Return match lines for one candidate; empty list = NEW."""
    articles, existing_slugs, image_stems, slug_to_article, source_url_index, excluded = idx
    out = []
    kw, _, url = cand.partition("|")

    excluded_target = url or (kw if kw.startswith("http") else "")
    if excluded_target:
        rec = excluded.get(normalize_source_url(excluded_target))
        if rec:
            out.append(f"  PREVIOUSLY EXCLUDED ({rec.get('reason', '?')}, checked {rec.get('checked', '?')}):")
            if rec.get("note"):
                out.append(f"    {rec['note']}")

    if kw and not kw.startswith("http"):
        text_hits = [
            (a["slug"], a["title"], a["publishedAt"])
            for a in articles
            if kw in a.get("title", "") or kw in a.get("summary", "") or kw in a.get("content", "")
        ]
        if text_hits:
            out.append(f"  TEXT MATCH ({len(text_hits)}):")
            for slug, title, pub in text_hits[:5]:
                out.append(f"    {slug} | {title} | {pub}")
        out += keyword_hits(kw, articles)
    elif kw.startswith("http"):
        url = kw  # only one arg given and it's a URL

    target_url = url or (kw if kw.startswith("http") else "")
    if target_url:
        norm_target = normalize_source_url(target_url)
        source_hits = list(source_url_index.get(norm_target, {}).values())
        if source_hits:
            out.append(f"  SOURCE URL MATCH ({norm_target}):")
            for a in source_hits[:5]:
                out.append(f"    {a['slug']} | {a['title']} | {a['publishedAt']}")

        toks = slug_tokens(target_url)
        hits = set()
        for slug in existing_slugs + image_stems:
            slug_l = slug.lower()
            matched = [t for t in toks if t in slug_l]
            if matched:
                hits.add(slug)
        if hits:
            out.append(f"  SLUG/IMAGE TOKEN MATCH (tokens={toks}):")
            for slug in sorted(hits)[:5]:
                a = slug_to_article.get(slug)
                if a:
                    out.append(f"    {slug} | {a['title']} | {a['publishedAt']}")
                else:
                    out.append(f"    {slug} (image file only, no matching article slug — check manually)")

    return out


def cmd_dedup(candidates):
    idx = dedup_index()
    for cand in candidates:
        print(f"\n=== {cand} ===")
        print("\n".join(dedup_check(cand, idx)) or "  NEW (no match found — still confirm facts before writing)")


def safe_detail(url):
    try:
        return detail_facts(url)
    except Exception as e:
        return {"error": str(e)}


def cmd_scan(args):
    """Mechanical part of a harvest pass in one go: list every source, dedup
    every kept row, fetch detail for NEW ones, write a JSON queue. Editorial
    calls (scope, merge, writing) stay with the human/agent reading the queue.
    gnews rows are left as needs_resolve: their redirect URLs can't be fetched
    and their dedup is unreliable (see SKILL.md gnews note)."""
    out_path = Path(args[0]) if args else REPO_ROOT / "tmp" / "harvest-queue.json"
    idx = dedup_index()
    names = list(SOURCES) + EXTRA_SOURCES + list(GNEWS_QUERIES)
    queue, errors = [], {}
    with ThreadPoolExecutor(8) as ex:
        futs = {name: ex.submit(source_rows, name) for name in names}
    for name, fut in futs.items():
        try:
            rows = fut.result()
        except Exception as e:
            errors[name] = str(e)
            continue
        for count, extra, title, url in filter_rows(rows)[0]:
            hits = [h.strip() for h in dedup_check(f"{title}|{url}", idx)]
            status = "maybe_dup" if hits else ("needs_resolve" if name in GNEWS_QUERIES
                                              else "needs_official" if is_discovery_only(url) else "new")
            queue.append({
                "source": name, "status": status, "title": title, "url": url,
                "date": extra or "", "syndicated": count, "matches": hits,
            })
    new = [c for c in queue if c["status"] == "new"]
    with ThreadPoolExecutor(8) as ex:
        for c, d in zip(new, ex.map(safe_detail, [c["url"] for c in new])):
            c["detail"] = d
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(
        json.dumps({"errors": errors, "candidates": queue}, ensure_ascii=False, indent=1),
        encoding="utf-8",
    )
    counts = {}
    for c in queue:
        counts[c["status"]] = counts.get(c["status"], 0) + 1
    print(f"wrote {out_path}: {counts}, source errors: {list(errors) or 'none'}")


# ---------------------------------------------------------------- shops
# `shops` = new/closed shop pass. Shop openings were reaching the queue but
# never became spots: kaiten_heiten rows dedup as maybe_dup against roundup
# articles (e.g. the UDX renewal article names every new tenant), and the
# article queue never checks data/spots.json at all. This command lists shop
# news only, parses 開店閉店.com detail pages into spot-ready fields, and
# checks each shop against BOTH spots.json and articles.json.

SHOP_NEWS_RE = re.compile(r"開店|閉店|閉業|オープン|OPEN|新店|出店|移転|営業終了|リニューアル")
SHOP_NEWS_SOURCES = ["gnews_shop", "akibapc_info", "prtimes", "atre"]
# Branch / area suffixes stripped to get the shop's core name for matching.
BRANCH_RE = re.compile(
    r"\s*(秋葉原|アキバ|AKIBA|Akihabara|末広町|岩本町|神田|御茶ノ水|お茶の水)?\s*"
    r"(UDX|ＵＤＸ|ラジオ会館|ヨドバシ|駅前|電気街口|昭和通り口|中央通り)?\s*(本店|店|館)?\s*$",
    re.I,
)
AREA_PART_RE = re.compile(
    r"秋葉原|アキバ|AKIBA|Akihabara|UDX|ＵＤＸ|末広町|岩本町|^(東京|TOKYO|Tokyo|本格|新店舗|焼肉|カフェ|ラーメン|居酒屋|寿司)$"
)
KAITEN_FIELDS = {"住所": "address", "電話番号": "phone", "アクセス": "access",
                 "営業時間": "hours", "定休日": "closed"}
SHARE_HOST_RE = re.compile(
    r"facebook\.com/sharer|x\.com/intent|twitter\.com/intent|hatena\.ne\.jp|getpocket|line\.me|"
    r"rakuten\.co\.jp|amazon\.|a8\.net|valuecommerce|huggingface\.co|google|gravatar|wp\.com|w\.org"
)


def load_spot_module():
    import importlib.util
    path = REPO_ROOT / ".claude" / "skills" / "akiba-spot-adder" / "scripts" / "spot.py"
    spec = importlib.util.spec_from_file_location("akiba_spot", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def kaiten_detail(url):
    """Spot-ready fields from a 開店閉店.com shop page: kind, name, date,
    address, phone, access, hours, closed, website, operator text."""
    text = fetch(url)
    body = re.sub(r"<script.*?</script>|<style.*?</style>", "", text, flags=re.S)
    lines = [l.strip() for l in html.unescape(re.sub(r"<[^>]+>", "\n", body)).split("\n") if l.strip()]
    d = {}
    title = next((l for l in lines if re.match(r"^【(開店|閉店|移転|リニューアル)[^】]*】", l)), "")
    m = re.match(r"^【([^】]+)】\s*(.+)$", title)
    if m:
        d["kind"] = m.group(1)
        d["name"] = re.sub(r"\s*[–—\-|]\s*開店閉店\.com\s*$", "", m.group(2)).strip()
    for i, l in enumerate(lines):
        if l in KAITEN_FIELDS and i + 1 < len(lines) and lines[i + 1] not in KAITEN_FIELDS:
            # access / hours often span several lines (ランチ … / ディナー …)
            j, vals = i + 1, []
            while j < len(lines) and lines[j] not in KAITEN_FIELDS and lines[j] not in ("HP", "備考", "WEBSITE"):
                vals.append(lines[j]); j += 1
            d[KAITEN_FIELDS[l]] = " / ".join(vals[:6])
        dm = re.search(r"(\d{4}年\d{1,2}月\d{1,2}日)[^\s]*\s*(オープン|閉店|移転|リニューアル)", l)
        if dm and "date" not in d:
            d["date"] = dm.group(1)
            nxt = lines[i + 1] if i + 1 < len(lines) else ""
            d["summary"] = trunc(nxt, 160)
    if d.get("address"):
        d["address"] = re.sub(r"^〒\d{3}-\d{4}\s*", "", d["address"])
    hp = re.search(r">\s*HP\s*<.*?href=\"(https?://[^\"]+)\"", body, re.S)
    if hp and not SHARE_HOST_RE.search(hp.group(1)) and "kaiten-heiten.com" not in hp.group(1):
        d["website"] = hp.group(1)
    return d


def core_names(name):
    """Name variants for matching: full name, name minus branch suffix, and
    distinctive space-separated parts (ローマ字 brand inside a long name)."""
    name = re.sub(r"\s+", " ", name or "").strip()
    out = [name]
    core = BRANCH_RE.sub("", name).strip()
    if core and core != name:
        out.append(core)
    for part in re.split(r"[\s　()（）]+", core):
        # Area/building words (秋葉原UDX店, 秋葉原店) would match every UDX
        # tenant and the UDX spot itself; generic words match unrelated text.
        if len(part) >= 3 and not AREA_PART_RE.search(part):
            out.append(part)
    return list(dict.fromkeys(out))


def spot_matches(spot_mod, spots, names, website="", address=""):
    hits = []
    nurl = spot_mod.normalize_url(website) if website else ""
    nn = {spot_mod.normalize_name(n) for n in names}
    nn = {n for n in nn if len(n) >= 3}
    for sp in spots:
        why = []
        urls = {spot_mod.normalize_url(sp.get("website", "")), spot_mod.normalize_url((sp.get("image") or {}).get("sourceUrl", ""))}
        if nurl and nurl in urls:
            why.append("URL")
        sn = {spot_mod.normalize_name(x) for x in [sp["name"], *(sp.get("aliases") or []), (sp.get("en") or {}).get("name", "")] if x}
        sn = {x for x in sn if len(x) >= 3}
        if nn & sn:
            why.append("名前一致")
        elif any(a in b or b in a for a in nn for b in sn if min(len(a), len(b)) >= 4):
            why.append("名前部分一致")
        if why:
            if address and sp.get("address") and spot_mod.normalize_address(address) != spot_mod.normalize_address(sp["address"]):
                why.append("住所違い=別店舗の可能性: " + sp["address"])
            hits.append(f"{sp['slug']}({sp['name']}; {','.join(why)})")
    return hits


def article_matches(spot_mod, articles, names):
    """Match on spot.py-normalized text so 「JB's」/「JB’s」, spaces and
    branch suffixes don't hide an existing article."""
    keys = {spot_mod.normalize_name(n) for n in names}
    keys = [k for k in keys if len(k) >= 3]
    hits = []
    for a in articles:
        blob = a.get("_norm")
        if blob is None:
            blob = a["_norm"] = spot_mod.normalize_name(
                a.get("title", "") + a.get("summary", "") + a.get("content", "")).replace("’", "'")
        if any(k.replace("’", "'") in blob for k in keys):
            hits.append(a["slug"])
    return hits[:6]


def cmd_shops(args):
    """New/closed shop queue -> tmp/shop-queue.json. Each kaiten_heiten row is
    parsed into spot fields and tagged with:
      spot:    add | exists | check-closed (閉店 row that still has a spot)
      article: new | covered (an article already names the shop)
    Other shop-news rows (gnews_shop, AKIBA PC Hotline!, PR TIMES, atre) are
    title-only discovery: the shop name must be read from the article."""
    out_path = Path(args[0]) if args else REPO_ROOT / "tmp" / "shop-queue.json"
    spot_mod = load_spot_module()
    spots = spot_mod.load_spots()
    articles = json.loads(ARTICLES_JSON.read_text(encoding="utf-8"))
    rows = list_kaiten_heiten()
    with ThreadPoolExecutor(6) as ex:
        details = list(ex.map(lambda r: _safe(kaiten_detail, r[2]), rows))
    shops = []
    for (pub, title, url), d in zip(rows, details):
        m = re.match(r"^【([^】]+)】\s*(.+)$", title)
        kind = d.get("kind") or (m.group(1) if m else "")
        name = d.get("name") or (m.group(2).strip() if m else title)
        names = core_names(name)
        sp = spot_matches(spot_mod, spots, names, d.get("website", ""), d.get("address", ""))
        ar = article_matches(spot_mod, articles, names)
        closing = "閉店" in kind or "閉業" in kind
        shops.append({
            "kind": kind, "name": name, "url": url, "listed": pub,
            "spot": ("check-closed" if sp else "none") if closing else ("exists" if sp else "add"),
            "spot_matches": sp,
            "article": "covered" if ar else "new", "article_matches": ar,
            "detail": d,
        })
    other, errors = [], {}
    idx = dedup_index()
    for name in SHOP_NEWS_SOURCES:
        try:
            src = source_rows(name)
        except Exception as e:
            errors[name] = str(e)
            continue
        for count, extra, title, url in filter_rows(src)[0]:
            if not SHOP_NEWS_RE.search(title):
                continue
            hits = [h.strip() for h in dedup_check(f"{title}|{url}", idx)]
            other.append({"source": name, "title": title, "url": url, "date": extra or "",
                          "syndicated": count, "article_matches": hits})
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps({"errors": errors, "shops": shops, "shop_news": other},
                                   ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"wrote {out_path}: {len(shops)} kaiten shops, {len(other)} other shop-news rows, "
          f"source errors: {list(errors) or 'none'}")
    for s in shops:
        d = s["detail"]
        print(f"[{s['kind']}] {s['name']} | {d.get('date', s['listed'])} | {d.get('address', '?')}"
              f" | spot={s['spot']}{' ' + '; '.join(s['spot_matches'][:2]) if s['spot_matches'] else ''}"
              f" | article={s['article']}{' ' + ','.join(s['article_matches'][:2]) if s['article_matches'] else ''}")
    for o in other:
        tag = "maybe_dup" if o["article_matches"] else "new"
        print(f"  ({o['source']}/{tag}) {trunc(o['title'], 80)} | {o['url']}")


def _safe(fn, *a):
    try:
        return fn(*a)
    except Exception as e:
        return {"error": str(e)}


IMAGE_EXTS = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}


def cmd_image(args):
    """Download an article image to public/images/articles/<slug>.<ext>,
    refusing if the slug already exists as an article or image file — the
    overwrite accident that recurred across gnews passes."""
    if len(args) < 2:
        print('Usage: python3 harvest.py image "<image-url>" "<slug>"')
        sys.exit(1)
    url, slug = args[:2]
    if is_discovery_only(url):
        sys.exit(f"REFUSED: {url} belongs to a news/aggregator site; use an image from the official source or none")
    clash = [p.name for p in IMAGES_DIR.glob(f"{slug}.*")]
    if slug in dedup_index()[3]:
        clash.append(f"articles.json slug {slug}")
    if clash:
        sys.exit(f"REFUSED: {clash} already exist — likely a duplicate article; re-check dedup or pick another slug")
    # MOGRA og:image filenames are often raw Japanese; urllib can't send non-ASCII.
    url = urllib.parse.quote(url, safe=":/?&=%#~+@,;")
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        data, ctype = r.read(), r.headers.get_content_type()
    ext = IMAGE_EXTS.get(ctype)
    if not ext:
        sys.exit(f"REFUSED: {url} is {ctype}, not an image")
    dest = IMAGES_DIR / f"{slug}.{ext}"
    with dest.open("xb") as f:  # "x" = never overwrite
        f.write(data)
    print(f"saved {dest.relative_to(REPO_ROOT)} ({len(data)} bytes)")


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return
    cmd, *args = sys.argv[1:]
    if cmd == "list":
        cmd_list(args)
    elif cmd == "detail":
        cmd_detail(args)
    elif cmd == "dedup":
        cmd_dedup(args)
    elif cmd == "exclude":
        cmd_exclude(args)
    elif cmd == "scan":
        cmd_scan(args)
    elif cmd == "image":
        cmd_image(args)
    elif cmd == "shops":
        cmd_shops(args)
    else:
        print(__doc__)


if __name__ == "__main__":
    main()
