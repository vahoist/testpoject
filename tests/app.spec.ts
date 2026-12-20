import { expect, test, type Page } from '@playwright/test'

const SNAPSHOT = '**/alert-snapshot.json*'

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

async function serveSnapshot(page: Page, body: unknown, status = 200) {
  await page.route(SNAPSHOT, route => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }))
}

test('shows the main map and source limitation', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Ukraine Air Alert Map' })).toBeVisible()
  await expect(page.getByText('Regional alerts only', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Refresh now' })).toBeVisible()
  await expect(page.getByText('Live snapshot')).toBeVisible()
})

test('shows regional alerts from the snapshot without presenting them as target tracks', async ({ page }) => {
  await serveSnapshot(page, snapshot())
  await page.goto('./')
  await expect(page.getByText('2 regions with active alerts reported')).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Lviv oblast', exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Vovchanska community' })).toBeVisible()
  await expect(page.getByRole('cell', { name: /Kharkiv \(Kharkiv oblast centre\)/ })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Artillery shelling threat' })).toBeVisible()
  await expect(page.locator('.target-icon')).toHaveCount(2)
  await expect(page.getByText('not individual air targets', { exact: false })).toBeVisible()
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

test('shows an explicit source failure without fabricated observations', async ({ page }) => {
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
  await expect(page.getByText('Stale data', { exact: false }).first()).toBeVisible()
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
  await expect(page.getByText('Live snapshot')).toBeVisible()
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
