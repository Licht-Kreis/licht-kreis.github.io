"""Offline policy, feed, and publishing regression checks."""
import re
import tempfile
import unittest
from pathlib import Path
from urllib.request import Request
from scripts.prepare_site import PUBLIC, copy_public, prepare
from scripts.update_feeds import ProviderRedirects, feed_xml, safe_url, parse_identity


class PublicSiteTests(unittest.TestCase):
    def test_staging(self):
        with tempfile.TemporaryDirectory() as path:
            root = Path(path)
            prepare(root)
            self.assertTrue((root / "archive/inline.js").is_file())
            self.assertTrue((root / ".well-known/atproto-did").is_file())
            for name in ("archive/debug.html", "archive/history/notes.json", "ui/.env",
                         "branding/private.key", ".well-known/unlisted", "archive/backup.js"):
                self.assertIsNone(PUBLIC.fullmatch(name))
            source = root / "linked"
            try:
                source.symlink_to(root / "index.html")
            except OSError:
                self.skipTest("Symlinks unavailable")
            with self.assertRaises(ValueError):
                copy_public(source, root)

    def test_page_policies(self):
        for name in ("index.html", "archive/index.html", "archive/banners/index.html"):
            html = Path(name).read_text(encoding="utf8")
            self.assertLess(html.index("Content-Security-Policy"), html.index("<script"))
            scripts = re.search(r'script-src ([^;]+)', html)[1]
            self.assertNotIn("unsafe", scripts)
            self.assertNotRegex(html, r'\son\w+=')
            self.assertIn("object-src 'none'", html)
            self.assertIn("base-uri 'none'", html)
        self.assertIn('name="referrer" content="no-referrer"', Path("archive/index.html").read_text())

    def test_providers(self):
        handler = ProviderRedirects()
        req = Request("https://xitter.cf/NTE_GL/rss")
        for url in ("https://xitter.cf/feed", "https://teapaw.org/NTE_GL/rss"):
            self.assertEqual(handler.redirect_request(req, None, 302, "", {}, url).full_url, url)
        for url in ("https://unrelated.invalid/", "http://xitter.cf/", "https://xitter.cf:8080/"):
            with self.assertRaises(ValueError):
                handler.redirect_request(req, None, 302, "", {}, url)
        self.assertIsNone(safe_url("https://user@xitter.cf/"))
        self.assertEqual(parse_identity("https://x.com/NTE_GL/status/123#x"), ("NTE_GL", "123"))
        self.assertEqual(feed_xml(b"<rss><channel/></rss>").tag, "rss")
        with self.assertRaises(ValueError):
            feed_xml(b"<!DOCTYPE rss><rss/>")

    def test_actions(self):
        yml = Path(".github/workflows/update-feeds.yml").read_text()
        refs = re.findall(r'uses: actions/[\w-]+@(\S+)', yml)
        self.assertTrue(refs)
        for ref in refs:
            self.assertRegex(ref, r"^[0-9a-f]{40}$")
        update, deploy = yml.split("\n  deploy:")
        self.assertIn("persist-credentials: false", update)
        self.assertNotIn("id-token: write", update)
        self.assertNotIn("pages: write", update)
        self.assertNotIn("contents: write", deploy)
        self.assertIn("needs: update", deploy)
