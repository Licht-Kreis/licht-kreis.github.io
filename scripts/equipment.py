"""Pair published equipment schedules with their official archive announcements."""
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html import unescape
from pathlib import Path
import re

if __package__:
    from .update_feeds import FEEDS
    from .update_planner import extract_events
else:
    from update_feeds import FEEDS
    from update_planner import extract_events


def paired(html, slug):
    # The paired equipment appears on the character page, including future phases.
    for item in re.findall(r"<li\b[^>]*>.*?</li>", html, re.S):
        if f"/art/{slug}/equipment/" not in item:
            continue
        match = re.search(r'href="/' + slug + r'/banners/([a-z0-9-]+-\d+-\d+-\d+)">([^<]+)</a>', item)
        if match:
            return match[1], unescape(match[2])


def range_for(text, post, characters):
    posted = parsedate_to_datetime(post["date"]).date()
    for event in extract_events(text, posted, ""):
        if "T" in event["end"] and event["start"] != event["end"]:
            return event["start"], event["end"], "confirmed"
    # Silver Palace launch announcements only specify server time. Require the
    # corresponding phase to agree before using its approximate global instant.
    end = re.search(r"until\s+(\d{4}/\d{1,2}/\d{1,2} \d{1,2}:\d\d:\d\d) \(server time\)", text, re.I)
    if end:
        instant = datetime.strptime(end[1], "%Y/%m/%d %H:%M:%S").replace(tzinfo=timezone(timedelta(hours=8)))
        for hero in characters:
            if (hero.get("start") and instant == datetime.fromisoformat(hero["end"])
                    and abs((posted - datetime.fromisoformat(hero["start"]).date()).days) <= 12):
                return hero["start"], hero["end"], "approx"


def announcements(rows, posts):
    """Supplement listings with dated Arc Research and Monologue posts."""
    for post in posts:
        game, tid = post.get("channel"), str(post.get("tweet_id") or "")
        if game not in ("NTE", "SilverPalace") or not tid.isdigit():
            continue
        if (post.get("author") or "").lstrip("@").casefold() != FEEDS[game].casefold():
            continue
        text = (post.get("text") or "").replace("“", '"').replace("”", '"')
        arc = game == "NTE"
        title = re.search(r'"([^"\n]+)" Arc Research Program' if arc else
                          r'Limited-Time Monologue "([^"\n]+)"', text[:450], re.I)
        name = re.search(r'limited S-class Arc "([^"\n]+)"' if arc else
                         r'limited 5-star Motive "([^"\n]+)"', text[:550], re.I)
        if not title or not name:
            continue
        characters = [r for r in rows.values() if r["game"] == game and r.get("kind") != "equipment"]
        try:
            dates = range_for(text, post, characters)
        except (ValueError, TypeError, KeyError, OverflowError):
            continue
        if not dates:
            continue
        start, end, certainty = dates
        stop = datetime.fromisoformat(end)
        def same_phase(r):
            return abs(datetime.fromisoformat(r["end"]) - stop) < timedelta(hours=12)

        mates = [r for r in characters if same_phase(r)]
        hero = next((r for r in mates if r.get("gear") == name[1] or
                     r["name"].casefold() in text[:300].casefold()), None)
        if not hero and len(mates) == 1:
            hero = mates[0]
        if hero and not hero.get("gear"):
            hero["gear"] = name[1]
        phase = hero or (mates[0] if mates else {})
        url = f"https://x.com/{FEEDS[game]}/status/{tid}"
        key = next((k for k, r in rows.items() if r["game"] == game and r.get("kind") == "equipment"
                    and r["name"].casefold() == name[1].casefold() and same_phase(r)), "equipment-" + tid)
        item = rows.setdefault(key, dict(id=key, name=name[1], title=title[1], kind="equipment",
                                         game=game, url=url, version=phase.get("version"), phase=phase.get("phase"),
                                         rerun=bool(re.search("return|rerun", text[:250], re.I))))
        item.update(start=start, end=end, certainty=certainty, post=url)
        if hero:
            item["character"] = hero["name"]
        # In combined return announcements the second image is the gear poster.
        images = [m.get("url", "") for m in post.get("media", []) if m.get("type") == "image"]
        index = 1 if "limited board" in text[:250].lower() else 0
        if len(images) > index:
            m = re.fullmatch(r"https://pbs\.twimg\.com/media/([\w-]+\.(?:jpg|png|webp))", images[index])
            if m:
                path = Path("archive/banners/art") / m[1]
                item["poster"] = "art/" + m[1] if path.is_file() else images[index]
