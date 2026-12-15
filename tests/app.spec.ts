import { expect, test } from '@playwright/test'

test('shows the main map and source limitation', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ukraine Air Alert Map' })).toBeVisible()
  await expect(page.getByText('Regional alerts only', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Refresh now' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Active air-alert regions' })).toBeVisible()
})

test('supports manual point selection and clearing', async ({ page }) => {
  await page.goto('/')
  const map = page.locator('.leaflet-container')
  await map.click({ position: { x: 300, y: 250 } })
  await expect(page.getByRole('button', { name: 'Clear selected point' })).toBeVisible()
  await page.getByRole('button', { name: 'Clear selected point' }).click()
  await expect(page.getByRole('button', { name: 'Clear selected point' })).toBeHidden()
})

test('shows an explicit source failure without fabricated observations', async ({ page }) => {
  await page.route('https://siren.pp.ua/api/v3/alerts', route => route.abort())
  await page.goto('/')
  await expect(page.getByText('Source unavailable.', { exact: false }).first()).toBeVisible()
  await expect(page.getByText('No current regional alert data is available from the source.', { exact: false })).toBeVisible()
})

test('shows source-provided regional alerts without presenting them as target tracks', async ({ page }) => {
  await page.route('https://siren.pp.ua/api/v3/alerts', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify([{
      id: '12',
      name_en: 'Lviv oblast',
      name: 'Львівська область',
      active: true,
      changed: new Date().toISOString()
    }])
  }))
  await page.goto('/')
  await expect(page.getByText('1 active region alert reported')).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Львівська область' })).toBeVisible()
  await expect(page.getByText('not individual air targets', { exact: false })).toBeVisible()
})
