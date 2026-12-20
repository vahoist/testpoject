# Research notes

Date: 2026-12-18

## Scope

Reviewed `instructions/instructions.md`, `README.md`, `DATA_SOURCES.md`, the Actions workflow, package scripts, source adapter, main UI, and Vite/PWA configuration. Other Markdown files in the repository were also reviewed; these were the three present before this research.

## Main findings

- This is not an empty project: it already has a Vite/React PWA, a Pages workflow, an adapter for Siren, visible regional-alert limitations, map selection, geocoding, a distance table, refresh controls, stale/error states, and some tests.
- Its main source is regional alert status rather than individual target telemetry. This is the most important acceptance boundary in the instructions: no valid target coordinates/identity/direction means no individual-target marker, trend, or trajectory can be claimed.
- Official UkraineAlarm client docs show token authorization and regional alert/status/history endpoints, not airborne-target endpoints. alerts.in.ua documentation likewise covers region status/history and token access.
- Siren's repository states a 50 requests/minute/IP limit. The live endpoint and CORS headers were inaccessible through the research browser, so the existing README's report of a browser CORS failure remains an unverified runtime observation rather than a newly reproduced finding.
- Pages + Actions remain appropriate for the current static app and public usage. Codespaces is not deployment. A token-protected regional API cannot be accessed privately from a static client without exposing the token; if required, a backend/serverless component would need separate cost and privacy research.
- Existing PWA icons are a single SVG icon; install behavior and browser support should be verified on real browsers. The current workflow runs lint, unit tests, and build but does not run Playwright E2E despite a local E2E script. The instructions require E2E verification and deployed/mobile checks; these were not run as part of the read-only project analysis.

## Decision

No application-code change is justified by the source research. Adding a new target feed, proxy, or guessed target markers would violate the instructions' reliability rules. The useful update is documentation: record the hosting recommendation, source capabilities, uncertainty, and a backend decision boundary in `RESEARCH_SOLUTION.md`.

## Critical review of the previous response

The previous response correctly identified that the direct browser request failed CORS and that the source contains regional alerts rather than target tracks. It failed the user's goal by stopping at documentation: the public site remained functionally broken while repeatedly issuing requests guaranteed to fail in the shown browser. It also overstated the inability to use GitHub: SSH push worked, while PR creation was unavailable in the tools. It should have proposed and implemented a same-origin server-side snapshot path or another concrete deployment fix, and clearly separated verified facts from conclusions. The follow-up change adds that snapshot path via scheduled Actions; this remains dependent on scheduled workflow execution and is not real-time telemetry.

## Critical review of documentation change

- Source capability statements are constrained to published endpoint descriptions; no claim is made that API coverage or terms have been fully established.
- The wrapper's rate limit is attributed to its repository documentation. A conflicting older PyPI description exists, so the upstream project's current repository statement is cited and live service behavior remains a deployment check.
- No backend vendor or paid service is recommended without requirements and budget.
- No claims are made that Pages settings, the live app, current CORS behavior, or current workflow run were verified.
