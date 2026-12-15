# Data sources and licensing

## Primary data source

**Siren public Ukraine alarm wrapper**

- URL: https://siren.pp.ua/api/v3/alerts
- Project: https://github.com/PaulAnnekov/uasiren
- Upstream: https://api.ukrainealarm.com/swagger/index.html

The wrapper is a public HTTP adapter around an official/established alert API. It reports active regional alarms. It has a documented limit of 50 requests per minute per IP. The repository does not publish a source-data license in the wrapper documentation, so the app does not claim a more permissive status than usage is stated to allow.

The source does **not** provide individual target coordinates, target types, speed, heading, or stable target identity. The app intentionally omits target markers. Regional alert status is shown instead.

## Regional reference locations

Administrative center coordinates are used only as map references for active regions. They are not target locations.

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
