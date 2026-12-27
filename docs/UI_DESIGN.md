# UI design: next update

Status: **approved design** (owner, 2026-12-20), **implemented** (steps A–D, 2026-12-20). The mockup remains the
reference for the intended look.

- Interactive mockup: [ui-mockup.html](ui-mockup.html). Open it in a browser; it works offline and makes no requests.
  Use **Desktop / Mobile** at the top. Hover a target row to highlight its marker; toggle layers; tap the sheet handle.
- Screenshots: [desktop](images/ui-mockup-desktop.png) · [mobile](images/ui-mockup-mobile.png) ·
  [mobile settings drawer](images/ui-mockup-mobile-drawer.png).
- Everything in the mockup is **sample data on a schematic map**, not real positions or alerts.

## 1. Goals and principles

- Map first: the map fills the first screen, and controls sit on top of it.
- Everything needed is visible without scrolling:
  - the counters and alerted oblasts
  - the nearest targets
  - the time of the last refresh
  - the time of the last deploy
  - the "approximate, not official" label
- Never invent data (see [PROJECT_STATE.md](PROJECT_STATE.md) §2): unknown stays unknown, and positions are
  approximate.
- Colour is never the only cue: the age text and the status words are always shown as well.

## 2. Desktop layout

```
┌ Header: title · Active N · Shot down N · Lost N (last hour) ·················· ⚠ Alerts: N oblasts ▾ ┐
├ Banner (one line): Approximate data — not official. …                                               ┤
│┌[Search a place…][Find][⟳ Refresh]┐                                     ┌ Targets (N) ──────── ▾ ┐ │
││+│                                                                      │ ▲ Shahed     18 km ↓   │ │
││−│     MAP (full width, calc(100vh − header), min 520 px)               │ ▲ Shahed ×3  96 km ↓   │ │
│┌ ☰ Layers ▴ ┐   oblasts coloured · icons · trails · trajectories       │ …  hover ⇄ marker      │ │
││ ☑ Air …    │                                                          │ Full table below ↓     │ │
│├ ⚙ Settings ▾┤                                                         └────────────────────────┘ │
│┌ Legend ▴ ─────────────┐                              ┌ ● Air Live · updated 12 s ago (14:52:10) ┐ │
││ colour = age, shape = │                              │ ● Regions fetched 14:41 (11 min ago)     │ │
││ type, region fills    │                              │ Deployed 2026-12-20 14:50 UTC · 2f4f672  │ │
│└───────────────────────┘                              └──────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────────────────────────────┘
  Air targets — full table (sortable)   ← directly below the map
```

- **Top left:** Search, **Find** and **⟳ Refresh**. Refresh sits next to Find and refreshes both sources.
- **Left, under the zoom buttons:** collapsible **Layers** and **Settings**. These replace the old ControlsPanel
  column.
  - Layers: air objects (active), shot down / lost, trails, trajectories, alert regions, radius around the point,
    scale.
  - Settings: air refresh interval (10–300 s), regions refresh interval (1–15 min), radius (km), trajectory length
    (km).
- **Right:** collapsible **Targets** panel.
  - One row per source object: icon, type ×amount, status, destination, age, and distance with the trend.
  - ↓ closer is red and ↑ farther is green, as today.
  - Rows are sorted by distance when a point is selected, otherwise by the newest report.
- **Bottom left:** collapsible legend.
- **Hideable sections (#44):** the disclaimer (to one line), header, legend, status card (to "Sources: Live" or the
  problem) and full table each have a hide/show control that stays in place; the choice is remembered. The header's
  button sits in the disclaimer bar. Mockups: `images/issues/44-*.jpg`.
- **Bottom right:** status card (see §7).
- **Below the map:** the full air-target table. **The regional-alerts table is removed**; regions are shown on the
  map (§6).

## 3. Mobile layout (Pixel 7, 412 px)

- **Header:** title, the Active counter and the ⚠ Alerts chip. The banner stays visible.
- **Top of the map:** Search, Find and ⟳ in one row, with a ⚙ button under it. ⚙ opens a slide-over drawer with
  Layers and Settings.
- **Status line:** one line, for example `● Air 12 s ago · Regions 11 min · Deployed 14:50`.
- **Targets:** a bottom sheet with three states. Tapping or dragging the handle cycles through them:
  - peek: the header only, e.g. "Targets (9) · nearest 18 km"
  - half (the default)
  - full
- **Full table:** below the map, with each row shown as a card (`data-label` pattern, as today).

## 4. Interaction

- **Hover sync:** hovering or focusing a row (panel, sheet or table) enlarges its marker; hovering a marker
  highlights its rows. Share one `highlightedId` state in `App`.
- **Click a row:** the map flies to the target and pulses the marker.
- **Click the map:** sets the selected point, as today.
- **Keyboard:** panels are `<details>`/buttons with `aria-expanded`. Rows are focusable and Enter/Space flies to the
  target. The sheet handle is a button.
- **Alerts chip:** opens the list of alerted oblasts (name, alert type, since). This is the accessible replacement
  for the regions table.

## 5. Air-object icons

The icon **shape shows the type** and its **colour shows freshness**.

**Shape.** The white glyph sits on a disc. The label comes from `subkind`, falling back to `kind`:

| Source code | Glyph | Label |
| --- | --- | --- |
| `drone_piston` (Shahed) | delta wing | Shahed |
| `drone_jet` | swept jet | Jet Shahed |
| `drone_fpv` | quadcopter | FPV drone |
| subkind `decoy` | outlined delta | Decoy drone |
| `missile_cruise`, subkinds `x101`, `kalibr`, `x59` | winged missile | Kh-101 / Kalibr / Kh-59 |
| subkind `banderol` (live data: `kind: drone_jet`) | glyph of its `kind` | Banderol (S8000) |
| `missile_ballistic`, subkind `ballistic` | slim rocket | Ballistic missile |
| `bomb` | finned bomb | KAB (glide bomb) |
| anything else | `?` | Unclassified (source code "x") |

**Rotation.** The glyph is rotated by `heading` only when the source provides one. Otherwise it points up, with no
trajectory.

**Amount.** When `amount > 1`, a dark "×N" badge is shown.

**Colour (active objects):** the age of the last report (`last_seen`).

| Age | Token | Colour |
| --- | --- | --- |
| < 5 min | `--fresh` | `#d92d20` |
| 5–15 min | `--recent` | `#f79009` |
| 15–60 min | `--old` | `#b7954a`, shown at 60 % opacity |
| > 60 min | — | not shown |

**Status, like mapa.ua (owner decision):**
- `eliminated`: grey disc with ✕, labelled "shot down".
- `lost`: dashed grey outline with "?".
- `hit_target`: dark grey disc with ✷.

These are shown for 60 minutes after `last_seen`. The "Shot down / lost" layer can hide them.

**Lines:**
- **Trail:** the source `trail` points, as a dashed line in the icon colour at 50 % opacity. These are real
  timestamped points; nothing is interpolated.
- **Trajectory:** active, non-ballistic objects with a heading keep today's dotted dark-red line along the source heading
  (length set in Settings).

## 6. Regional alerts on the map

- Oblast polygons, filled by alert level:
  - **Whole oblast** (State-level alert): `--region-full` `#c01048`, 30 % fill, solid border.
  - **Part of the oblast** (district or community alerts, mapped to their oblast through `stateByRegionId`):
    `--region-part` `#f38744`, 22 % fill, dashed border.
  - Alert types other than air raid (artillery, chemical, …) get a hatched fill and are named in the tooltip.
- **Stale snapshot** (> 15 min): fills are desaturated and the status card shows "Stale".
- **Tooltip:** oblast name, alert type(s) and the "since" time.
- **Region colours** are deliberately different from the air-object colours (pink-red and peach, translucent, no
  icons).
- **Geometry:** geoBoundaries UKR ADM1 gbOpen (derived from OpenStreetMap, **ODbL 1.0**; includes Crimea and Sevastopol,
  Sevastopol has no Siren region and is never coloured).
  - A one-off script `scripts/build-oblast-geojson.mjs` simplifies it into a committed `src/data/oblasts.geo.json`
    (≤ 100 KB), keyed by UkraineAlarm State ID.
  - Attribution goes in the footer.
  - The polygons replace the ⚠ oblast-centre markers.

## 7. Timestamps and deploy info

- **Air objects:**
  - "Live · updated 12 s ago (14:52:10)". The relative time ticks every second; hover shows the absolute time.
  - Each object also shows the age of its own report.
- **Regional alerts:** "fetched 14:41 (11 min ago)". This is the snapshot `fetchedAt`, not the page poll time.
- **Deploy:** "Deployed 2026-12-20 14:50 UTC · code 2f4f672".
  - Vite `define` injects `__BUILD_TIME__` (build time) and `__COMMIT_SHA__` (`GITHUB_SHA`, short; `local` in dev).
  - Scheduled snapshot runs also redeploy, so the card shows both the build time and the code commit.
- **Header counters:** active, shot down and lost in the last hour, summed over `amount`.

## 8. Colours and tokens

- Replace the per-category colours in `src/styles.css` (drone / missile / bomb) with the freshness tokens, status
  greys (`--grey` `#98a2b3`, `--grey-dark` `#475467`) and the two region tokens.
- Keep the trend colours (closer `#9f1d14` on `#fff0ee`, farther `#176b34` on `#edf7ef`) and the status-dot colours.
- Check WCAG contrast for the white glyphs and badge text, and keep touch targets ≥ 44 px on mobile.

## 9. Data-rule changes (owner-approved 2026-12-20)

These change rules in [PROJECT_STATE.md](PROJECT_STATE.md) §2 when step A is implemented:
- The window is the **last 60 minutes** by `last_seen`, replacing "active only, stale hidden behind a toggle".
- Shot-down, lost and hit objects are shown in grey and clearly labelled. Before this they were excluded.
- The source `trail` is drawn. Trends still apply only to the same `id`, with both positions measured from the current selected point.

## 10. Implementation roadmap

Each step goes branch → PR → review → merge → deploy check, per CLAUDE.md.

| Step | Scope | Main files |
| --- | --- | --- |
| A. Data | Label from `subkind` before `kind` (bug: `kind ?? subkind` in `src/sources/mapa.ts`); 60-min window; all statuses; `trail`; counters; unit tests | `src/sources/mapa.ts`, `src/types.ts`, `src/lib/freshness.ts` |
| B. Layout | Map overlays; Refresh next to Find; Layers/Settings; Targets panel and mobile sheet; hover sync; status card; build info | `src/App.tsx`, `src/components/*`, `vite.config.ts`, `src/styles.css` |
| C. Regions | Oblast GeoJSON script and data; polygon layer; remove `AlertTable`; alerts chip list | `scripts/`, `src/data/`, `src/components/AlertMap.tsx` |
| D. Polish | Final icon set, contrast, e2e updates (desktop + Pixel 7), README and PROJECT_STATE | `tests/app.spec.ts`, docs |
