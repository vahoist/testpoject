# Ukraine Air Alert Map

A public Progressive Web App for viewing public regional air-alert status in Ukraine.

**Live application:** https://vahoist.github.io/testpoject/

> **Warning:** This app is informational only and is not a substitute for official alerts or emergency instructions. Public sources do not provide verified coordinates for individual air targets.

[![Deploy](https://github.com/vahoist/testpoject/actions/workflows/deploy.yml/badge.svg)](https://github.com/vahoist/testpoject/actions/workflows/deploy.yml)
[![CI](https://github.com/vahoist/testpoject/actions/workflows/ci.yml/badge.svg)](https://github.com/vahoist/testpoject/actions/workflows/ci.yml)

## Supported features

- Responsive Leaflet/OpenStreetMap view centred on Ukraine (table becomes a card list on phones)
- Active alerts for oblasts, districts and communities, each with its source-provided alert type
  (air raid, artillery, urban combat, …) and resolved to its oblast's administrative-centre reference marker
- Manual point selection, place search (Nominatim), and clear/change controls
- Geodesic selected-point radius circle with persisted settings; optional kilometre scale
- Distances to region references, sortable by distance or type
- Configurable refresh interval (1–15 minutes; default 5), manual refresh, automatic backoff after errors
- Explicit live / stale / unavailable / offline states; last valid data kept and labelled when a refresh fails
- Installable PWA with offline app shell

## Data source and limitation

The primary adapter uses the public Siren wrapper for UkraineAlarm:

- Alerts: https://siren.pp.ua/api/v3/alerts — region tree: https://siren.pp.ua/api/v3/regions
- Wrapper source: https://github.com/PaulAnnekov/uasiren (documented limit: 50 requests/minute/IP)
- Upstream API: https://api.ukrainealarm.com/swagger/index.html

The source provides **regional alert status**, not individual target coordinates, identity, or direction. The app therefore:

- Shows markers only at oblast administrative-centre *references*, labelled as such; regions sharing a
  reference (e.g. Kyiv city and Kyiv oblast) share one marker
- Never calculates trajectories or distance trends for references
- Shows "Location unknown (no marker)" when a region cannot be resolved, instead of guessing

[mapa.ua](https://mapa.ua/docs/) offers an open, browser-accessible API with approximate per-object positions derived from
open sources; it was evaluated but is not integrated yet. See [DATA_SOURCES.md](DATA_SOURCES.md) for that evaluation,
attribution, and the other sources.

## Refresh behavior

```
GitHub Actions cron (≈5 min) ──► siren.pp.ua ──► alert-snapshot.json ──► GitHub Pages ──► browser polls (default 5 min)
```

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
- Strict Content-Security-Policy in the production build (scripts from self only; network only to OSM tiles and Nominatim)
- Place searches are sent to public Nominatim/OpenStreetMap and are subject to Nominatim usage terms
- Map tiles are requested from OpenStreetMap
- Alert data is fetched by GitHub Actions, not by your browser; selected coordinates never leave the browser

## Known limitations

- Individual target coordinates, type, speed, heading, and live movement are unavailable from the source
- Markers are oblast-centre references; a district alert far from the centre is still drawn at the centre
- Update latency depends on GitHub Actions scheduling (see Refresh behavior)
- Place search can fail independently; manual map selection remains available

## License

Application code is licensed under the MIT License. Data and third-party assets retain their stated licenses:

- OpenStreetMap tiles and reference coordinates: ODbL 1.0 / OpenStreetMap attribution
- Siren wrapper and upstream service: see the links and terms in [DATA_SOURCES.md](DATA_SOURCES.md)
