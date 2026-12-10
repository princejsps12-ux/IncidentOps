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
}) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await login(page)
  await expect(page.getByText('Payout backlog cleared')).toBeVisible()
  await expect(page.locator('.metric').first().locator('strong')).toHaveText(
    '4',
  )
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: 'docs/screenshots/overview-desktop.png',
    fullPage: true,
  })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy()
  await page.screenshot({
    path: 'docs/screenshots/overview-mobile.png',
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
