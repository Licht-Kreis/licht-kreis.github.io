"""Build the character and equipment schedule. No request to an RSS proxy is made here."""
import argparse
from datetime import datetime, timedelta
from html import unescape
from email.utils import parsedate_to_datetime
import json
from pathlib import Path
import re

if __package__:
    from .banner_scope import enrich_schedule
    from .equipment import announcements, paired
    from .update_feeds import now_utc, write_json_atomic, load_existing_posts, post_month, FEEDS
    from .update_planner import download, PROVIDER_ERRORS
else:
    from banner_scope import enrich_schedule
    from equipment import announcements, paired
    from update_feeds import now_utc, write_json_atomic, load_existing_posts, post_month, FEEDS
    from update_planner import download, PROVIDER_ERRORS

FILE = Path("archive/banners/schedule.json")
ROOT = "https://gachafans.com"
GAMES = {"NTE": "nte", "SilverPalace": "silver-palace"}
# Source post IDs and launch dates for boards whose notice only says "after update".
NOTES = {
    "nitsa-1-6-1": ("2134831221071069397", "2026-12-23", "Psyche", "e8=Q#", "Mint · Edgar · Adler"),
    "iroi-1-6-1": ("2134861416850952450", "2026-12-23", "Anima", "The Wrong Gate", ""),
    "cinderella-1-0-1": ("2131573504407445816", "2026-12-14", "Pyro", "The Burning Stone Mystery", "Bentham · Argos · Firtho"),
    "ellie-1-6-2": ("", "", "Incantation", "", ""),
    "zankou-1-6-2": ("", "", "Incantation", "Ravenous Blade", ""),
}
HISTORY = [
    ("exe", "Exe", "Offline Equations", "2127221073267794344", False),
    ("chaos", "Chaos", "Forsaken Path", "2127251276035760364", True)
]


def discover(slug, html):
    # Only accept character links in the current and next cards. Exclude Arc banners.
    ids = []
    for block in re.findall(r'<article\b[^>]*>.*?</article>|<li [^>]*_nextCard"[^>]*>.*?</li>', html, re.S):
        if f"/art/{slug}/character/" not in block:
            continue
        m = re.search(r'href="/' + slug + r'/banners/([a-z0-9-]+-\d+-\d+-\d+)"', block)
        if m and m[1] not in ids:
            ids.append(m[1])
    if not 1 <= len(ids) <= 10:
        raise ValueError("Unexpected character list")
    return ids


def parse(game, key, html):
    m = re.search(r'<p [^>]*_kicker"[^>]*>([^<]+)</p><h1>([^<]+?) banner in [^<]+</h1>'
                  r'<p [^>]*>(.*?)</p><p [^>]*>(.*?)</p>', html, re.S)
    if not m:
        raise ValueError("Missing banner schedule")
    title, name, dates, badges = m.groups()
    times = re.findall(r'dateTime="([^"]+)"', dates)
    if not times or len(times) > 2 or 'runs until' not in dates:
        raise ValueError("Incomplete dates")
    values = [datetime.fromisoformat(t.replace("Z", "+00:00")) for t in times]
    if any(not v.tzinfo for v in values) or (len(values) == 2 and values[0] >= values[1]):
        raise ValueError("Invalid banner times")
    hero, major, minor, phase = key.rsplit("-", 3)
    status = "confirmed" if ">Confirmed<" in badges else "approx" if ">Announced<" in badges else "estimate"
    row = dict(id=key, game=game, name=unescape(name), title=unescape(title),
               version=f"{major}.{minor}", phase=phase, rerun="rerun" in badges.lower(),
               end=values[-1].isoformat(), certainty=status,
               url=f"{ROOT}/{GAMES[game]}/banners/{key}",
               portrait=f"{ROOT}/art/{GAMES[game]}/character/{hero}.webp")
    if len(values) == 2:
        row["start"] = values[0].isoformat()
    if name.endswith((": Arc", ": Motive")):
        row.update(kind="equipment", name=unescape(name.rsplit(":", 1)[0]),
                   portrait=row["portrait"].replace("/character/", "/equipment/"))
    else:
        tag = re.search(r'/art/elements/[a-z-]+/([a-z-]+)\.webp', html)
        if tag:
            row["element"] = tag[1].title()
    coverage = re.search(r'"temporalCoverage":"([^"/]+)/([^"]+)"', html)
    if coverage and not row.get("start"):
        opening = datetime.fromisoformat(coverage[1])
        if opening.tzinfo and opening < values[-1]:
            row["start"] = opening.date().isoformat()
    return row


def decorate(row, posts):
    key, game = row["id"], row["game"]
    tid, start, element, gear, lineup = NOTES.get(key, ("", "", "", "", ""))
    if tid:
        row["post"] = f"https://x.com/{FEEDS[game]}/status/{tid}"
    if start and not row.get("start"):
        row["start"] = start
    if key in NOTES:
        for attr, value in (("element", element), ("gear", gear), ("lineup", lineup)):
            if value:
                row[attr] = value
    hero = key.rsplit("-", 3)[0]
    if (FILE.parent / "art" / (hero + ".webp")).is_file():
        row["portrait"] = "art/" + hero + ".webp"
    if row.get("kind") == "equipment":
        return
    # Prefer publisher artwork. Keep the matching announcement link as provenance.
    for p in posts:
        if p.get("channel") != game or (p.get("author") or "").lstrip("@").lower() != FEEDS[game].lower():
            continue
        text = (p.get("text") or "").lower()
        if tid and str(p.get("tweet_id")) != tid:
            continue
        if not tid and not (row["title"].lower() in text and row["name"].lower() in text
                            and re.search("limited board|limited-time repertoire", text)):
            continue
        if not tid:
            try:
                issued = parsedate_to_datetime(p["date"]).date()
                opening = datetime.fromisoformat(row["start"]).date()
            except (KeyError, TypeError, ValueError, OverflowError):
                continue
            if not -30 <= (issued - opening).days <= 4:
                continue
        if str(p.get("tweet_id")).isdigit():
            row["post"] = f"https://x.com/{FEEDS[game]}/status/{p['tweet_id']}"
        for media in p.get("media", []):
            url = media.get("url") or ""
            match = re.fullmatch(r"https://pbs\.twimg\.com/media/([\w-]+\.(?:jpg|png|webp))", url)
            if match:
                name = "art/" + match[1]
                row["poster"] = name if (FILE.parent / name).is_file() else url
                return


def build(old, posts, now, fetch=download):
    rows = {r["id"]: dict(r) for r in old.get("banners", [])}
    checks = {}
    for game, slug in GAMES.items():
        info = checks[game] = dict(old.get("sources", {}).get(game, {}))
        if not fetch or (old.get("schema") == 2 and "attempt" in info and now - datetime.fromisoformat(info["attempt"]) < timedelta(hours=6)):
            continue
        info["attempt"] = now.isoformat(timespec="seconds")
        url = f"{ROOT}/{slug}/banners"
        try:
            keys = discover(slug, fetch(url))
            gear_keys = set()
            fresh = []
            for key in keys:
                html = fetch(url + "/" + key)
                hero = parse(game, key, html)
                fresh.append(hero)
                gear = paired(html, slug)
                if not gear:
                    continue
                gear_key, hero["gear"] = gear
                gear_keys.add(gear_key)
                try:
                    item = parse(game, gear_key, fetch(url + "/" + gear_key))
                    if item.get("kind") != "equipment":
                        raise ValueError("Invalid equipment listing")
                except PROVIDER_ERRORS as exc:
                    print(f"::warning::{gear_key} unavailable ({exc}). Keeping prior equipment.")
                    continue
                item["character"] = hero["name"]
                fresh.append(item)
        except PROVIDER_ERRORS as exc:
            info["failed"] = True
            print(f"::warning::{game} banners unavailable ({exc}). Keeping prior schedule.")
            continue
        # Do not discard an active banner when a listing is temporarily incomplete.
        # Only withdraw future listings. Completed phases remain available in History.
        for key, row in list(rows.items()):
            if (row["game"] == game and key not in keys and key not in gear_keys
                    and not row.get("post") and row.get("start")
                    and datetime.fromisoformat(row["start"]).date() > now.date()):
                del rows[key]
        for row in fresh:
            # A feed-only Arc may later acquire a provider page. Preserve its bookmark.
            if row.get("kind") == "equipment":
                for k, cached in rows.items():
                    if (k.startswith("equipment-") and cached["game"] == game
                            and cached["name"].casefold() == row["name"].casefold()
                            and abs(datetime.fromisoformat(cached["end"]) - datetime.fromisoformat(row["end"])) < timedelta(hours=12)):
                        row["id"] = k
                        break
            previous = rows.get(row["id"], {})
            if "start" not in row and previous.get("start"):
                row["start"] = previous["start"]
            rows[row["id"]] = {**previous, **row}
        info.update(checked=info["attempt"], failed=False)
    for hero, name, title, tid, rerun in HISTORY:
        key = hero + "-1-5-2"
        NOTES[key] = (tid, "2026-12-02", "", "", "")
        rows.setdefault(key, dict(id=key, name=name, title=title, version="1.5", phase="2",
                                  game="NTE", rerun=rerun, certainty="confirmed",
                                  end="2026-12-23T05:59:00+08:00",
                                  url=f"https://x.com/NTE_GL/status/{tid}"))
    for row in rows.values():
        decorate(row, posts)
    announcements(rows, posts)
    if not rows:
        raise ValueError("Missing schedule")
    return dict(schema=2, sources=checks, banners=list(rows.values()))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true")
    args = parser.parse_args()
    old = json.loads(FILE.read_text(encoding="utf8")) if FILE.exists() else {}
    snapshot, posts = load_existing_posts()
    result = build(old, posts, now_utc(), None if args.offline else download)
    # Supply links on branch-based Pages deployments too. Shards are grouped by post month.
    months = {str(p.get("tweet_id")): "" for p in snapshot["posts"]}
    for p in posts[len(snapshot["posts"]):]:
        month = post_month(p)
        if month != "unknown":
            months.setdefault(str(p.get("tweet_id")), month)
    enrich_schedule(result, posts, months)
    write_json_atomic(FILE, result)
    print(f"Indexed {len(result['banners'])} banners")
