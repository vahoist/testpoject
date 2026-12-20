Find errors in my English and show quick, short corrections. Also highlight if I made mistake in sentence structure.

Do not use features that require additional payment or fees without my explicit approval.

# Project: Ukraine Air Alert Map

Static Vite + React + TypeScript PWA (Leaflet map) deployed to GitHub Pages at
https://vahoist.github.io/testpoject/. Full product requirements live in
[instructions/instructions.md](instructions/instructions.md).

## Data truthfulness rules (non-negotiable)

- Never invent target positions, distances, movement, timestamps, or source status.
- The current source (Siren wrapper around UkraineAlarm) reports **regional alerts only**.
  Map markers are oblast administrative-centre *references*, never target positions.
- Staleness is derived from when the snapshot was fetched (`fetchedAt`), not from when an alert started.
- A failed upstream fetch must keep the last valid records and surface the error; never publish fabricated data.

## Architecture

- `src/sources/` — source adapters (`SourceAdapter` in `adapter.ts`), normalization, region references.
- `src/lib/` — pure logic: distance (geodesic), trends, freshness, retry/backoff.
- `src/hooks/` — polling (`useAlertFeed`), persisted settings, distance trends.
- `src/components/` — UI only; no fetching.
- `scripts/` — Node scripts run in GitHub Actions (snapshot fetch, Pages output check).
- Data path: GitHub Actions cron → `scripts/fetch-alert-snapshot.mjs` → same-origin
  `alert-snapshot.json` published with the site → browser polls it.

## Commands

Node is not installed on the Windows host; run npm inside Docker (WSL):

```sh
docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD":/app -w /app node:22-bookworm \
  bash -c "npm ci && npm run lint && npm test && npm run build && node scripts/verify-pages-output.mjs"
```

- `npm run snapshot` — fetch a live snapshot into `public/` for local dev
- `npm run test:e2e` — Playwright (use image `mcr.microsoft.com/playwright:v1.66.0-noble`)

## Conventions

- `dist/` and `public/alert-snapshot.json` are build outputs — never commit them.
- Production branch is `master`; work on feature branches and merge through PRs (CI must pass).
