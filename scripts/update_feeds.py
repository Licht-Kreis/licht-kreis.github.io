"""RSS discovery, monthly sharding, and bounded FxTwitter/Nitter enrichment."""

from __future__ import annotations

import datetime
import hashlib
import json
import os
import pathlib
import re
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from urllib.parse import unquote, urljoin, urlparse

FEEDS = {
    "ReCadence": "ReCadence_EN",
    "Ananta": "Ananta_EN",
    "Miresi": "Miresi_en",
    "NTE": "NTE_GL",
    "MyriaSands": "MyriaSands",
    "SilverPalace": "SilverPalace_EN",
    "BurnNorBlaze": "BurnNorBlaze_EN"
}
BASE_PROVIDER = "https://ruf.st/"
ARCHIVE_PATH = pathlib.Path("archive/feeds.json")
HISTORY_DIR = pathlib.Path("archive/history")

THUMB_RE = re.compile(
    r"/(?:amplify_video_thumb|ext_tw_video_thumb|tweet_video_thumb)/"
)
VIDEO_RE = re.compile(r"\.(?:mp4|webm|m3u8)(?:[?&#]|$)", re.IGNORECASE)
STATUS_RE = re.compile(r"/([A-Za-z0-9_]{1,32})/status/([0-9]{1,22})(?:/|$)")

MAX_RESPONSE_BYTES = 8_000_000
MAX_TOTAL_POSTS = 1200


def now_utc() -> datetime.datetime:
    return datetime.datetime.now(datetime.timezone.utc)


class ProviderRedirects(urllib.request.HTTPRedirectHandler):
    """Keep HTTP redirects within the selected provider family."""
    teapaw = {"xitter.cf", "nitter.gq", "xitter.gq", "teapaw.org", "teapawt.net", "teapawt.org"}
    families = (
        teapaw,
        {"prydwen.gg", "www.prydwen.gg"},
        {"gachafans.com", "www.gachafans.com"},
    )

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        old, new = urlparse(req.full_url), urlparse(newurl)
        related = old.hostname == new.hostname or any(
            old.hostname in group and new.hostname in group for group in self.families
        )
        if (not related or new.scheme != "https" or new.username is not None
                or (new.port or 443) != (old.port or 443)):
            raise ValueError("Provider redirected outside its HTTPS origins")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


provider_client = urllib.request.build_opener(ProviderRedirects())


class FeedTree(ET.TreeBuilder):
    def doctype(self, name, pubid, system):
        raise ValueError("Feed document types are unsupported")


def feed_xml(raw):
    return ET.fromstring(raw, parser=ET.XMLParser(target=FeedTree()))


def fetch_url(url: str, timeout: int = 12) -> bytes:
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "LichtKreisArchive/4.0", "Accept": "*/*"},
    )
    with provider_client.open(request, timeout=timeout) as response:
        data = response.read(MAX_RESPONSE_BYTES + 1)
    if len(data) > MAX_RESPONSE_BYTES:
        raise ValueError("Response too large")
    return data


def providers() -> list[str]:
    fallbacks = os.getenv("LK_RSS_FALLBACKS", "").split(",")
    candidates = [BASE_PROVIDER, *fallbacks]
    cleaned: list[str] = []
    for raw in candidates:
        value = raw.strip()
        if not value:
            continue
        parsed = urlparse(value)
        if (
            parsed.scheme == "https"
            and parsed.hostname
            and parsed.hostname not in ProviderRedirects.teapaw
            and parsed.hostname != "nitter.netbub.com"
            and parsed.username is None
            and not parsed.query
            and not parsed.fragment
        ):
            normalized = value.rstrip("/") + "/"
            if normalized not in cleaned:
                cleaned.append(normalized)
    return cleaned[:3]


def safe_url(raw: str | None, base: str = BASE_PROVIDER) -> str | None:
    if not raw or not raw.strip():
        return None
    joined = urljoin(base, raw.strip())
    parsed = urlparse(joined)
    return joined if parsed.scheme == "https" and parsed.hostname and parsed.username is None else None


def normalize_media(
    raw_url: str | None,
    media_type: str = "image",
    poster: str | None = None,
    base: str = BASE_PROVIDER,
) -> dict | None:
    url = safe_url(raw_url, base)
    if not url:
        return None
    parsed = urlparse(url)
    provider_hosts = {urlparse(b).hostname for b in providers()}
    provider_hosts.update({"nitter.netbub.com", "xitter.cf", "nitter.mizuki.st"})
    if parsed.hostname in provider_hosts and parsed.path.startswith("/pic/"):
        raw = unquote(parsed.path[5:])
        if raw.startswith("https://"):
            target = raw
        elif raw.startswith(("pbs.twimg.com/", "video.twimg.com/")):
            target = "https://" + raw
        else:
            target = "https://pbs.twimg.com/" + raw
        if urlparse(target).hostname in ("pbs.twimg.com", "video.twimg.com"):
            url = target
    if urlparse(url).path in ("", "/"):
        return None
    if VIDEO_RE.search(url):
        media_type = "video"
    elif THUMB_RE.search(url):
        media_type = "video-thumbnail"
    return {
        "url": url,
        "type": media_type,
        "poster": safe_url(poster, base) if poster else None,
    }


def unique_media(items) -> list[dict]:
    return list({m["url"]: m for m in items if m}.values())


class ContentParser(HTMLParser):
    """Extract text, links, media, and top-level blockquotes from RSS HTML."""

    def __init__(self, base: str) -> None:
        super().__init__()
        self.base = base
        self.main = self._new_bucket()
        self.quotes: list[dict] = []
        self.depth = 0
        self.skip = 0
        self.anchor: dict | None = None
        self.poster: str | None = None

    @staticmethod
    def _new_bucket() -> dict:
        return {"parts": [], "media": [], "links": []}

    @property
    def _bucket(self) -> dict:
        return self.quotes[-1] if self.depth else self.main

    def handle_starttag(self, tag: str, attrs) -> None:
        attr = dict(attrs)
        if tag in ("script", "style"):
            self.skip += 1
        if self.skip:
            return
        if tag == "blockquote":
            if not self.depth:
                self.quotes.append(self._new_bucket())
            self.depth += 1
        if tag in ("p", "br", "div", "hr"):
            self._bucket["parts"].append("\n")
        if tag == "a" and attr.get("href"):
            self.anchor = {"url": safe_url(attr["href"], self.base), "label": ""}
            if VIDEO_RE.search(attr["href"]):
                self._bucket["media"].append(
                    normalize_media(attr["href"], "video", base=self.base)
                )
        if tag == "video":
            self.poster = attr.get("poster")
        if tag in ("img", "video", "source"):
            src = attr.get("data-src") or attr.get("src")
            if src:
                self._bucket["media"].append(
                    normalize_media(
                        src,
                        "image" if tag == "img" else "video",
                        self.poster if tag != "img" else None,
                        self.base,
                    )
                )

    def handle_endtag(self, tag: str) -> None:
        if tag in ("script", "style"):
            self.skip = max(0, self.skip - 1)
        if self.skip:
            return
        if tag == "a" and self.anchor:
            if self.anchor["url"] and self.anchor["label"].strip():
                self._bucket["links"].append(self.anchor)
            self.anchor = None
        if tag == "blockquote":
            self.depth = max(0, self.depth - 1)
        if tag in ("p", "div"):
            self._bucket["parts"].append("\n")
        if tag == "video":
            self.poster = None

    def handle_data(self, data: str) -> None:
        if not self.skip:
            self._bucket["parts"].append(data)
            if self.anchor:
                self.anchor["label"] += data

    def finish(self, bucket: dict) -> dict:
        text = re.sub(r"\n{3,}", "\n\n", "".join(bucket["parts"])).strip()
        return {
            "text": text,
            "media": unique_media(bucket["media"]),
            "links": bucket["links"],
        }


def parse_identity(link: str) -> tuple[str, str]:
    match = STATUS_RE.search(urlparse(link or "").path)
    return (match.group(1), match.group(2)) if match else ("", "")


def post_key(post: dict) -> tuple[str, str]:
    return (post["channel"], parse_identity(post.get("link", ""))[1] or post["id"])


def parse_feed(channel_name: str, raw: bytes, base: str = BASE_PROVIDER) -> list[dict]:
    root = feed_xml(raw)
    items: list[dict] = []
    for item in root.findall("./channel/item"):
        link = item.findtext("link", "")
        title = item.findtext("title", "")
        guid = item.findtext("guid") or link or title
        author, tweet_id = parse_identity(link)
        if not tweet_id:
            continue
        # Some instances advertise an insecure legacy origin in the XML.
        link = f"{base}{author}/status/{tweet_id}"

        parser = ContentParser(base)
        parser.feed(item.findtext("description", ""))
        body = parser.finish(parser.main)

        for elem in item.iter():
            tag = elem.tag.split("}")[-1]
            if tag in ("enclosure", "content", "thumbnail") and elem.get("url"):
                mime = elem.get("type", "")
                m_type = (
                    "video"
                    if mime.startswith("video/") or elem.get("medium") == "video"
                    else "image"
                )
                body["media"].append(normalize_media(elem.get("url"), m_type, base=base))

        body["media"] = unique_media(body["media"])
        body["text"] = body["text"] or title
        items.append(
            {
                "id": hashlib.sha256((channel_name + guid).encode()).hexdigest()[:24],
                "channel": channel_name,
                "title": title,
                "link": link,
                "date": item.findtext("pubDate", ""),
                "author": item.findtext("{http://purl.org/dc/elements/1.1/}creator")
                or author,
                "tweet_id": tweet_id,
                "quotes": [parser.finish(q) for q in parser.quotes],
                "metrics": {},
                **body,
            }
        )
    if not items:
        raise ValueError("Empty RSS feed")
    return items


def normalize_post(post: dict) -> dict:
    post["media"] = unique_media(
        normalize_media(m.get("url"), m.get("type", "image"), m.get("poster"))
        for m in post.get("media", [])
    )
    post["tweet_id"] = parse_identity(post.get("link", ""))[1]
    return post


def merge_post(old: dict | None, new: dict) -> dict:
    if not old:
        return normalize_post(new)
    merged = {
        **old,
        **new,
        "id": old["id"],
        "metrics": {**old.get("metrics", {}), **new.get("metrics", {})},
    }
    # Retain recovered video streams even when RSS only supplies thumbnails.
    merged["media"] = unique_media(
        new.get("media", [])
        + [m for m in old.get("media", []) if m.get("type") == "video"]
    ) or old.get("media", [])
    if any(m.get("type") == "video" for m in merged["media"]):
        posters = {m.get("poster") for m in merged["media"] if m.get("type") == "video"}
        merged["media"] = [
            m
            for m in merged["media"]
            if m.get("type") != "video-thumbnail" or m.get("url") not in posters
        ]
    return normalize_post(merged)


def retry_delay(err: urllib.error.HTTPError) -> int:
    value = err.headers.get("Retry-After", "") if err.headers else ""
    try:
        return max(60, int(value))
    except ValueError:
        try:
            return max(60, int((parsedate_to_datetime(value) - now_utc()).total_seconds()))
        except Exception:
            return 3600


def enrich_post(post: dict, cooldowns: dict[str, float]) -> bool:
    """Enrich metrics and video URLs. Returns True if FxTwitter rate-limited us."""
    author, tweet_id = parse_identity(post.get("link", ""))
    if not tweet_id:
        return False

    has_thumb = any(m["type"] == "video-thumbnail" for m in post["media"])
    # A skipped request must not push the retry out by a day.
    if not has_thumb and cooldowns.get("fxtwitter", 0) > now_utc().timestamp():
        return False

    videos: list[dict] = []
    metrics: dict[str, int] = {}
    used_provider: str | None = None
    rate_limited = False

    if cooldowns.get("fxtwitter", 0) <= now_utc().timestamp():
        try:
            raw = fetch_url(f"https://api.fxtwitter.com/{author}/status/{tweet_id}")
            payload = json.loads(raw)
            tweet = payload.get("tweet") or {}
            if str(tweet.get("id")) != tweet_id:
                raise ValueError("Unexpected tweet ID")
            for video in (tweet.get("media") or {}).get("videos", []):
                url = video.get("url")
                item = (
                    normalize_media(url, "video", video.get("thumbnail_url"))
                    if url
                    else None
                )
                if (
                    item
                    and urlparse(item["url"]).hostname == "video.twimg.com"
                    and VIDEO_RE.search(item["url"])
                ):
                    videos.append(item)
            for metric_key in ("likes", "replies", "retweets", "quotes", "views"):
                val = tweet.get(metric_key)
                if type(val) is int:
                    metrics[metric_key] = val
            avatar = (tweet.get("author") or {}).get("avatar_url")
            if avatar and urlparse(avatar).hostname == "pbs.twimg.com":
                post["avatar"] = avatar
            used_provider = "FxTwitter"
        except urllib.error.HTTPError as err:
            print(f"FxTwitter {tweet_id}: HTTP {err.code} {err.reason}")
            if err.code in (403, 429):
                cooldowns["fxtwitter"] = now_utc().timestamp() + retry_delay(err)
                rate_limited = True
        except Exception as err:
            print(f"FxTwitter {tweet_id}: {type(err).__name__}: {err}")

    # Fall back to the post's recorded RSS provider first, then configured providers.
    if not videos and has_thumb:
        fallback_bases: list[str] = []
        recorded = post.get("rss_provider")
        if recorded and recorded in providers():
            fallback_bases.append(recorded)
        for base in providers():
            if base not in fallback_bases:
                fallback_bases.append(base)
        allowed_hosts = {"video.twimg.com", *(urlparse(b).hostname for b in fallback_bases)}
        thumb_ids = {
            m["url"].split("/")[4]
            for m in post["media"]
            if THUMB_RE.search(m["url"]) and len(m["url"].split("/")) > 4
        }

        for base in fallback_bases:
            if cooldowns.get(base, 0) > now_utc().timestamp():
                continue
            try:
                html_bytes = fetch_url(f"{base}{author}/status/{tweet_id}")
                parser = ContentParser(base)
                parser.feed(html_bytes.decode("utf-8", "replace"))
                candidates = [
                    m
                    for m in unique_media(parser.main["media"])
                    if m["type"] == "video" and urlparse(m["url"]).hostname in allowed_hosts
                ]
                videos = [
                    m
                    for m in candidates
                    if any(f"/{mid}/" in unquote(m["url"]) for mid in thumb_ids)
                ]
                if videos:
                    used_provider = f"Nitter HTML ({urlparse(base).hostname})"
                    break
            except urllib.error.HTTPError as err:
                print(f"Nitter HTML {tweet_id} ({base}): HTTP {err.code} {err.reason}")
                if err.code in (403, 429):
                    cooldowns[base] = now_utc().timestamp() + retry_delay(err)
            except Exception as err:
                print(f"Nitter HTML {tweet_id} ({base}): {type(err).__name__}: {err}")

    if videos:
        thumb_count = sum(m["type"] == "video-thumbnail" for m in post["media"])
        if len(videos) >= thumb_count:
            post["media"] = unique_media(
                [m for m in post["media"] if m["type"] != "video-thumbnail"] + videos
            )
        else:
            post["media"] = unique_media(post["media"] + videos)

    if not used_provider:
        # No request completed successfully. Keep the last good enrichment and
        # let the provider cooldown govern retries for a throttled endpoint.
        if rate_limited or cooldowns.get("fxtwitter", 0) > now_utc().timestamp():
            return rate_limited
    post.setdefault("metrics", {}).update(metrics)
    post["enrichment"] = {
        "attempted": now_utc().isoformat(),
        "provider": used_provider,
    }
    return rate_limited


def is_enrichment_due(post: dict) -> bool:
    if not post.get("tweet_id"):
        return False
    try:
        attempted = datetime.datetime.fromisoformat(post["enrichment"]["attempted"])
        age = (now_utc() - attempted).total_seconds()
        needs_retry = not post.get("metrics") or any(
            m["type"] == "video-thumbnail" for m in post["media"]
        )
        return age > (86400 if needs_retry else 7 * 86400)
    except (KeyError, ValueError, TypeError):
        return True


def post_timestamp(post: dict) -> float:
    try:
        return parsedate_to_datetime(post["date"]).timestamp()
    except Exception:
        return 0.0


def post_month(post: dict) -> str:
    ts = post_timestamp(post)
    if ts <= 0:
        return "unknown"
    return datetime.datetime.fromtimestamp(ts, datetime.timezone.utc).strftime("%Y-%m")


class NonFeedResponse(ValueError):
    """A provider served an interstitial instead of RSS."""


def fetch_channel(channel_name: str, handle: str, base: str) -> tuple[list[dict], str | None, int]:
    raw = fetch_url(f"{base}{handle}/rss", timeout=25)
    if re.search(br"<(?:!doctype\s+html|html)\b", raw[:1024], re.I) and b"<rss" not in raw[:1024]:
        raise NonFeedResponse("HTML returned instead of RSS")
    root = feed_xml(raw)
    if root.tag != "rss" or root.find("channel") is None:
        raise NonFeedResponse("Expected RSS channel")
    title = root.findtext("./channel/title") or ""
    if " / @" in title and title.rsplit(" / @", 1)[1].strip().lower() != handle.lower():
        raise ValueError("Wrong RSS account")
    ttl = (root.findtext("./channel/ttl") or "").strip()
    minutes = min(1440, int(ttl)) if re.fullmatch(r"[0-9]{1,6}", ttl) else 0
    avatar_item = normalize_media(root.findtext("./channel/image/url"), base=base)
    avatar_url = (
        avatar_item["url"]
        if avatar_item and urlparse(avatar_item["url"]).hostname == "pbs.twimg.com"
        else None
    )
    return parse_feed(channel_name, raw, base), avatar_url, minutes * 60


def load_existing_posts() -> tuple[dict, list[dict]]:
    snapshot = (
        json.loads(ARCHIVE_PATH.read_text(encoding="utf-8"))
        if ARCHIVE_PATH.exists()
        else {"posts": []}
    )
    # Never run the orphan cleanup after an incomplete read of the archive.
    if not isinstance(snapshot.get("posts"), list):
        raise ValueError("Invalid archive snapshot")
    all_posts = list(snapshot["posts"])
    expected = {entry["path"]: entry["count"] for entry in snapshot.get("archive_months", [])}
    shards = sorted(path for path in HISTORY_DIR.glob("*.json")
                    if re.fullmatch(r"(?:\d{4}-\d{2}|unknown)\.json", path.name))
    missing = expected.keys() - {f"history/{path.name}" for path in shards}
    if missing:
        raise FileNotFoundError(f"Missing archive shards: {sorted(missing)}")
    for shard in shards:
        shard_data = json.loads(shard.read_text(encoding="utf-8"))
        if not isinstance(shard_data.get("posts"), list):
            raise ValueError(f"Invalid posts in {shard}")
        count = expected.get(f"history/{shard.name}")
        if count is not None and len(shard_data["posts"]) != count:
            raise ValueError(f"Post count mismatch in {shard}")
        all_posts.extend(shard_data["posts"])
    return snapshot, all_posts


def write_json_atomic(path: pathlib.Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    tmp.replace(path)


def main() -> None:
    old, existing_posts = load_existing_posts()
    posts: dict[tuple[str, str], dict] = {}
    for p in existing_posts:
        k = post_key(p)
        posts[k] = merge_post(posts.get(k), p)

    errors: list[str] = []
    success_count = 0
    channels = old.get("channels", {})
    health = old.get("rss_health", {})
    cooldowns: dict[str, float] = dict(old.get("provider_cooldowns", {}))
    last_rss_success = old.get("last_rss_success")
    last_enrichment = old.get("last_enrichment")
    last_request = 0.0

    active_providers = providers()
    hosts = {urlparse(base).hostname for base in active_providers}
    for channel_name, handle in FEEDS.items():
        ch_health = health.setdefault(channel_name, {})
        provider_stats = ch_health.setdefault("providers", {})
        for stale in provider_stats.keys() - hosts:
            del provider_stats[stale]
        if (ch_health.get("status") == "ok" and ch_health.get("provider") in active_providers
                and ch_health.get("next_check", 0) > now_utc().timestamp()):
            print(f"{channel_name} cached within RSS TTL")
            continue
        failures: list[str] = []
        ch_health["last_attempt"] = now_utc().isoformat()
        ch_health["status"] = "unavailable"

        for base in active_providers:
            host = urlparse(base).hostname or base
            p_stat = provider_stats.setdefault(host, {})
            p_stat["last_attempt"] = now_utc().isoformat()

            if cooldowns.get(base, 0) > now_utc().timestamp():
                until = datetime.datetime.fromtimestamp(
                    cooldowns[base], datetime.timezone.utc
                ).isoformat()
                msg = f"cooldown until {until}"
                p_stat.update(status="cooldown", error=msg)
                failures.append(f"{host}: {msg}")
                continue

            for attempt in range(2):
                elapsed = time.monotonic() - last_request
                if elapsed < 3:
                    time.sleep(3 - elapsed)
                last_request = time.monotonic()
                try:
                    parsed, avatar, ttl = fetch_channel(channel_name, handle, base)
                    if avatar:
                        channels.setdefault(channel_name, {})["avatar"] = avatar
                    for p in parsed:
                        p["rss_provider"] = base
                        k = post_key(p)
                        posts[k] = merge_post(posts.get(k), p)
                    now_iso = now_utc().isoformat()
                    success_count += 1
                    last_rss_success = now_iso
                    p_stat.update(status="ok", last_success=now_iso, error=None)
                    ch_health.update(
                        status="ok",
                        last_success=now_iso,
                        provider=base,
                        next_check=now_utc().timestamp() + ttl,
                        error=None,
                    )
                    print(f"{channel_name} {base} {len(parsed)} posts")
                    break
                except Exception as err:
                    if isinstance(err, urllib.error.HTTPError):
                        msg = f"HTTP {err.code} {err.reason}"
                    else:
                        msg = f"{type(err).__name__}: {err}"
                    p_stat.update(status="error", error=msg)
                    failures.append(f"{host}: {msg}")
                    print(f"{channel_name} {base} {msg}")
                    if isinstance(err, NonFeedResponse):
                        cooldowns[base] = now_utc().timestamp() + 6 * 3600
                        break
                    if isinstance(err, urllib.error.HTTPError) and err.code in (401, 403, 429):
                        cooldowns[base] = now_utc().timestamp() + retry_delay(err)
                        break
                    transient = isinstance(err, (TimeoutError, urllib.error.URLError)) and (
                        not isinstance(err, urllib.error.HTTPError)
                        or err.code in (500, 502, 503, 504)
                    )
                    if attempt == 0 and transient:
                        time.sleep(4)
                        continue
                    break

            if ch_health["status"] == "ok":
                break

        if ch_health["status"] != "ok":
            ch_health["error"] = "; ".join(failures)
            errors.append(f"{channel_name}: {ch_health['error']}")

    items = sorted(posts.values(), key=post_timestamp, reverse=True)[:MAX_TOTAL_POSTS]
    pending = sorted(
        (p for p in items if is_enrichment_due(p)),
        key=lambda p: (
            not any(m["type"] == "video-thumbnail" for m in p["media"]),
            bool(p.get("metrics")),
            p.get("enrichment", {}).get("attempted", ""),
        ),
    )

    enrich_limit = max(0, min(30, int(os.getenv("LK_ENRICH_LIMIT", "12"))))
    if cooldowns.get("fxtwitter", 0) > now_utc().timestamp():
        pending = [p for p in pending if any(m["type"] == "video-thumbnail" for m in p["media"])]
    for p in pending[:enrich_limit]:
        previous = p.get("enrichment")
        rate_limited = enrich_post(p, cooldowns)
        if p.get("enrichment") is not previous and p["enrichment"]["provider"]:
            last_enrichment = p["enrichment"]["attempted"]
        if rate_limited:
            print("FxTwitter rate-limited; stopping enrichment batch for this run.")
            break
        time.sleep(0.5)

    # Shard older posts into archive/history/YYYY-MM.json once past hot limit.
    hot_limit = max(50, int(os.getenv("LK_HOT_LIMIT", "250")))
    hot_posts = items[:hot_limit]
    cold_posts = items[hot_limit:]

    archive_months: list[dict] = []
    monthly_buckets: dict[str, list[dict]] = {}
    for p in cold_posts:
        monthly_buckets.setdefault(post_month(p), []).append(p)

    active_shard_files: set[str] = set()
    for month_key in sorted(monthly_buckets.keys(), reverse=True):
        filename = f"{month_key}.json"
        active_shard_files.add(filename)
        shard_path = HISTORY_DIR / filename
        write_json_atomic(shard_path, {"month": month_key, "posts": monthly_buckets[month_key]})
        archive_months.append(
            {
                "month": month_key,
                "count": len(monthly_buckets[month_key]),
                "path": f"history/{filename}",
            }
        )

    if HISTORY_DIR.exists():
        for existing in HISTORY_DIR.glob("*.json"):
            if re.fullmatch(r"(?:\d{4}-\d{2}|unknown)\.json", existing.name) and existing.name not in active_shard_files:
                existing.unlink()

    cached = sum(health[name]["status"] == "ok" for name in FEEDS) - success_count
    if errors:
        print(f"::warning::{len(errors)} RSS feeds unavailable. Retaining archived posts.")
    print(
        f"Archive 4.0: {len(items)} total ({len(hot_posts)} hot, {len(cold_posts)} sharded), "
        f"{len(pending)} eligible for enrichment, {success_count + cached}/{len(FEEDS)} feeds available ({success_count} refreshed, {cached} cached within TTL)"
    )

    now_ts = now_utc().timestamp()
    valid_cooldown_keys = {*active_providers, "fxtwitter"}
    result = {
        "updated": now_utc().isoformat(),
        "total_posts": len(items),
        "archive_months": archive_months,
        "posts": hot_posts,
        "errors": errors,
        "channels": channels,
        "rss_health": health,
        "last_rss_success": last_rss_success,
        "last_enrichment": last_enrichment,
        "provider_cooldowns": {
            k: t for k, t in cooldowns.items() if t > now_ts and k in valid_cooldown_keys
        },
    }
    write_json_atomic(ARCHIVE_PATH, result)


if __name__ == "__main__":
    main()
