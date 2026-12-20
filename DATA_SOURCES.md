# Data sources and licensing

## Primary data source

**Siren public Ukraine alarm wrapper**

- URL: https://siren.pp.ua/api/v3/alerts
- Project: https://github.com/PaulAnnekov/uasiren
- Upstream: https://api.ukrainealarm.com/swagger/index.html

The wrapper is a public HTTP adapter around an official/established alert API. It reports active regional alarms. It has a documented limit of 50 requests per minute per IP. The repository does not publish a source-data license in the wrapper documentation, so the app does not claim a more permissive status than usage is stated to allow.

The source does **not** provide individual target coordinates, target types, speed, heading, or stable target identity. The app intentionally omits target markers. Regional alert status is shown instead.

The browser cannot request this endpoint directly because the service does not return an `Access-Control-Allow-Origin` header for the Pages origin (verified 2026-12-20). GitHub Actions fetches `/api/v3/alerts` and `/api/v3/regions` on a five-minute schedule and publishes a same-origin static JSON snapshot (schema version 2: `fetchedAt`, `lastAttemptAt`, `error`, raw `records`, and a minimal `stateByRegionId` map) with the site. This avoids browser CORS and requires no API key. Scheduled workflows may be delayed or skipped; the app shows the fetch timestamp and marks data stale 15 minutes after `fetchedAt`. If a fetch fails, the previously published valid records are kept with their original `fetchedAt` and the error is published alongside them; with no previous valid data, an explicit unavailable snapshot is published. Nothing is fabricated.

### Response schema (verified against live data, 2026-12-20)

Each alert record has `regionId`, `regionType` (`State` / `District` / `Community`), `regionName` (Ukrainian), `regionEngName` (may be empty), `lastUpdate`, and `activeAlerts[]` with `type` (`AIR`, `ARTILLERY`, `URBAN_FIGHTS`, …). `lastUpdate` is the time of the last status change, not a freshness indicator: some alerts have been active since 2022. The `/regions` tree maps every district and community to its State-level region; region ID `0` is a test region and is ignored.

## Other requested APIs

- `api.ukrainealarm.com` is the official API documented by UkraineAlarm. The public client documentation requires an API key; no key is embedded in this static app.
- `alerts.in.ua` also documents API access through a request/token flow. The anonymous browser endpoint, CORS behavior, and licensing could not be verified from this environment.
- `map.ukrainianalarm.com` could not be reached from this environment because public DNS resolution failed. No documented, anonymous, browser-readable API or terms could be confirmed, so it is not used.

No verified no-registration, browser-readable source providing individual air-target positions was identified. Public regional-alert APIs are not substitutes for such a source.

## Regional reference locations

Administrative-centre coordinates (keyed by UkraineAlarm State-level region ID in `src/sources/regions.ts`) are used only as map references for active regions. Districts and communities are drawn at their oblast centre via the `/regions` tree. They are not target locations.

- Administrative register: Ukrainian KATOTTG, published by the Ministry for Communities and Territories Development
- Register/geometry project: https://github.com/alexbabintsev/ua-geo
- OpenStreetMap: https://www.openstreetmap.org/copyright
- Derived boundaries and centre points: ODbL 1.0

The `ua-geo` code itself is MIT; the data has separate ODbL/official open-data terms.

## Map tiles

- OpenStreetMap standard tiles: https://www.openstreetmap.org/copyright
- Required attribution is included by Leaflet and in the application footer

## Geocoding

- Nominatim public search: https://nominatim.openstreetmap.org/
- Policy: https://operations.osmfoundation.org/policies/nominatim/

Search queries are sent to Nominatim only after the user submits the place-search form. Selected map coordinates are not sent.

## Repository hosting and runtime

- GitHub Pages is configured to publish via GitHub Actions from the `master` branch.
- The deploy workflow builds the static app and publishes `dist/`; Codespaces is not used as production hosting.
- No paid services, API keys, or third-party CORS proxies are configured.
