/* global document, innerWidth */
import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { resolve } from 'node:path'
import mongoose from 'mongoose'
import { connect, localUri } from '../server/src/models.js'
import { seed } from '../server/src/seed.js'
import { application } from '../server/src/app.js'
const dbName = 'incidentops_test_' + randomUUID().replaceAll('-', '')
const passwords = { admin: randomUUID(), engineer: randomUUID() }
let origin, server
test.beforeAll(async () => {
  await connect(localUri, { dbName })
  await seed(passwords)
  // Reserve an ephemeral loopback port before installing origin validation.
  const { createServer } = await import('node:http')
  server = createServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  origin = 'http://127.0.0.1:' + server.address().port
  server.on(
    'request',
    application({
      secret: randomUUID(),
      origin,
      clientDir: resolve('client/dist'),
    }),
  )
})
test.afterAll(async () => {
  if (server) await new Promise((r) => server.close(r))
  if (mongoose.connection.name === dbName)
    await mongoose.connection.dropDatabase()
  await mongoose.disconnect()
})
async function login(page, admin = false) {
  await page.goto(origin)
  await page
    .getByLabel('Email address')
    .fill((admin ? 'admin' : 'sam') + '@incidentops.example')
  await page
    .getByLabel('Password', { exact: true })
    .fill(passwords[admin ? 'admin' : 'engineer'])
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(
    page.getByRole('heading', { name: 'Operations overview' }),
  ).toBeVisible()
}
test('dashboard renders seeded data at three widths and mobile navigation works by keyboard', async ({
  page,
  browserName,
}, testInfo) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await login(page)
  await expect(page.getByText('Payout backlog cleared')).toBeVisible()
  await expect(page.locator('.metric').first().locator('strong')).toHaveText(
    '4',
  )
  await page.evaluate(() => document.fonts.ready)
  await page.setViewportSize({ width: 1440, height: 1080 })
  await page.screenshot({
    path: testInfo.outputPath('overview-desktop.png'),
    fullPage: true,
  })
  await page.setViewportSize({ width: 820, height: 1200 })
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy()
  await page.screenshot({
    path: testInfo.outputPath('overview-tablet.png'),
    fullPage: true,
  })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy()
  await page.screenshot({
    path: testInfo.outputPath('overview-mobile.png'),
    fullPage: true,
  })
  const menu = page.getByRole('button', { name: 'Open navigation' })
  // macOS WebKit uses Option-Tab to include every interactive control.
  const nextControl =
    browserName === 'webkit' && process.platform === 'darwin'
      ? 'Alt+Tab'
      : 'Tab'
  await page.getByRole('link', { name: 'Skip navigation' }).press(nextControl)
  await expect(menu).toBeFocused()
  await expect(menu).toHaveCSS('outline-style', 'solid')
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Workspace navigation' })
  await expect(
    dialog.getByRole('button', { name: 'Close navigation' }),
  ).toBeFocused()
  await dialog.getByRole('button', { name: 'Sign out' }).focus()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('link', { name: 'IncidentOps' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await page.keyboard.press('Enter')
  await dialog
    .getByRole('link', { name: 'Incident queue', exact: true })
    .focus()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('heading', { name: 'Incident queue' }),
  ).toBeVisible()
  await expect(page.getByRole('main')).toBeFocused()
  await expect(page.locator('tbody tr')).toHaveCount(5)
  await page.evaluate(() => document.activeElement.blur())
  await page.screenshot({
    path: testInfo.outputPath('queue-mobile.png'),
    fullPage: true,
  })
  await page.getByRole('link', { name: 'Transfer retries elevated' }).click()
  await expect(page.locator('.timeline li')).toHaveCount(3)
  await page.screenshot({
    path: testInfo.outputPath('incident-mobile.png'),
    fullPage: true,
  })
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.screenshot({
    path: testInfo.outputPath('incident-desktop.png'),
    fullPage: true,
  })
  expect(errors).toEqual([])
})
test('queue recovers a failed read and incident validation identifies the field', async ({
  page,
}) => {
  await login(page)
  const waiting = Promise.withResolvers()
  const queued = '**/api/v1/incidents?pageSize=5'
  await page.route(queued, async (route) => {
    await waiting.promise
    await route.abort()
  })
  try {
    await page
      .getByRole('link', { name: 'Incident queue', exact: true })
      .click()
    await expect(
      page.getByRole('status').filter({ hasText: 'Loading incidents' }),
    ).toBeVisible()
  } finally {
    waiting.resolve()
  }
  await expect(page.getByRole('alert')).toContainText('Check your connection')
  await page.unroute(queued)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(
    page.getByRole('table', { name: 'Incident queue' }),
  ).toBeVisible()
  await page.getByLabel('Search incidents').fill('nonexistentterm')
  await page.getByLabel('Search incidents').press('Enter')
  await expect(page.getByText('No incidents match your filters')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(5)
  await page.getByRole('link', { name: 'Report incident' }).click()
  const title = page.getByLabel('Incident title')
  await title.fill(' A   ')
  await page.getByLabel('Description').fill('Synthetic incident validation.')
  await page
    .getByRole('combobox', { name: 'Service', exact: true })
    .selectOption({ label: 'Payout worker' })
  await page.getByRole('button', { name: 'Create incident' }).click()
  await expect(page.getByRole('alert')).toBeFocused()
  await expect(title).toHaveAttribute('aria-invalid', 'true')
  await expect(title).toHaveAccessibleDescription(
    'Enter a title with 5–120 characters.',
  )
  await expect(title).toHaveValue(' A   ')
})
test('the detail editor reuses lookup data and a confirmed save refreshes activity only', async ({
  page,
}) => {
  await login(page)
  const gets = []
  page.on('request', (request) => {
    if (request.method() === 'GET') gets.push(new URL(request.url()).pathname)
  })
  await page.getByRole('link', { name: 'Login latency increased' }).click()
  await expect(page.locator('.timeline li')).toHaveCount(2)
  await page.getByRole('button', { name: 'Edit incident' }).click()
  await expect(page.getByLabel('Assigned engineer')).toBeEnabled()
  await page
    .getByLabel('Description')
    .fill('Synthetic latency follow-up for the request check.')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(
    page.getByText('Incident updated.', { exact: true }),
  ).toBeVisible()
  await expect(page.locator('.timeline li')).toHaveCount(3)
  for (const path of [
    '/api/v1/services',
    '/api/v1/users/assignees',
    new URL(page.url()).pathname.replace('/incidents', '/api/v1/incidents'),
  ]) {
    expect(gets.filter((entry) => entry === path)).toHaveLength(1)
  }
})
test('admin catalog and engineer report, assignment, conflict recovery, lifecycle and logout', async ({
  page,
  browser,
}) => {
  await login(page, true)
  await page.getByRole('link', { name: 'Manage services' }).click()
  await page.getByRole('button', { name: 'Add service' }).click()
  await page.getByLabel('Service name').fill('Settlement pipeline')
  await page.getByLabel('Service key').fill('STL')
  await page.getByRole('button', { name: 'Save service' }).click()
  await expect(page.getByText('Service saved.')).toBeVisible()
  const adminPage = page
  const context = await browser.newContext()
  const engineer = await context.newPage()
  try {
    await login(engineer)
    await engineer.getByRole('link', { name: 'Service catalog' }).click()
    await expect(
      engineer.getByRole('button', { name: 'Add service' }),
    ).toHaveCount(0)
    await engineer
      .getByRole('link', { name: 'Incident queue', exact: true })
      .click()
    await engineer.getByRole('link', { name: 'Report incident' }).click()
    await engineer
      .getByLabel('Incident title')
      .fill('Settlement acknowledgments delayed')
    await engineer
      .getByLabel('Description')
      .fill('Worker acknowledgments stopped during settlement.')
    await engineer
      .getByRole('combobox', { name: 'Service', exact: true })
      .selectOption({ label: 'Settlement pipeline' })
    await engineer.getByRole('button', { name: 'Create incident' }).click()
    await expect(
      engineer.getByText('Incident reported.', { exact: true }),
    ).toBeVisible()
    await expect(
      engineer.getByRole('heading', { name: 'Incident summary' }),
    ).toBeVisible()
    await adminPage.goto(engineer.url())
    for (const p of [engineer, adminPage])
      await p.getByRole('button', { name: 'Edit incident' }).click()
    await engineer
      .getByRole('combobox', { name: 'Assigned engineer', exact: true })
      .selectOption({ label: 'Sam Roy' })
    await adminPage
      .getByRole('combobox', { name: 'Severity', exact: true })
      .selectOption('high')
    await adminPage.getByRole('button', { name: 'Save changes' }).click()
    await expect(adminPage.getByText('Incident updated.')).toBeVisible()
    await engineer.getByRole('button', { name: 'Save changes' }).click()
    await expect(
      engineer.getByText('Another change was saved.', { exact: false }),
    ).toBeVisible()
    await engineer
      .getByRole('button', { name: 'Apply reviewed changes' })
      .click()
    await expect(engineer.getByText('Incident updated.')).toBeVisible()
    for (const status of [
      'Investigating',
      'Identified',
      'Monitoring',
      'Resolved',
    ]) {
      if (status !== 'Investigating')
        await engineer
          .getByLabel(
            status === 'Resolved' ? 'Recovery note' : 'Investigation note',
          )
          .fill(
            status === 'Resolved'
              ? 'Settlement throughput verified.'
              : 'Checked ' + status.toLowerCase() + ' evidence.',
          )
      await engineer.getByRole('button', { name: 'Move to ' + status }).click()
      await expect(engineer.locator('.tag-row')).toContainText(status)
    }
    await engineer.reload()
    await expect(
      engineer.getByText('Settlement throughput verified.'),
    ).toBeVisible()
    await expect(
      engineer.getByRole('button', { name: 'Edit incident' }),
    ).toHaveCount(0)
    await engineer.getByRole('link', { name: 'Overview', exact: true }).click()
    await expect(
      engineer.locator('.metric').nth(2).locator('strong'),
    ).toHaveText('2')
    await engineer
      .getByRole('link', { name: 'Incident queue', exact: true })
      .click()
    await engineer.getByRole('button', { name: 'Next page' }).click()
    await expect(engineer.locator('tbody tr')).toHaveCount(1)
    await engineer.getByLabel('Search incidents').fill('acknowledgments')
    await engineer.getByRole('button', { name: 'Search', exact: true }).click()
    await engineer
      .getByRole('combobox', { name: 'Status', exact: true })
      .selectOption('resolved')
    await expect(engineer).toHaveURL(/q=acknowledgments/)
    await expect(engineer.locator('tbody tr')).toHaveCount(1)
    await engineer.getByLabel('Sign out').click()
    await expect(
      engineer.getByRole('heading', { name: 'Sign in' }),
    ).toBeVisible()
  } finally {
    await context.close()
  }
})
test('expired session returns to sign-in and restores a protected route', async ({
  page,
  context,
}) => {
  await login(page)
  // Let both dashboard reads finish before the catalog request tests expiry.
  await expect(
    page.getByRole('heading', { name: 'Incident lifecycle' }),
  ).toBeVisible()
  await expect(page.getByText('Payout backlog cleared')).toBeVisible()
  await context.clearCookies()
  await page.getByRole('link', { name: 'Service catalog' }).click()
  await expect(
    page.getByText('Your session expired. Sign in again.'),
  ).toBeVisible()
  await page.getByLabel('Email address').fill('sam@incidentops.example')
  await page.getByLabel('Password', { exact: true }).fill(passwords.engineer)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(
    page.getByRole('heading', { name: 'Service catalog' }),
  ).toBeVisible()
})
test('form recovers from token rotation in another tab without replaying a write', async ({
  page,
  context,
}) => {
  await login(page, true)
  await page.getByRole('link', { name: 'Manage services' }).click()
  await page.getByRole('button', { name: 'Add service' }).click()
  await page.getByLabel('Service name').fill('Webhook delivery')
  await page.getByLabel('Service key').fill('HOOK')
  const other = await context.newPage()
  await other.goto(origin)
  await other.getByLabel('Sign out').click()
  await login(other, true)
  await page.getByRole('button', { name: 'Save service' }).click()
  await expect(
    page.getByText('Session refreshed. Try your action again.'),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Webhook delivery' }),
  ).toHaveCount(0)
  await page.getByRole('button', { name: 'Save service' }).click()
  await expect(
    page.getByRole('heading', { name: 'Webhook delivery' }),
  ).toBeVisible()
})

test('a cross-tab account change discards the prior account’s report draft', async ({
  page,
  context,
}) => {
  await login(page)
  await page.getByRole('link', { name: 'Report incident' }).first().click()
  await page
    .getByLabel('Incident title')
    .fill('Private draft for the original account')
  await page
    .getByLabel('Description')
    .fill('This report belongs to the original account.')
  await page
    .getByRole('combobox', { name: 'Service', exact: true })
    .selectOption({ label: 'Payout worker' })
  const other = await context.newPage()
  await other.goto(origin)
  await other.getByLabel('Sign out').click()
  await login(other, true)
  await page.getByRole('button', { name: 'Create incident' }).click()
  await expect(
    page.getByRole('link', { name: 'Manage services' }),
  ).toBeVisible()
  await expect(page.getByLabel('Incident title')).toHaveValue('')
})

test('a stale Monitoring draft is retained separately from the new recovery note', async ({
  page,
  browser,
}) => {
  await login(page)
  await page.getByRole('link', { name: 'Transfer retries elevated' }).click()
  const context = await browser.newContext()
  try {
    const other = await context.newPage()
    await login(other, true)
    await other.goto(page.url())
    await page
      .getByLabel('Investigation note')
      .fill('Draft for monitoring only')
    await other
      .getByLabel('Investigation note')
      .fill('Monitoring began after the fix')
    await other.getByRole('button', { name: 'Move to Monitoring' }).click()
    await expect(
      other.getByText('Moved to Monitoring', { exact: true }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Move to Monitoring' }).click()
    await expect(
      page.getByText(
        'Previous draft for Monitoring: Draft for monitoring only',
      ),
    ).toBeVisible()
    await expect(page.getByLabel('Recovery note')).toHaveValue('')
    await expect(
      page.getByRole('heading', { name: 'Activity timeline' }),
    ).toBeVisible()
    await expect(page.locator('.timeline li')).toHaveCount(4)
    await page.getByRole('button', { name: 'Move to Resolved' }).click()
    await expect(page.getByLabel('Recovery note')).toBeFocused()
    await expect(page.locator('.timeline li')).toHaveCount(4)
  } finally {
    await context.close()
  }
})

test('slow catalog writes keep other editors closed until the save completes', async ({
  page,
}) => {
  await login(page, true)
  await page.getByRole('link', { name: 'Manage services' }).click()
  const edit = (name) =>
    page
      .locator('article')
      .filter({ has: page.getByRole('heading', { name, exact: true }) })
      .getByRole('button', { name: 'Edit service' })
  await edit('Identity gateway').click()
  await page.getByLabel('Description').fill('Updated gateway description')
  const saved = Promise.withResolvers()
  const release = Promise.withResolvers()
  await page.route('**/api/v1/services/*', async (route) => {
    const response = await route.fetch()
    saved.resolve(response.status())
    await release.promise
    await route.fulfill({ response })
  })
  try {
    await page.getByRole('button', { name: 'Save service' }).click()
    await expect(edit('Payout worker')).toBeDisabled()
    await expect(
      page.getByRole('button', { name: 'Add service' }),
    ).toBeDisabled()
    expect(await saved.promise).toBe(200)
  } finally {
    release.resolve()
  }
  await expect(page.getByText('Service saved.')).toBeVisible()
  await edit('Payout worker').click()
  await expect(page.getByLabel('Service name')).toHaveValue('Payout worker')
})

test('browser Back restores queue input, rows and subsequent filters', async ({
  page,
}) => {
  await login(page)
  await page.getByRole('link', { name: 'Incident queue', exact: true }).click()
  const query = page.getByLabel('Search incidents')
  for (const [term, title, count] of [
    ['payout', 'Payout batch delayed', 2],
    ['session', 'Session validation slow', 1],
  ]) {
    await query.press('ControlOrMeta+a')
    await query.pressSequentially(term)
    await expect(query).toHaveValue(term)
    await page.getByRole('button', { name: 'Search', exact: true }).click()
    await expect(page).toHaveURL(new RegExp('q=' + term))
    await expect(page.locator('tbody tr')).toHaveCount(count)
    await expect(page.getByRole('link', { name: title })).toBeVisible()
  }
  await page.goBack()
  await expect(query).toHaveValue('payout')
  await expect(
    page.getByRole('link', { name: 'Payout batch delayed' }),
  ).toBeVisible()
  await page
    .getByRole('combobox', { name: 'Status', exact: true })
    .selectOption('open')
  await expect(page).toHaveURL(/q=payout&status=open/)
  await expect(
    page.getByRole('link', { name: 'Payout batch delayed' }),
  ).toBeVisible()
  await expect(page.locator('tbody tr')).toHaveCount(1)
})
