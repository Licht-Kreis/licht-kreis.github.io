"""Offline coverage for equipment, code expiry, backoff and post routing."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from datetime import datetime, timedelta, timezone

from scripts.equipment import announcements, paired
from scripts.prepare_site import link_announcements
from scripts.update_banners import parse
from scripts.update_planner import build, parse_provider


class EquipmentTests(TestCase):
    def test_new_equipment_without_editorial_notes(self):
        html = ('<li><img src="/art/nte/equipment/lumen.webp?v=2">'
                '<a href="/nte/banners/lumen-3-2-1">Lumen</a></li>')
        self.assertEqual(paired(html, 'nte'), ("lumen-3-2-1", "Lumen"))
        info = ('<p class="a_kicker">Winter</p><h1>Lumen: Arc banner in NTE</h1>'
                '<p class="dates"><time dateTime="2027-12-03T10:00:00Z"></time> runs until '
                '<time dateTime="2027-12-18T10:00:00Z"></time></p><p class="badges"><b>Confirmed</b></p>')
        record = parse("NTE", "lumen-3-2-1", info)
        self.assertEqual(record["name"], "Lumen")
        self.assertEqual(record["kind"], "equipment")
        self.assertIn("/equipment/", record["portrait"])

    def test_arc_deduplicates_and_checks_author(self):
        posts = [dict(author="@NTE_GL", channel="NTE", tweet_id="12345", date="Wed, 16 Dec 2026 10:00:00 GMT",
                      text='"Equinox" Arc Research Program. Limited S-class Arc "New Moon". '
                           'Available Dec 23, 2026 – Jan 13, 2027, 5:59 (UTC+8)')]
        rows = {}
        announcements(rows, [dict(posts[0], author="@wrong")])
        self.assertFalse(rows)
        announcements(rows, posts)
        announcements(rows, posts)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows["equipment-12345"]["name"], "New Moon")

    def test_motive_must_match_server_end_time(self):
        rows = {"hero": dict(game="SilverPalace", name="Alice", start="2027-01-02",
                              end="2027-01-23T03:59:59Z", version="1.4", phase="2")}
        post = dict(author="@SilverPalace_EN", channel="SilverPalace", tweet_id="345",
                    date="Fri, 1 Jan 2027 10:00:00 GMT",
                    text='Limited-Time Monologue "Test" Limited 5-star Motive "Mirror" '
                         'until 2027/01/23 11:59:59 (server time)')
        announcements(rows, [dict(post, text=post["text"].replace("/23", "/24"))])
        self.assertEqual(len(rows), 1)
        announcements(rows, [post])
        self.assertEqual(rows["equipment-345"]["certainty"], "approx")
        self.assertEqual(rows["hero"]["gear"], "Mirror")

    def test_historical_links_only_when_present(self):
        with TemporaryDirectory() as temp:
            archive = Path(temp)
            (archive / "history").mkdir()
            (archive / "history/2026-11.json").write_text('{"posts":[{"tweet_id":"456"}]}')
            events = [{"url":"https://x.com/NTE_GL/status/" + id} for id in ["123", "456", "789"]]
            file = archive / "planner.json"
            file.write_text(json.dumps({"events":events}))
            link_announcements(archive, dict(posts=[dict(tweet_id="123")],
                archive_months=[dict(month="2026-11", path="history/2026-11.json")]))
            self.assertEqual([r.get("archiveId") for r in json.loads(file.read_text())["events"]],
                             ["123","456",None])
            self.assertEqual(json.loads((archive / "post-index.json").read_text()), {"456":"2026-11"})

    def test_code_expiry(self):
        row = parse_provider('<h2>Active NTE Codes</h2><article data-code="ABC123" '
                             'data-expires-at="2027-01-01T00:00:00Z"><h3>ABC123</h3>'
                             '<time>15 Dec 2026</time><span>Dice × 1</span><b>Active</b></article>')[0]
        self.assertEqual(row["expires"], "2027-01-01T00:00:00+00:00")
        self.assertEqual(row["reward"], "Dice × 1")

    def test_secondary_backoff(self):
        calls = []
        def fail(url):
            calls.append(url)
            raise ValueError("test offline")
        now = datetime(2026,12,27,tzinfo=timezone.utc)
        notes = dict(posts={}, codes=[])
        old = build({}, [], notes, {}, now, fail)
        calls.clear()
        build({}, [], notes, old, now + timedelta(hours=7), fail)
        self.assertTrue(any("gachafans.com" in url for url in calls))
        self.assertFalse(any("prydwen.gg" in url for url in calls))
        build({}, [], notes, old, now + timedelta(hours=25), fail)
        self.assertTrue(any("prydwen.gg" in url for url in calls))
