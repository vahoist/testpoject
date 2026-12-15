# Copilot Agent Instructions

## Task

Create a new public web application for viewing open data about air targets affecting Ukraine.

The application must:

- Be installable as a Progressive Web App (PWA) on phones and desktop computers.
- Display targets on a map of Ukraine.
- Support map zooming, panning, and responsive interaction.
- Allow a user to manually select a point on the map.
- Allow a user to find a place by name and select it.
- When a point is selected, show a table containing all available targets and the distance from the selected point to each target.
- Mark a target red when its distance from the selected point has decreased since the previous valid observation.
- Mark a target green when its distance has increased since the previous valid observation.
- Use neutral styling when no previous valid observation exists or when the distance has not changed.
- Refresh data approximately every 15 seconds by default.
- Let the user change the refresh interval in the UI.
- Work on small phones, tablets, laptops, and large screens without losing important information or usability.
- Use a simple, accessible, user-friendly interface.
- Be built and deployed through GitHub Actions.
- Be publicly accessible on the internet.
- Include a link to the deployed application in `README.md`.

## Important Interpretation Rules

1. Research and verify real, openly available data sources before implementing.
2. Do not invent target positions, distances, movement, timestamps, or source status.
3. Prefer official or well-established public sources. If a source does not provide target positions, clearly report that limitation and do not claim unsupported functionality.
4. The app must distinguish between:
   - A target whose location is known.
   - A target whose location is unknown.
   - A stale observation.
   - A source that is unavailable.
5. Never present a stale value as live data.
6. If the source is not suitable for real-time target tracking, implement the strongest truthful feature set possible and document the limitation.
7. Use the exact requested color meaning:
   - Red: distance decreased.
   - Green: distance increased.
   - Neutral: unchanged, unavailable, or no previous observation.

## Data Source Requirements

### Source research

Before coding:

- Identify the best currently available open data sources for Ukraine air-target or air-alert information.
- Prefer official Ukrainian government, military, emergency-service, or established open-data sources.
- Check source licensing, terms of use, update frequency, availability, API format, CORS behavior, geographic coverage, and historical-data support.
- Confirm whether each source provides:
  - Target coordinates.
  - Target type.
  - Observation timestamp.
  - Source freshness.
  - A stable identifier or enough information to correlate observations.
- Select one primary source and one or more fallback sources when practical.
- Document why the selected source is preferable and record the source URL and license in the repository.

### Reliability and fallback behavior

- Use a source adapter abstraction so sources can be changed without rewriting the UI.
- Normalize source data into one internal schema.
- Use a primary source and fallback source(s) only if their data can be safely normalized.
- If multiple sources provide the same target, correlate them conservatively.
- Never merge incompatible coordinates or timestamps.
- If a source fails, show an explicit source-error or degraded-data message.
- Do not silently substitute fabricated or unrelated data.
- Preserve the latest valid observation in memory and mark it stale when it exceeds the configured freshness threshold.
- Keep source and update timestamps visible in the UI.

### Recommended internal target model

Use a typed model equivalent to:

- `id`: stable target identifier when available.
- `type`: target type, if supplied by the source.
- `latitude`: valid latitude.
- `longitude`: valid longitude.
- `observedAt`: source observation timestamp.
- `receivedAt`: time the app received the data.
- `source`: source name.
- `sourceUrl`: source URL.
- `confidence`: optional source-provided confidence.
- `isStale`: derived freshness flag.

Do not add fields that imply certainty when the source does not provide them.

## Application Architecture

Use a modern, maintainable frontend stack with:

- Strong TypeScript typing.
- A component-based UI.
- A dedicated data-source adapter layer.
- A dedicated distance/calculation layer.
- A dedicated freshness/staleness layer.
- A dedicated PWA/service-worker layer.
- Clear separation between UI, state, source access, and map behavior.
- Unit tests for normalization, distance calculation, distance trend, refresh behavior, and fallback behavior.
- Component or end-to-end tests for the main user flow.

Choose the simplest stack that satisfies the requirements. Avoid unnecessary frameworks or services.

## Map and Point Selection

- Use an accessible map library that supports zoom, pan, and marker selection.
- Center the initial view on Ukraine.
- Use a map tile source with a suitable license and attribution.
- Add attribution in the UI exactly as required by the tile provider.
- Display a target marker only when valid coordinates are available.
- Use widely recognized target symbols or images for target positions on the map.
- Map target types to consistent, recognizable symbols.
- Use a general-purpose fallback symbol for unknown or unsupported target types.
- Do not imply a target type from a symbol when the source does not provide or safely identify it.
- Provide accessible text labels and tooltips for every target symbol.
- Keep target symbols readable at common zoom levels and on high-density screens.
- Let the user toggle the optional map scale control.
- Display map scale in kilometers when the selected map library supports it.
- Add a selected-point radius circle with a user-configurable radius in kilometers.
- Provide a sensible default radius and explicit minimum and maximum limits.
- Show the configured radius and unit in the UI.
- Keep radius preference locally persisted.
- Let the user enable, disable, and clear the radius circle.
- Draw the radius circle geodesically and keep it aligned with the selected point when the point changes.
- Do not draw a radius circle when no selected point exists.
- Use a distinct, accessible visual style for the radius circle and include text describing its radius.
- Make target markers keyboard-accessible when the map library supports it.
- Show target details in a popup or accessible panel.
- Draw a target trajectory when the source provides a valid direction or when a direction can be derived safely from consecutive observations of the same target.
- Do not invent or infer a trajectory from a single observation without a source-provided direction or a safely correlatable previous observation.
- Display a clear unavailable status when trajectory data cannot be calculated.
- Let the user customize the trajectory length in kilometers.
- Use a geodesic calculation when extending a trajectory to the configured length.
- Provide a sensible default trajectory length and explicit minimum and maximum limits.
- Show the configured trajectory length and unit in the UI.
- Keep trajectory length preference locally persisted.
- Ensure trajectory lines do not obscure target markers or selected-point controls.
- Let the user select a point by clicking/tapping the map.
- Add a clear selected-point marker.
- Add a search field to find places by name.
- Use a geocoding provider with suitable terms, attribution, and an API key strategy that is safe for a public static site.
- If a geocoding API requires a secret key, do not expose the secret in the built app. Use a safe public API or a GitHub Actions/serverless solution.
- If a place search provider is unavailable, keep manual map selection working.
- Make it easy to clear or change the selected point.
- On small screens, avoid covering the map with a large panel; use a collapsible or bottom-sheet layout.

## Distance Table

When a selected point exists:

- Calculate the distance from the selected point to every available target.
- Use a geodesic distance calculation, not a flat-map approximation.
- Display a clear unit, preferably kilometers.
- Show target type, source, observation time, freshness, and distance.
- Display the target type as both readable text and a consistent symbol or icon.
- Use the same target-type symbol mapping as the map when possible.
- Show "Unknown" or "Unclassified" when the source does not provide a recognized target type.
- Do not guess target types from coordinates, movement, or other unrelated data.
- Sort targets by distance to the selected source point ascending by default.
- Let the user choose ascending or descending distance-to-source sorting.
- Let the user sort by target type.
- Clearly label the sorting control as "Distance to source".
- When no source point is selected, do not show or enable distance-to-source sorting.
- Show a loading state while data is refreshing.
- Show an empty state when no valid targets are available.
- Show an explicit stale-data warning when observations are stale.
- Preserve the selected point and table state during normal refreshes.
- Compare each target's current valid distance with the previous valid distance for the same target.
- Use red for a decreased distance.
- Use green for an increased distance.
- Use neutral for unchanged distances or when no prior valid comparison exists.
- Treat tiny floating-point changes as unchanged.
- If a target's identity or coordinates cannot be safely matched across observations, do not show a trend.

## Refresh and User Configuration

- Default refresh interval: 15 seconds.
- Allow the user to configure the interval in the UI.
- Provide sensible minimum and maximum limits to prevent excessive API usage.
- Explain the selected interval and source rate limits.
- Stop or pause refresh when the page is hidden, if doing so improves reliability.
- Resume refresh when the page becomes visible.
- Allow manual refresh.
- Prevent overlapping requests.
- Use timeout and retry behavior with bounded retries.
- Do not hammer a source after errors.
- Keep the last valid data visible during a refresh.
- Show the last successful update time and current source status.
- Persist the user's refresh preference locally.
- Keep a reasonable default if the persisted value is invalid.

## Progressive Web App

- Provide a valid web app manifest.
- Provide appropriate icons for install prompts and home-screen use.
- Register a service worker.
- Cache only assets and data that are safe to cache.
- Never make stale live target data appear current.
- Provide an offline fallback page or offline message.
- Support app installation on supported browsers.
- Ensure that the app remains usable when the network is unavailable.
- Include a clear status indicating whether displayed data is live, stale, cached, or unavailable.

## Responsive and Accessible UI

- Use semantic HTML.
- Provide visible keyboard focus.
- Support keyboard navigation for controls and table actions.
- Add accessible labels and descriptions to icon-only controls.
- Do not rely on color alone to communicate distance trends; include text or icons.
- Maintain readable contrast.
- Use responsive layout breakpoints.
- On narrow screens:
  - Keep map controls reachable.
  - Keep the selected point and source status visible.
  - Use a scrollable table or a mobile-friendly card list.
  - Avoid horizontal page overflow.
- On large screens:
  - Use available width efficiently.
  - Keep the map and table usable simultaneously.
- Respect reduced-motion preferences.
- Use `prefers-reduced-motion` for animations.
- Include basic screen-reader announcements for refresh success, refresh failure, and selected-point changes.

## Security and Privacy

- Do not expose API secrets in frontend source or built assets.
- Use environment variables only for values that are safe to expose in a static app.
- Validate every external response before using it.
- Sanitize all text rendered from external sources.
- Use strict Content Security Policy settings where supported.
- Avoid collecting unnecessary personal data.
- Do not use analytics or tracking unless explicitly requested.
- Do not send the selected point or search query to an unapproved third party.
- Document all external requests and their privacy implications.
- Use HTTPS for all production requests.

## GitHub Actions and Deployment

### Build

- Add a GitHub Actions workflow that:
  - Installs dependencies with a lockfile.
  - Runs linting and type checking.
  - Runs unit tests.
  - Runs build validation.
  - Builds a production artifact.
  - Uploads the artifact for deployment.

### Deployment

- Deploy the production build to GitHub Pages.
- Use the repository's GitHub Pages URL, normally `https://<owner>.github.io/<repository>/`.
- GitHub Codespaces is a development environment and is not a production hosting service. Do not describe a Codespace URL as the deployed app.
- Configure GitHub Pages through the repository settings and Actions.
- Use a workflow that deploys from the `main` branch or an explicitly documented branch.
- Configure base paths and asset URLs correctly for a repository-hosted GitHub Pages site.
- Ensure deep links and PWA routes work with GitHub Pages.
- Add a deployment status badge to `README.md` if it improves clarity.
- Add the live site URL to `README.md`.
- Document the deployment setup and required repository settings.

### Domain

- Prefer the free GitHub Pages subdomain (`github.io`) when possible.
- Do not claim a `github.com` subdomain is available for hosting.
- If a custom domain is added later, document DNS and HTTPS setup separately.
- Do not add a custom domain unless the repository owner explicitly requests it.

## Repository Requirements

Create or update:

- `README.md`
- `package.json` and lockfile
- Source code
- Tests
- PWA manifest and icons
- GitHub Actions workflow
- Environment/configuration documentation
- Data-source and attribution documentation

The `README.md` must include:

- A short description.
- The deployed site URL.
- A prominent warning that the app is informational and not a substitute for official alerts or emergency instructions.
- Supported features.
- Data sources and attribution.
- Refresh behavior.
- Local development instructions.
- Build and test commands.
- Deployment instructions.
- PWA installation instructions.
- Known limitations.
- Privacy and security notes.
- License information.

## Acceptance Criteria

The implementation is complete only when all of the following are true:

- [ ] The app builds without errors.
- [ ] Type checking and linting pass.
- [ ] Unit tests and relevant end-to-end tests pass.
- [ ] The app loads on GitHub Pages with correct asset paths.
- [ ] The app is publicly accessible through the GitHub Pages URL.
- [ ] The README contains a working link to the deployed site.
- [ ] The app displays valid source data on a map of Ukraine.
- [ ] Target markers are omitted when coordinates are invalid or unavailable.
- [ ] A user can manually select a point.
- [ ] A user can find and select a place by name, or the UI clearly explains when that capability is unavailable.
- [ ] The selected point is visible and can be changed or cleared.
- [ ] The table shows a readable target type for every available target.
- [ ] The map uses widely recognized, consistent target symbols with accessible labels.
- [ ] The map scale control can be enabled and displays kilometers.
- [ ] A geodesic radius circle can be enabled from the selected point with a configurable radius in kilometers.
- [ ] The radius preference persists and the circle is removed when disabled or when no point exists.
- [ ] The target table can sort by distance to the selected source point in ascending and descending order.
- [ ] The distance table contains every valid target available from the selected source.
- [ ] Distances use a geodesic calculation and display units.
- [ ] Red indicates a decreased distance and green indicates an increased distance.
- [ ] Neutral styling is used when no valid comparison exists.
- [ ] Refresh defaults to 15 seconds.
- [ ] The user can change the refresh interval.
- [ ] Refresh requests do not overlap.
- [ ] Stale data is visibly identified.
- [ ] Source failures are visible and do not cause fabricated data to appear.
- [ ] The PWA can be installed on supported devices.
- [ ] The app has an offline fallback or offline status.
- [ ] Target trajectories are drawn only from valid source direction data or safely correlated observations.
- [ ] The trajectory length can be changed in kilometers and the preference persists.
- [ ] The layout works on phone, tablet, and desktop sizes.
- [ ] Keyboard and screen-reader basics are supported.
- [ ] External source attribution and licensing are documented.
- [ ] No API secrets are exposed.
- [ ] GitHub Actions builds and deploys the app.

## Verification and Reporting

When implementation is finished:

1. Run all relevant checks locally.
2. Run the GitHub Actions workflow or verify its configuration.
3. Verify the deployed GitHub Pages URL.
4. Test the main flow on a desktop viewport and a narrow mobile viewport.
5. Test manual point selection.
6. Test place search if the provider is available.
7. Test refresh, source failure, stale data, and offline behavior.
8. Report:
   - The selected data sources and why they were chosen.
   - Any unsupported requirement.
   - Any source limitation or licensing restriction.
   - The deployed URL.
   - Commands and checks that passed.
   - Known issues or follow-up work.

Do not claim success for a requirement that was not verified.