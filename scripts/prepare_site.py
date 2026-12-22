"""Stage only public files and a tiny landing-page preview for GitHub Pages."""
import json
import shutil
import sys
from pathlib import Path


def prepare(target: Path) -> None:
    target.mkdir(parents=True, exist_ok=True)
    if any(target.iterdir()):
        raise ValueError("Stage into an empty directory")
    for filename in ("style.css", "script.js", "i18n.js", ".nojekyll"):
        shutil.copyfile(filename, target / filename)
    for folder in (".well-known", "archive", "branding", "ui"):
        shutil.copytree(folder, target / folder)

    snapshot = json.loads((target / "archive/feeds.json").read_text(encoding="utf-8"))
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
    index = Path("index.html").read_text(encoding="utf-8")
    (target / "index.html").write_text(
        index.replace('data-source="archive/feeds.json"', 'data-source="ui/latest.json"'),
        encoding="utf-8",
    )


if __name__ == "__main__":
    prepare(Path(sys.argv[1]))
