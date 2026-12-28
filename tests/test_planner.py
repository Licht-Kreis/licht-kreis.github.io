"""Offline regression tests for automatic discovery and stale provider handling."""
from datetime import datetime, timedelta, timezone
import unittest
import re
from pathlib import Path

from scripts import update_planner as p


NOW = datetime(2026, 12, 27, 18, tzinfo=timezone.utc)


class PlannerTests(unittest.TestCase):
    def test_translations_are_shipped(self):
        js = Path("archive/planner.js").read_text(encoding="utf8")
        labels = Path("i18n.js").read_text(encoding="utf8")
        fallback = js.split("const fallback = {")[1].split("};")[0]
        names = re.findall(r"^    (\w+):", fallback, re.M)
        self.assertGreaterEqual(len(names), 40)
        for name in names:
            self.assertEqual(labels.count("'plan." + name + "':"), 4, name)

        for namespace, required in (
            ("hlth", "providers waiting pause blocked limited overview working feeds metrics problems"),
            ("bn", "title short schedule history now next past follow remove days tba credits"),
        ):
            keys = set(re.findall(r"'" + namespace + r"\.(\w+)':", labels))
            self.assertFalse(set(required.split()) - keys)
            for key in keys:
                self.assertEqual(labels.count(f"'{namespace}.{key}':"), 4, key)

    def test_rollover(self):
        for text, start, end in (
            ("January 8 – January 9, 2027", "2027-01-08", "2027-01-09"),
            ("Dec 23 (after update) – Feb 3, 05:59 (UTC+8)", "2026-12-23", "2027-02-03T05:59:00+08:00"),
            ("December 8 – January 9, 2027", "2026-12-08", "2027-01-09"),
            ("2026/12/25 05:00 – 2027/1/2 5:59 (UTC)", "2026-12-25T05:00:00+00:00", "2027-01-02T05:59:00+00:00"),
            ("2026/12/25 – 2027/1/2", "2026-12-25", "2027-01-02"),
        ):
            rows = list(p.extract_events("Event Period: " + text, NOW.date(), "Test"))
            self.assertEqual(rows, [dict(start=start, end=end, title="Test")])

    def test_malformed_and_unrelated(self):
        for text in ("Birthday: January 20", "Event Period: 2026/13/02 - 2027/02/10",
                     "Event Period: Jan 16 – Jan 4, 2027", "Meet up January 5, 2027"):
            self.assertFalse(list(p.extract_events(text, NOW.date(), "Test")))

    def test_announcements(self):
        posts = [dict(channel=game, author="@"+handle, tweet_id="123",
                      text="Gift codes: MiXeD12, LAUNCH\nRead the terms",
                      date="Sun, 27 Dec 2026 15:00:00 GMT") for game, handle in p.FEEDS.items()]
        posts.extend([dict(posts[0], author="other", text="Redeem code: NO1234"),
                      dict(posts[0], text="Secret code: SECRET22")])
        _, codes = p.from_archive(posts, {}, NOW.date())
        self.assertEqual(len(codes), len(p.FEEDS)*2)
        self.assertEqual(codes["Ananta", "mixed12"]["code"], "MiXeD12")
        self.assertEqual(codes["Ananta", "mixed12"]["status"], "unknown")

    def test_prydwen_sections(self):
        rows = p.parse_provider("""<h2>Active Test Codes</h2><h3><code>Case42</code></h3>
            <p>Gems ×20</p><span>Active</span><button>Copy code</button>
            <h2>Test Livestream Codes</h2><h3>MixedName</h3><b>Expired</b>
            <h2>Expired Test Codes</h2><table><tr><td>OLDER</td><td>Coins ×5</td></tr></table>""")
        self.assertEqual([r["status"] for r in rows], ["active", "expired", "expired"])
        self.assertEqual(rows[0]["reward"], "Gems ×20")
        self.assertEqual(p.parse_provider("<h2>Active NTE Codes</h2>No active codes are listed."), [])
        for raw in ("Just a moment...", "<h2>Active Test Codes</h2><h3>CODE1</h3>"):
            with self.assertRaises(ValueError):
                p.parse_provider(raw)

    def test_rss(self):
        url = "https://gachafans.com/nte/codes"
        xml = f"""<rss><channel><link>{url}</link>
          <item><title>Sample1: Gems</title><link>{url}#code-Sample1</link>
          <category>Unverified</category></item></channel></rss>"""
        self.assertEqual(p.code_rss(xml, url), [dict(code="Sample1", reward="Gems", status="unknown")])
        with self.assertRaises(ValueError):
            p.code_rss(xml, "https://example.org/")

    def test_schedule(self):
        parser = p.Schedule()
        parser.feed("""<section id="upcoming">
          <li data-mode="upcoming" id="ev-first"><h3>One</h3>
          <time datetime="2027-01-01T03:00:00Z"></time><span>Announced</span></li>
          <li data-mode="upcoming" id="ev-second"><h3>Two</h3>
          <time datetime="2027-02-01T03:00:00Z"></time><span>Estimated</span></li></section>""")
        self.assertEqual(len(parser.rows), 1)
        self.assertTrue(parser.rows[0]["approx"])

    def test_backup_requires_recent_verification(self):
        html = """<time class="almanac-verify__full" datetime="2026-12-27T10:00:00+00:00"></time>
            <h2>Active Silver Palace codes</h2><tr><td>TEST1</td><td>Gems x20</td></tr>
            <tr><th>Code</th><th>Status</th></tr><tr><td>OLD1</td><td>Expired</td></tr>"""
        self.assertEqual([r["code"] for r in p.silver_fallback(html, NOW)], ["TEST1"])
        with self.assertRaises(ValueError):
            p.silver_fallback(html, NOW + timedelta(days=5))

    def test_outage_preserves_cache_and_limits_requests(self):
        calls = []
        def fail(url):
            calls.append(url)
            raise OSError("offline")
        notes = dict(posts={}, codes=[])
        row = dict(code="Example42", status="active", checked="2026-12-26",
                   game="NTE", provider="NTE-prydwen", url="https://example.org")
        result = p.build({}, [], notes, dict(codes=[row]), NOW, fail)
        self.assertTrue(result["providers"]["NTE-prydwen"]["failed"])
        self.assertEqual(result["codes"], [row])
        calls.clear()
        self.assertEqual(p.build({}, [], notes, result, NOW + timedelta(hours=1), fail), result)
        self.assertFalse(calls)
