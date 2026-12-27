# Data sources and licensing

The app uses two sources: **mapa.ua** for approximate air objects (see [mapa.ua API](#mapaua-api-checked-2026-12-20)) and
**Siren** for regional alerts (below).

## Regional alerts: Siren

**Siren public Ukraine alarm wrapper**

- URL: https://siren.pp.ua/api/v3/alerts
- Project: https://github.com/PaulAnnekov/uasiren
- Upstream: https://api.ukrainealarm.com/swagger/index.html

The wrapper is a public HTTP adapter around an official/established alert API. It reports active regional alarms. It has a documented limit of 50 requests per minute per IP. The repository does not publish a source-data license in the wrapper documentation, so the app does not claim a more permissive status than usage is stated to allow.

This source does **not** provide individual target coordinates, target types, speed, heading, or stable target identity, so it is drawn only as coloured oblast shapes. Individual air objects come from mapa.ua.

The browser cannot request this endpoint directly because the service does not return an `Access-Control-Allow-Origin` header for the Pages origin (verified 2026-12-20). GitHub Actions fetches `/api/v3/alerts` and `/api/v3/regions` on a five-minute schedule and publishes a same-origin static JSON snapshot (schema version 2: `fetchedAt`, `lastAttemptAt`, `error`, raw `records`, and a minimal `stateByRegionId` map) with the site. This avoids browser CORS and requires no API key. Scheduled workflows may be delayed or skipped; the app shows the fetch timestamp and marks data stale 15 minutes after `fetchedAt`. If a fetch fails, the previously published valid records are kept with their original `fetchedAt` and the error is published alongside them; with no previous valid data, an explicit unavailable snapshot is published. Nothing is fabricated.

### Response schema (verified against live data, 2026-12-20)

Each alert record has `regionId`, `regionType` (`State` / `District` / `Community`), `regionName` (Ukrainian), `regionEngName` (may be empty), `lastUpdate`, and `activeAlerts[]` with `type` (`AIR`, `ARTILLERY`, `URBAN_FIGHTS`, …). `lastUpdate` is the time of the last status change, not a freshness indicator: some alerts have been active since 2022. The `/regions` tree maps every district and community to its State-level region; region ID `0` is a test region and is ignored.

## Evaluated sources

| Source | Data | Access | Browser CORS | Used |
| --- | --- | --- | --- | --- |
| [Siren](https://github.com/PaulAnnekov/uasiren) | Regional alerts (oblast/district/community) | No key, 50 req/min/IP | No | **Yes** (via Actions snapshot) |
| [UkraineAlarm API](https://api.ukrainealarm.com/swagger/index.html) | Regional alerts, history (the upstream behind Siren) | API key on request | Not verified | No (key cannot be kept secret in a static site) |
| [alerts.in.ua](https://devs.alerts.in.ua/) | Regional alerts, history | App token on request | Not verified | No (same reason) |
| [Air Alert map](https://map.ukrainealarm.com) | Regional alerts; air targets | Targets need a Diia sign-in; collecting or distributing target data is forbidden | Not checked | **No** (terms) |
| [mapa.ua](https://mapa.ua/docs/) | **Individual air objects** (drones, missiles, bombs): position, heading, speed, trail, predicted position, target city, status | No key; open for personal and open-data/OSINT use; key requested for large-scale public or commercial use | **Yes** (`*`) | **Yes** (browser, `/current` only) |

### mapa.ua API (checked 2026-12-20)

Documentation: https://mapa.ua/docs/ — base URL `https://mapa.ua/api/v1`, JSON, no authentication.

**Accessibility (verified with live requests):** `GET /current`, `/attacks`, `/geo/cities` return HTTP 200 in ~0.3 s with
`Access-Control-Allow-Origin: *` (preflight OK), so a static Pages app can call it directly from the browser. Responses are
behind Cloudflare with `max-age=5`. `/current` was ~216 KB (trails included). The docs say Cloudflare may block heavy
automated use and offer a free key for that case.

**What `/current` returned:** an active attack with 147 objects (69 piston drones, 64 jet drones, 10 bombs, 4 FPV),
every one with `lat`/`lon` and `heading`, plus `speed_kmh`, `trail` (`[lon, lat, unix]`), `predicted_lat/lon`, `to_city`,
`first_seen`/`last_seen`, stable `id`, and `status` (`active`, `lost`, `eliminated`, `hit_target`).

**Limitations that matter for this app:**
- **Not official and approximate.** The docs state the data is "approximate and based on the analysis of open sources":
  positions are derived from monitoring-channel messages (object titles are the Ukrainian message text), not radar.
- **Per-object freshness differs from feed freshness.** The feed `ts` was 13 s old, but `active` objects were last reported
  21–231 min earlier (median 91 min). Using this app's 15-minute rule per object (`last_seen`), all of them were stale.
- **Terms.** Personal and open-data/OSINT use is allowed without a key; a large-scale public site should request a (usually
  free) key. Get the owner's agreement on the key and attribution before publishing.
- **Privacy.** `/nearby?lat&lon` and the push endpoints would send the user's selected point to mapa.ua; the instructions
  forbid sending it to an unapproved third party. Use `/current` and compute distances in the browser.
- **Sensitive content.** `eliminated`/`hit_target` statuses relate to interceptions and impacts; consider showing only
  `active` objects.

**How the app uses it** (`src/sources/mapa.ts`): this is the only checked source that supplies target coordinates, type,
timestamp, stable identity, and direction, so it powers the target markers, distance trends, and trajectories.
- Browser polls `/current` every 15 s by default (10–300 s), with no custom headers (no CORS preflight), no cookies, no referrer.
- Objects whose `last_seen` is within the last 60 minutes are kept in all four statuses; older ones are counted as
  "older reports not shown". Active objects are coloured by report age; shot-down, lost and hit objects are grey.
- Type labels come from the source `subkind` when it is more specific (`banderol`, `x101`, `kalibr`, …; live data
  reports Banderol as `kind: drone_jet`), otherwise from `kind`; unknown codes show as "Unclassified (source code …)".
- `trail` points (`[lon, lat, unix_ts]`) inside the window are drawn as a dashed line; nothing is interpolated.
- Trajectories are drawn geodesically along the source `heading` (never for ballistic missiles); trends compare the same `id` between updates.
- Production CSP allows `connect-src https://mapa.ua`.

- `from_zone` (launch zone) is shown as text in the popup and the table, and never drawn as a position. The docs list 25
  codes (checked 2026-12-27), including `unknown`; a code missing from the list is shown as it is. The only live evidence
  is `tot_zap` in the sample saved from `/current` on 2026-12-20: how often the field is filled in has not been checked.
- **Time to the selected point** is computed in the browser: distance ÷ `speed_kmh`, minus the age of the report. Only for
  `active` objects reported in the last 5 minutes whose `heading` is within 20° of the direction to the point. It is
  rounded and labelled as an estimate that ignores air defence and turns. The docs give one approximate speed per type,
  and the examples match it, so treat `speed_kmh` as typical for the type and not as a measurement.
- **Ballistic missiles** (`missile_ballistic` or subkind `ballistic`) get no trajectory, no trail and no time estimate. While the
  object is `active` and was reported in the last 15 minutes, the app says "go to shelter now" instead.

### Official Air Alert map (checked 2026-12-27, not used)

[map.ukrainealarm.com](https://map.ukrainealarm.com) is the map of the official "Повітряна тривога" (Air Alert) app. (An
earlier version of this file named a wrong host, `map.ukrainianalarm.com`, which does not exist in DNS.) Regional alerts
are open there, but targets need a sign-in through Diia. The page says that by using the map you agree not to collect or
distribute target data in any way, including by automated means, and that breaking this can end your access. **The app
does not use it**: no requests, no scraping, no copied data.

## Oblast shapes and reference names

Oblast polygons come from [geoBoundaries](https://www.geoboundaries.org/) UKR ADM1 (gbOpen), derived from OpenStreetMap and licensed **ODbL 1.0** (attribution: © OpenStreetMap contributors, via geoBoundaries). `scripts/build-oblast-geojson.mjs` simplified them once into `src/data/oblasts.geo.json`, keyed by UkraineAlarm State ID. Districts and communities colour their parent oblast via the `/regions` tree. Oblast names and administrative-centre coordinates in `src/sources/regions.ts` are references only, not target locations.

- Administrative register: Ukrainian KATOTTG, published by the Ministry for Communities and Territories Development
- Register/geometry project: https://github.com/alexbabintsev/ua-geo
- OpenStreetMap: https://www.openstreetmap.org/copyright
- Derived boundaries and centre points: ODbL 1.0

The `ua-geo` code itself is MIT; the data has separate ODbL/official open-data terms.

## Settlements for place-search suggestions

`src/data/places.json` lists 29,645 Ukrainian settlements (462 cities, 1,975 selyshche, 27,208 villages) with their raion,
oblast and a centre point (plus the hromada for the 2,868 settlements whose name repeats inside their raion), for search-as-you-type suggestions (#29; research in #36). It is built once by
`scripts/build-places.mjs` from [ua-geo](https://github.com/alexbabintsev/ua-geo) `data/out/katottg.csv` at commit
`d37d5e9` (checked 2026-12-21).

- Names and hierarchy: the official KATOTTG register (Ministry for Communities and Territories Development of Ukraine), Ukrainian only
- Centre points: OpenStreetMap via ua-geo, **ODbL 1.0** (© OpenStreetMap contributors); the derived list is shared under the same licence
- 58 register entries without coordinates (almost all in Crimea) are left out; nothing is guessed
- Points are polygon centres or single OSM nodes: good for choosing a reference point, not exact addresses
- The public Nominatim server forbids autocomplete, so suggestions come only from this local list; nothing is sent while typing

## Map tiles

- OpenStreetMap standard tiles: https://www.openstreetmap.org/copyright
- Required attribution is included by Leaflet and in the application footer

## Geocoding

- Nominatim public search: https://nominatim.openstreetmap.org/
- Policy: https://operations.osmfoundation.org/policies/nominatim/

Search text is sent to Nominatim only when the user presses Find (one request, `limit=5`, results listed to choose from). Suggestions while typing come from the local settlements list above, because the policy forbids autocomplete. Selected map coordinates are not sent.

## Hosting

- GitHub Pages (free for public repositories: 1 GB site, soft 100 GB/month bandwidth) is published by GitHub Actions from
  `master`. Codespaces is a development environment, not production hosting.
- No paid services, API keys, or third-party CORS proxies are configured.
- A static site cannot keep a secret: anything in a Vite build (including `VITE_*` variables) is public.

**When a backend becomes necessary:** a source that needs a secret key (UkraineAlarm, alerts.in.ua), lower latency than
GitHub's best-effort cron (scheduled runs can be delayed or skipped), or server-side caching/rate coordination. Then add a
small relay (poll the source, validate, keep the last good state, push to browsers via Server-Sent Events) and keep the
static app on Pages. Choose the provider deliberately: check cost, secret storage, uptime, and privacy first.

References: [Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits),
[Actions billing](https://docs.github.com/en/actions/concepts/billing-and-usage).
