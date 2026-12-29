"""Build the static event and reward index from all archive shards and code providers."""
import argparse
import calendar
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from http.client import HTTPException
from pathlib import Path

if __package__:
    from .update_feeds import FEEDS, load_existing_posts, now_utc, write_json_atomic, provider_client, feed_xml
else:
    from update_feeds import FEEDS, load_existing_posts, now_utc, write_json_atomic, provider_client, feed_xml

GAMES = {"Ananta": "ananta", "NTE": "nte", "SilverPalace": "silver-palace"}
BACKUP = "https://allthings.how/silver-palace-codes-silverpalace1214-and-how-to-redeem-it/"
PROVIDER_ERRORS = (OSError, ValueError, EOFError, HTTPException, ET.ParseError)
OUTPUT = Path("archive/planner.json")
EDITORIAL = Path("scripts/planner_notes.json")
PROVIDERS = {"NTE": "neverness-to-everness", "SilverPalace": "silver-palace"}
MONTHS = {v.lower(): i for names in (calendar.month_name, calendar.month_abbr)
          for i, v in enumerate(names) if v}
MONTHS["sept"] = 9
DAY = (r"(?:20\d\d[/-]\d{1,2}[/-]\d{1,2}|(?:" + "|".join(MONTHS)
       + r")\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:\s*,?\s+20\d\d)?)")
CLOCK = r"(?:,?\s+(?:at\s+)?(\d{1,2}:\d{2}(?::\d{2})?))?"
ZONE = r"(?:\s*[(（]?(?:GMT|UTC)\s*((?:[+-]\d{1,2}(?::\d{2})?)?)[)）]?)?"
LABEL = (r"(event (?:period|duration|dates?|time|schedule)|submission period|"
         r"results announcement|available|duration|playtesting dates|registration(?:s| period)?|"
         r"recruitment period|banner period|test period|campaign period)")
PERIOD = re.compile(r"\b" + LABEL + r"\b[\s:：\]◆]*(" + DAY + r")" + CLOCK +
                    r"(?:\s*\(after update\))?\s*(?:[-–—~]|to|through|until)\s*(" +
                    DAY + r")" + CLOCK + ZONE, re.I)
SINGLE = re.compile(r"\b(launches|releases|goes live|premieres|airs|livestream|launch date|"
                    r"release date)\b(?:\s+on)?[\s:：]+(" + DAY + r")" + CLOCK + ZONE, re.I)
TOKEN = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{3,47}")
ANNOUNCED = re.compile(r"\b(?:redeem|redemption|gift|promo|livestream|exchange) codes?"
                       r"\s*[:：]\s*[\x60【\[]?([A-Za-z0-9_-]{4,48})\b", re.I)


def parse_day(value, year):
    if value[:1].isdigit():
        return date(*map(int, re.split(r"[-/]", value)))
    parts = re.findall(r"[A-Za-z]+|\d+", value.lower())
    return date(int(parts[-1]) if len(parts[-1]) == 4 else year,
                MONTHS[parts[0]], int(parts[1]))


def stamp(day, clock, zone):
    # Never assume that a server reset or a day-only announcement is UTC.
    if not clock or zone is None:
        return day.isoformat()
    zone = zone or "+0"
    hours, _, minutes = zone[1:].partition(":")
    delta = timedelta(hours=int(hours), minutes=int(minutes or 0))
    tz = timezone(delta if zone.startswith("+") else -delta)
    hours, minutes, *seconds = map(int, clock.split(":"))
    return datetime(day.year, day.month, day.day, hours, minutes, *seconds, tzinfo=tz).isoformat()


def bounds(start, end, posted):
    explicit_end = re.search(r"20\d\d", end)
    first = parse_day(start, int(explicit_end[0]) if explicit_end else posted.year)
    last = parse_day(end, first.year)
    if first > last and first.month > last.month:
        if re.search(r"20\d\d", end) and not re.search(r"20\d\d", start):
            first = first.replace(year=last.year - 1)
        elif not re.search(r"20\d\d", end):
            last = last.replace(year=first.year + 1)
    if not re.search(r"20\d\d", start + end) and first.month <= 2 and posted.month >= 11:
        first, last = first.replace(year=first.year + 1), last.replace(year=last.year + 1)
    if not 0 <= (last - first).days <= 366:
        raise ValueError("Invalid range")
    return first, last


def extract_events(text, posted, title):
    for match in PERIOD.finditer(text):
        label, a, t1, b, t2, zone = match.groups()
        try:
            first, last = bounds(a, b, posted)
            name = title
            if label.lower().startswith(("results", "registration", "playtesting", "submission")):
                name += " · " + label
            start, end = stamp(first, t1, zone), stamp(last, t2, zone)
            if first == last and t1 and t2 and start > end:
                continue
            yield dict(title=name, start=start, end=end)
        except ValueError:
            continue
    if PERIOD.search(text):
        return
    for match in SINGLE.finditer(text):
        if match.start() > 150 and not re.search(r"20\d\d", match[2]):
            continue
        _, day, clock, zone = match.groups()
        try:
            first, _ = bounds(day, day, posted)
            start = stamp(first, clock, zone)
            yield dict(title=title, start=start, end=start)
        except ValueError:
            continue


def from_archive(posts, notes, today):
    events, codes, releases = {}, {}, set()
    for post in posts:
        game, tid = post.get("channel"), str(post.get("tweet_id", ""))
        if game not in FEEDS or not tid.isdigit():
            continue
        if (post.get("author") or "").lstrip("@").lower() != FEEDS[game].lower():
            continue
        try:
            posted = parsedate_to_datetime(post["date"]).date()
        except (KeyError, TypeError, ValueError):
            continue
        text = (post.get("text") or post.get("title") or "").replace("\u200b", "").strip()
        if not text or re.match(r"^(?:RT |R?RT by )", text):
            continue
        url = f"https://x.com/{FEEDS[game]}/status/{tid}"
        note = notes.get(tid, {})
        if not note.get("skip"):
            title = note.get("title") or next((re.sub(r"^\W+", "", line).strip()[:100]
                                               for line in text.splitlines()
                                               if len(line.strip()) >= 8 and not line.startswith("http")), game)
            entries = note.get("events", extract_events(text, posted, title))
            for entry in entries:
                first, last = (date.fromisoformat(entry[x][:10]) for x in ("start", "end"))
                if last < today - timedelta(days=60) or last < first:
                    continue
                if first == last and "events" not in note and not PERIOD.search(text):
                    key = game, entry["start"], SINGLE.search(text)[1].lower()
                    if key in releases:
                        continue
                    releases.add(key)
                key = game, entry["title"].casefold(), entry["start"], entry["end"]
                events.setdefault(key, dict(entry, game=game, url=url))
        for match in ANNOUNCED.finditer(text):
            first = match[1]
            # A code block may have several lines. Stop at the first prose line.
            tokens = [first]
            for part in re.split(r"[,;|\n]", text[match.end():].lstrip("】]"+chr(96)), maxsplit=12)[1:]:
                token = part.strip(" \t\r-•【】[]" + chr(96))
                if not token:
                    continue
                if not TOKEN.fullmatch(token) or not (token.isupper() or any(c.isdigit() for c in token)):
                    break
                tokens.append(token)
            for token in tokens:
                if token.lower() in {"here", "free", "expires", "code", "rewards", "none", "https"}:
                    continue
                if not TOKEN.fullmatch(token) or not (any(c.isdigit() for c in token) or
                                                      any(c.isupper() for c in token)):
                    continue
                codes.setdefault((game, token.casefold()), dict(game=game, code=token, url=url,
                                 status="unknown", checked=posted.isoformat()))
    return sorted(events.values(), key=lambda x: (x["start"], x["title"])), codes


class CodePage(HTMLParser):
    """Read semantic h2 sections, h3 cards and expired table rows. Ignore scripts."""
    def __init__(self):
        super().__init__()
        self.sections = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "noscript", "svg"):
            self.skip += 1
        elif not self.skip and tag in ("h2", "h3", "tr"):
            self.sections.append((tag, [], []))
        elif not self.skip and self.sections and tag == "img":
            alt = dict(attrs).get("alt")
            if alt:
                self.handle_data(alt)

    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript", "svg"):
            self.skip = max(0, self.skip - 1)
        elif not self.skip and self.sections and tag in ("h2", "h3", "td", "th"):
            self.sections[-1][1].append(None)

    def handle_data(self, data):
        if self.sections and not self.skip and data.strip():
            _, head, body = self.sections[-1]
            (body if None in head else head).append(" ".join(data.split()))


def parse_provider(html):
    page = CodePage()
    page.feed(html)
    mode, active_block, empty = "", False, False
    records = {}
    expiry = {}
    for attrs in re.findall(r"<article\b([^>]+)>", html):
        token = re.search(r'data-code="([^"]+)"', attrs)
        until = re.search(r'data-expires-at="([^"]+)"', attrs)
        if token and until:
            try:
                when = datetime.fromisoformat(until[1].replace("Z", "+00:00"))
            except ValueError:
                continue
            if when.tzinfo:
                expiry[token[1].casefold()] = when.isoformat()
    for tag, header, body in page.sections:
        name = "".join(x for x in header if x).strip()
        if tag == "h2":
            mode = ""
            if re.match(r"Active .*Codes?$", name, re.I):
                mode, active_block = "active", True
                empty = bool(re.search(r"\bno active codes\b", " ".join(body), re.I))
            elif re.match(r"Expired .*Codes?$", name, re.I):
                mode = "expired"
            elif re.search(r"livestream codes?$", name, re.I):
                mode = "stream"
            continue
        if not mode or name.lower() == "code" or not TOKEN.fullmatch(name):
            continue
        status = "expired" if mode == "expired" else None
        rewards = []
        for part in body:
            if part.lower() in ("active", "expired"):
                status = part.lower()
                break
            if re.match(r"(?:No expired codes|Table of contents|Copy code)", part, re.I):
                break
            if re.match(r"^\d{1,2} [A-Za-z]{3} 20\d\d\b", part):
                continue
            if not re.match(r"^(Added|Updated|Expires?)\b", part, re.I):
                rewards.append(part)
        if status:
            records[name.casefold()] = dict(code=name, status=status, reward=" ".join(rewards)[:300])
    if not active_block or not (empty or any(x["status"] == "active" for x in records.values())):
        raise ValueError("Unrecognized or incomplete provider page")
    for token, when in expiry.items():
        if token in records:
            records[token]["expires"] = when
    return list(records.values())


def download(url):
    req = urllib.request.Request(url, headers={"User-Agent": "LichtKreisArchive/1.0 (+https://licht-kreis.github.io/archive/)"})
    with provider_client.open(req, timeout=10) as response:
        raw = response.read(4_000_001)
    if len(raw) > 4_000_000:
        raise ValueError("Oversized provider page")
    return raw.decode("utf-8")


def silver_fallback(html, now):
    # Require a recently verified, explicitly labeled table. Stop at the next table.
    updated = re.search(r'<time class="almanac-verify__full" datetime="([^"]+)"', html)
    verified = datetime.fromisoformat(updated[1]) if updated else None
    if not verified or not verified.tzinfo or abs(now - verified) > timedelta(days=3):
        raise ValueError("No recent verification")
    page = CodePage()
    page.feed(html)
    rows = []
    active = False
    for tag, header, body in page.sections:
        name = "".join(x for x in header if x).strip()
        if tag == "h2":
            active = name.lower() == "active silver palace codes"
        if active and tag == "tr":
            if name == "Code" and body[:1] == ["Rewards"]:
                continue
            if name == "Code" or not TOKEN.fullmatch(name):
                break
            rewards = [s for s in body if re.search(r"[x×]\d", s)]
            rows.append(dict(code=name, status="active", reward=" · ".join(rewards)[:240],
                             checked=updated[1]))
    if not rows:
        raise ValueError("No verified table")
    return rows


def code_rss(xml, url):
    channel = feed_xml(xml).find("channel")
    if channel is None or channel.findtext("link") != url:
        raise ValueError("Unexpected code feed")
    records = []
    for item in channel.findall("item"):
        token, _, rewards = item.findtext("title", "").partition(":")
        if not TOKEN.fullmatch(token) or item.findtext("link") != url + "#code-" + token:
            continue
        category = item.findtext("category", "").lower()
        status = {"working": "active", "verified": "active", "expired": "expired"}.get(category, "unknown")
        records.append(dict(code=token, status=status, reward=rewards.strip()[:260]))
    if channel.findall("item") and not records:
        raise ValueError("Unrecognized code items")
    return records


class Schedule(HTMLParser):
    """Only consume explicitly dated starts, never infer a duration from a timeline bar."""
    def __init__(self):
        super().__init__()
        self.rows = []
        self.record = None
        self.heading = False
        self.known = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "section" and a.get("id") in ("running", "upcoming", "past"):
            self.known = True
        if tag == "li" and a.get("data-mode") == "upcoming":
            self.record = {"fragment": a.get("id", ""), "title": ""}
        elif self.record is not None:
            if tag == "h3":
                self.heading = True
            elif tag == "time" and a.get("datetime"):
                self.record.setdefault("start", a["datetime"])

    def handle_data(self, text):
        if self.record is None:
            return
        if self.heading:
            self.record["title"] += text
        elif text.strip() == "Estimated":
            self.record["skip"] = True
        elif text.strip() == "Announced":
            self.record["approx"] = True

    def handle_endtag(self, tag):
        if tag == "h3":
            self.heading = False
        if tag == "li" and self.record is not None:
            row, self.record = self.record, None
            if row.pop("skip", False):
                return
            if row["title"] and "start" in row and re.fullmatch(r"ev-[\w-]+", row["fragment"]):
                dt = datetime.fromisoformat(row["start"].replace("Z", "+00:00"))
                if dt.tzinfo:
                    self.rows.append(dict(row, start=dt.isoformat(), end=dt.isoformat(), milestone=True))


def fetch_rows(game, kind, url, fetch, now):
    if kind == "rss":
        return code_rss(fetch(url + "/feed.xml"), url)
    if kind == "events":
        schedule = Schedule()
        schedule.feed(fetch(url))
        if not schedule.known:
            raise ValueError("Unknown event page")
        return schedule.rows
    try:
        return parse_provider(fetch(url))
    except PROVIDER_ERRORS:
        if game != "SilverPalace":
            raise
        print("Silver Palace: trying backup code table")
        return [dict(row, url=BACKUP) for row in silver_fallback(fetch(BACKUP), now)]


def build(snapshot, posts, notes, old, now, fetch=download):
    events, codes = from_archive(posts, notes["posts"], now.date())
    checks = {}
    sources = [(g, "rss", f"https://gachafans.com/{slug}/codes") for g, slug in GAMES.items()]
    sources += [(g, "events", f"https://gachafans.com/{slug}/events")
                for g, slug in GAMES.items() if g != "Ananta"]
    sources += [(g, "prydwen", f"https://www.prydwen.gg/{slug}/codes") for g, slug in PROVIDERS.items()]
    for game, kind, url in sources:
        key = game + "-" + kind
        is_event = kind == "events"
        info = dict(old.get("providers", {}).get(key, {}), game=game, kind=kind)
        info.setdefault("url", url)
        rows = [c for c in old.get("events" if is_event else "codes", []) if c.get("provider") == key]
        previous = info.get("attempt")
        failures = min(int(info.get("failures", 0)), 3)
        hours = (6, 24, 48, 72)[failures] if kind == "prydwen" else 6
        if fetch and (not previous or now - datetime.fromisoformat(previous) >= timedelta(hours=hours)):
            info["attempt"] = now.isoformat(timespec="seconds")
            try:
                fresh = fetch_rows(game, kind, url, fetch, now)
            except PROVIDER_ERRORS as error:
                info["failed"] = True
                if kind == "prydwen":
                    info["failures"] = failures + 1
                print(f"::warning::{key} unavailable ({error}). Keeping last results.")
            else:
                info.pop("failures", None)
                info.update(checked=info["attempt"], failed=False, url=url)
                if is_event:
                    rows = [dict(r, game=game, provider=key, url=url + "#" + r["fragment"]) for r in fresh]
                else:
                    current = {x["code"].casefold() for x in fresh}
                    rows = [dict(c, status="expired" if c["status"] == "expired" else "unknown")
                            for c in rows if c["code"].casefold() not in current]
                    rows.extend({"game": game, "provider": key, "url": url, "checked": info["checked"], **c}
                                for c in fresh)
                    if fresh and fresh[0].get("url") == BACKUP:
                        info["url"] = BACKUP
        checks[key] = info
        for row in rows:
            if is_event:
                if day_from_iso(row["start"]) < now.date() - timedelta(days=1):
                    continue
                if not any(same_event(r, row) for r in events):
                    events.append(row)
            else:
                identity = game, row["code"].casefold()
                # A stale secondary listing cannot override a current primary result.
                primary = codes.get(identity, {})
                if (kind == "prydwen" and primary.get("provider", "").endswith("-rss")
                        and primary.get("status") != "unknown"
                        and (info.get("failed") or primary.get("checked", "") >= row.get("checked", ""))):
                    continue
                if row["status"] != "unknown" or primary.get("status", "unknown") == "unknown":
                    codes[identity] = row
    for row in notes["codes"]:
        if row["game"] not in FEEDS or not TOKEN.fullmatch(row["code"]):
            raise ValueError("Invalid code override")
        codes[row["game"], row["code"].casefold()] = row
    return dict(updated=snapshot.get("updated"), providers=checks,
                events=sorted(events, key=lambda x: (x["start"], x["title"])),
                codes=sorted(codes.values(), key=lambda x: (x["game"], x["code"])))


def day_from_iso(value):
    return date.fromisoformat(value[:10])


def same_event(a, b):
    if a["game"] != b["game"] or abs(day_from_iso(a["start"]) - day_from_iso(b["start"])).days > 1:
        return False
    name = b["title"].casefold()
    return name in a["title"].casefold() or a["title"].casefold() in name


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true")
    args = parser.parse_args()
    old = json.loads(OUTPUT.read_text(encoding="utf-8")) if OUTPUT.exists() else {}
    data = build(*load_existing_posts(), json.loads(EDITORIAL.read_text(encoding="utf-8")),
                 old, now_utc(), None if args.offline else download)
    write_json_atomic(OUTPUT, data)
    print(f"Planner: {len(data['events'])} events, {len(data['codes'])} codes including historical entries")
