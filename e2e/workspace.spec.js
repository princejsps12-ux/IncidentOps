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
test('dashboard renders seeded data on desktop and mobile', async ({
  page,
}, testInfo) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await login(page)
  await expect(page.getByText('Payout backlog cleared')).toBeVisible()
  await expect(page.locator('.metric').first().locator('strong')).toHaveText(
    '4',
  )
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: testInfo.outputPath('overview-desktop.png'),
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
  await page.getByLabel('Open navigation').click()
  await page.getByRole('link', { name: 'Incident queue', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Incident queue' }),
  ).toBeVisible()
  expect(errors).toEqual([])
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
