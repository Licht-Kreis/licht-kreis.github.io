"""Stage only public files and a tiny landing-page preview for GitHub Pages."""
import json
import re
import shutil
import sys
from pathlib import Path

if __package__:
    from .banner_scope import enrich_schedule
else:
    from banner_scope import enrich_schedule


def link_announcements(archive: Path, snapshot: dict) -> None:
    """Only create internal links for posts present in this exact deployment."""
    lookup = {}
    all_posts = []
    history = {}
    def index(posts, month):
        all_posts.extend(posts)
        for p in posts:
            tid = str(p.get("tweet_id", ""))
            if tid.isdigit():
                lookup.setdefault(tid, month)
    index(snapshot["posts"], "")
    for entry in snapshot.get("archive_months", []):
        path = entry["path"]
        if not re.fullmatch(r"history/(?:[0-9]{4}-[0-9]{2}|unknown)\.json", path):
            continue
        rows = json.loads((archive / path).read_text(encoding="utf8"))["posts"]
        if entry["month"] != "unknown":
            index(rows, entry["month"])
        # Lightweight history references, only in the published copy. Full media,
        # links and metrics stay in the monthly files until a reader opens a post.
        history[path] = [
            [p["id"], p["channel"], p.get("date"), " ".join(
                (p.get("text") or p.get("title") or "").split())[:110]]
            for p in rows if p.get("id") and p.get("channel")
        ]
    def save(path, data):
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    save(archive / "inbox-index.json", {"updated": snapshot.get("updated"), "history": history})
    save(archive / "post-index.json", {k:v for k,v in lookup.items() if v})
    for name in ("planner.json", "banners/schedule.json"):
        file = archive / name
        if not file.exists():
            continue
        data = json.loads(file.read_text(encoding="utf8"))
        if "banners" in data:
            enrich_schedule(data, all_posts, lookup)
        for key in ("events", "codes"):
            for row in data.get(key, []):
                match = re.search(r"^https://(?:x|twitter)\.com/\w+/status/(\d+)", row.get("post") or row.get("url", ""))
                if match and match[1] in lookup:
                    row["archiveId"] = match[1]
        save(file, data)


# Only publish known site assets, even when extra files exist in public folders.
PUBLIC = re.compile(
    r"(?:\.well-known/atproto-did|\.nojekyll|index\.html|style\.css|(?:script|i18n)\.js"
    r"|ui/(?:ambient\.js|card-motion\.js|appearance\.(?:js|css)|(?:dial|ribbon)\.svg)"
    r"|library/(?:index\.html|library\.(?:css|js))"
    r"|branding/(?:icons/)?[\w-][\w.-]*\.(?:webp|png|jpe?g|svg|ico)"
    r"|archive/(?:index\.html|(?:reader|planner|viewer|inbox)\.(?:css|js)|(?:inline|post-motion)\.js|(?:feeds|planner)\.json"
    r"|history/(?:\d{4}-\d{2}|unknown)\.json|icons/[\w-]+\.(?:png|jpe?g|webp)"
    r"|banners/(?:index\.html|boards\.(?:js|css)|schedule\.json|art/[\w-][\w.-]*\.(?:png|jpe?g|webp))))"
)


def copy_public(source: Path, target: Path) -> None:
    if source.is_symlink():
        raise ValueError(f"Refusing to publish a symlink: {source}")
    if source.is_dir():
        for child in source.iterdir():
            copy_public(child, target)
    elif PUBLIC.fullmatch(source.as_posix()):
        (target / source).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target / source)


def prepare(target: Path) -> None:
    target.mkdir(parents=True, exist_ok=True)
    if any(target.iterdir()):
        raise ValueError("Stage into an empty directory")
    for name in ("index.html", "style.css", "script.js", "i18n.js", ".nojekyll",
                 ".well-known", "archive", "branding", "ui", "library"):
        copy_public(Path(name), target)

    snapshot = json.loads((target / "archive/feeds.json").read_text(encoding="utf-8"))
    link_announcements(target / "archive", snapshot)
    # Keep externally supplied text in JSON, separate from the HTML template.
    preview = {
        "rss_health": dict.fromkeys(snapshot.get("rss_health") or snapshot.get("channels", {})),
        "posts": [
            {"channel": p["channel"], "author": p.get("author"),
             "text": (p.get("text") or p.get("title") or "")[:140]}
            for p in snapshot["posts"][:1]
        ],
    }
    (target / "ui/latest.json").write_text(json.dumps(preview, ensure_ascii=False), encoding="utf-8")
    index = (target / "index.html").read_text(encoding="utf-8")
    (target / "index.html").write_text(
        index.replace('data-source="archive/feeds.json"', 'data-source="ui/latest.json"'),
        encoding="utf-8",
    )


if __name__ == "__main__":
    prepare(Path(sys.argv[1]))
