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
- Trajectories are drawn geodesically along the source `heading`; trends compare the same `id` between updates.
- Production CSP allows `connect-src https://mapa.ua`.

`map.ukrainianalarm.com` could not be reached (DNS failure) and is not used.

## Research: air objects over Russian territory (#35, 2026-12-21)

Question: is there a public, legally usable source that reports threats **before** they cross into Ukraine (launches
from Russian regions, occupied Crimea, the seas or Belarus; strategic-aviation and MiG-31K take-offs), so the map can
warn earlier? Nothing below was contacted with any user or owner data.

**Short answer:** no source has radar-grade positions over Russia. Every public "early" signal comes from Ukrainian
monitoring Telegram channels and the Air Force, as short text such as "☄ Вихід Курськ" (launch from Kursk) or "Зліт МіГ-31К"
(MiG-31K take-off). mapa.ua already turns those messages into structured data: `/current` objects carry a documented
**`from_zone`** launch zone (for example Russian regions, Crimea, Black Sea, Caspian Sea, `engels` and `shaykivka`
strategic-aviation bases, `mozyr` entry from Belarus). That is the cheapest and safest way to add early warning.

### 1. APIs

| Source | What it gives over Russia | Access / terms | Fit |
| --- | --- | --- | --- |
| [mapa.ua](https://mapa.ua/docs/) `/current` | `from_zone` launch zone per object; positions possibly outside Ukraine early in a flight (live check pending) | Already used; no key, CORS `*`; free key on request for large public use | **Best.** No new host, same data rules |
| mapa.ua `/countries` | Counts and events of drones/missiles entering 29 EU/neighbour countries (`ts`, `cc`, `n`, `kind`) | Same | Context only, not early warning |
| [UkraineAlarm](https://api.ukrainealarm.com/swagger/index.html) / Siren, [alerts.in.ua](https://alerts.in.ua/) | Ukrainian regions only (alert types `AIR`, `ARTILLERY`, …) | Key for the official APIs | No Russian data |
| [nakordoni.eu air alerts](https://nakordoni.eu/api/v1/docs.md?product=air-alerts) | Objects near a point: distance/bearing only, never coordinates; 1–3 min delayed | Bearer key, quota plans | No: needs a key and the user's point |
| [KONTUR](https://kontur.systems/en/faq/) | MiG-31K take-offs, ballistic launches "from Crimea or Russia" | Says it has a public API, but no public docs/terms found; paid tier (149 UAH/month) for extras | Ask the author before any use |
| ADS-B: [adsb.fi](https://github.com/adsbfi/opendata/blob/main/README.md) (`/v2/mil`, 1 req/s, personal non-commercial), [adsb.lol](https://github.com/adsblol/api) (no key yet), [OpenSky](https://openskynetwork.github.io/opensky-api/rest.html) | Aircraft that transmit ADS-B | Free with limits | **No.** Russian bombers, MiG-31K and drones fly with transponders off |
| AIS: [aisstream.io](https://aisstream.io/documentation) (free key, WebSocket) | Ships that transmit AIS | Free key (a secret, so needs a relay) | **No.** Black Sea Fleet missile carriers do not broadcast AIS |
| NASA FIRMS, Sentinel imagery | Fires/heat, images | Free key; hours to days of delay | **No.** After the fact, not early warning |
| NOTAMs (e.g. Russian missile-firing areas) | Planned closures | Free FAA NOTAM API key | **No.** Indirect, not real time |

### 2. Online maps (no reusable API found unless stated)

| Map | Early-warning content | Data origin |
| --- | --- | --- |
| [mapa.ua](https://mapa.ua/) | Launch zones, objects with trails | Monitoring channels + Air Force reconciliation |
| [KONTUR](https://kontur.systems/en/) | MiG-31K take-off and ballistic launch map | Regional monitoring channels; alerts from UkraineAlarm |
| [war-monitor.org](https://war-monitor.org/en/) (map of the "monitor" channel) | Launch exits, ballistic threats | Its own channel |
| [Air Alert app map](https://news.liga.net/en/war/news/a-map-showing-the-movement-of-russian-drones-and-missiles-has-appeared-in-the-air-alert-app) (Ajax) | Movement over Ukraine | Not stated |
| [DroneRadar](https://dev.ua/en/news/droneradar-1796802467) | Targets over Ukraine; ballistics only after the Air Force or ≥4 channels confirm | Several channels, shows how many confirmed |
| [shahmap.online](https://shahmap.online/en), [chaossignals.com](https://chaossignals.com/map/ukraine) | Targets over Ukraine only | Telegram parsing (chaossignals: 5 channels, every 15 min) |

### 3. Telegram channels (public; the upstream of every map above)

| Channel | Typical early-warning messages | Reliability |
| --- | --- | --- |
| [@kpszsu](https://t.me/kpszsu) — Air Force of Ukraine (official) | Tu-95MS/Tu-22M3/MiG-31K take-offs, ballistic threat, summaries | Official, slower, not per target |
| [@war_monitor](https://t.me/s/war_monitor) — "monitor" | "☄ Вихід Курськ / Брянськ", missile types and counts | Volunteer, fast, sometimes preliminary |
| [@eRadarrua](https://t.me/eRadarrua) — єРадар | Missiles, high-speed targets, drones | Volunteer |
| [@vanek_nikolaev](https://t.me/vanek_nikolaev) — Николаевский Ванёк | Fast reports, focus on the south and the Black Sea | Run by the Mykolaiv governor's team |
| [@deraketaua](https://t.me/s/deraketaua) — Де Ракета, [@monitoring_ua1](https://t.me/s/monitoring_ua1) | Aggregated launches and routes | Volunteer aggregators |
| [Belaruski Hajun](https://kyivindependent.com/belarusian-aircraft-shoots-at-shahed-drone) | Drones over Belarus (historic reports) | Opposition monitoring group; check if still active |

Messages are free text with emoji markers, relative times, and launch areas in Ukrainian grammar; there are no
coordinates. Using them directly would need: (a) the public web preview `t.me/s/<channel>` (no CORS, so a GitHub
Actions or relay fetch; the cron here is already sparse), or the Telegram API with a user account (a phone number, i.e.
personal data; a bot cannot read channels it does not administer); (b) a parser that maps area names to fixed reference
points, like the oblast-centre markers; and (c) the channel authors' consent to redistribute. Mis-parsing would break the
"never invent" rule. **Not recommended now.**

### 4. Russian-side maps and channels

They exist and are popular, but they track **Ukrainian drones over Russia**, not Russian launches toward Ukraine:

| Source | Content | Origin |
| --- | --- | --- |
| "Радар" Telegram network (main channel ≈1.2 M subscribers, [regional channels](https://www.e1.ru/text/world/2026/05/06/76404689/)), [@radar_plus_bpla](https://t.me/s/radar_plus_bpla) | "Опасность по БПЛА" by Russian region, waves heading to Moscow | Anonymous; often ahead of officials |
| [kartabpla.ru](https://kartabpla.ru/), [bpla911.com](https://bpla911.com/), [npz-tactical-map](https://npz-tactical-map.vercel.app/karta-bpla), "Карта БПЛА — радар онлайн" app | Map of drone/missile danger by region, airport restrictions; one-source / two-source / official status | Governors, МЧС, open sources; no API found |
| Official: "Говорит Росавиация", regional governors, МЧС, Radar.NF (Народный фронт) | Airspace restrictions ("Ковёр"), drone danger | Official |

Russian sources do not report their own launches in real time: launch sites and the take-off of strategic aviation are
military information, and Russian regions fine people for posting strike information, with a bill for up to five years
in prison in progress ([Irish Times](https://www.irishtimes.com/world/europe/2026/11/27/russia-to-criminalise-sharing-information-about-ukrainian-strikes/),
[Meduza](https://meduza.io/en/news/2026/12/14/days-after-putin-balked-at-jailing-people-for-posting-footage-of-ukrainian-drone-strikes-russian-lawmakers-reportedly-put-off-a-bill-that-would-do-just-that-with-prison-terms-of-up-to-five-years)).
Launch videos posted by Russian military bloggers appear only after the fact. **Not useful for #35.**

### Recommendation

1. Use mapa.ua `from_zone`: show "launched from: Kursk region / Black Sea / Engels (strategic aviation) …" in the
   tables and popups, and a short "launches reported" list in the status area. Draw nothing at a zone unless the source
   gives coordinates; if `/current` includes objects positioned over Russia or the sea, they already render.
2. Verify against live data first (how often `from_zone` is filled; any coordinates outside Ukraine). This is the
   open check from the issue.
3. Keep ADS-B, AIS, satellites and NOTAMs out: they do not see these threats in time.
4. Revisit Telegram parsing or a KONTUR integration only with a relay and the authors' permission (owner's decision).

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
