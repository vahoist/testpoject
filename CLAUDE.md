Find errors in my English and show quick, short corrections. Also highlight if I made mistake in sentence structure.

Do not use features that require additional payment or fees without my explicit approval.

After any code update review and update (if needed) CLAUDE.md too, to be sure that it contains actual state.

any code change should go via : feature branch (tests if needed, remove not needed tests)->PR->review and fix->merge into master->ensure that changes are deployed.

# Project: Ukraine Air Alert Map

Static Vite + React + TypeScript PWA (Leaflet map) deployed to GitHub Pages at
https://vahoist.github.io/testpoject/. Full product requirements live in
[instructions/instructions.md](instructions/instructions.md). The UI redesign (steps A–D implemented) is described in
[docs/UI_DESIGN.md](docs/UI_DESIGN.md), with an offline mockup in `docs/ui-mockup.html`.

The handoff document below holds the current state, data rules, code map, environment gotchas, verification
steps, open issues, and decision log. Update it in the same PR whenever any of those change.

@docs/PROJECT_STATE.md

## Quick rules

- Never invent positions, types, headings, timestamps, or source status.
- Air objects (mapa.ua) are approximate and open-source-derived; regional-alert markers are oblast-centre references.
- The user's location ("My location") stays in the browser's memory: never store it or send it to any service.
- `dist/` and `public/alert-snapshot.json` are build outputs; never commit them.
- Work on a feature branch → PR (CI must pass) → merge → verify the deploy and the live site.

## Commands

Node is not installed on the Windows host; run npm inside Docker (WSL), from a script file (see PROJECT_STATE §4):

```sh
docker run --rm --network host --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD":/app -w /app node:22-bookworm \
  bash -c "npm ci && npm run lint && npm test && npm run build && npm run verify:pages"
```

- `npm run snapshot` fetches a live regional snapshot into `public/` for local dev
- `npm run test:e2e` runs Playwright (image `mcr.microsoft.com/playwright:v1.66.0-noble`)
