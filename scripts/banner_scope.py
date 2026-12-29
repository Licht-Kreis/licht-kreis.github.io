"""Resolve banner sources against the published archive and derive regional windows."""
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
import re

if __package__:
    from .update_feeds import FEEDS
else:
    from update_feeds import FEEDS

# Fixed server offsets, independent of the viewer's local daylight-saving rules.
# Values are estimates. Check the linked guides when updating the clock table.
CLOCKS = {
    "NTE": dict(hour=5, offsets=dict(america=-5, europe=1, asia=8, sea=8),
                source="https://ntequicktools.pages.dev/guides/nte-server-reset-time/"),
    "SilverPalace": dict(hour=4, offsets=dict(america=-5, europe=1, asia=8, hmt=8),
                         source="https://spcompanion.com/guides/daily-reset-times/"),
}
STAMP = r"(\d{4}/\d{1,2}/\d{1,2}\s+\d{1,2}:\d\d(?::\d\d)?)"
LOCAL = re.compile(r"(?:(?:from\s+)?" + STAMP + r"\s*(?:to|until|[-–—~])\s*|until\s+)"
                   + STAMP + r"\s*\(server time\)", re.I)


def windows(row, text):
    """Keep common deadlines absolute. Only convert explicitly server-local times."""
    game = row["game"]
    offsets = CLOCKS.get(game, {}).get("offsets", {})
    if not offsets or not row.get("end") or row.get("certainty") == "estimate":
        return {}
    local = LOCAL.search(text)
    if local:
        def instant(value, offset):
            fmt = "%Y/%m/%d %H:%M" + (":%S" if value.count(":") == 2 else "")
            return datetime.strptime(value, fmt).replace(tzinfo=timezone(timedelta(hours=offset)))
        try:
            result = {}
            for region, offset in offsets.items():
                end = instant(local[2], offset)
                start = row.get("start")
                if local[1]:
                    start = instant(local[1], offset).isoformat()
                elif game == "SilverPalace" and start == "2026-12-14" and "server launch" in text.lower():
                    start = "2026-12-14T11:00:00+08:00"
                if start:
                    opening = datetime.fromisoformat(start)
                    if opening.tzinfo and opening >= end:
                        return {}
                    if not opening.tzinfo and opening.date() > end.date():
                        return {}
                result[region] = dict(start=start, end=end.isoformat())
            return result
        except ValueError:
            return {}
    if game == "NTE" and "server time" not in text.lower() and (
            re.search(r"UTC\s*\+\s*0?8\b", text, re.I) or row.get("version") == "1.6"):
        return {region: dict(start=row.get("start"), end=row["end"]) for region in offsets}
    return {}


def match_notice(row, candidates):
    """Exact post ID first, then a unique official notice near the opening date."""
    for field in ("post", "url"):
        link = re.match(r"https://(?:x|twitter)\.com/\w+/status/(\d+)\b", row.get(field) or "")
        if link and link[1] in candidates:
            return candidates[link[1]]
    title, name = (str(row.get(k) or "").casefold() for k in ("title", "name"))
    if not title or not name:
        return None
    cues = ("arc research program", "limited-time monologue") if row.get("kind") == "equipment" else (
        "limited board", "limited-time repertoire")
    matches = []
    for post in candidates.values():
        text = (post.get("text") or "").casefold()
        if title not in text or name not in text or not any(cue in text for cue in cues):
            continue
        try:
            gap = parsedate_to_datetime(post["date"]).date() - datetime.fromisoformat(row["start"]).date()
        except (KeyError, TypeError, ValueError, OverflowError):
            continue
        if -30 <= gap.days <= 4:
            matches.append(post)
    return matches[0] if len(matches) == 1 else None


def enrich_schedule(data, posts, months):
    by_game = {game: {} for game in FEEDS}
    for p in posts:
        game, tid = p.get("channel"), str(p.get("tweet_id") or "")
        if game in FEEDS and re.fullmatch(r"\d{1,22}", tid) and tid in months and (
                p.get("author") or "").lstrip("@").casefold() == FEEDS[game].casefold():
            by_game[game].setdefault(tid, p)
    data["servers"] = CLOCKS
    for row in data["banners"]:
        for key in ("archiveId", "archiveMonth", "windows"):
            row.pop(key, None)
        post = match_notice(row, by_game.get(row["game"], {}))
        if post:
            tid = row["archiveId"] = str(post["tweet_id"])
            if months[tid]:
                row["archiveMonth"] = months[tid]
        regional = windows(row, (post or {}).get("text") or "")
        if regional:
            row["windows"] = regional
