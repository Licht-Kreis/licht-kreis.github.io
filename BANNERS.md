# Character and equipment banners

Open `/archive/banners/` from the home page or the archive. A game selected in the archive carries over. For a direct link, use `/archive/banners/?game=NTE`. Use `?type=equipment` to see Arcs and Motives. The History and Saved tabs add `view=history` or `view=watch`. Bookmarks and the display time zone stay in the current browser.

## Schedule

The existing archive workflow runs `python -B scripts/update_banners.py` at the repository root. Each game is checked at most once every six hours, including after a failed check. The script reads existing posts and monthly archive files locally and makes no requests to the RSS proxies. Commit `archive/banners/schedule.json` so subsequent runs retain checks, art links and history. Use `--offline` for a local rebuild without external requests.

The first sources are the GachaFans [Neverness to Everness](https://gachafans.com/nte/banners) and [Silver Palace](https://gachafans.com/silver-palace/banners) listings. The updater follows each character page and its paired equipment page. Official posts supply Arc Research and Monologue announcements. Equipment needs a dated interval or a server deadline matching an existing character phase. Unsupported formats can be missed. Listings depend on the provider's HTML structure. A download or parsing error retains the prior schedule for that game and sets a warning. The other five game filters have no automated source yet. To expand coverage, add the game and slug to GAMES after verifying the page structure, check the grade in boards.js and test a real sample.

- Confirmed schedules use the provider's dates. Announced entries with approximate timing and estimated dates are labeled. Estimates do not automatically become confirmed when the projected start arrives.
- A time zone changes the display of the same timestamp. It cannot predict server-specific resets. A date published without a time remains on its original day.
- NOTES supplies optional details and account post IDs for existing banners. HISTORY seeds two completed NTE banners. Later phases roll into history using their end times.
- Artwork in the art folder belongs to the respective publishers. The JPEG filenames correspond to https://pbs.twimg.com/media/ followed by the filename. Each card links to its source announcement. Ellie and Zankou use portraits under https://gachafans.com/art/nte/character/ and Red Rose under https://gachafans.com/art/silver-palace/character/ with the same filenames. Future banners use matching public announcements or a provider portrait.

## Updates and routing

The first workflow run migrates the schedule to schema 2 and attempts to refresh paired equipment. Future runs scan the locally archived feed on every update. An open banner page checks for a newly published file every 15 minutes while visible and when revisited. Its countdown uses the current clock, even if a source is offline.

The Pages build creates `archive/post-index.json` for older posts and adds `archiveId` to matching entries in the staged planner and banner data. Links use `/archive/?post=ID`. The reader checks recent posts before requesting the relevant monthly file. The generated index stays in the deployment. To test locally, run `python -B scripts/update_banners.py` and then `python -B scripts/prepare_site.py ../preview` using a new or empty destination. Serve it with `python -m http.server 8000 --bind 127.0.0.1 --directory ../preview` and open http://127.0.0.1:8000/archive/banners/.

Game icons in `archive/icons` are snapshots of the public account images from the archive metadata. The Ravenous Blade portrait is from https://gachafans.com/art/nte/equipment/ravenous-blade.webp.

## Verification

From the root, run `python -B -m unittest discover -s tests`. For optional browser checks run `python -B tests/banner_browser.py`, `python -B tests/planner_browser.py` and `python -B tests/browser_smoke.py` with Playwright and Chromium installed. The CHROMIUM environment variable can specify the executable. The planner and banner tests use disposable data.
