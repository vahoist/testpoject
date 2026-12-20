# Research solution: hosting and data source

Research date: 2026-12-18

## Recommendation

Keep the current application as a static Vite/React PWA and publish it with GitHub Pages through GitHub Actions. For this public, informational app, GitHub Free is a reasonable fit while the repository remains public and traffic stays within Pages' published limits. GitHub documents Pages availability on Free for public repositories, a 1 GB published-site limit, a soft 100 GB/month bandwidth limit, and a soft 10-builds/hour limit (the latter does not apply to custom Actions publishing). Standard hosted Actions runners are free for public repositories.

GitHub Codespaces is useful for development, not production hosting. Pages is static hosting, so it cannot safely keep a private API token or provide a persistent API relay. If a future source requires a secret, add a small serverless/backend service only after confirming its operational cost, secret storage, rate limits, CORS behavior, privacy terms, and uptime expectations. Do not put a private key in Vite environment variables: values included in a browser build are public.

## Source research

The available, documented sources located in this review provide regional alert status and/or alert history, not verified positions of individual airborne targets:

| Source | What documentation supports | Token / limits | Suitability |
| --- | --- | --- | --- |
| [UkraineAlarm API client documentation](https://github.com/UkraineAlarm/UkraineAlarm-python/blob/master/docs/AlertsApi.md) | Active regions, status per region, latest 25 regional alerts, and region history. The documented alerts endpoints return `AlertRegionModel` or regional history. No target coordinates, target identity, or direction are documented. | `Authorization` token shown in the client docs. | Best authoritative primary reference for regional alert status if a safely hosted token is available. Not an individual-target feed. |
| [Siren public wrapper](https://github.com/PaulAnnekov/uasiren) / [endpoint](https://siren.pp.ua/api/v3/alerts) | Public wrapper around UkraineAlarm for air-raid alerts. The wrapper repository documents 50 requests/minute/IP. The app already records that browser access can fail due to CORS; endpoint behavior and CORS headers could not be verified in this research environment. | No app-owned key described; wrapper rate limit is documented in its repo. | Current app's primary adapter, with explicit error handling. Good enough for a regional-alert display only, subject to runtime availability/CORS. |
| [alerts.in.ua API docs](https://devs.alerts.in.ua/mt-bin) | Regional status by oblast/raion/community, plus regional alert history; the examples require an app token. | App token required in documented examples. | Possible alternate regional source, not a target-coordinate source. A browser-safe, public deployment path and license were not established here. |

The sources' API documentation is not an explicit data license. The wrapper code is MIT-licensed, but that should not be mistaken for a license to upstream alert data. Review the upstream provider's terms and obtain any required access before expanding use. Browser CORS, precise service availability, rate limits beyond those documented, and API terms should be checked from an actual deployment before relying on them.

No verified open source was found that safely supplies individual target coordinates, target type, timestamp, stable identity, and direction for this public application. Therefore the current honest feature set is regional air-alert status, optional administrative-center reference markers clearly labeled as references, manual map point selection, place search, and distances to those reference points. It must not present these points or distances as aircraft tracking. Movement trends and trajectories remain unavailable unless a source later provides safely correlatable observations or direction.

## Reliability behavior to retain

- Keep source access behind the current adapter and validate every response.
- Preserve last valid observations in memory during a failed refresh, while clearly showing the source is unavailable.
- Derive staleness from observation/receipt timestamps and never relabel cached data as live.
- Keep target positions absent when coordinates are not provided; do not join different feeds by approximate region/time.
- Keep source URL, update times, and attribution visible. Maintain a manual map-selection path if search fails.
- Respect provider rate limits, bound request timeouts/retries, pause polling in hidden tabs, and avoid overlapping calls.
- Keep user-selected coordinates in-browser; geocoding requests disclose the submitted place query to Nominatim as documented in the existing README.

## GitHub plan and deployment checks

The repository already has a Pages Actions workflow on `master` that installs from the lockfile, lints, runs unit tests, builds, checks Pages output, uploads the artifact, and deploys. Vite's base path is `/testpoject/`, and README lists `https://vahoist.github.io/testpoject/`. No replacement hosting platform is needed for the current static functionality.

Repository settings still need to have Pages configured for **GitHub Actions**, and the deployed URL/workflow should be checked in GitHub after merge. I could not inspect those settings or current workflow run status from this environment. Avoid committing generated `dist/` changes unless the existing repository's artifact policy specifically requires them; the checked-in output is unusual for a Pages Actions workflow that builds and uploads `dist/` itself.

## When to reconsider hosting

Move only the API relay/backend piece if a future suitable source requires a secret, server-side CORS access, webhook ingestion, or dependable caching/rate coordination. Keep static assets on Pages if appropriate. A backend would need a deliberately chosen provider and budget, server-side secret storage, strict response validation, caching, source outage reporting, and a privacy review. If usage exceeds Pages' published quotas, GitHub recommends considering a CDN or a host better suited to the traffic.

## Source links

- [GitHub Pages limits and availability](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)
- [GitHub Actions billing and usage](https://docs.github.com/en/actions/concepts/billing-and-usage)
- [GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [UkraineAlarm API client endpoint reference](https://github.com/UkraineAlarm/UkraineAlarm-python/blob/master/docs/AlertsApi.md)
- [Siren wrapper and documented rate limit](https://github.com/PaulAnnekov/uasiren)
- [alerts.in.ua API docs](https://devs.alerts.in.ua/mt-bin)
- [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/)
- [OpenStreetMap copyright and tile attribution](https://www.openstreetmap.org/copyright)
