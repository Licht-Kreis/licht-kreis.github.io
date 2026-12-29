# Character and equipment banners

Open `/archive/banners/` from the home page or the archive. A game selected in the archive carries over. For a direct link, use `/archive/banners/?game=NTE`. Use `?type=equipment` to see Arcs and Motives. The History and Saved tabs add `view=history` or `view=watch`. Bookmarks and the display time zone stay in the current browser.

## Schedule

The existing archive workflow runs `python -B scripts/update_banners.py` at the repository root. Each game is checked at most once every six hours, including after a failed check. The script reads existing posts and monthly archive files locally and makes no requests to the RSS proxies. Commit `archive/banners/schedule.json` so subsequent runs retain checks, art links and history. Use `--offline` for a local rebuild without external requests.

The first sources are the GachaFans [Neverness to Everness](https://gachafans.com/nte/banners) and [Silver Palace](https://gachafans.com/silver-palace/banners) listings. The updater follows each character page and its paired equipment page. Official posts supply Arc Research and Monologue announcements. Equipment needs a dated interval or a server deadline matching an existing character phase. Unsupported formats can be missed. Listings depend on the provider's HTML structure. A download or parsing error retains the prior schedule for that game and sets a warning. The other five game filters have no automated source yet. To expand coverage, add the game and slug to GAMES after verifying the page structure, check the grade in boards.js and test a real sample.

- Confirmed schedules use the provider's dates. Announced entries with approximate timing and estimated dates are labeled. Estimates do not automatically become confirmed when the projected start arrives.
- Choose a server to filter the applicable banners. Changing the display time zone only reformats the same instant. A date published without a time remains on its original day.
- NOTES supplies optional details and account post IDs for existing banners. HISTORY seeds two completed NTE banners. Later phases roll into history using their end times.
- Artwork in the art folder belongs to the respective publishers. The JPEG filenames correspond to https://pbs.twimg.com/media/ followed by the filename. Each card links to its source announcement. Ellie and Zankou use portraits under https://gachafans.com/art/nte/character/ and Red Rose under https://gachafans.com/art/silver-palace/character/ with the same filenames. Future banners use matching public announcements or a provider portrait.

## Regional schedules

Open [Server resets](/archive/banners/?type=resets) or use [NTE in the Americas](/archive/banners/?game=NTE&server=america). The region parameters are `america`, `europe`, `asia`, `sea` and `hmt` where supported. When regional deadlines differ, expand **Dates by server**. The combined card counts down to the next closing time and stays current while a server is still open. Choose a region to see its own status and history. Entries with unknown coverage appear under All servers.

`CLOCKS` in [scripts/banner_scope.py](scripts/banner_scope.py) defines server offsets and local daily hours. The weekly clock rolls over on Monday in the server's time zone, which can be Sunday for the reader. The guides for [Neverness to Everness](https://ntequicktools.pages.dev/guides/nte-server-reset-time/) and [Silver Palace](https://spcompanion.com/guides/daily-reset-times/) support the current estimates. These fixed offsets need review if a publisher changes the clocks. Other games stay under unverified schedules until a reliable source is available. When adding a game, update the clock table, the permitted guide hosts in boards.js, the regional banner rules and tests.

The updater treats NTE's UTC+8 notices as common instants and also covers its published 1.6 phases. Silver Palace's [launch](https://x.com/SilverPalace_EN/status/2131214891998761461) was simultaneous. Its [Cinderella deadline](https://x.com/SilverPalace_EN/status/2131573504407445816) uses each server's own clock. Explicit numeric server-local ranges are converted separately. Check new announcement formats before expanding these rules. Daily resets are independent of banner deadlines.

## Updates and routing

The first workflow run migrates the schedule to schema 2 and attempts to refresh paired equipment. Future runs scan the locally archived feed on every update. An open banner page checks for a newly published file every 15 minutes while visible and when revisited. Its countdown uses the current clock, even if a source is offline.

Both the scheduled updater and Pages build resolve official posts by game, account and post ID. A unique announcement near the opening with a matching title, name and banner type can also supply a link. Cards link to a separate paired post when available. Unmatched banners retain their external sources.

The Pages build creates `archive/post-index.json` for older posts and adds `archiveId` to matching entries in the staged planner and banner data. Historical banner links include a month, e.g. `/archive/?post=2127221073267794344&month=2026-11`, so they work without the index. The reader checks recent posts before requesting the relevant monthly file. The generated index stays in the deployment. To test locally, run `python -B scripts/update_banners.py` and then `python -B scripts/prepare_site.py ../preview` using a new or empty destination. Serve it with `python -m http.server 8000 --bind 127.0.0.1 --directory ../preview` and open http://127.0.0.1:8000/archive/banners/.

Game icons in `archive/icons` are snapshots of the public account images from the archive metadata. The Ravenous Blade portrait is from https://gachafans.com/art/nte/equipment/ravenous-blade.webp.

## Verification

From the root, run `python -B -m unittest discover -s tests`. For optional browser checks run `python -B tests/server_browser.py`, `python -B tests/banner_browser.py`, `python -B tests/planner_browser.py` and `python -B tests/browser_smoke.py` with Playwright and Chromium installed. The CHROMIUM environment variable can specify the executable. The planner and banner tests use disposable data.
