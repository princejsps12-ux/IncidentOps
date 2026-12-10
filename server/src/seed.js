import { passwordPolicy } from './inputs.js'
import mongoose from 'mongoose'
import argon2 from 'argon2'
import { pathToFileURL } from 'node:url'
import { User, Service, Incident, connect, localUri } from './models.js'
import { report, mutate } from './incidents.js'
import { states, severities } from './lifecycle.js'
export async function seed(passwords) {
  if (
    process.env.NODE_ENV === 'production' ||
    !['127.0.0.1', 'localhost', '::1'].includes(mongoose.connection.host)
  )
    throw Error('Local demo only')
  passwordPolicy.parse(passwords.admin)
  passwordPolicy.parse(passwords.engineer)
  const users = []
  for (const [role, name, local] of [
    ['admin', 'Avery Shah', 'admin'],
    ['engineer', 'Sam Roy', 'sam'],
    ['engineer', 'Nia Cole', 'nia'],
  ]) {
    const email = local + '@incidentops.example'
    const password = passwords[role]
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id })
    users.push(
      await User.findOneAndUpdate(
        { email },
        { $setOnInsert: { email, displayName: name, role, passwordHash } },
        { upsert: true, returnDocument: 'after' },
      ),
    )
  }
  const services = []
  for (const [key, name] of [
    ['PAY', 'Payout worker'],
    ['AUTH', 'Identity gateway'],
  ]) {
    services.push(
      await Service.findOneAndUpdate(
        { key },
        { $setOnInsert: { key, name, description: name + ' service' } },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
      ),
    )
  }
  const titles = [
    'Payout batch delayed',
    'Login latency increased',
    'Transfer retries elevated',
    'Session validation slow',
    'Payout backlog cleared',
  ]
  for (const [i, title] of titles.entries()) {
    const start = new Date(Date.UTC(2026, 11, 9, 8 + i))
    const input = {
      title,
      description: title + ' during the morning processing window.',
      severity: severities[i % 4],
      serviceId: services[i % 2].id,
      assigneeId: i ? users[1 + (i % 2)].id : null,
      reportKey: 'ad380ae1-ead1-4402-8c07-00000000000' + i,
    }
    await mongoose.connection.transaction(async (existing) => {
      if (
        await Incident.exists({
          reporterId: users[1].id,
          reportKey: input.reportKey,
        }).session(existing)
      )
        return
      const result = await report(input, users[1].id, start, existing)
      for (let j = 1; j <= i; j++)
        await mutate(
          result.id,
          {
            expectedVersion: j,
            to: states[j],
            note: [
              '',
              'Investigating queue',
              'Cause isolated',
              'Fix under observation',
              'Recovery verified',
            ][j],
          },
          users[1].id,
          { now: new Date(+start + j * 600000), existing },
        )
    })
  }
  return { users, services }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    if (
      process.env.NODE_ENV === 'production' ||
      (process.env.MONGODB_URI && process.env.MONGODB_URI !== localUri)
    )
      throw Error('Local demo only')
    await connect(localUri)
    await seed({
      admin: process.env.DEMO_ADMIN_PASSWORD,
      engineer: process.env.DEMO_ENGINEER_PASSWORD,
    })
    console.log('Demo data ready')
  } catch {
    console.error('Seed failed. Check database and private demo passwords.')
    process.exitCode = 1
  } finally {
    await mongoose.disconnect()
  }
}
