# Licht Kreis — GitHub Pages site

A static, dependency-light personal website and RSS transmission archive for the `Licht-Kreis` GitHub organization.

## Structure

- `index.html`, `style.css`, `script.js` — Main landing page and operative profiles.
- `branding/` — Optimized WebP artwork, Open Graph preview image (`og-preview.jpg`), the `licht-kreis-mark.svg` emblem, and self-hosted social icons (`branding/icons/`).
- `archive/` — **Intelligence Archive**, a client-side RSS reader (`index.html`, `reader.css`, `reader.js`) backed by `feeds.json` (and monthly shards under `archive/history/YYYY-MM.json` once the hot snapshot exceeds `LK_HOT_LIMIT`).
- `scripts/update_feeds.py` — Fetches Nitter/Xitter RSS feeds, merges and shards posts, and runs bounded FxTwitter/Nitter HTML enrichment for metrics and video URLs.
- `.github/workflows/update-feeds.yml` — Scheduled GitHub Actions workflow that refreshes the archive every 30 minutes and deploys GitHub Pages when content changes (or on manual/push runs).

## Local usage

To preview the site locally:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/` or `http://localhost:8000/archive/`.

To run the RSS archive updater manually:

```bash
python3 -u scripts/update_feeds.py
```

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `LK_RSS_FALLBACKS` | empty | Optional Actions repository variable for up to two comma-separated HTTPS RSS mirrors after `https://ruf.st/`. Netbub and Teapaw aliases are excluded. Successful feeds honor RSS TTL between runs. |
| `LK_ENRICH_LIMIT` | `12` | Max posts enriched per run (clamped to `0..30`). |
| `LK_HOT_LIMIT` | `250` | Number of most recent posts kept in `archive/feeds.json`; older posts (up to 1,200 total) are sharded into `archive/history/YYYY-MM.json`. |

## Archive reader features

- Channel filtering, media type filters (`Images`, `Videos`, `Polls`, `Text`), debounced live search (`/` shortcut), and URL query-string sync for bookmarkable/shareable views.
- Read/unread tracking, bookmarks (`Saved`), **Mark all read**, personal activity stats, and **Export / Import state JSON** backup for `localStorage`.
- Lightbox viewer with filmstrip, touch swipe, keyboard navigation, fullscreen mode, and SRI-verified lazy-loaded `hls.js` support for `.m3u8` streams.
- **Archive health** dialog showing per-provider RSS status and enrichment counts.

### Inbox

Open **Inbox** alongside Favorites. The first successful archive visit establishes a baseline. On later visits, **New** shows unread posts whose IDs were absent from previous visits, even when a provider delivered an older announcement late. An in-page refresh keeps these labels for the current visit. A reload or new visit starts a new comparison. **Clear new labels** moves arrivals into the ordinary unread group for the selected feed without marking them read.

- The inbox includes historical posts. The gallery's unread filter and **Mark all read** operate on loaded posts and the active gallery filters. In the inbox, the highlighted + count is new and the other count is all unread, including new arrivals.
- Select a row to open the full post, or its check mark to mark it read directly. Opening a lightbox alone leaves the post unread. **Export / Import state JSON** includes the local visit checkpoint (`lk-inbox-v1`) and read history. These do not sync across devices automatically.
- The visible archive checks the published feed every five minutes. Browser alerts remain optional. If you are away from the top, reading a post or playing a video, new posts can be opened in the inbox while **Show arrivals in feed** updates the gallery on demand.
- The Pages build creates `archive/inbox-index.json` with short summaries of older posts. If it is missing or mismatched, the inbox indicates limited coverage. To preview full history locally, run `python -B scripts/prepare_site.py ../lk-preview` with an empty destination, then `python -m http.server 8000 --directory ../lk-preview`.

## Appearance and live tiles

Use the palette button on any page to choose Metro or Fluent. Metro with Slide is the default. An obsolete theme preference falls back to Metro without changing any other settings. Both themes support sliding and 3D turnstile live tiles. Each tile randomly changes direction without repeating its last direction. Select Pause motion to stop backgrounds, tilt effects and tiles. The operating system’s reduced motion setting takes precedence.

The [Communities](https://licht-kreis.github.io/#communities) section links directly to the three spaces. To rotate an invitation, edit the corresponding link in `index.html` and the target in `tests/theme_browser.py`. The site serves platform icons locally, from [Colibri Social](https://colibri.social/favicon.svg?v=1), [Root](https://rootapp.gg/) and the existing Steam icon. No chat widgets or tracking scripts are embedded.

The shared settings use `lk-theme`, `lk-effect` and `lk-paused` in the current browser. All pages listen for changes in other tabs. The animation code in `ui/appearance.js` runs only for visible tiles and pauses while a reader dialog is open. Multi-attachment cards load additional images or posters on demand. Opening the post still shows all its attachments.

## Packaging and tests

The Pages workflow calls `python scripts/prepare_site.py /tmp/lk-site` with an empty destination. The script copies the public files, including `.well-known`, `.nojekyll`, `branding`, `archive` and `ui`. It writes a short `ui/latest.json` in the output directory. The source checkout uses `archive/feeds.json` when served directly.

Run the offline checks from the project root with Python 3.12 or later.

```bash
python -B -m unittest discover -s tests -v
```

For browser checks, install Playwright and Chromium in a development environment. These are test tools only. The script stages a disposable copy of the site and substitutes local artwork for remote media.

```bash
python -m pip install playwright
python -m playwright install chromium
python -B tests/browser_smoke.py
python -B tests/inbox_browser.py
```

### Theme performance

Each page opens with a background-only intro. Metro reveals its panorama with a diagonal sweep. Hovering over open space lights a tile, and clicking or tapping fans out a diamond of flips. Fluent unfolds its ribbons from a single line over 2.1 seconds. Hovering draws the crests toward the pointer, and clicking or tapping sends out a ripple. Controls, cards and scrolling are excluded.

The shared renderer in `ui/ambient.js` uses one canvas with a capped pixel count. Metro draws the panorama on setup or resize, then animates up to 24 tile faces via transforms and opacity. Fluent advances by elapsed time, with `drift` set to 0.40. It targets 30 paints per second, up to 60 during the home page intro or interaction, and 20 under load. Archive and banner pages use fewer bands.

Hidden tabs, dialogs, Pause motion and reduced motion stop the renderer and disable background interactions. Resuming, changing theme and resizing skip the intro. The browser tests simulate 60, 120, 144, 240 and 300 Hz frame clocks and compare wave geometry after 12 seconds. They also exercise mouse and touch input on all three pages.

Run the theme regression checks with Playwright and Chromium installed.

```bash
python -B tests/theme_browser.py
python -B tests/ambient_browser.py
```

Measure the gallery in the current checkout or compare it with a second copy. The benchmark only serves the folders you name on loopback while it runs. It substitutes the same local image for remote media and blocks external requests.

```bash
python -B tests/theme_benchmark.py --software --runs 3
python -B tests/theme_benchmark.py --software --runs 3 ../previous-version .
```

Use identical feed snapshots for a comparison. The script reports medians from three trials at 1440 × 900 with motion paused and enabled. Each trial samples a stationary second, then schedules 60 scroll steps with requestAnimationFrame. It reports total scroll time, the 95th percentile frame interval, aggregate browser process CPU seconds, the number of backdrop blurs on laid-out elements and whether background motion is running (1 or 0). Some CPU time can overlap work on other cores. Omit `--software` to allow Chromium's default rendering path. Browser, hardware, refresh rate and background activity all affect the results.

### Inline media

Use the play button on a video, or the arrows, left/right keys on a gallery control, or a horizontal swipe on a poster to change attachments. The corner control fits a cropped image inside its card. Select an image to open that attachment directly in the lightbox. Select the text to read the full post. Only opening the full post marks it as read. A video still means only a thumbnail is available.

**Autoplay previews** is off by default. It saves one local preference (`lk-autoplay`). After the gallery settles, one video at a time plays muted for up to 15 seconds. Each video in a card gets a turn before moving on. A clip plays once per viewport visit. At least 55% of the media area must be visible for automatic playback. Pause motion, system reduced motion, and the browser's data saver suspend previews. A user can always start a full video manually. Opening a dialog, hiding the tab or rebuilding the feed releases the inline player. Automatic previews leave read status unchanged.

### Media viewer

Metro uses a short, directional tilt on cards and brisk viewer transitions. Fluent combines a gentler tilt with lift and longer easing. Pause motion also turns off new-post glints, tilt, icon animations and viewer transitions. The reset control is disabled at the fitted, unrotated position.

- Use the thumbnail strip or the left and right arrow keys to change attachments. Swipe on a fitted image to browse, pinch or scroll to zoom, and drag to pan. Double-click an image to zoom in or fit it again.
- The zoom level is relative to the fitted view (100%). Use + and − to adjust from 25% to 800%. Use [ and ] for quarter turns. Select the percentage or press 0 to reset rotation, zoom and position.
- The heart saves a reference to the attachment. Open **Favorites** beside the autoplay switch to browse the collection. These references are stored locally in `lk-media-favorites` and included in archive backups. They do not save the posts or keep offline copies of files.
- The viewer shows the filename and resolution. It requests the file size separately for direct media. Copy the URL, copy an image or video frame as PNG, or download a direct file. These actions use the original media, without view transforms. When clipboard access or cross-origin reads fail, use the source link. The viewer does not concatenate HLS streams into downloads or extract their frames.
- Metro flips portions of the post in a staggered wave. Fluent grows the post from the direction of the selected card. Pause motion or enable reduced motion to skip these effects.

The browser checks use a generated local test clip. Install FFmpeg with libvpx for the default check, or set `LK_TEST_MP4=1` to use libx264 with an H.264-capable browser.

```bash
python -B tests/inline_browser.py
python -B tests/viewer_browser.py
```

### Security and publishing

- Content Security Policy is set in each document. Scripts are local except for the archive's integrity-checked HLS player. The current CSS uses inline styles. Keep the script policy free of inline script and eval exceptions.
- When adding media hosts, review both `mediaUrl` in `archive/reader.js` and the archive's media, image and connection policies. Outbound links in posts are third-party content.
- RSS and planner downloads enforce size limits, restrict redirect destinations, and reject XML document types. Add any necessary trusted cross-host redirect to `ProviderRedirects`.
- `scripts/prepare_site.py` publishes only listed paths and rejects symlinks. Add new assets or verification paths to `PUBLIC` before deployment. Check the staged output for new pages.
- Keep private files out of the public repository. The staging filter only affects the Pages artifact. The update job can write archive data, while only the separate deployment job has Pages write and OIDC permissions. Review and refresh pinned action commits when upgrading.

### Anime and manga library

Open `/library/` from the home navigation or shortcut. The read-only page uses the
official AniList GraphQL API for public profile **Reisbyfe** (user ID 6906173). No
AniList token, MAL account, GitHub secret, user account or scheduled workflow is
needed. A normal visit loads the anime and manga collections, following the
collection chunk cursor, and deduplicates media listed in several groups.

The library has gallery and compact list layouts, status counts, title search,
genre filters, sorting, title language preference, score/progress summaries,
a latest-update live tile, and individual media details. The shared theme,
motion and language settings apply to it. Additional layout and title
preferences are saved locally; list data is held only in page memory. The
statistics describe the displayed public collection, exclude private and adult
entries, and sum recorded episode/chapter progress rather than repeat-adjusted
lifetime consumption. Notes are never requested. Titles and genres are rendered
as text. Images are restricted to known AniList CDN hosts and the page links
back to AniList. No media files or account data are archived by the updater.

Refreshing is allowed once a minute after a successful load. Automatic refresh
runs about every 15 minutes while the tab is visible, and checks again on
return. A rate limit pauses requests for at least 15 minutes, or longer when
the server exposes a greater Retry-After value. Connection failures back off
and stop automatic retries after repeated failures. Explicit access errors
clear the in-memory data and stop automatic refreshes. A prior successful
collection otherwise stays visible with its last successful refresh time until
the page is closed or refreshed. If AniList is unavailable, use the profile
link. Do not configure a proxy to evade upstream access or rate limits.

The page is part of the public-file allowlist; the existing Pages workflow
publishes it with the rest of the website. Check its official API usage terms
before expanding the integration beyond personal, complementary public display:
https://docs.anilist.co/guide/terms-of-use.

Run the deterministic browser tests with Playwright/Chromium installed using
`python -B tests/library_browser.py`. External calls are mocked in this test,
including multi-chunk results, private/adult entries, hostile strings and images,
rate limits and permission errors.
