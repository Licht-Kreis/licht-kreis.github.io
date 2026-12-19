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
