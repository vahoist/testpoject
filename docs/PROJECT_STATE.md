# Project state and handoff

Read this first when resuming work. It records what exists, why, how to verify it, and what is open.
Keep it current: update it in the same PR as any change to architecture, sources, workflow, or open issues.

_Last updated: 2026-12-27 (launch zones, time to the point, ballistic warning; no distance over Russia, #35)._

## 1. What the app is

Static Vite + React 19 + TypeScript PWA with a Leaflet map, deployed to GitHub Pages:
https://vahoist.github.io/testpoject/ (repo `vahoist/testpoject`, production branch `master`).
Product requirements: [instructions/instructions.md](../instructions/instructions.md). Purpose of the repo for the owner:
learning modern AI-agent development workflows.

Two data layers, both shown on one map and in two tables:

| Layer | Source | Path to browser | Refresh | Freshness rule |
| --- | --- | --- | --- | --- |
| Air objects (drones, missiles, bombs) | mapa.ua `GET /api/v1/current` | Browser fetches directly (CORS `*`, no key) | 15 s default (10–300) | Per object from `last_seen`: shown for 60 min (colour by age: <5, 5–15, 15–60 min); feed stale if `ts` > 5 min |
| Regional alerts | Siren `/api/v3/alerts` + `/regions` | GitHub Actions cron → `alert-snapshot.json` on Pages (Siren has no CORS) | page polls 5 min (1–15) | Snapshot stale 15 min after `fetchedAt` |

## 2. Non-negotiable data rules

- Never invent positions, types, headings, timestamps, or source status. Unknown stays unknown.
- mapa.ua data is **approximate, open-source-derived** (Telegram monitoring messages), not official — label it so everywhere.
- Show mapa.ua objects whose `last_seen` is within the last 60 minutes, in all four statuses. `active` objects are coloured
  by report age; `eliminated` (shot down), `lost` and `hit_target` are grey, labelled, and can be hidden with a toggle.
  Older reports, unknown statuses and reports without a valid time are excluded and counted.
- Labels come from `subkind` when it is more specific (e.g. Banderol is reported as `kind: drone_jet`); the icon
  category always comes from `kind`. Trails are drawn only from source `trail` points (no interpolation).
- Trajectories only along a source-provided `heading`; trends only for `locationKind: 'target'` with the same `id`.
  A trend compares the target's previous and current positions, both measured from the current selected point, so it shows
  the target's movement and never the user's.
- The time to the selected point is shown only for `active`, non-ballistic objects reported in the last 5 minutes whose source
  heading is within 20° of the point (`ARRIVAL_ESTIMATE` in `config.ts`), rounded, and labelled as an estimate that ignores
  air defence. Missing speed or heading means no estimate.
- Ballistic missiles (by kind or subkind) never get a trajectory, a trail or a time; active ones reported in the last 15 minutes say
  "go to shelter now".
- Launch zones are source text (`from_zone`), never a position. Never use map.ukrainealarm.com: its terms forbid collecting
  target data ([DATA_SOURCES.md](../DATA_SOURCES.md#official-air-alert-map-checked-2026-12-27-not-used)).
- The device location is requested only when "My location" is pressed, kept in memory only, and never stored or sent to any
  service. Always show its accuracy and age: browsers do not say whether it comes from GPS, Wi-Fi or the IP address.
- Regional alerts are drawn as **whole oblast shapes** (whole oblast vs part of it), never as target positions.
  District/community alerts colour their parent oblast as "part"; nothing finer is drawn.
- Objects positioned over Russia are shown but never get a distance, trend or "nearest" (owner decision, #35).
  Crimea and other occupied areas count as Ukraine; seas are not Russia.
- Never call mapa.ua `/nearby` or push endpoints: they would send the user's point to a third party. Distances are computed in the browser.
- A failed fetch keeps the last valid data, marks it unavailable/stale, and never substitutes data.

## 3. Code map

```
src/
  sources/   adapter.ts (SourceAdapter interface) · mapa.ts (air objects) · siren.ts (regional snapshot)
             regions.ts (oblast names/reference coords by UkraineAlarm State ID)
  lib/       distance (haversine) · geodesic (circle, destinationPoint, initialBearing) · arrival (time to the point, shelter rule) · trajectory · trends · freshness
             retry (bounded retry + poll backoff) · signals (AbortSignal fallbacks for old Safari) · snapshot (merge)
             regionAlerts (aggregate alerts per oblast: whole/part, air or other)
             territory (isOverRussia: point-in-polygon on the Russia outline)
             liveLocation (GPS noise filter, accuracy and error texts)
             placeSearch (offline settlement index: KMU-2010 transliteration, normalisation, ranking; lazy loader)
  hooks/     useAlertFeed (polling: no overlap, pause when hidden, backoff, offline) · useDistanceRows (distances,
             trends, sorting) · usePersistentState (localStorage, validated) · useNow (ticking clock)
             useLiveLocation (watchPosition on/off, lost signal, errors; keeps the last position if permission is withdrawn)
             useMediaQuery (MOBILE_QUERY: keep it equal to the small-screen block in styles.css)
  components/ AlertMap (polygons, icons, trails) · TargetsPanel (overlay / mobile sheet) · AirObjectTable (full table)
             MapControls (Layers, Settings) · AlertsChip (accessible region list) · StatusCard (refresh + deploy info)
             PointChip (selected point: radius on/off + km field, clear; accuracy and age while following the device)
             LocateButton (follow the device position) · RadiusPrompt (asked once, localStorage `radius-asked`)
             Disclaimer (approximate-data bar: collapses to one line, never disappears; holds the Hide/Show header button)
             Legend · AirIcon · PlaceSearch (ARIA combobox: local suggestions, Find → settlements + Nominatim list, Refresh) · symbols (SVG icon set, tones) · format
  data/      oblasts.geo.json (27 simplified oblast shapes, geoBoundaries/OSM ODbL; lazily loaded)
             places.json (29,645 settlements: name, category, oblast, raion, centre, hromada only for repeated names;
             KATOTTG + OSM via ua-geo, ODbL; lazily loaded on first focus of the search field, ≈385 KB gzip, precached)
             russia.geo.json (Russia west of 60°E, Natural Earth Ukrainian view, public domain; distance rule only, not drawn)
  config.ts  all user-facing limits/defaults
scripts/     fetch-alert-snapshot.mjs + snapshot-lib.mjs (Actions) · verify-pages-output.mjs (dist checks incl. CSP)
             build-oblast-geojson.mjs (one-off: geoBoundaries UKR ADM1 → src/data/oblasts.geo.json)
             build-places.mjs (one-off: ua-geo katottg.csv at a pinned commit → src/data/places.json)
             build-russia-outline.mjs (one-off: Natural Earth ne_10m_admin_0_countries_ukr → src/data/russia.geo.json)
tests/       app.spec.ts (Playwright e2e, desktop + Pixel 7; mapa.ua and the snapshot are always mocked)
docs/        PROJECT_STATE.md (this file) · UI_DESIGN.md (UI design, implemented) · ui-mockup.html (offline mockup, sample data)
             images/ (mockup screenshots; issues/ = expected-result mockups linked from GitHub issues) — not part of the build
```

Build info: `vite.config.ts` defines `__BUILD_TIME__` and `__COMMIT_SHA__` (`GITHUB_SHA`, `local` outside CI).

Security: production CSP is injected at build time in `vite.config.ts` (`connect-src` = self, Nominatim, mapa.ua). Adding a
new external host requires updating it, or requests fail silently in production only.

## 4. Local environment (owner's machine) — gotchas

- Windows 11 host; the repo lives in WSL (`\\wsl$\Ubuntu\home\vahoi\projects\testpoject\testpoject`).
- **Node is not installed on the host.** Run everything in Docker inside WSL:
  - Node: `node:22-bookworm`; Playwright: `mcr.microsoft.com/playwright:v1.66.0-noble` (must match `@playwright/test`).
  - Mount the repo, run as the WSL user (`--user $(id -u):$(id -g) -e HOME=/tmp`), `--network host`.
- **Quoting:** PowerShell → `wsl` → `bash -c "..."` mangles quotes and pipes. Put commands in a script file and run
  `wsl -d Ubuntu -- bash /mnt/c/.../script.sh`.
- Git runs on Windows (`core.autocrlf=true`), so files in the working tree may have CRLF after checkout; regex/sed
  multi-line edits can fail — prefer exact-string edits.
- GitHub CLI: `C:\Program Files\GitHub CLI\gh.exe` (not on PATH in older shells), authenticated as `vahoist`.
  Git push works over SSH from Windows Git.

## 5. Workflow and verification

Branch → PR → CI → review (fix) → merge → check the deploy and the live site. Never push to `master` directly.

1. `npm run lint && npm test && npm run build && npm run verify:pages` (unit tests cover `src/` and `scripts/`).
2. `npm run test:e2e` (Playwright, starts `vite preview` on :4173).
3. Live smoke test before/after merge: `npm run snapshot && npm run build`, then a throwaway Playwright spec without
   route mocks against `./` (local) or `https://vahoist.github.io/testpoject/` (prod). Check: status pills, object counts,
   no console errors (CSP violations appear there), no horizontal overflow on Pixel 7. Delete the spec afterwards.
4. CI (`.github/workflows/ci.yml`) runs all of the above on PRs. Deploy (`deploy.yml`) runs on `master` pushes, manual
   dispatch, and cron `*/5`; scheduled runs skip lint/tests.
5. After merge: `gh run watch` the deploy, then run the prod smoke test.

## 6. Open issues and backlog

- **UI redesign:** [UI_DESIGN.md](UI_DESIGN.md) steps A–D are implemented. Possible follow-ups: a type filter and
  a timeline like mapa.ua.
- **Mobile layout (#33):** the mobile layout applies at `max-width: 760px` **or** `max-height: 500px`; landscape phones
  get the target list as a right side panel. Map overlays have fixed positions; the e2e test
  "mobile W×H: … do not overlap" checks 360×640, 412×915, 640×360 and 915×412. Moving or adding an overlay means
  updating `MOBILE_OVERLAYS` in `tests/app.spec.ts`.
- **My location:** Playwright simulates the position; real GPS (Android, iPhone, installed app) still needs a check by hand.
  Browsers normally pause updates while the page is hidden. Following is not resumed after a reload. Only moves of 10 m or
  more move the point (`LIVE_LOCATION` in `config.ts`). `FitPoint` and
  `PanPopupIntoView` in `AlertMap.tsx` measure the overlays by class name (popups open clear of them; Leaflet's autoPan is off).
- **Launch zones:** `from_zone` is confirmed by the mapa.ua docs and by one saved live sample (2026-12-20), not by a check
  during an attack: mapa.ua is not reachable from the cloud environment. Check on the live site how often it is filled in.
- **Hideable sections (#44):** disclaimer, header, legend, status card and the full table are stored in localStorage as
  `section-disclaimer`, `-header`, `-legend`, `-status`, `-air-table`. Closed sections must still show the "approximate"
  label and any stale/unavailable/offline state. Anything that resizes the map without a window resize relies on
  `MapResizeHandler` in `AlertMap.tsx`. #30 (remember the hidden targets list) should follow the same pattern.
- **Cron is sparse.** The `*/5` schedule first fired at 2026-12-20 14:47 UTC and runs far less often than every 5 minutes; regional alerts can be much older than 5 minutes, which the UI shows via the fetch time and the
  15-minute stale rule. Check `gh run list --workflow deploy.yml --event schedule`. Fix options if it stays too sparse:
  an external free pinger calling `workflow_dispatch`, or a small relay (needs the owner's approval of any provider;
  no paid services without approval).
- **mapa.ua terms:** personal/open-data use is free without a key; a large-scale public site should request a free key
  (contact on https://mapa.ua/docs/). Not requested yet — owner's decision.
- **mapa.ua freshness:** most `active` objects are reported tens of minutes to hours ago; only a few are fresh at any time.
  Possible improvement: use `trail` (timestamped points) to show the true time of the latest position.
- `/current` is ~200 KB per poll (trails included); at 15 s that is ~50 MB/hour per visible tab. Polling pauses when hidden.
- Dependabot: one grouped PR per ecosystem per month, majors ignored. ESLint 10 and TypeScript 7 were blocked by peer
  ranges of `eslint-plugin-react-hooks@5` and `typescript-eslint@8`; upgrade manually when those support them.
- **Place search:** suggestions cover settlements only (no streets/landmarks, no Russian spellings such as "Харьков";
  Find covers those). 117 groups of settlements share name, category, raion and hromada (real, e.g. two Білоусове in
  Великоолександрівська громада); the list then shows their coordinates. Nominatim matches whole words, so Find with a
  partial name returns loose matches: they are listed under the settlements, never instead of them. Refresh `places.json` with `scripts/build-places.mjs` about yearly (renamings). The PWA precache is
  ≈2 MB, close to Workbox's 2 MiB per-file limit only for the places chunk (≈1.47 MB raw).
- **Early warning (#35):** research in [DATA_SOURCES.md](../DATA_SOURCES.md#research-air-objects-over-russian-territory-35-2026-12-21).
  No radar-grade source exists; mapa.ua `from_zone` launch zones are now shown (see "Launch zones" above). ADS-B, AIS
  are not recommended. Owner also wants to see what happens
  over Russia: Russian-side channels/maps report Ukrainian drones by region only, with no API; a region-level Russia
  layer via an Actions snapshot of chosen Telegram sources is possible (owner picks sources).
- PWA icon is a single SVG; PNG icons (192/512) would improve install prompts on some platforms.

## 7. Decision log

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-18 | Static Pages + Actions snapshot for Siren | Siren has no CORS; no secrets or paid hosting needed |
| 2026-12-20 | Staleness from fetch time, not alert start | Long-running alerts were all flagged stale |
| 2026-12-20 | `dist/` not committed; CI on PRs; Node 22 | Reproducible builds; master build had been broken unnoticed |
| 2026-12-20 | Add mapa.ua as the air-object layer | Only source with per-object position/heading; CORS open, no key |
| 2026-12-20 | Only `active` mapa.ua objects; stale hidden by default | Avoid showing interceptions/impacts and presenting old positions as current |
| 2026-12-20 | Approved UI redesign ([UI_DESIGN.md](UI_DESIGN.md)), not yet implemented | Owner wants map-first layout, regions on the map, more targets like mapa.ua |
| 2026-12-20 | Last hour incl. grey shot-down/lost; colour = report age (step A shipped) | Owner decision; supersedes the "only active" row |
| 2026-12-20 | Next UI: remove the regional-alerts table; coloured oblast polygons instead | Owner decision; accessible list via the alerts chip |
| 2026-12-20 | Map-first layout shipped (steps B–D); oblast shapes from geoBoundaries (OSM, ODbL 1.0) | Matches the approved mockup; licence verified, attribution in the footer |
| 2026-12-21 | Suggestions from a bundled list of all settlements (KATOTTG + OSM via ua-geo), not a typeahead service | Owner chose all settlements; Nominatim forbids autocomplete; no key, no new host, works offline |
| 2026-12-21 | Search is an ARIA combobox; Find lists up to 5 Nominatim results instead of taking the first | #29; same-named villages need a choice, and Find stays a single user-triggered request |
| 2026-12-21 | Objects over Russia get no distance; Russia outline from Natural Earth (Ukrainian view) | Owner wants to see events over Russia without them affecting distances (#35) |
| 2026-12-26 | Phones: one-line header, collapsed disclaimer, short status line (deploy time in the ⚙ drawer on portrait phones) | #33; mockup in the issue, overlaps checked by bounding boxes in e2e |
| 2026-12-26 | Find lists the settlement suggestions first, then Nominatim results (duplicates within 2 km dropped); identical rows show coordinates | #41; Find with a partial name replaced good suggestions with one unrelated OSM hit |
| 2026-12-26 | Five page sections can be hidden; the disclaimer only collapses, and the header button lives in that bar | #44, covers #31; the label must stay visible, so the bar is the one place that is always there |
| 2026-12-27 | "My location" follows the device (near real time); the radius question appears once; trends measured from the current point | Owner chose live tracking; the old rule reset the trends at every move of the point |
| 2026-12-27 | Time to the point only for reports under 5 min and headings within 20°; the report's age is subtracted | Older positions and other directions would give a false time; the owner asked for fresh targets heading to the point |
| 2026-12-27 | "Go to shelter now" for ballistic missiles only while the report is under 15 min old | A ballistic flight lasts minutes; a permanent message would be ignored |
