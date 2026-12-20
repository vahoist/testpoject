import { expect, test, type Page } from '@playwright/test'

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

// Never hit the real mapa.ua in tests; individual tests override this (later routes take precedence).
test.beforeEach(async ({ page }) => {
  await serveMapa(page, mapaBody([]))
})

test('shows the main map and data limitations', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Ukraine Air Alert Map' })).toBeVisible()
  await expect(page.getByText('Approximate data — not official.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Refresh now' })).toBeVisible()
  await expect(page.getByText('Regional alerts: Live')).toBeVisible()
  await expect(page.getByText('Air objects: Live')).toBeVisible()
})

test('shows regional alerts from the snapshot as references, not target tracks', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await page.goto('./')
  await expect(page.getByText('2 regions with active alerts reported')).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Lviv oblast', exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Vovchanska community' })).toBeVisible()
  await expect(page.getByRole('cell', { name: /Kharkiv \(Kharkiv oblast centre\)/ })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Artillery shelling threat' })).toBeVisible()
  await expect(page.locator('.target-icon')).toHaveCount(2)
})

test('shows active mapa.ua air objects with markers, trajectories and details', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await serveMapa(page, mapaBody([
    airObject(),
    airObject({ id: 102, kind: 'missile_cruise', title: 'Ракета на Одесу', lat: 46.6, lon: 30.9, heading: 10 }),
    airObject({ id: 103, status: 'eliminated' }),
    airObject({ id: 104, status: 'lost' })
  ]))
  await page.goto('./')
  await expect(page.getByText('2 active objects shown · 2 lost/eliminated not shown')).toBeVisible()
  await expect(page.locator('.air-icon')).toHaveCount(2)
  await expect(page.locator('path.trajectory-line')).toHaveCount(2)
  await expect(page.getByRole('cell', { name: 'Шахед курсом на Київ' })).toBeVisible()
  await expect(page.getByRole('cell', { name: /Cruise missile/ })).toBeVisible()
  await expect(page.getByRole('cell', { name: '300° · 160 km/h' })).toBeVisible()
})

test('marks a decreasing distance red and an increasing one green', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  const ts = nowSec()
  await serveMapa(page, mapaBody([airObject({ id: 1, lat: 50.0 }), airObject({ id: 2, lat: 48.0, lon: 33.0, title: 'Away' })], ts - 20))
  await page.goto('./')
  await expect(page.locator('.air-icon')).toHaveCount(2)
  await page.locator('.leaflet-container').click({ position: { x: 90, y: 30 } }) // north-west, clear of the zoom control
  await expect(page.getByText(/Selected point: \d/)).toBeVisible()
  // Next update: object 1 moves toward the north-west point, object 2 moves away.
  await serveMapa(page, mapaBody([airObject({ id: 1, lat: 50.8, lon: 30.5 }), airObject({ id: 2, lat: 47.0, lon: 34.0, title: 'Away' })], ts))
  await page.getByRole('button', { name: 'Refresh now' }).click()
  const closer = page.locator('#air-table tr.decreased')
  const farther = page.locator('#air-table tr.increased')
  await expect(closer).toHaveCount(1)
  await expect(closer).toContainText('Decreased (closer)')
  await expect(farther).toHaveCount(1)
  await expect(farther).toContainText('Increased (farther)')
  expect(await closer.locator('td').last().evaluate(el => getComputedStyle(el).color)).toBe('rgb(159, 29, 20)')
  expect(await farther.locator('td').last().evaluate(el => getComputedStyle(el).color)).toBe('rgb(23, 107, 52)')
})

test('hides stale air objects by default and shows them on request', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await serveMapa(page, mapaBody([airObject({ id: 1, last_seen: nowSec() - 2 * 3600 })]))
  await page.goto('./')
  await expect(page.getByText(/No recently reported air objects\. 1 active object with older reports is hidden/)).toBeVisible()
  await expect(page.locator('.air-icon')).toHaveCount(0)
  await page.getByLabel('Show stale air objects').check()
  await expect(page.locator('.air-icon.stale')).toHaveCount(1)
  await expect(page.getByRole('cell', { name: /^Stale \(\d+ min ago\)$/ })).toBeVisible()
})

test('reports a mapa.ua failure without fabricating objects', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await page.route(MAPA, route => route.fulfill({ status: 403, contentType: 'text/html', body: '<html>challenge</html>' }))
  await page.goto('./')
  await expect(page.getByText('mapa.ua unavailable:', { exact: false })).toBeVisible()
  await expect(page.getByText('Air objects: Unavailable')).toBeVisible()
  await expect(page.locator('.air-icon')).toHaveCount(0)
  // Regional alerts keep working independently.
  await expect(page.getByText('2 regions with active alerts reported')).toBeVisible()
})

test('supports manual point selection, distances, and clearing', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await page.goto('./')
  const map = page.locator('.leaflet-container')
  await map.click({ position: { x: 40, y: 120 } })
  await expect(page.getByRole('button', { name: 'Clear selected point' })).toBeVisible()
  await expect(page.getByText(/Selected point: \d/)).toBeVisible()
  await expect(page.getByRole('cell', { name: /^\d+\.\d km$/ }).first()).toBeVisible()
  await expect(page.locator('.leaflet-interactive').first()).toBeVisible() // radius polygon
  await page.getByRole('button', { name: 'Clear selected point' }).click()
  await expect(page.getByRole('button', { name: 'Clear selected point' })).toBeHidden()
})

test('shows an explicit regional source failure without fabricated observations', async ({ page }) => {
  await serveSnapshot(page, { version: 2, fetchedAt: null, lastAttemptAt: new Date().toISOString(), error: 'HTTP 502', records: null })
  await page.goto('./')
  await expect(page.getByText('Source unavailable.', { exact: false }).first()).toBeVisible()
  await expect(page.getByText('No current regional alert data is available from the source.', { exact: false })).toBeVisible()
  await expect(page.locator('.target-icon')).toHaveCount(0)
})

test('marks an old snapshot as stale instead of live', async ({ page }) => {
  const old = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  await serveSnapshot(page, snapshot({ fetchedAt: old, lastAttemptAt: old }))
  await page.goto('./')
  await expect(page.getByText('Regional alerts: Stale')).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Stale' }).first()).toBeVisible()
})

test('keeps last valid data visible when a later refresh fails', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await page.goto('./')
  await expect(page.getByRole('cell', { name: 'Lviv oblast', exact: true })).toBeVisible()
  await page.unroute(SNAPSHOT)
  await page.route(SNAPSHOT, route => route.fulfill({ status: 404, body: 'not found' }))
  await page.getByRole('button', { name: 'Refresh now' }).click()
  await expect(page.getByText('Source unavailable', { exact: false }).first()).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Lviv oblast', exact: true })).toBeVisible()
})

test('shows offline status when the network drops', async ({ page, context }) => {
  await serveSnapshot(page, snapshot())
  await page.goto('./')
  await expect(page.getByText('Regional alerts: Live')).toBeVisible()
  await context.setOffline(true)
  await expect(page.getByText('You are offline', { exact: false })).toBeVisible()
  await context.setOffline(false)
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
