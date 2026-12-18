# Ukraine Air Alert Map

A public Progressive Web App for viewing public regional air-alert status in Ukraine.

**Live application:** https://vahoist.github.io/testpoject/

> **Warning:** This app is informational only and is not a substitute for official alerts or emergency instructions. Public sources do not provide verified coordinates for individual air targets.

![Deployment](https://github.com/vahoist/testpoject/actions/workflows/deploy.yml/badge.svg)

## Supported features

- Responsive Leaflet/OpenStreetMap view centered on Ukraine
- Manual point selection and clear/change controls
- Place search through public Nominatim
- Selected-point radius circle with persisted settings
- Optional kilometer scale
- Regional alert table and distance to administrative center references
- Configurable refresh interval (10-300 seconds; default 15)
- Manual refresh, stale/error/offline states, and PWA installation

## Data source and limitation

The primary adapter uses the public Siren wrapper for UkraineAlarm:

- Service: https://siren.pp.ua/api/v3/alerts
- Wrapper source: https://github.com/PaulAnnekov/uasiren
- Upstream API: https://api.ukrainealarm.com/swagger/index.html
- Wrapper limit: 50 requests per minute from an IP

The source provides regional alert status, not verified individual target coordinates, target identity, or target direction. The supplied browser capture shows the alert request failing, consistent with a CORS restriction; the UI explicitly reports source unavailability instead of fabricating data. The app therefore:

- Does not draw target markers when coordinates are unavailable
- Displays administrative region-reference markers only
- Calls them `Air alert region`, never individual targets
- Does not calculate or draw trajectories
- Does not represent region-reference distances as target distances
- Does not use unverified proxies or hidden API keys

See [DATA_SOURCES.md](DATA_SOURCES.md) for attribution and research details.

## Refresh behavior

GitHub Actions fetches the public alert source about every 5 minutes and publishes a same-origin JSON snapshot with the site. The browser checks that snapshot every 5 minutes by default (configurable from 1 to 15 minutes) and pauses while hidden. The browser no longer calls the upstream API directly, avoiding its CORS restriction. Scheduled Actions can be delayed or skipped, so the UI reports snapshot timestamps and marks old data stale. An upstream fetch failure is published as unavailable rather than being presented as live.

## Local development

```sh
npm install
npm run dev
```

## Checks

```sh
npm run lint
npm run test
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
```

## Deployment

The GitHub Actions workflow `.github/workflows/deploy.yml` validates pull requests and the `master` branch. It installs dependencies from `package-lock.json`, lint-checks and tests, builds the Vite app, and deploys `dist/` to GitHub Pages.

In repository settings, enable **Pages → Build and deployment → GitHub Actions**. The production branch is `master`.

The app is configured with the repository base path `/testpoject/`.

The generated production output is also checked into `dist/`. After changing application files, run `npm run build` and commit the regenerated `dist/` output along with the source changes.

## PWA installation

On supported browsers, use the browser menu and choose **Install app** or **Add to Home Screen**. Offline use shows an offline fallback and cached app assets; stale or unavailable live alert data is never presented as current.

## Privacy and security

- No analytics or personal-data collection
- No API keys are used or committed
- Place searches are sent to public Nominatim/OpenStreetMap and should be considered subject to Nominatim usage terms
- Map tiles are public OpenStreetMap tile requests
- Alert status requests are sent to Siren
- The app does not send selected coordinates to a source; they remain in the browser

## Known limitations

- Individual target coordinates, type, speed, heading, and live movement are unavailable from the selected source
- Place search can fail independently and manual map selection remains available
- Public wrapper availability and CORS behavior may limit browser access
- Nominatim, Siren, and OSM usage policies and rate limits apply

## License

Application code is licensed under the MIT License. Data and third-party assets retain their stated licenses:

- OpenStreetMap tiles and derived region-reference data: ODbL/OpenStreetMap attribution
- Siren wrapper and upstream service: follow the links and terms in `DATA_SOURCES.md`
