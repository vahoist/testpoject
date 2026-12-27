# Ukraine Air Alert Map

A public Progressive Web App showing approximate air objects (drones, missiles, bombs) and regional air alerts over Ukraine.

**Live application:** https://vahoist.github.io/testpoject/

> **Warning:** This app is informational only and is not a substitute for official alerts or emergency instructions. Air-object positions are approximate, derived by mapa.ua from open-source monitoring reports — not official or radar data — and may be minutes to hours old.

[![Deploy](https://github.com/vahoist/testpoject/actions/workflows/deploy.yml/badge.svg)](https://github.com/vahoist/testpoject/actions/workflows/deploy.yml)
[![CI](https://github.com/vahoist/testpoject/actions/workflows/ci.yml/badge.svg)](https://github.com/vahoist/testpoject/actions/workflows/ci.yml)

## Supported features

- Map-first layout: search + Refresh, Layers/Settings, Targets panel, legend and status card sit on the map;
  on phones the targets become a bottom sheet and the controls a drawer. The full table follows the map
- **Air objects** from mapa.ua: shaped icons by type (Shahed, jet drone, FPV, decoy, cruise, ballistic, KAB) rotated by the source heading, geodesic trajectories along
  the source-provided heading (configurable length), speed, launch zone, source report text, and time of the last report
- **Time to the selected point**: a rough estimate for fresh targets heading toward it (ignores air defence and turns);
  ballistic missiles show "go to shelter now" instead, without any line
- Distance from the selected point to every object, with the requested trend colours: **red = distance decreased**,
  **green = increased**, neutral otherwise
- Objects reported in the **last hour**, like mapa.ua: active ones coloured by report age (red < 5 min, orange 5–15 min,
  faded amber 15–60 min); shot-down, lost and hit objects in grey (can be hidden); source trails; counters per status
- **Regional alerts** as coloured oblast shapes: whole oblast vs part of it (district/community alerts), other alert
  types (artillery, urban combat, …) dashed; the "Alerts: N oblasts" chip opens an accessible list
- Manual point selection and clear/change controls
- Place search: suggestions while typing from a built-in list of all 29,645 Ukrainian settlements (works offline,
  nothing is sent while typing; keyboard and screen-reader friendly), and **Find** for addresses via Nominatim (up to 5 results to choose from)
- "My location" button: the selected point follows the device position (GPS where available, with its accuracy and age);
  the first time it asks which radius to show. The position is not stored or sent to a service; as with any map view,
  OpenStreetMap receives requests for the tiles of the visible area.
- Geodesic selected-point radius circle (10–1000 km): toggle it and type the radius right in the point chip on the
  map; persisted; optional kilometre scale
- Sorting by distance to the selected point or by type
- Refresh: air objects every 15 s (10–300 s), regional alerts every 5 min (1–15 min); manual refresh; backoff after errors
- Status card: last refresh of each source (ticking), and the deploy time and commit
- Explicit live / stale / unavailable / offline states; last valid data kept and labelled when a refresh fails
- Installable PWA with offline app shell

## Data sources and limitations

### Air objects — mapa.ua

- API: https://mapa.ua/api/v1/current (docs: https://mapa.ua/docs/) — no key; CORS open, so the browser calls it directly
- Approximate positions derived from open-source monitoring reports, **not official**. Objects often have their last
  report tens of minutes to hours earlier; each object's freshness comes from its own `last_seen`.
- Objects older than one hour (by `last_seen`) are not shown. `lost`, `eliminated` and `hit_target` objects are shown in
  grey and labelled, never as active.
- Only `/current` is used; endpoints that would send your location (`/nearby`, push) are not called.

### Regional alerts — Siren / UkraineAlarm

The regional adapter uses the public Siren wrapper for UkraineAlarm:

- Alerts: https://siren.pp.ua/api/v3/alerts — region tree: https://siren.pp.ua/api/v3/regions
- Wrapper source: https://github.com/PaulAnnekov/uasiren (documented limit: 50 requests/minute/IP)
- Upstream API: https://api.ukrainealarm.com/swagger/index.html

The source provides **regional alert status**, not individual target coordinates, identity, or direction. The app therefore:

- Colours whole oblast shapes only: an oblast-level alert fills it as "whole oblast", district or community alerts
  as "part of oblast" (the exact district is not drawn)
- Never calculates trajectories or distance trends for regional alerts
- Skips an alert whose oblast cannot be resolved from the `/regions` tree, instead of guessing

See [DATA_SOURCES.md](DATA_SOURCES.md) for the source evaluation and attribution, and
[docs/PROJECT_STATE.md](docs/PROJECT_STATE.md) for the current state, open issues and decisions.

## Refresh behavior

```
Air objects:     browser ──► mapa.ua /api/v1/current                                   (every 15 s by default)
Regional alerts: GitHub Actions cron (requested every 5 min, runs irregularly) ──► siren.pp.ua ──► alert-snapshot.json ──► GitHub Pages ──► browser (5 min)
```

- mapa.ua: the feed is stale if its timestamp is older than 5 minutes; each object is coloured by the age of its last report and disappears 60 minutes after it.

- The browser cannot call Siren directly (no CORS headers), so a scheduled workflow publishes a same-origin snapshot.
- Freshness is measured from when the snapshot was fetched (`fetchedAt`). Data older than 15 minutes is shown as
  **stale**, never as live. A long-running alert (e.g. Crimea since 2022) is not stale if the snapshot is fresh.
- If the upstream fetch fails, the previous valid records are republished with their original `fetchedAt` and the error,
  so they age into "stale" instead of disappearing or looking live.
- Polling pauses while the tab is hidden, never overlaps, retries with bounded backoff, and slows down after failures.
- GitHub may delay or skip scheduled runs and disables schedules after 60 days of repository inactivity, so real latency is
  roughly 5–20 minutes. True near-realtime needs a small always-on relay; see [DATA_SOURCES.md](DATA_SOURCES.md#hosting).

## Local development

Requires Node.js 22+ (or Docker, see [CLAUDE.md](CLAUDE.md)).

```sh
npm ci
npm run snapshot   # fetch a real snapshot into public/ (optional; otherwise the app shows "unavailable")
npm run dev
```

## Checks

```sh
npm run lint
npm test                 # unit tests (src/ and scripts/)
npm run build            # type check + production build
npm run verify:pages     # checks dist/ for base paths, CSP, PWA files
npx playwright install --with-deps chromium
npm run test:e2e         # desktop + mobile viewports
```

## Deployment

- `.github/workflows/ci.yml` runs on every pull request: lint, unit tests, build, Pages output check, Playwright e2e.
- `.github/workflows/deploy.yml` runs on pushes to `master`, on manual dispatch, and every 5 minutes: it fetches the
  snapshot, builds, verifies, and deploys `dist/` to GitHub Pages. Concurrent deployments queue instead of cancelling.
- Repository settings: **Pages → Build and deployment → Source: GitHub Actions**. Production branch: `master`.
- The Vite base path is `/testpoject/`. `dist/` is a build output and is not committed.
- Dependabot opens monthly update PRs for npm packages and GitHub Actions.

## PWA installation

On supported browsers, use the browser menu and choose **Install app** or **Add to Home Screen**. Offline, the cached app
shell loads and shows an "offline" status; stale or unavailable alert data is never presented as current.

## Privacy and security

- No analytics or personal-data collection; no API keys are used or committed
- Strict Content-Security-Policy in the production build (scripts from self only; network only to OSM tiles, Nominatim
  and mapa.ua)
- Place-search text is sent to public Nominatim/OpenStreetMap only when **Find** is pressed (Nominatim forbids autocomplete);
  suggestions while typing are computed in the browser
- Map tiles are requested from OpenStreetMap
- Your browser requests `https://mapa.ua/api/v1/current` (mapa.ua sees your IP address, like any website; no location,
  cookies or referrer are sent). Regional alerts are fetched by GitHub Actions, not by your browser.
- Selected coordinates never leave the browser

## Known limitations

- Air-object positions are approximate and often old; only a few objects have a report from the last 15 minutes at any time
- mapa.ua may rate-limit heavy use through Cloudflare; the app then shows "Air objects: Unavailable" and backs off
- Region alerts are drawn per oblast; a single district alert colours its whole oblast as "part of oblast"
- Regional-alert latency depends on GitHub Actions scheduling (see Refresh behavior)
- Place search can fail independently; manual map selection remains available

## License

Application code is licensed under the MIT License. Data and third-party assets retain their stated licenses:

- OpenStreetMap tiles and reference coordinates: ODbL 1.0 / OpenStreetMap attribution
- Siren wrapper and upstream service: see the links and terms in [DATA_SOURCES.md](DATA_SOURCES.md)
- mapa.ua data: © MAPA.UA; open for personal and open-data use per https://mapa.ua/docs/ (large-scale public use: request a key)
