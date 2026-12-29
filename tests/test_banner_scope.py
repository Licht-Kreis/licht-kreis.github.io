from datetime import datetime, timezone
from unittest import TestCase

from scripts.banner_scope import windows, enrich_schedule


class ServerTests(TestCase):
    def test_server_time_and_global_time(self):
        row = dict(game="SilverPalace", start="2026-12-14", end="2027-01-04T03:59:59Z")
        actual = windows(row, "From server launch until 2027/01/04 11:59:59 (server time)")
        self.assertEqual({k: datetime.fromisoformat(v["end"]).astimezone(timezone.utc).hour
                          for k, v in actual.items()}, dict(america=16, europe=10, asia=3, hmt=3))
        self.assertEqual(len({v["start"] for v in actual.values()}), 1)
        fixed = windows(dict(row, game="NTE"), "Jan 4, 2027, 11:59 (UTC+8)")
        self.assertEqual(set(fixed), {"america", "europe", "asia", "sea"})
        self.assertEqual({v["end"] for v in fixed.values()}, {row["end"]})

    def test_uncertain_scope(self):
        row = dict(game="NTE", end="2027-01-02T10:30:00Z")
        self.assertFalse(windows(row, ""))
        self.assertFalse(windows(dict(row, certainty="estimate"), "UTC+8"))
        self.assertFalse(windows(row, "until 2027/02/30 10:00 (server time)"))
        local = windows(row, "2027/1/1 05:30 – 2027/1/2 13:00 (server time)")
        self.assertEqual(local["america"]["start"], "2027-01-01T05:30:00-05:00")
        self.assertEqual(local["europe"]["end"], "2027-01-02T13:00:00+01:00")

    def test_link_resolution(self):
        row = dict(game="NTE", kind="equipment", name="e8=Q#", title="Endgame Special", start="2026-12-23")
        post = dict(channel="NTE", tweet_id="123", author="@NTE_GL", date="Mon, 21 Dec 2026 02:15:00 GMT",
                    text="Endgame Special · Arc Research Program · e8=Q#")
        data = dict(banners=[row])
        months = {"123":"2026-12", "234":""}
        enrich_schedule(data, [post], months)
        self.assertEqual((row["archiveId"], row["archiveMonth"]), ("123", "2026-12"))
        other = dict(post, tweet_id="234")
        enrich_schedule(data, [post, other], months)
        self.assertNotIn("archiveId", row)
        row["post"] = "https://x.com/NTE_GL/status/234"
        enrich_schedule(data, [post, other], months)
        self.assertEqual(row["archiveId"], "234")
        self.assertNotIn("archiveMonth", row)
        for posts in [[], [dict(other, author="@wrong")], [dict(other, channel="Miresi")]]:
            enrich_schedule(data, posts, months)
            self.assertNotIn("archiveId", row)
