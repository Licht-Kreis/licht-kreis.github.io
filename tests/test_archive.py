"""Offline tests for the real snapshot, packaging and update failure paths."""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

from scripts import update_feeds as feeds
from scripts.prepare_site import prepare


class ArchiveTests(unittest.TestCase):
    def test_public_files_and_preview(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            prepare(root)
            for name in (".well-known/atproto-did", ".nojekyll", "branding/licht-kreis-mark.svg",
                         "ui/ambient.js", "ui/appearance.js", "ui/appearance.css", "ui/dial.svg", "ui/ribbon.svg",
                         "archive/reader.js", "archive/feeds.json", "archive/index.html"):
                self.assertEqual((root / name).read_bytes(), Path(name).read_bytes())
            self.assertFalse((root / "scripts").exists())
            self.assertFalse((root / ".github").exists())
            self.assertIn('data-source="ui/latest.json"', (root / "index.html").read_text(encoding="utf8"))
            preview = json.loads((root / "ui/latest.json").read_text(encoding="utf8"))
            self.assertLessEqual(len(preview["posts"]), 1)
            self.assertLess((root / "ui/latest.json").stat().st_size, 4096)

    def test_snapshot_integrity(self):
        snapshot, posts = feeds.load_existing_posts()
        self.assertEqual(len(posts), snapshot["total_posts"])
        self.assertEqual(len(posts), len({feeds.post_key(p) for p in posts}))
        self.assertTrue(all(p['id'] and p['tweet_id'] for p in posts))

    def test_shard_failures_stop_before_writes(self):
        with tempfile.TemporaryDirectory() as tmp:
            hot = Path(tmp) / "feeds.json"
            cold = Path(tmp) / "history"
            cold.mkdir()
            source = '{"posts":[],"archive_months":[{"path":"history/2026-10.json","count":1}]}'
            hot.write_text(source)
            shard = cold / "2026-10.json"
            with patch.object(feeds, "ARCHIVE_PATH", hot), patch.object(feeds, "HISTORY_DIR", cold):
                with self.assertRaises(FileNotFoundError):
                    feeds.main()
                for broken in ("{", "{}", '{"posts":null}', '{"posts":[]}'):
                    shard.write_text(broken)
                    with self.assertRaises(ValueError):
                        feeds.main()
                    self.assertEqual(shard.read_text(), broken)
                    self.assertEqual(hot.read_text(), source)

    def test_provider_cooldown_does_not_consume_attempt(self):
        post = {"link": "https://x.com/demo/status/123", "media": []}
        limits = {}
        with patch.object(feeds, "fetch_url", side_effect=HTTPError(
                post["link"], 429, "Limited", {"Retry-After": "600"}, None)) as fetch:
            self.assertTrue(feeds.enrich_post(post, limits))
            self.assertFalse(feeds.enrich_post(post, limits))
            self.assertEqual(fetch.call_count, 1)
            self.assertNotIn("enrichment", post)

    def test_archive_round_trip(self):
        with tempfile.TemporaryDirectory() as tmp:
            hot = Path(tmp) / "feeds.json"
            cold = Path(tmp) / "history"
            posts = [{"id": str(i), "link": f"https://x.com/demo/status/{i}",
                      "date": "Wed, 16 Dec 2026 06:00:00 GMT", "channel": "Demo", "media": []}
                     for i in range(57)]
            hot.write_text(json.dumps({"posts": posts}))
            with (patch.object(feeds, "ARCHIVE_PATH", hot), patch.object(feeds, "HISTORY_DIR", cold),
                  patch.object(feeds, "FEEDS", {}), patch.dict(os.environ, LK_HOT_LIMIT="50", LK_ENRICH_LIMIT="0")):
                for _ in range(2):
                    feeds.main()
                    snapshot, restored = feeds.load_existing_posts()
                    self.assertEqual(len(snapshot["posts"]), 50)
                    self.assertEqual(snapshot["archive_months"][0]["count"], 7)
                    self.assertEqual({p["id"] for p in restored}, {p["id"] for p in posts})


if __name__ == "__main__":
    unittest.main()
