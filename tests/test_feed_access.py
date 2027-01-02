import os
import unittest
from unittest.mock import patch

from scripts import update_feeds as feeds


class FeedAccess(unittest.TestCase):
    def test_retired_providers(self):
        with patch.dict(os.environ, LK_RSS_FALLBACKS="https://nitter.netbub.com/,https://xitter.cf/"):
            self.assertEqual(feeds.providers(), ["https://ruf.st/"])

    def test_verification_response(self):
        with patch.object(feeds, "fetch_url", return_value=b"<!DOCTYPE html><html>Check</html>"):
            with self.assertRaises(feeds.NonFeedResponse):
                feeds.fetch_channel("NTE", "NTE_GL", feeds.BASE_PROVIDER)

    def test_public_rss(self):
        xml = b"""<rss><channel><ttl>40</ttl><item>
        <link>http://nitter.mizuki.st/NTE_GL/status/123#m</link>
        </item></channel></rss>"""
        with patch.object(feeds, "fetch_url", return_value=xml):
            posts, _, ttl = feeds.fetch_channel("NTE", "NTE_GL", feeds.BASE_PROVIDER)
        self.assertEqual(ttl, 2400)
        self.assertEqual(posts[0]["link"], "https://ruf.st/NTE_GL/status/123")
