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
| `LK_RSS_FALLBACKS` | `https://xitter.cf/` | Comma-separated HTTPS fallback Nitter/Xitter instances (up to 3 providers total including `nitter.netbub.com`). |
| `LK_ENRICH_LIMIT` | `12` | Max posts enriched per run (clamped to `0..30`). |
| `LK_HOT_LIMIT` | `250` | Number of most recent posts kept in `archive/feeds.json`; older posts (up to 1,200 total) are sharded into `archive/history/YYYY-MM.json`. |

## Archive reader features

- Channel filtering, media type filters (`Images`, `Videos`, `Polls`, `Text`), debounced live search (`/` shortcut), and URL query-string sync for bookmarkable/shareable views.
- Read/unread tracking, bookmarks (`Saved`), **Mark all read**, personal activity stats, and **Export / Import state JSON** backup for `localStorage`.
- Lightbox viewer with filmstrip, touch swipe, keyboard navigation, fullscreen mode, and SRI-verified lazy-loaded `hls.js` support for `.m3u8` streams.
- **Archive health** dialog showing per-provider RSS status and enrichment counts.

## Appearance and live tiles

Use the palette button on any page. The default is Metro with Slide. Saved selections take precedence. Metro uses a Start layout with animated geometric panels. Classic keeps the monochrome seal and thin waves. Every theme supports both the sliding and 3D turnstile transitions. Each tile randomly changes direction without repeating its last direction. Select Pause motion to stop the backgrounds and tiles together. Reduced motion in the operating system takes precedence.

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
```

### Theme performance

The shared background has one moving layer per theme. Fluent translates the ribbon, Classic moves one pair of waves, and Metro moves its folded panels together. The large gradients and secondary lines stay still. Translucent controls and cards use tinted surfaces without sampling and blurring the content underneath. Pausing motion stops CSS animation and disconnects the live tile observer until motion resumes.

Run the theme regression checks with Playwright and Chromium installed.

```bash
python -B tests/theme_browser.py
```

Measure the gallery in the current checkout or compare it with a second copy. The benchmark only serves the folders you name on loopback while it runs. It substitutes the same local image for remote media and blocks external requests.

```bash
python -B tests/theme_benchmark.py --software --runs 3
python -B tests/theme_benchmark.py --software --runs 3 ../previous-version .
```

Use identical feed snapshots for a comparison. The script reports medians from three trials at 1440 × 900 with motion paused and enabled. Each trial samples a stationary second, then schedules 60 scroll steps with requestAnimationFrame. It reports total scroll time, the 95th percentile frame interval, aggregate browser process CPU seconds, the number of backdrop blurs on laid-out elements and the number of background animations. Some CPU time can overlap work on other cores. Omit `--software` to allow Chromium's default rendering path. Browser, hardware, refresh rate and background activity all affect the results.
