import { expect, test, type Locator, type Page } from '@playwright/test'

const SNAPSHOT = '**/alert-snapshot.json*'
const MAPA = 'https://mapa.ua/api/v1/current*'

function snapshot(overrides: Record<string, unknown> = {}) {
  const now = new Date().toISOString()
  return {
    version: 2,
    fetchedAt: now,
    lastAttemptAt: now,
    error: null,
    stateByRegionId: { 1313: '22' },
    records: [
      {
        regionId: '27', regionType: 'State', regionName: 'Львівська область', regionEngName: '', lastUpdate: now,
        activeAlerts: [{ regionId: '27', type: 'AIR', lastUpdate: now }]
      },
      {
        regionId: '1313', regionType: 'Community', regionName: 'Вовчанська територіальна громада',
        regionEngName: 'Vovchanska community', lastUpdate: now,
        activeAlerts: [{ regionId: '1313', type: 'ARTILLERY', lastUpdate: now }]
      }
    ],
    ...overrides
  }
}

const nowSec = () => Math.floor(Date.now() / 1000)

function airObject(overrides: Record<string, unknown> = {}) {
  return {
    id: 101, attack_id: 1, kind: 'drone_piston', subkind: 'drone_piston', amount: 1, title: 'Шахед курсом на Київ',
    status: 'active', lat: 50.0, lon: 31.5, heading: 300, speed_kmh: 160, to_city: 'kyiv',
    first_seen: nowSec() - 600, last_seen: nowSec() - 60, trail: [], predicted_lat: 50.0, predicted_lon: 31.5, ...overrides
  }
}

function mapaBody(objects: unknown[], ts = nowSec()) {
  return { attack: { id: 1, status: 'active' }, objects, raw_count: objects.length, ts }
}

async function serveSnapshot(page: Page, body: unknown, status = 200) {
  await page.route(SNAPSHOT, route => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }))
}

async function serveMapa(page: Page, body: unknown, status = 200) {
  await page.route(MAPA, route => route.fulfill({
    status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body)
  }))
}

/** Status text is in the status card (desktop) or the one-line status (mobile); match whichever is visible. */
function visibleText(page: Page, text: string | RegExp) {
  return page.getByText(text).filter({ visible: true }).first()
}

/** Source status: "Air objects: Live" in the desktop card, "Air: Live 3 s" in the one-line mobile status. */
function sourceStatus(page: Page, source: 'Air objects' | 'Regional alerts', status: string) {
  const short = source === 'Air objects' ? 'Air' : 'Regions'
  return visibleText(page, new RegExp(`^(${source}|${short}): ${status}`))
}

/** Layers/settings sit on the map on desktop and in the ⚙ drawer on small screens. */
async function openControls(page: Page) {
  const gear = page.getByRole('button', { name: 'Layers, settings and legend' })
  if (await gear.isVisible()) await gear.click()
}

/** Clicks an empty area of the map (centre, slightly above middle) to set the selected point. */
async function clickMapCentre(page: Page) {
  const map = page.locator('.leaflet-container')
  const box = (await map.boundingBox())!
  await map.click({ position: { x: box.width / 2, y: box.height * 0.4 } })
}

// Never hit the real mapa.ua in tests; individual tests override this (later routes take precedence).
test.beforeEach(async ({ page }) => {
  await serveMapa(page, mapaBody([]))
})

test('shows the map-first layout with search, refresh, status and deploy info', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Ukraine Air Alert Map' })).toBeVisible()
  await expect(page.getByText('Approximate data — not official.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Find' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Refresh all sources now' })).toBeVisible()
  await expect(sourceStatus(page, 'Regional alerts', 'Live')).toBeVisible()
  await expect(sourceStatus(page, 'Air objects', 'Live')).toBeVisible()
  // Deploy time: in the status card on desktop, in the ⚙ drawer on phones.
  await openControls(page)
  await expect(visibleText(page, /Deployed \d{4}-\d{2}-\d{2}/)).toBeVisible()
  // The regional-alerts table is gone; the full air-object table follows the map.
  await expect(page.getByRole('heading', { name: 'Air objects (approximate)' })).toBeVisible()
  await expect(page.getByRole('heading', { name: /^Targets \(0\)/ })).toBeVisible()
})

test('colours alerted oblasts on the map and lists them in the alerts chip', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await page.goto('./')
  await expect(page.locator('path.region-area')).toHaveCount(2)
  await expect(page.locator('path.region-whole')).toHaveCount(1) // Lviv oblast
  await expect(page.locator('path.region-part')).toHaveCount(1) // a community in Kharkiv oblast
  await page.getByRole('button', { name: /Alerts: 2 oblasts/ }).click()
  const list = page.locator('#alerts-list')
  await expect(list).toContainText('Lviv oblast — whole oblast')
  await expect(list).toContainText('Kharkiv oblast — part of oblast')
  await expect(list).toContainText('Vovchanska community: Artillery shelling threat')
})

test('shows last-hour mapa.ua air objects in every status, with trails and trajectories', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  const t = nowSec()
  await serveMapa(page, mapaBody([
    airObject({ trail: [[32.5, 49.6, t - 600], [32.0, 49.8, t - 300], [31.5, 50.0, t - 60]] }),
    airObject({ id: 102, kind: 'missile_cruise', subkind: 'x101', title: 'Ракета на Одесу', lat: 46.6, lon: 30.9, heading: 10, amount: 2 }),
    airObject({ id: 103, status: 'eliminated', title: 'Збито', lat: 49.5, lon: 30.0 }),
    airObject({ id: 104, status: 'lost', title: 'Зник', lat: 49.0, lon: 29.0 }),
    airObject({ id: 105, title: 'Old', last_seen: t - 2 * 3600 })
  ]))
  await page.goto('./')
  await expect(page.getByText('Last hour: 3 active · 1 shot down · 1 lost · 0 hit target · 1 older reports not shown')).toBeVisible()
  await expect(page.locator('.air-counters')).toContainText('Active 3')
  await expect(page.locator('.air-icon')).toHaveCount(4)
  await expect(page.locator('.air-icon.tone-fresh')).toHaveCount(2)
  await expect(page.locator('.air-icon.tone-eliminated')).toHaveCount(1)
  await expect(page.locator('.air-icon.tone-lost')).toHaveCount(1)
  await expect(page.locator('.air-icon .amount')).toHaveText('×2')
  // Trajectories only for flying (active) objects; the trail comes from source points.
  await expect(page.locator('path.trajectory-line')).toHaveCount(2)
  await expect(page.locator('path.trail-line')).toHaveCount(1)
  await expect(page.locator('.target-row')).toHaveCount(4)
  await expect(page.getByRole('cell', { name: 'Шахед курсом на Київ' })).toBeVisible()
  await expect(page.getByRole('cell', { name: /Kh-101 cruise missile × 2/ })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Shot down' })).toBeVisible()
})

test('highlights the marker of a hovered target row and flies to it on click', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'hover is a desktop interaction')
  await serveSnapshot(page, snapshot())
  await serveMapa(page, mapaBody([airObject({ id: 1 }), airObject({ id: 2, lat: 47.0, lon: 35.0, title: 'Other' })]))
  await page.goto('./')
  await expect(page.locator('.air-icon')).toHaveCount(2)
  await page.locator('.target-row').first().hover()
  await expect(page.locator('.air-icon.hl')).toHaveCount(1)
  await expect(page.locator('#air-table tr.hl')).toHaveCount(1)
  await page.locator('.target-row').first().click()
  await expect(page.locator('img.leaflet-tile[src*="/8/"]').first()).toBeAttached() // flew in to zoom 8
})

test('marks a decreasing distance red and an increasing one green', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  const ts = nowSec()
  await serveMapa(page, mapaBody([
    airObject({ id: 1, lat: 46.0, lon: 31.5 }),
    airObject({ id: 2, lat: 47.5, lon: 33.0, title: 'Away' })
  ], ts - 20))
  await page.goto('./')
  await expect(page.locator('.air-icon')).toHaveCount(2)
  await clickMapCentre(page)
  await expect(page.getByRole('button', { name: 'Clear selected point' })).toBeVisible()
  // Next update: object 1 moves toward the selected point (map centre), object 2 moves away.
  await serveMapa(page, mapaBody([
    airObject({ id: 1, lat: 48.8, lon: 31.5 }),
    airObject({ id: 2, lat: 45.5, lon: 36.0, title: 'Away' })
  ], ts))
  await page.getByRole('button', { name: 'Refresh all sources now' }).click()
  const closer = page.locator('#air-table tr.decreased')
  const farther = page.locator('#air-table tr.increased')
  await expect(closer).toHaveCount(1)
  await expect(closer).toContainText('Decreased (closer)')
  await expect(farther).toHaveCount(1)
  await expect(farther).toContainText('Increased (farther)')
  expect(await closer.locator('td').last().evaluate(el => getComputedStyle(el).color)).toBe('rgb(159, 29, 20)')
  expect(await farther.locator('td').last().evaluate(el => getComputedStyle(el).color)).toBe('rgb(23, 107, 52)')
  await expect(page.locator('.target-distance.closer')).toHaveCount(1)
})

test('colours active objects by report age and can hide grey (shot down/lost) objects', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  const t = nowSec()
  await serveMapa(page, mapaBody([
    airObject({ id: 1, last_seen: t - 10 * 60, lat: 50.0 }),
    airObject({ id: 2, last_seen: t - 40 * 60, lat: 48.5 }),
    airObject({ id: 3, status: 'eliminated', lat: 47.5 })
  ]))
  await page.goto('./')
  await expect(page.locator('.air-icon.tone-recent')).toHaveCount(1)
  await expect(page.locator('.air-icon.tone-old')).toHaveCount(1)
  await expect(page.locator('.air-icon.tone-eliminated')).toHaveCount(1)
  await expect(page.locator('#air-table .age-chip.tone-old')).toHaveText(/^4\d min ago$/)
  await openControls(page)
  await page.getByLabel('Show shot down / lost / hit air objects (grey)').uncheck()
  await expect(page.locator('.air-icon')).toHaveCount(2)
  await expect(page.getByText(/1 shot down\/lost\/hit hidden/)).toBeVisible()
})

test('explains when only grey objects exist and they are hidden', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await serveMapa(page, mapaBody([airObject({ id: 1, status: 'lost' })]))
  await page.goto('./')
  await openControls(page)
  await page.getByLabel('Show shot down / lost / hit air objects (grey)').uncheck()
  await expect(page.getByText(/No active air objects in the last hour\. 1 shot-down\/lost\/hit report is hidden/)).toBeVisible()
  await expect(page.locator('.air-icon')).toHaveCount(0)
})

test('layer toggles hide regions and air objects', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await serveMapa(page, mapaBody([airObject()]))
  await page.goto('./')
  await expect(page.locator('path.region-area')).toHaveCount(2)
  await openControls(page)
  await page.getByLabel('Alert regions').uncheck()
  await page.getByLabel('Air objects', { exact: true }).uncheck()
  await expect(page.locator('path.region-area')).toHaveCount(0)
  await expect(page.locator('.air-icon')).toHaveCount(0)
})

test('reports a mapa.ua failure without fabricating objects', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await page.route(MAPA, route => route.fulfill({ status: 403, contentType: 'text/html', body: '<html>challenge</html>' }))
  await page.goto('./')
  await expect(page.getByText('mapa.ua unavailable:', { exact: false })).toBeVisible()
  await expect(sourceStatus(page, 'Air objects', 'Unavailable')).toBeVisible()
  await expect(page.locator('.air-icon')).toHaveCount(0)
  // Regional alerts keep working independently.
  await expect(page.getByRole('button', { name: /Alerts: 2 oblasts/ })).toBeVisible()
})

test('supports manual point selection, distances, and clearing', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await serveMapa(page, mapaBody([airObject()]))
  await page.goto('./')
  await expect(page.locator('.air-icon')).toHaveCount(1)
  await clickMapCentre(page)
  await expect(page.getByRole('button', { name: 'Clear selected point' })).toBeVisible()
  await expect(page.getByText(/^Point \d+\.\d{3}, \d+\.\d{3}/)).toBeAttached()
  await expect(page.getByRole('cell', { name: /^\d+\.\d km$/ }).first()).toBeVisible()
  await expect(page.locator('path.radius-circle')).toHaveCount(1)
  await page.getByRole('button', { name: 'Clear selected point' }).click()
  await expect(page.getByRole('button', { name: 'Clear selected point' })).toBeHidden()
})

test('shows objects over Russia without a distance', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await serveMapa(page, mapaBody([airObject(), airObject({ id: 202, title: 'Шахед над Курськом', lat: 51.73, lon: 36.19 })]))
  await page.goto('./')
  await expect(page.locator('.air-icon')).toHaveCount(2)
  await clickMapCentre(page)
  await expect(page.getByRole('cell', { name: /^\d+\.\d km$/ })).toHaveCount(1)
  await expect(page.getByRole('cell', { name: 'Over Russia (not counted)' })).toHaveCount(1)
})

test('shows the launch zone, a time estimate to the point, and a shelter message for ballistic missiles', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 50.0, longitude: 31.0, accuracy: 30 })
  await serveSnapshot(page, snapshot())
  // North of the point, flying south: 111 km at 330 km/h, reported 1 minute ago: about 20 minutes.
  await serveMapa(page, mapaBody([
    airObject({ id: 1, title: 'Toward', lat: 51.0, lon: 31.0, heading: 180, speed_kmh: 330, from_zone: 'kursk' }),
    airObject({ id: 2, title: 'Away', lat: 49.0, lon: 31.0, heading: 180, from_zone: 'unknown' }),
    airObject({ id: 3, title: 'Ballistic', kind: 'missile_ballistic', subkind: 'missile_ballistic', lat: 48.0, lon: 31.0, heading: 0, speed_kmh: 7500,
      trail: [[31.0, 47.5, nowSec() - 120], [31.0, 48.0, nowSec() - 60]] })
  ]))
  await page.goto('./')
  const row = (title: string) => page.locator('#air-table tbody tr', { hasText: title })
  const cell = (title: string, label: string) => row(title).locator(`td[data-label="${label}"]`)
  await expect(cell('Toward', 'Launch zone')).toHaveText('Kursk, Russia')
  await expect(cell('Away', 'Launch zone')).toHaveText('Unknown')
  await expect(cell('Ballistic', 'Launch zone')).toHaveText('Not provided')
  await expect(cell('Toward', 'Time (estimate)')).toHaveText('—') // no point yet
  await expect(cell('Ballistic', 'Time (estimate)')).toHaveText('Go to shelter now')
  // No lines for the ballistic missile.
  await expect(page.locator('path.trajectory-line')).toHaveCount(2)
  await expect(page.locator('path.trail-line')).toHaveCount(0)

  await page.evaluate(() => localStorage.setItem('radius-asked', 'true'))
  await page.reload()
  await locateButton(page).click()
  await expect(cell('Toward', 'Time (estimate)')).toHaveText('about 20 min')
  await expect(cell('Away', 'Time (estimate)')).toHaveText('—')
  await expect(cell('Ballistic', 'Time (estimate)')).toHaveText('Go to shelter now')
  await expect(page.locator('.target-row', { hasText: 'about 20 min (estimate)' })).toHaveCount(1)
  await expect(page.locator('.target-row', { hasText: 'Go to shelter now' })).toHaveCount(1)

  // The estimate follows the device: half the distance, half the time.
  await context.setGeolocation({ latitude: 50.5, longitude: 31.0, accuracy: 30 })
  await expect(cell('Toward', 'Time (estimate)')).toHaveText('about 10 min')

  const popup = page.locator('.leaflet-popup-content')
  await page.locator('.air-icon[title*="Toward"]').dispatchEvent('click')
  await expect(popup).toContainText('Launch zone (source): Kursk, Russia')
  await expect(popup).toContainText('Time to your position: about 10 min (rough estimate; ignores air defence and turns)')
  await page.locator('.air-icon[title*="Ballistic"]').dispatchEvent('click')
  await expect(popup.last()).toContainText('Ballistic missile: go to shelter now.')
  await expect(popup.last()).not.toContainText('Time to')
  // The map moves so that no overlay covers the message (a trial click checks what is on top).
  await expect(popup).toHaveCount(1)
  await page.locator('.popup-shelter').click({ trial: true, position: { x: 8, y: 8 } })
  // Again after closing it and moving the map, so that the popup would open under the search bar.
  await page.locator('.leaflet-popup-close-button').click()
  await expect(popup).toHaveCount(0)
  const marker = page.locator('.air-icon[title*="Ballistic"]')
  const top = (await marker.boundingBox())!.y
  await page.locator('.leaflet-container').focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect.poll(async () => (await marker.boundingBox())!.y).toBeLessThan(top - 60)
  await marker.dispatchEvent('click')
  await page.locator('.popup-shelter').click({ trial: true, position: { x: 8, y: 8 } })
})

test('sets the radius of the circle from the selected-point chip', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await serveMapa(page, mapaBody([airObject()]))
  await page.goto('./')
  await clickMapCentre(page)
  const radius = page.getByRole('spinbutton', { name: /Radius in km/ })
  const circle = page.locator('path.radius-circle')
  await expect(radius).toHaveValue('100')
  const before = (await circle.boundingBox())!.width

  await radius.fill('200')
  await expect.poll(async () => (await circle.boundingBox())!.width).toBeGreaterThan(before * 1.8)

  // Out-of-range input is clamped to the limit when the field loses focus.
  await radius.fill('5000')
  await radius.blur()
  await expect(radius).toHaveValue('1000')

  // The radius persists across reloads.
  await page.reload()
  await clickMapCentre(page)
  await expect(page.getByRole('spinbutton', { name: /Radius in km/ })).toHaveValue('1000')

  // Turning the radius off removes the circle and disables the field.
  await page.getByRole('checkbox', { name: 'Radius', exact: true }).uncheck()
  await expect(circle).toHaveCount(0)
  await expect(page.getByRole('spinbutton', { name: /Radius in km/ })).toBeDisabled()
})

const KYIV = { latitude: 50.45, longitude: 30.52, accuracy: 30 }
const locateButton = (page: Page) => page.getByRole('button', { name: 'My location', exact: true })
const locationMarker = (page: Page) => page.locator('.selected-point-icon[title="Your position"]')

test('follows the device position, asks for a radius once, and stops on a map click', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation(KYIV)
  await serveSnapshot(page, snapshot())
  await serveMapa(page, mapaBody([airObject()]))
  await page.goto('./')
  await expect(page.locator('.air-icon')).toHaveCount(1)
  // Nothing is requested before the press.
  await expect(locateButton(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(locationMarker(page)).toHaveCount(0)

  await locateButton(page).click()
  await expect(locationMarker(page)).toHaveCount(1)
  await expect(page.locator('.target-row')).toContainText(/\d+ km/)
  const question = page.getByRole('form', { name: 'Radius around your location' })
  await expect(question).toBeVisible()
  await expect(page.locator('path.radius-circle')).toHaveCount(0) // not before the answer
  await question.getByRole('spinbutton').fill('5')
  await question.getByRole('button', { name: 'Show radius' }).click()
  await expect(question).toBeVisible() // below the minimum
  await question.getByRole('spinbutton').fill('150')
  await question.getByRole('button', { name: 'Show radius' }).click()
  await expect(question).toHaveCount(0)
  await expect(page.locator('path.radius-circle')).toHaveCount(1)
  await expect(page.locator('.point-chip')).toContainText(/My location ±30 m · \d+ s ago/)

  // No other overlay covers the longer chip (a trial click checks what is on top).
  await page.locator('.point-live').click({ trial: true })
  await page.getByRole('button', { name: 'Clear selected point' }).click({ trial: true })

  // The point moves with the device, without another press.
  const distance = await page.locator('.target-row').textContent()
  await context.setGeolocation({ latitude: 50.1, longitude: 31.3, accuracy: 8000 })
  await expect(page.locator('.point-chip')).toContainText('±8 km (rough estimate)')
  await expect(page.locator('.target-row')).not.toHaveText(distance!)

  // Choosing another point ends following; nothing about the location is stored.
  await clickMapCentre(page)
  await expect(locateButton(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(locationMarker(page)).toHaveCount(0)
  await expect(page.locator('.selected-point-icon[title="Selected point"]')).toHaveCount(1)
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/50\.|30\.52|31\.3/)

  // The question is not repeated, also after a reload.
  await page.reload()
  await locateButton(page).click()
  await expect(page.locator('.point-chip')).toContainText('My location')
  await expect(question).toHaveCount(0)
  await expect(page.locator('path.radius-circle')).toHaveCount(1)
  // Switching following off keeps the last position as an ordinary point.
  await locateButton(page).click()
  await expect(page.locator('.selected-point-icon[title="Selected point"]')).toHaveCount(1)
})

test('"No radius" shows the location without a circle', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation(KYIV)
  await serveSnapshot(page, snapshot())
  await page.goto('./')
  await locateButton(page).click()
  await page.getByRole('button', { name: 'No radius' }).click()
  await expect(page.locator('.point-chip')).toContainText('My location')
  await expect(page.locator('path.radius-circle')).toHaveCount(0)
})

test('explains blocked and unavailable locations and keeps the selected point', async ({ page }) => {
  // Fail like a browser does, with the code chosen by the test; afterwards deliver one fix and lose the signal.
  await page.addInitScript(() => {
    let call = 0
    const fail = (code: number) => ({ code, message: '', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }) as GeolocationPositionError
    navigator.geolocation.watchPosition = (onFix, onError) => {
      call += 1
      const current = call
      setTimeout(() => {
        if (current === 1) onError!(fail(1))
        else if (current === 2) onError!(fail(3))
        else {
          onFix({ coords: { latitude: 50.45, longitude: 30.52, accuracy: 20 }, timestamp: Date.now() } as GeolocationPosition)
          setTimeout(() => onError!(fail(2)), 50)
          window.addEventListener('test-withdraw-permission', () => onError!(fail(1)))
        }
      }, 50)
      return current
    }
  })
  await serveSnapshot(page, snapshot())
  await page.goto('./')
  await clickMapCentre(page)
  await locateButton(page).click()
  await expect(page.getByRole('alert')).toContainText('Location is blocked')
  await expect(page.locator('.selected-point-icon[title="Selected point"]')).toHaveCount(1)
  await page.getByRole('button', { name: 'Close location message' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await locateButton(page).click()
  await expect(page.getByRole('alert')).toContainText('No location received in time')
  await locateButton(page).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('button', { name: 'No radius' }).click()
  await expect(page.locator('.point-chip')).toContainText('no signal, last')
  // Withdrawn permission keeps the last position instead of going back to the point chosen before.
  await page.evaluate(() => window.dispatchEvent(new Event('test-withdraw-permission')))
  await expect(page.getByRole('alert')).toContainText('Location is blocked')
  await expect(page.locator('.point-chip')).toContainText('Point 50.450, 30.520')
})

test('trends show target movement while the followed point moves', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'logic is the same on both')
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation(KYIV)
  await serveSnapshot(page, snapshot())
  await serveMapa(page, mapaBody([airObject({ lat: 50.45, lon: 32 })]))
  await page.goto('./')
  await locateButton(page).click()
  await page.getByRole('button', { name: 'No radius' }).click()
  // The user drives away from the target (30.52 → 29.5) while the target flies closer to them (32 → 31.8).
  await context.setGeolocation({ ...KYIV, longitude: 29.5 })
  await expect(page.locator('.point-chip')).toContainText('29.5000')
  await serveMapa(page, mapaBody([airObject({ lat: 50.45, lon: 31.8 })], nowSec() + 1))
  await page.getByRole('button', { name: 'Refresh all sources now' }).click()
  await expect(page.locator('#air-table tr.decreased')).toBeVisible()
})

test('suggests settlements while typing without sending the text anywhere', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  const nominatimCalls: string[] = []
  await page.route('https://nominatim.openstreetmap.org/**', route => {
    nominatimCalls.push(route.request().url())
    return route.abort()
  })
  await page.goto('./')
  const search = page.getByRole('combobox', { name: 'Find a place' })
  await search.fill('Харк')
  const list = page.getByRole('listbox', { name: 'Settlement suggestions' })
  await expect(list).toBeVisible()
  await expect(list.getByRole('option').first()).toContainText('Харків')
  await expect(list.getByRole('option').first()).toContainText('city · Харківський р-н, Харківська обл.')
  await search.press('ArrowDown')
  await expect(search).toHaveAttribute('aria-activedescendant', /.+/)
  await expect(list.getByRole('option').first()).toHaveAttribute('aria-selected', 'true')
  await search.press('Enter')
  await expect(list).toBeHidden()
  await expect(search).toHaveValue('Харків')
  await expect(page.locator('.point-chip')).toBeVisible()
  await expect(page.locator('footer')).toContainText('Selected point set to Харків, Харківський р-н, Харківська обл.')
  // Latin input, a repeated village name narrowed by oblast, and mouse/touch selection.
  await search.fill('ivanivka, odes')
  await expect(list.getByRole('option').first()).toContainText('Одеська обл.')
  await list.getByRole('option').first().click()
  await expect(search).toHaveValue('Іванівка')
  // Escape closes the list; unknown text points to Find.
  await search.fill('Од')
  await expect(list).toBeVisible()
  await search.press('Escape')
  await expect(list).toBeHidden()
  await search.fill('Qqqzzz')
  await expect(page.getByText('No settlement matches. Press Find to search addresses.')).toBeVisible()
  expect(nominatimCalls).toEqual([])
})

test('Find lists Nominatim results to choose from', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  const queries: string[] = []
  await page.route('https://nominatim.openstreetmap.org/**', route => {
    const url = new URL(route.request().url())
    queries.push(`${url.searchParams.get('q')}|${url.searchParams.get('limit')}`)
    return route.fulfill({
      contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify([
        { lat: '50.4473', lon: '30.5223', display_name: 'Хрещатик, Київ, Україна' },
        { lat: '50.45', lon: '30.52', display_name: 'Хрещатик, Печерський район, Київ, Україна' },
        { lat: 'bad', lon: '30', display_name: 'Invalid' }
      ])
    })
  })
  await page.goto('./')
  const search = page.getByRole('combobox', { name: 'Find a place' })
  await search.fill('Хрещатик 1')
  await page.getByRole('button', { name: 'Find' }).click()
  const results = page.getByRole('listbox', { name: 'Search results' })
  await expect(results.getByRole('option')).toHaveCount(2)
  await expect(page.getByText('2 results from OpenStreetMap. Choose one.')).toBeVisible()
  await expect(search).toBeFocused() // focus returns from the Find button
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.locator('footer')).toContainText('Selected point set to Хрещатик, Печерський район, Київ, Україна')
  expect(queries).toEqual(['Хрещатик 1|5'])
})

test('Find keeps the settlement suggestions first and tells identical villages apart (#41)', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  let fail = false
  await page.route('https://nominatim.openstreetmap.org/**', route => fail
    ? route.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' })
    : route.fulfill({
      contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify([
        { lat: '49.66', lon: '24.93', display_name: 'Під білою горою, Zabolottsi Rural Hromada, Zolochiv Raion, Lviv Oblast, Ukraine' },
        // The same village as a bundled suggestion (same name, a few hundred metres away): not listed twice.
        { lat: '49.861', lon: '35.240', display_name: 'Білоусове, Богодухівський район, Харківська область, Україна' }
      ])
    }))
  await page.goto('./')
  const search = page.getByRole('combobox', { name: 'Find a place' })
  await search.fill('Білоу')
  const suggestions = page.getByRole('listbox', { name: 'Settlement suggestions' }).getByRole('option')
  await expect(suggestions).toHaveCount(8)
  await expect(page.getByText(/7 more settlements match\. Keep typing/)).toBeVisible()
  // Two villages Білоусове in one hromada differ only by their coordinates.
  const twins = suggestions.filter({ hasText: 'Великоолександрівська громада' })
  await expect(twins).toHaveCount(2)
  await expect(twins.nth(0)).toContainText('47.326° N, 33.237° E')
  await expect(twins.nth(1)).toContainText('47.315° N, 33.231° E')

  await page.getByRole('button', { name: 'Find' }).click()
  const results = page.getByRole('listbox', { name: 'Search results' }).getByRole('option')
  await expect(results).toHaveCount(9)
  await expect(results.first()).toContainText('Білоус')
  await expect(results.last()).toContainText('Під білою горою')
  await expect(results.last()).toHaveClass(/osm-first/)
  await expect(page.getByText('8 settlements and 1 result from OpenStreetMap. Choose one.')).toBeVisible()

  // When OpenStreetMap fails, the settlements stay available.
  fail = true
  await search.fill('Білоус')
  await page.getByRole('button', { name: 'Find' }).click()
  await expect(page.getByText(/Place search unavailable: search returned HTTP 503\. Choose a settlement below/)).toBeVisible()
  await expect(page.getByRole('listbox', { name: 'Settlement suggestions' }).getByRole('option')).toHaveCount(8)
})

test('typing after Find drops the pending Nominatim results', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await page.route('https://nominatim.openstreetmap.org/**', async route => {
    await new Promise(resolve => setTimeout(resolve, 800))
    await route.fulfill({
      contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify([{ lat: '50.4473', lon: '30.5223', display_name: 'Хрещатик, Київ, Україна' }])
    }).catch(() => undefined) // the page may have aborted the request already
  })
  await page.goto('./')
  const search = page.getByRole('combobox', { name: 'Find a place' })
  await search.fill('Хрещатик')
  await page.getByRole('button', { name: 'Find' }).click()
  await search.fill('Харків')
  await expect(page.getByRole('listbox', { name: 'Settlement suggestions' })).toBeVisible()
  await page.waitForTimeout(1200)
  await expect(page.getByRole('listbox', { name: 'Settlement suggestions' })).toBeVisible()
  await expect(page.getByText(/results? from OpenStreetMap/)).toHaveCount(0)
})

test('shows an explicit regional source failure without fabricated observations', async ({ page }) => {
  await serveSnapshot(page, { version: 2, fetchedAt: null, lastAttemptAt: new Date().toISOString(), error: 'HTTP 502', records: null })
  await page.goto('./')
  await expect(sourceStatus(page, 'Regional alerts', 'Unavailable')).toBeVisible()
  await page.getByRole('button', { name: /Alerts: unavailable/ }).click()
  await expect(page.getByText('No current regional alert data is available from the source.')).toBeVisible()
  await expect(page.locator('path.region-area')).toHaveCount(0)
})

test('marks an old snapshot as stale instead of live', async ({ page }) => {
  const old = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  await serveSnapshot(page, snapshot({ fetchedAt: old, lastAttemptAt: old }))
  await page.goto('./')
  await expect(sourceStatus(page, 'Regional alerts', 'Stale')).toBeVisible()
  await expect(page.getByRole('button', { name: /Alerts: 2 oblasts \(stale\)/ })).toBeVisible()
  await expect(page.locator('path.region-stale')).toHaveCount(2)
})

test('keeps last valid data visible when a later refresh fails', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await page.goto('./')
  await expect(page.locator('path.region-area')).toHaveCount(2)
  await page.unroute(SNAPSHOT)
  await page.route(SNAPSHOT, route => route.fulfill({ status: 404, body: 'not found' }))
  await page.getByRole('button', { name: 'Refresh all sources now' }).click()
  await expect(sourceStatus(page, 'Regional alerts', 'Unavailable')).toBeVisible()
  await expect(page.locator('path.region-area')).toHaveCount(2)
  await expect(page.getByRole('button', { name: /Alerts: 2 oblasts/ })).toBeVisible()
})

test('shows offline status when the network drops', async ({ page, context }) => {
  await serveSnapshot(page, snapshot())
  await page.goto('./')
  await expect(sourceStatus(page, 'Regional alerts', 'Live')).toBeVisible()
  await context.setOffline(true)
  await expect(page.getByText('You are offline', { exact: false })).toBeVisible()
  await context.setOffline(false)
})

test('mobile: target list is a bottom sheet and settings open in a drawer', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'mobile layout only')
  await serveSnapshot(page, snapshot())
  await serveMapa(page, mapaBody([airObject()]))
  await page.goto('./')
  const sheet = page.locator('.targets-panel')
  await expect(sheet).toHaveAttribute('data-sheet', 'half')
  await page.getByRole('button', { name: /Resize target list/ }).click()
  await expect(sheet).toHaveAttribute('data-sheet', 'full')
  await expect(page.getByLabel('Trails')).toBeHidden()
  await openControls(page)
  await expect(page.getByLabel('Trails')).toBeVisible()
  await page.getByRole('button', { name: 'Close layers and settings' }).click()
  await expect(page.getByLabel('Trails')).toBeHidden()
})

/** Overlays that must never cover each other on phones (#33). */
const MOBILE_OVERLAYS = {
  search: '.search-overlay', status: '.status-line-overlay', gear: '.gear-button', point: '.point-chip',
  locate: '.locate-button', question: '.radius-prompt',
  zoom: '.leaflet-control-zoom', targets: '.targets-panel', attribution: '.leaflet-control-attribution'
}

async function overlayOverlaps(page: Page) {
  return page.evaluate(selectors => {
    const boxes = Object.entries(selectors).flatMap(([name, selector]) => {
      const element = document.querySelector(selector)
      const box = element?.getBoundingClientRect()
      return box && box.width > 0 && box.height > 0 ? [{ name, box }] : []
    })
    const overlaps: string[] = []
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => {
      const width = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left)
      const height = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top)
      if (width > 1 && height > 1) overlaps.push(`${a.name} × ${b.name}`)
    }))
    const status = document.querySelector('.status-line')
    return {
      overlaps,
      visible: boxes.map(entry => entry.name),
      statusClipped: !!status && status.scrollWidth > status.clientWidth + 1,
      horizontalScroll: document.documentElement.scrollWidth > window.innerWidth,
      headerHeight: document.querySelector('#app-header')!.getBoundingClientRect().height
    }
  }, MOBILE_OVERLAYS)
}

for (const [width, height] of [[360, 640], [412, 915], [640, 360], [915, 412]]) {
  test(`mobile ${width}×${height}: header fits one line and map overlays do not overlap`, async ({ page, context }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'phone sizes only')
    await page.setViewportSize({ width, height })
    await serveSnapshot(page, snapshot({ fetchedAt: new Date(Date.now() - 20 * 60_000).toISOString() }))
    await serveMapa(page, mapaBody([airObject(), airObject({ id: 102, lat: 48.5, lon: 35 })]))
    await page.goto('./')
    await expect(page.getByRole('heading', { name: 'Ukraine Air Alert Map' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Alerts: 2 oblasts \(stale\)/ })).toBeVisible()
    await expect(page.locator('.target-row')).toHaveCount(2)
    // Select a point near the left edge, away from the markers, so the point chip is shown too.
    const map = page.locator('.leaflet-container')
    const box = (await map.boundingBox())!
    await map.click({ position: { x: box.width * 0.12, y: box.height * 0.42 } })
    await expect(page.getByRole('button', { name: 'Clear selected point' })).toBeVisible()

    const layout = await overlayOverlaps(page)
    expect(layout.visible).toEqual(expect.arrayContaining(['search', 'status', 'gear', 'point', 'zoom', 'targets', 'attribution']))
    expect(layout.overlaps).toEqual([])
    expect(layout.statusClipped).toBe(false)
    expect(layout.horizontalScroll).toBe(false)
    expect(layout.headerHeight).toBeLessThanOrEqual(56)

    // The radius question and the longer "My location" chip must fit too.
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ ...KYIV, accuracy: 12_000 })
    await locateButton(page).click()
    await expect(page.locator('.radius-prompt')).toBeVisible()
    const asking = await overlayOverlaps(page)
    expect(asking.visible).toEqual(expect.arrayContaining(['locate', 'question']))
    expect(asking.overlaps).toEqual([])
    await page.getByRole('button', { name: 'Show radius' }).click()
    await expect(page.locator('.point-chip')).toContainText('rough estimate')
    const following = await overlayOverlaps(page)
    expect(following.visible).toEqual(expect.arrayContaining(['locate', 'point']))
    expect(following.overlaps).toEqual([])
    expect(following.horizontalScroll).toBe(false)

    // The collapsed disclaimer keeps its first sentence and expands on demand.
    await expect(page.getByText('Approximate data — not official.')).toBeVisible()
    await expect(page.getByText(/Positions come from open-source reports/)).toBeHidden()
    await page.getByRole('button', { name: 'Details' }).click()
    await expect(page.getByText(/Positions come from open-source reports/)).toBeVisible()
    expect((await overlayOverlaps(page)).overlaps).toEqual([])

    // With the header hidden, everything moves up together.
    await page.getByRole('button', { name: 'Hide header' }).click()
    await expect(page.locator('.air-counters')).toHaveCount(0)
    const hidden = await overlayOverlaps(page)
    expect(hidden.overlaps).toEqual([])
    expect(hidden.horizontalScroll).toBe(false)

    // Touch targets of the map controls stay at least 44 px high.
    for (const name of ['Find', 'Refresh all sources now', 'Layers, settings and legend']) {
      expect((await page.getByRole('button', { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }
  })
}

/** Hides a section, reloads, checks that it stayed hidden, and shows it again. */
async function checkSection(page: Page, hide: string, show: string, content: Locator, prepare?: () => Promise<void>) {
  await expect(content).toBeVisible()
  await page.getByRole('button', { name: hide }).click()
  await expect(content).toBeHidden()
  await expect(page.getByRole('button', { name: show })).toBeFocused()
  await page.reload()
  await prepare?.()
  await expect(page.getByRole('button', { name: show })).toBeVisible()
  await expect(content).toBeHidden()
  await page.getByRole('button', { name: show }).press('Enter')
  await expect(content).toBeVisible()
}

test('sections can be hidden, stay hidden after a reload, and come back (#44)', async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === 'mobile'
  await serveSnapshot(page, snapshot())
  await serveMapa(page, mapaBody([airObject()]))
  await page.goto('./')

  // Phones start with the disclaimer collapsed; the label itself never disappears.
  if (mobile) await page.getByRole('button', { name: 'Details about approximate data' }).click()
  await checkSection(page, 'Hide disclaimer details', 'Details about approximate data', page.getByText(/Positions come from open-source reports/))
  await checkSection(page, 'Hide header', 'Show header', page.locator('.air-counters'))
  await checkSection(page, 'Air objects (approximate)', 'Air objects (approximate)', page.locator('#air-table'))
  // Phones show the one-line status instead of the card.
  if (!mobile) await checkSection(page, 'Hide source status details', 'Show source status details', page.locator('#status-details'))

  await openControls(page)
  const legend = page.locator('.legend').filter({ visible: true })
  await legend.locator('summary').click()
  await expect(legend.locator('.legend-rows')).toBeHidden()
  await page.reload()
  await openControls(page)
  await expect(legend.locator('.legend-rows')).toBeHidden()
  await legend.locator('summary').press('Enter')
  await expect(legend.locator('.legend-rows')).toBeVisible()
})

async function hideAllSections(page: Page) {
  await page.addInitScript(() => {
    for (const name of ['disclaimer', 'header', 'legend', 'status', 'air-table']) localStorage.setItem(`section-${name}`, 'false')
  })
}

test('with every section hidden, the label and source problems stay visible (#44)', async ({ page, context }, testInfo) => {
  await hideAllSections(page)
  const old = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  await serveSnapshot(page, snapshot({ fetchedAt: old, lastAttemptAt: old }))
  await page.route(MAPA, route => route.fulfill({ status: 403, contentType: 'text/html', body: '' }))
  await page.goto('./')
  await expect(page.getByText('Approximate data — not official.')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Ukraine Air Alert Map' })).toBeAttached()
  await expect(page.getByText('mapa.ua unavailable:', { exact: false })).toBeVisible()
  if (testInfo.project.name === 'desktop') {
    await expect(page.locator('.status-card')).toContainText('Air objects: Unavailable · Regional alerts: Stale')
  } else {
    await expect(sourceStatus(page, 'Regional alerts', 'Stale')).toBeVisible()
  }
  await context.setOffline(true)
  await expect(page.getByText('You are offline', { exact: false })).toBeVisible()
  await expect(visibleText(page, /Offline/)).toBeVisible()
  await context.setOffline(false)
})

test('the closed status card still reports a failed fetch of a live source (#44)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'phones have no status card')
  await hideAllSections(page)
  await serveSnapshot(page, snapshot({ error: 'HTTP 502' }))
  await page.goto('./')
  await expect(page.locator('.status-card')).toContainText('Sources: Live')
  await expect(page.locator('.status-error').filter({ visible: true })).toContainText('HTTP 502')
})

test('hiding the header enlarges the map and Leaflet follows (#44)', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await serveMapa(page, mapaBody([airObject()]))
  await page.goto('./')
  const map = page.locator('.leaflet-container')
  const marker = page.locator('.air-icon')
  await expect(marker).toHaveCount(1)
  const offset = async () => {
    const [box, icon] = [(await map.boundingBox())!, (await marker.boundingBox())!]
    return { height: box.height, fromCentre: icon.y - (box.y + box.height / 2) }
  }
  const before = await offset()
  await page.getByRole('button', { name: 'Hide header' }).click()
  await expect.poll(async () => (await offset()).height).toBeGreaterThan(before.height + 40)
  // Without invalidateSize() the map keeps its old centre and the marker drifts by half of the added height.
  await expect.poll(async () => Math.abs((await offset()).fromCentre - before.fromCentre)).toBeLessThanOrEqual(2)
})

test('"Full table below" opens the hidden table and scrolls to it (#44)', async ({ page }) => {
  await hideAllSections(page)
  await serveSnapshot(page, snapshot())
  await serveMapa(page, mapaBody(Array.from({ length: 30 }, (_, i) => airObject({ id: i + 1 }))))
  await page.goto('./')
  await expect(page.locator('.target-row')).toHaveCount(30)
  await expect(page.locator('#air-table')).toHaveCount(0)
  await page.getByRole('link', { name: /Full table below/ }).click()
  await expect(page.locator('#air-table')).toBeVisible()
  await expect.poll(async () => Math.abs((await page.locator('#air-heading').boundingBox())!.y)).toBeLessThan(5)
})

test('a short desktop window keeps the desktop layout', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'mouse-only screens')
  await page.setViewportSize({ width: 1280, height: 480 })
  await serveSnapshot(page, snapshot())
  await page.goto('./')
  await expect(page.getByLabel('Trails')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Layers, settings and legend' })).toBeHidden()
  await expect(page.getByText(/Positions come from open-source reports/)).toBeVisible()
})

test.describe('service worker', () => {
  test.use({ serviceWorkers: 'allow' })

  test('a repeat visit loads the app, not an offline page', async ({ page, browserName }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop' || browserName !== 'chromium', 'one browser is enough')
    await page.goto('./')
    await page.evaluate(async () => { await navigator.serviceWorker.ready })
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Ukraine Air Alert Map' })).toBeVisible()
    expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  })
})
