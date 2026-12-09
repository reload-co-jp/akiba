#!/usr/bin/env python3
"""
Helpers for adding a spot to data/spots.json from a URL.

Commands:
  python3 spot.py fetch <url> [<url> ...]
      Print TITLE / OGIMG / OGDESC / address-, hours- and access-like lines
      from a shop/official/listing page. Use it to collect facts.

  python3 spot.py dedup [--url U ...] [--name N ...] [--address A] [--lat X --lng Y]
      Look for existing spots that are the same place: website/image source
      URL match, name/alias match, normalised address match, or within 40 m.
      Exit code 1 when a likely duplicate is found.

  python3 spot.py geocode "<address>"
      GSI address search -> lat/lng, rejected when outside the Akihabara box.

  python3 spot.py area "<address>"
      Suggest the area tag (電気街 / 昭和通り / 岩本町 / ...) from the address.

  python3 spot.py next-id
      Print the next free numeric id.

  python3 spot.py image "<image-url>" <slug>
      Save the image to public/images/spots/<slug>.<ext> (never overwrites)
      and print the image width/height for the JSON entry.

Standard library only (Pillow is used for dimensions when installed).
"""
import json
import math
import re
import struct
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from html import unescape
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[4]
SPOTS_JSON = REPO_ROOT / "data" / "spots.json"
IMAGES_DIR = REPO_ROOT / "public" / "images" / "spots"

UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}
GSI_ENDPOINT = "https://msearch.gsi.go.jp/address-search/AddressSearch"
GSI_UA = {"User-Agent": "akiba-live-spots/1.0 (https://akiba.reload.co.jp)"}
LAT_RANGE = (35.690, 35.710)
LNG_RANGE = (139.765, 139.785)
NEAR_METERS = 40

TRACKING_KEYS = {"fbclid", "gclid", "yclid", "igshid", "ref", "ref_src", "spm", "si"}


# ---------------------------------------------------------------- utilities

def load_spots():
    return json.loads(SPOTS_JSON.read_text(encoding="utf-8"))


def fetch(url, timeout=15, retries=2):
    req = urllib.request.Request(url, headers=UA)
    last = None
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read().decode(r.headers.get_content_charset() or "utf-8", errors="ignore")
        except Exception as exc:  # noqa: BLE001 - report the last one
            last = exc
            time.sleep(2 * (attempt + 1))
    raise last


def normalize_url(url):
    if not url:
        return ""
    p = urllib.parse.urlsplit(urllib.parse.unquote(url.strip()))
    host = p.netloc.lower().removeprefix("www.").removeprefix("m.")
    query = [
        (k, v)
        for k, v in urllib.parse.parse_qsl(p.query)
        if not k.startswith("utm_") and k not in TRACKING_KEYS
    ]
    path = p.path.rstrip("/")
    q = urllib.parse.urlencode(query)
    return f"{host}{path}" + (f"?{q}" if q else "")


def normalize_name(name):
    n = unescape(name or "").lower()
    n = re.sub(r"[０-９ａ-ｚＡ-Ｚ]", lambda m: chr(ord(m.group()) - 0xFEE0), n)
    n = re.sub(r"[\s　・\-‐－―ー〜~!！?？'’\"“”()（）\[\]「」『』【】&＆.,、。/]", "", n)
    for noise in ("秋葉原店", "秋葉原本店", "秋葉原駅前店", "秋葉原", "akihabara", "akiba", "アキバ", "店"):
        n = n.replace(noise, "")
    return n


def normalize_address(addr):
    a = (addr or "").replace(" ", "").replace("　", "")
    a = re.sub(r"[０-９]", lambda m: chr(ord(m.group()) - 0xFEE0), a)
    kanji = {"一": "1", "二": "2", "三": "3", "四": "4", "五": "5", "六": "6"}
    a = re.sub(r"([一二三四五六])丁目", lambda m: kanji[m.group(1)] + "-", a)
    a = a.replace("丁目", "-").replace("番地", "-").replace("番", "-").replace("号", "")
    a = a.replace("東京都", "")
    a = re.sub(r"[‐－―ー−]", "-", a)
    a = re.sub(r"-+", "-", a)
    # Drop building / floor so different spellings of the same lot collide.
    m = re.match(r"^(.*?\d+(?:-\d+)*)", a)
    return m.group(1) if m else a


def distance_m(lat1, lng1, lat2, lng2):
    r = 6371000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def take_opts(args, flag):
    vals, rest, i = [], [], 0
    while i < len(args):
        if args[i] == flag and i + 1 < len(args):
            vals.append(args[i + 1])
            i += 2
        else:
            rest.append(args[i])
            i += 1
    return vals, rest


# ---------------------------------------------------------------- commands

FACT_RE = re.compile(
    r"(住所|所在地|〒|東京都|千代田区|台東区|外神田|神田|営業時間|定休日|休業日|アクセス|"
    r"徒歩|駅|TEL|電話|席数|予算|ランチ|ディナー|料金|入場|\d{1,2}[:：]\d{2})"
)


def cmd_fetch(args):
    for url in args:
        try:
            text = fetch(url)
        except Exception as exc:  # noqa: BLE001
            print(f"\n=== {url} ERROR: {exc}")
            continue

        def meta(prop):
            m = re.search(
                rf'<meta[^>]+(?:property|name)=["\']{prop}["\'][^>]+content=["\']([^"\']+)', text
            ) or re.search(
                rf'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\']{prop}["\']', text
            )
            return unescape(m.group(1)).strip() if m else ""

        title = re.search(r"<title[^>]*>(.*?)</title>", text, re.S)
        body = re.sub(r"<(script|style|noscript)[\s\S]*?</\1>", " ", text)
        lines = [l.strip() for l in unescape(re.sub(r"<[^>]+>", "\n", body)).split("\n")]
        facts = []
        for l in lines:
            if l and len(l) <= 160 and FACT_RE.search(l) and l not in facts:
                facts.append(l)
        ld = re.findall(r'<script[^>]+application/ld\+json[^>]*>([\s\S]*?)</script>', text)
        print(f"\n=== {url} ===")
        print("TITLE:", unescape(title.group(1)).strip() if title else "")
        print("OGTITLE:", meta("og:title"))
        print("OGIMG:", meta("og:image"))
        print("OGDESC:", meta("og:description")[:400] or meta("description")[:400])
        for block in ld[:3]:
            compact = re.sub(r"\s+", " ", block).strip()
            if re.search(r"address|openingHours|geo", compact):
                print("JSONLD:", compact[:800])
        print("FACTS:")
        for f in facts[:40]:
            print("  -", f)


def cmd_dedup(args):
    urls, args = take_opts(args, "--url")
    names, args = take_opts(args, "--name")
    addrs, args = take_opts(args, "--address")
    lats, args = take_opts(args, "--lat")
    lngs, args = take_opts(args, "--lng")
    spots = load_spots()

    nurls = {normalize_url(u) for u in urls if u}
    nnames = {normalize_name(n) for n in names if normalize_name(n)}
    naddrs = {normalize_address(a) for a in addrs if a}
    hits, near = [], []
    for s in spots:
        reasons = []
        spot_urls = {normalize_url(s.get("website", "")), normalize_url((s.get("image") or {}).get("sourceUrl", ""))}
        spot_urls.discard("")
        if nurls & spot_urls:
            reasons.append("URL一致")
        spot_names = {normalize_name(x) for x in [s["name"], *(s.get("aliases") or []), (s.get("en") or {}).get("name", "")] if x}
        spot_names.discard("")
        for n in nnames:
            if n in spot_names:
                reasons.append("名前一致")
            elif any(len(n) >= 3 and len(sn) >= 3 and (n in sn or sn in n) for sn in spot_names):
                reasons.append("名前部分一致")
        if s.get("address") and normalize_address(s["address"]) in naddrs:
            reasons.append("住所一致(同ビル別テナントの可能性あり)")
        dist = None
        if lats and lngs and s.get("lat") is not None and s.get("lng") is not None:
            dist = distance_m(float(lats[0]), float(lngs[0]), s["lat"], s["lng"])
        if reasons:
            if dist is not None and dist <= NEAR_METERS:
                reasons.append(f"{dist:.0f}m")
            hits.append((s, sorted(set(reasons))))
        elif dist is not None and dist <= NEAR_METERS:
            near.append((dist, s))

    def show(s, why):
        print(f"  id={s['id']} slug={s['slug']} tier={s.get('tier', 'A')} name={s['name']} "
              f"address={s.get('address', '')} website={s.get('website', '')} <- {why}")

    if near:
        near.sort(key=lambda x: x[0])
        print(f"NEARBY ({len(near)} spots within {NEAR_METERS}m, nearest 8 — 同一店舗の別名表記がないか目視確認):")
        for d, s in near[:8]:
            show(s, f"{d:.0f}m")
    if not hits:
        print("NO DUPLICATE: URL・名前・住所が一致する既存スポットなし")
        return 0
    strong = any(r in ("URL一致", "名前一致") for _, rs in hits for r in rs)
    print("DUPLICATE LIKELY:" if strong else "POSSIBLE DUPLICATES:")
    for s, rs in hits:
        show(s, ", ".join(rs))
    return 1 if strong else 0


def cmd_geocode(args):
    if not args:
        sys.exit('Usage: spot.py geocode "<address>"')
    address = args[0]
    url = f"{GSI_ENDPOINT}?q={urllib.parse.quote(address)}"
    with urllib.request.urlopen(urllib.request.Request(url, headers=GSI_UA), timeout=20) as r:
        results = json.load(r)
    if not results:
        sys.exit("NOT FOUND: 住所を番地まで確認するか、地図から座標を取る")
    lng, lat = results[0]["geometry"]["coordinates"]
    title = results[0]["properties"].get("title", "")
    inside = LAT_RANGE[0] <= lat <= LAT_RANGE[1] and LNG_RANGE[0] <= lng <= LNG_RANGE[1]
    print(json.dumps({"lat": round(lat, 6), "lng": round(lng, 6), "matched": title}, ensure_ascii=False))
    if not inside:
        sys.exit("REJECTED: 秋葉原の範囲外。住所の誤り or 部分一致の可能性")
    if not re.search(r"\d", title):
        print("WARNING: 町名までしか一致していない。番地レベルの精度ではない")


AREA_RULES = [
    # (regex on normalised address, area, note)
    (r"神田花岡町", "中央口", ""),
    (r"外神田1-", "電気街", "裏通り(秋葉原ラジオ会館裏〜末広町方面の細い通り)なら「パーツ街・ジャンク街」も"),
    (r"外神田[234]-", "電気街", "秋葉原UDX内なら「UDX」も追加。末広町駅至近なら「末広町」も"),
    (r"外神田[56]-", "末広町", ""),
    (r"神田佐久間町|神田和泉町|台東区秋葉原", "昭和通り", ""),
    (r"神田岩本町|岩本町|神田平河町|神田松永町|神田練塀町|神田東松下町", "岩本町", ""),
    (r"神田須田町|神田相生町|神田淡路町", "電気街", "万世橋・神田川寄り。既存データは電気街扱いが多い"),
]


def cmd_area(args):
    if not args:
        sys.exit('Usage: spot.py area "<address>"')
    a = normalize_address(args[0])
    for pattern, area, note in AREA_RULES:
        if re.search(pattern, a):
            print(area + (f"  ({note})" if note else ""))
            return
    print("UNKNOWN: 該当ルールなし。エリアタグは付けないか、周辺スポットのタグに合わせる")


def cmd_next_id(_args):
    print(max(s["id"] for s in load_spots()) + 1)


IMAGE_EXTS = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}


def image_size(data):
    try:
        from io import BytesIO

        from PIL import Image  # type: ignore

        with Image.open(BytesIO(data)) as im:
            return im.size
    except Exception:  # noqa: BLE001 - fall back to header parsing
        pass
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", data[16:24])
    if data[:2] == b"\xff\xd8":
        i = 2
        while i < len(data) - 9:
            if data[i] != 0xFF:
                i += 1
                continue
            marker = data[i + 1]
            if marker in (0xC0, 0xC1, 0xC2):
                h, w = struct.unpack(">HH", data[i + 5:i + 9])
                return w, h
            i += 2 + struct.unpack(">H", data[i + 2:i + 4])[0]
    return None


def cmd_image(args):
    if len(args) < 2:
        sys.exit('Usage: spot.py image "<image-url>" <slug>')
    url, slug = args[:2]
    clash = [p.name for p in IMAGES_DIR.glob(f"{slug}.*")]
    if clash:
        sys.exit(f"REFUSED: {clash} already exists — 既存スポットの可能性。dedup を再確認")
    url = urllib.parse.quote(url, safe=":/?&=%#~+@,;")
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        data, ctype = r.read(), r.headers.get_content_type()
    ext = IMAGE_EXTS.get(ctype)
    if not ext:
        sys.exit(f"REFUSED: {url} is {ctype}, not an image")
    IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    dest = IMAGES_DIR / f"{slug}.{ext}"
    with dest.open("xb") as f:
        f.write(data)
    size = image_size(data)
    print(f"saved {dest.relative_to(REPO_ROOT)} ({len(data)} bytes)")
    print(json.dumps({"src": f"/images/spots/{dest.name}", "width": size[0], "height": size[1]} if size
                     else {"src": f"/images/spots/{dest.name}"}))


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 0
    cmd, *args = sys.argv[1:]
    handlers = {
        "fetch": cmd_fetch,
        "dedup": cmd_dedup,
        "geocode": cmd_geocode,
        "area": cmd_area,
        "next-id": cmd_next_id,
        "image": cmd_image,
    }
    if cmd not in handlers:
        print(__doc__)
        return 1
    return handlers[cmd](args) or 0


if __name__ == "__main__":
    sys.exit(main())
