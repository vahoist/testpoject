import { expect, test } from '@playwright/test'

test('shows the main map and source limitation', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ukraine Air Alert Map' })).toBeVisible()
  await expect(page.getByText('Informational only.', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Refresh now' })).toBeVisible()
  await expect(page.getByText('public air-alert region status', { exact: false })).toBeVisible()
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
  await expect(page.getByText('No valid observations are currently available.', { exact: true })).toBeVisible()
})
