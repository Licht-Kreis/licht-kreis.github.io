"""Offline coverage of schedule discovery, time handling, caching and outage recovery."""
from datetime import datetime, timedelta, timezone
from unittest import TestCase
from scripts.update_banners import build, parse, discover

CARD = '<article><img src="/art/nte/character/luna.webp"><a href="/nte/banners/luna-2-0-1"></a></article>'
INFO = ('<p class="a_kicker">Moon &amp; Stars</p><h1>Luna banner in NTE</h1>'
        '<p class="dates"><time dateTime="2027-01-01T12:00:00+08:00"></time> runs until '
        '<time dateTime="2027-01-12T12:00:00+08:00"></time></p><p class="type"><b>Announced</b></p>')
NOW = datetime(2026, 12, 27, tzinfo=timezone.utc)


class BannerTests(TestCase):
    def test_discover(self):
        self.assertEqual(discover("nte", CARD * 2 + CARD.replace("character", "arc").replace("luna", "arc")),
                         ["luna-2-0-1"])
        with self.assertRaises(ValueError):
            discover("nte", "<p>Unavailable</p>")

    def test_times(self):
        row = parse("NTE", "luna-2-0-1", INFO)
        self.assertEqual(row["certainty"], "approx")
        self.assertEqual(row["title"], "Moon & Stars")
        self.assertEqual(row["end"], "2027-01-12T12:00:00+08:00")
        for invalid in [INFO.replace("+08:00", ""), INFO.replace("01-01", "01-20")]:
            with self.assertRaises(ValueError):
                parse("NTE", "luna-2-0-1", invalid)

    def test_cache_and_failure(self):
        def fetch(url):
            if "/nte/" not in url:
                raise OSError("no listing")
            return CARD if url.endswith("/banners") else INFO

        fresh = build({}, [], NOW, fetch)
        self.assertFalse(fresh["sources"]["NTE"]["failed"])
        self.assertTrue(fresh["sources"]["SilverPalace"]["failed"])
        self.assertEqual(build(fresh, [], NOW + timedelta(hours=5), self.fail), fresh)
        stale = build(fresh, [], NOW + timedelta(hours=6), lambda _: "Not available")
        self.assertEqual(fresh["banners"], stale["banners"])
        self.assertTrue(stale["sources"]["NTE"]["failed"])
        self.assertEqual(stale["sources"]["NTE"]["checked"], NOW.isoformat())
