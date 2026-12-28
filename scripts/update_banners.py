"""Build the local character schedule. No request to an RSS proxy is made here."""
import argparse
from datetime import datetime, timedelta
from html import unescape
import json
from pathlib import Path
import re

if __package__:
    from .update_feeds import now_utc, write_json_atomic, load_existing_posts, FEEDS
    from .update_planner import download, PROVIDER_ERRORS
else:
    from update_feeds import now_utc, write_json_atomic, load_existing_posts, FEEDS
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
    return row


def decorate(row, posts):
    key, game = row["id"], row["game"]
    tid, start, element, gear, lineup = NOTES.get(key, ("", "", "", "", ""))
    if tid:
        row["post"] = f"https://x.com/{FEEDS[game]}/status/{tid}"
    if start and not row.get("start"):
        row["start"] = start
    if key in NOTES:
        row.update(element=element, gear=gear, lineup=lineup)
    hero = key.rsplit("-", 3)[0]
    if (FILE.parent / "art" / (hero + ".webp")).is_file():
        row["portrait"] = "art/" + hero + ".webp"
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
        for media in p.get("media", []):
            url = media.get("url") or ""
            match = re.fullmatch(r"https://pbs\.twimg\.com/media/([\w-]+\.(?:jpg|png|webp))", url)
            if match:
                name = "art/" + match[1]
                row["poster"] = name if (FILE.parent / name).is_file() else url
                if str(p.get("tweet_id")).isdigit():
                    row["post"] = f"https://x.com/{FEEDS[game]}/status/{p['tweet_id']}"
                return


def build(old, posts, now, fetch=download):
    rows = {r["id"]: dict(r) for r in old.get("banners", [])}
    checks = {}
    for game, slug in GAMES.items():
        info = checks[game] = dict(old.get("sources", {}).get(game, {}))
        if not fetch or ("attempt" in info and now - datetime.fromisoformat(info["attempt"]) < timedelta(hours=6)):
            continue
        info["attempt"] = now.isoformat(timespec="seconds")
        url = f"{ROOT}/{slug}/banners"
        try:
            keys = discover(slug, fetch(url))
            fresh = [parse(game, key, fetch(url + "/" + key)) for key in keys]
        except PROVIDER_ERRORS as exc:
            info["failed"] = True
            print(f"::warning::{game} banners unavailable ({exc}). Keeping prior schedule.")
            continue
        # Do not discard an active banner when a listing is temporarily incomplete.
        # Only withdraw future listings. Completed phases remain available in History.
        for key, row in list(rows.items()):
            if (row["game"] == game and key not in keys and row.get("start")
                    and datetime.fromisoformat(row["start"]).date() > now.date()):
                del rows[key]
        for row in fresh:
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
    if not rows:
        raise ValueError("Missing schedule")
    return dict(sources=checks, banners=list(rows.values()))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true")
    args = parser.parse_args()
    old = json.loads(FILE.read_text(encoding="utf8")) if FILE.exists() else {}
    result = build(old, load_existing_posts()[1], now_utc(), None if args.offline else download)
    write_json_atomic(FILE, result)
    print(f"Indexed {len(result['banners'])} character banners")
