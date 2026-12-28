# Archive calendar and redeem codes

The Event calendar and Redeem codes buttons open the same dialog. The archive’s selected game is the initial filter. Switching tabs keeps the planner’s game selection. Changing it leaves the reader behind the dialog untouched.

## Data and maintenance

- Run `python -B scripts/update_planner.py` from the repository root with Python 3.12 or newer. Use `--offline` to rebuild from the local snapshot, monthly history, notes and last external results only.
- Every archive run reads all game feeds via the existing validated shard loader. A post must have a numeric status ID and an author matching the configured account. English labeled periods, certain launch announcements and explicitly labeled codes are supported. An image, unlabeled date, quoted post or unusual phrasing can be missed. The parser never treats a post timestamp as a launch.
- External requests run in the updater at most once per source every six hours. An HTTP error or unrecognized page retains the previous results and shows a warning. A cached active code moves to Unverified after 72 hours without a fresh check. Provider labels reflect published listings. Actual redemption can depend on region, server and account. Mark redeemed stores a game-scoped flag in this browser, separate from game accounts.
- GachaFans code RSS covers Ananta, Neverness to Everness and Silver Palace. Its upcoming NTE and Silver Palace calendars add start markers. Estimated events are omitted. A confirmed day with an inferred time is labeled approximate. No end time is inferred. Prydwen supplements NTE and Silver Palace results. Failed checks back off to 24, 48 and then 72 hours per source. A successful check resets the interval. The UI groups diagnostics under Sources and updates. When Silver Palace retrieval fails, a recently verified active table on All Things How can supply results. Provider links and check dates appear under the lists.
- Games without a configured third-party source use their official posts. Empty lists are expected when no structured announcements have been published. Official code mentions start as Unverified. Explicit provider statuses take precedence over unverified entries. Editorial code records take final precedence. Check the source before redeeming.
- Use scripts/planner_notes.json for corrections. Under posts, key an entry by the original numeric X status ID as a string. Set title for an improved headline, skip to true to exclude the event, or events to a list of objects with title, start and end to replace that post’s parsed dates. The corresponding post must still exist. Use YYYY-MM-DD for inclusive calendar dates or ISO 8601 with an explicit offset for times. Date-only boundaries stay on the stated day. Known times convert to the viewer’s local zone. Mixed date and time ranges export as all-day events with the exact closing time in the description.
- A codes record takes game (the key in FEEDS), code (original case), status (active, unknown or expired), checked (ISO date or timestamp), url (HTTPS) and optional reward and expires. Remove overrides once superseded. Keep archive/planner.json tracked to preserve the external cache. The generator retains up to 60 days of ended feed events.
- The sources in this snapshot include https://www.prydwen.gg/neverness-to-everness/codes, https://www.prydwen.gg/silver-palace/codes, https://allthings.how/silver-palace-codes-silverpalace1214-and-how-to-redeem-it/, https://gachafans.com/nte/events, https://gachafans.com/silver-palace/events and the /codes/feed.xml endpoints on gachafans.com for nte, ananta and silver-palace.

## Announcement links

When a post exists in the published archive the event opens its full reader dialog, preserving calendar filters and position. Calendar exports link to the same archived post. Events without a matching post retain their source URL. See BANNERS.md for staging instructions.

## Verify

Run `python -B -m unittest discover -s tests`. The offline failure tests deliberately simulate provider errors. For optional browser tests, install Playwright for Python and Chromium, then run `python -B tests/planner_browser.py` and `python -B tests/browser_smoke.py`. Set CHROMIUM to an alternative executable path if necessary. The planner tests use a disposable staged site and fixed time so that the live archive may change freely.
