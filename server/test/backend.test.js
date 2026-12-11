import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import mongoose from 'mongoose'
import request from 'supertest'
import argon2 from 'argon2'
import MongoStore from 'connect-mongo'
import { connect, localUri, Event, Incident, Service } from '../src/models.js'
import { application } from '../src/app.js'
import { seed } from '../src/seed.js'
import { states, transition } from '../src/lifecycle.js'

const origin = 'http://localhost:5173',
  secret = randomBytes(32).toString('hex')
const passwords = { admin: randomUUID(), engineer: randomUUID() }
const dbName = 'incidentops_test_' + randomUUID().replaceAll('-', '')
const prefix = '/api/v1'
let app, admin, engineer, sam, service, hook
async function login(email, password, instance = app) {
  const agent = request.agent(instance)
  const bootstrap = await agent.get(prefix + '/auth/session').expect(200)
  assert.equal(bootstrap.headers['cache-control'], 'no-store')
  const send = (method, path, body, csrf) =>
    agent[method](prefix + path)
      .set('Origin', origin)
      .set('X-CSRF-Token', csrf)
      .send(body)
  const auth = await send(
    'post',
    '/auth/login',
    { email, password },
    bootstrap.body.data.csrfToken,
  ).expect(200)
  assert.ok(
    auth.headers['set-cookie'][0].split(';')[0] !==
      bootstrap.headers['set-cookie'][0].split(';')[0],
  )
  return {
    agent,
    user: auth.body.data.user,
    old: bootstrap.body.data.csrfToken,
    cookie: auth.headers['set-cookie'][0].split(';')[0],
    write: (method, path, body) =>
      send(method, path, body, auth.body.data.csrfToken),
  }
}
before(async () => {
  await connect(localUri, { dbName })
  const data = await seed(passwords)
  sam = data.users[1].id
  service = data.services[0].id
  app = application({ secret, origin, afterRead: (arg) => hook?.(arg) })
  admin = await login(data.users[0].email, passwords.admin)
  engineer = await login(data.users[1].email, passwords.engineer)
})
after(async () => {
  if (mongoose.connection.name === dbName)
    await mongoose.connection.dropDatabase()
  await mongoose.disconnect()
})
const body = () => ({
  title: 'Gateway requests delayed',
  description: 'Timeouts increased during the morning batch.',
  severity: 'high',
  serviceId: service,
  assigneeId: sam,
  reportKey: randomUUID(),
})
test('sessions authenticate both roles, enforce CSRF and permissions, and redact profiles', async () => {
  assert.equal(admin.user.role, 'admin')
  assert.equal(engineer.user.role, 'engineer')
  assert.deepEqual(Object.keys(admin.user).sort(), [
    'displayName',
    'email',
    'id',
    'role',
  ])
  await request(app)
    .get(prefix + '/incidents')
    .expect(401)
  await request(app)
    .post(prefix + '/auth/login')
    .set('Origin', origin)
    .send({ email: admin.user.email, password: passwords.admin })
    .expect(403)
  await admin.agent
    .post(prefix + '/services')
    .set('Origin', origin)
    .set('X-CSRF-Token', admin.old)
    .send({})
    .expect(403)
  await admin
    .write('post', '/services', { key: 'CS', name: 'Origin check' })
    .set('Origin', 'https://other.example')
    .expect(403)
  assert.equal(await Service.countDocuments({ key: 'CS' }), 0)
  await engineer
    .write('post', '/services', { key: 'AB', name: 'Blocked' })
    .expect(403)
  const result = await admin
    .write('post', '/services', { key: 'API', name: 'API gateway' })
    .expect(201)
  await admin
    .write('patch', '/services/' + result.body.data.id, {
      expectedVersion: 1,
      name: 'Edge gateway',
    })
    .expect(200)
  await admin
    .write('patch', '/services/' + result.body.data.id, {
      expectedVersion: 1,
      name: 'Old edit',
    })
    .expect(409)
  const users = await engineer.agent
    .get(prefix + '/users/assignees')
    .expect(200)
  assert.deepEqual(Object.keys(users.body.data[0]).sort(), [
    'displayName',
    'id',
  ])
})
test('anonymous bootstrap is bounded before session allocation', async () => {
  const limited = application({ secret, origin, bootstrapMax: 1 })
  await request(limited)
    .get(prefix + '/auth/session')
    .expect(200)
  const rejected = await request(limited)
    .get(prefix + '/auth/session')
    .expect(429)
  assert.equal(rejected.headers['set-cookie'], undefined)
})
test('seed is repeatable, metrics and histories match complete lifecycles', async () => {
  await seed(passwords)
  const result = await engineer.agent
    .get(prefix + '/analytics/summary')
    .expect(200)
  assert.deepEqual(result.body.data, {
    activeCount: 4,
    resolvedCount: 1,
    byStatus: {
      open: 1,
      investigating: 1,
      identified: 1,
      monitoring: 1,
      resolved: 1,
    },
    activeBySeverity: { critical: 1, high: 1, medium: 1, low: 1 },
    meanResolutionMinutes: 40,
  })
  for (const d of await Incident.find()) {
    const events = await Event.find({ incidentId: d.id }).sort({ version: 1 })
    assert.deepEqual(
      events.map((e) => e.version),
      Array.from({ length: d.version }, (_, i) => i + 1),
    )
    assert.equal(d.version, states.indexOf(d.status) + 1)
  }
  const q = await engineer.agent
    .get(prefix + '/incidents')
    .query({ q: 'payout', status: 'open', sort: 'severity_asc', pageSize: 1 })
    .expect(200)
  assert.equal(q.body.meta.total, 1)
  assert.deepEqual(Object.keys(q.body.data[0]).sort(), [
    'assignee',
    'id',
    'service',
    'severity',
    'status',
    'title',
    'updatedAt',
    'version',
  ])
})
test('report retries replay identical content and reject changed content', async () => {
  const data = body()
  const create = () => engineer.write('post', '/incidents', data)
  const results = await Promise.all([create(), create()])
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 201])
  assert.equal(results[0].body.data.id, results[1].body.data.id)
  const changed = await engineer
    .write('post', '/incidents', { ...data, title: 'Different report' })
    .expect(409)
  assert.equal(changed.body.error.code, 'REPORT_KEY_REUSED')
  const d = results[0].body.data
  assert.equal(await Event.countDocuments({ incidentId: d.id }), 1)
  assert.deepEqual(Object.keys(d).sort(), [
    'assignee',
    'createdAt',
    'description',
    'id',
    'reporter',
    'resolvedAt',
    'service',
    'severity',
    'status',
    'title',
    'updatedAt',
    'version',
  ])
})
async function monitoring() {
  const created = await engineer.write('post', '/incidents', body()).expect(201)
  const path = '/incidents/' + created.body.data.id
  await engineer
    .write('post', path + '/transitions', {
      expectedVersion: 1,
      to: 'resolved',
      note: 'Skipped',
    })
    .expect(409)
  for (let i = 1; i <= 3; i++)
    await engineer
      .write('post', path + '/transitions', {
        expectedVersion: i,
        to: states[i],
        note: 'Verified progress',
      })
      .expect(200)
  return { path, id: created.body.data.id }
}
for (const resolvingWins of [true, false])
  test(
    (resolvingWins ? 'resolution' : 'edit') +
      ' wins, driver reruns loser with a fresh snapshot',
    async () => {
      const { path, id } = await monitoring()
      const gate = Promise.withResolvers(),
        entered = Promise.withResolvers(),
        observed = []
      hook = async ({ input, version }) => {
        const loser = Boolean(input.to) !== resolvingWins
        if (loser) {
          observed.push(version)
          if (observed.length === 1) {
            entered.resolve()
            await gate.promise
          }
        }
      }
      const resolve = () =>
        admin.write('post', path + '/transitions', {
          expectedVersion: 4,
          to: 'resolved',
          note: 'Recovered after restart',
        })
      const edit = () =>
        engineer.write('patch', path, {
          expectedVersion: 4,
          title: 'Updated incident title',
        })
      const timeout = setTimeout(
        () => entered.reject(Error('Snapshot wait timed out')),
        5000,
      )
      const pending = (resolvingWins ? edit() : resolve()).then((r) => r)
      try {
        await Promise.race([
          entered.promise,
          pending.then(() => {
            throw Error('Loser exited before snapshot')
          }),
        ])
        await (resolvingWins ? resolve() : edit()).expect(200)
      } finally {
        clearTimeout(timeout)
        gate.resolve()
      }
      const loser = await pending
      hook = null
      assert.equal(loser.status, 409)
      assert.equal(loser.body.error.code, 'STALE_VERSION')
      assert.deepEqual(observed, [4, 5])
      const doc = await Incident.findById(id)
      assert.equal(doc.status, resolvingWins ? 'resolved' : 'monitoring')
      assert.equal(await Event.countDocuments({ incidentId: id }), 5)
      const events = await engineer.agent
        .get(prefix + path + '/activity')
        .expect(200)
      assert.equal(events.body.data[0].version, 5)
      if (resolvingWins)
        assert.equal(events.body.data[0].at, doc.resolvedAt.toISOString())
    },
  )
test('an audit insert failure aborts the HTTP mutation and returns a safe 500', async (t) => {
  const { path, id } = await monitoring()
  const insert = Event.create.bind(Event)
  t.mock.method(Event, 'create', ([row], opts) =>
    insert([{ ...row, version: 4 }], opts),
  )
  const failed = await engineer
    .write('post', path + '/transitions', {
      expectedVersion: 4,
      to: 'resolved',
      note: 'Recovered',
    })
    .expect(500)
  assert.equal(failed.body.error.code, 'INTERNAL_ERROR')
  assert.ok(!JSON.stringify(failed.body).includes('E11000'))
  assert.equal((await Incident.findById(id)).version, 4)
  assert.equal(await Event.countDocuments({ incidentId: id }), 4)
})
test('all valid state pairs follow the four forward edges', () => {
  for (const [i, status] of states.entries())
    for (const [j, to] of states.entries()) {
      const act = () =>
        transition({ status, assigneeId: sam }, to, 'Checked', new Date())
      if (j === i + 1) assert.equal(act().status, to)
      else assert.throws(act)
    }
})
test('lifecycle rejects corrupt source, missing target, malformed notes and invalid times', () => {
  const now = new Date(),
    base = { status: 'monitoring', assigneeId: sam, createdAt: now }
  for (const [doc, to, note, at, code] of [
    [{ ...base, status: 'unknown' }, 'open', 'x', now, 500],
    [base, undefined, 'x', now, 422],
    [base, 'resolved', 34, now, 422],
    [base, 'resolved', 'x'.repeat(1001), now, 422],
    [base, 'resolved', ' ', now, 422],
    [base, 'resolved', 'x', new Date(NaN), 500],
    [base, 'resolved', 'x', new Date(+now - 1), 500],
  ])
    assert.throws(() => transition(doc, to, note, at), { status: code })
  assert.equal(transition(base, 'resolved', 'x', now).resolvedAt, now)
})
test('assignment, validation precedence, ordering, pagination and logout', async () => {
  const created = await engineer
    .write('post', '/incidents', { ...body(), assigneeId: null })
    .expect(201)
  const path = '/incidents/' + created.body.data.id
  await engineer
    .write('post', path + '/transitions', {
      expectedVersion: 1,
      to: 'investigating',
    })
    .expect(422)
  await engineer
    .write('patch', path, { expectedVersion: 1, assigneeId: admin.user.id })
    .expect(422)
  await engineer
    .write('patch', path, { expectedVersion: 1, assigneeId: sam })
    .expect(200)
  await engineer
    .write('post', path + '/transitions', {
      expectedVersion: '1',
      to: 'investigating',
    })
    .expect(422)
  await engineer
    .write('post', path + '/transitions', {
      expectedVersion: 2,
      to: 'investigating',
    })
    .expect(200)
  await engineer
    .write('patch', path, { expectedVersion: 3, assigneeId: null })
    .expect(422)
  const history = await engineer.agent
    .get(prefix + path + '/activity?page=2&pageSize=1')
    .expect(200)
  assert.equal(history.body.meta.total, 3)
  assert.equal(history.body.data[0].version, 2)
  assert.deepEqual(history.body.data[0].changes.assigneeId, {
    before: null,
    after: sam,
  })
  await engineer.agent.get(prefix + '/incidents?pageSize=51').expect(400)
  const fresh = await login(engineer.user.email, passwords.engineer)
  await fresh.write('post', '/auth/logout').expect(204)
  await request(app)
    .get(prefix + '/services')
    .set('Cookie', fresh.cookie)
    .expect(401)
})
test('secure cookies require TLS from the configured proxy peer', async () => {
  for (const invalid of [undefined, '', origin, 'https://ops.example/path'])
    assert.throws(
      () => application({ secret, origin: invalid, production: true }),
      /Invalid server configuration/,
    )
  const bootstrap = (proxyOptions, protocol = 'https') =>
    request(
      application({
        secret,
        origin: 'https://ops.example',
        production: true,
        ...proxyOptions,
      }),
    )
      .get(prefix + '/auth/session')
      .set('X-Forwarded-Proto', protocol)
  const { headers } = await bootstrap({ trustedProxyIp: '127.0.0.1' })
  assert.match(headers['content-security-policy'], /upgrade-insecure-requests/)
  const flags = headers['set-cookie'][0].split('; ').slice(1)
  for (const flag of ['Secure', 'HttpOnly', 'SameSite=Lax', 'Path=/'])
    assert.ok(flags.includes(flag))
  for (const peer of [undefined, '192.0.2.1'])
    assert.equal(
      (await bootstrap({ trustedProxyIp: peer })).headers['set-cookie'],
      undefined,
    )
  const render = { trustRenderProxy: true }
  assert.match((await bootstrap(render)).headers['set-cookie'][0], /; Secure/)
  assert.equal(
    (await bootstrap(render, 'http')).headers['set-cookie'],
    undefined,
  )
  assert.throws(() =>
    application({ secret, origin, trustedProxyIp: '0.0.0.0/0' }),
  )
})
test('non-query endpoints and unsupported JSON charset return contract errors', async () => {
  await engineer.agent.get(prefix + '/services?other=1').expect(400)
  await engineer.agent.get(prefix + '/incidents?other=1').expect(400)
  await request(app)
    .post(prefix + '/auth/login')
    .set('Content-Type', 'application/json; charset=latin1')
    .send('{}')
    .expect(415)
})
test('model validation rejects invalid revisions, event fields and terminal timestamps', async () => {
  const record = (await Incident.findOne({ status: 'resolved' })).toObject()
  for (const patch of [
    { version: 0 },
    { version: 1.5 },
    { createdAt: null },
    { resolvedAt: null },
    { assigneeId: null },
    { status: 'open' },
    { updatedAt: new Date(0) },
  ])
    await assert.rejects(new Incident({ ...record, ...patch }).validate())
  const invalid = new Event({ version: -1 })
  await assert.rejects(invalid.validate(), (e) =>
    ['at', 'changes', 'actorId', 'incidentId', 'version', 'kind'].every(
      (field) => e.errors[field],
    ),
  )
})
test('demo password policy rejects oversized and short credentials before seeding', async () => {
  for (const password of ['short', 'x'.repeat(257)]) {
    await assert.rejects(seed({ ...passwords, engineer: password }))
    await admin
      .write('post', '/auth/login', { email: admin.user.email, password })
      .expect(422)
  }
})
test('local synthetic credentials cannot establish a production session', async () => {
  const secure = application({
    secret,
    origin: 'https://ops.example',
    production: true,
    trustedProxyIp: '127.0.0.1',
  })
  const local = await login(engineer.user.email, passwords.engineer)
  await request(secure)
    .get(prefix + '/services')
    .set('X-Forwarded-Proto', 'https')
    .set('Cookie', local.cookie)
    .expect(401)
  const bootstrap = await request(secure)
    .get(prefix + '/auth/session')
    .set('X-Forwarded-Proto', 'https')
    .expect(200)
  const cookie = bootstrap.headers['set-cookie'][0].split(';')[0]
  await request(secure)
    .post(prefix + '/auth/login')
    .set('X-Forwarded-Proto', 'https')
    .set('Cookie', cookie)
    .set('Origin', 'https://ops.example')
    .set('X-CSRF-Token', bootstrap.body.data.csrfToken)
    .send({ email: engineer.user.email, password: passwords.engineer })
    .expect(401)
})

test('response reference failure rolls back both create and transition', async (t) => {
  const { id, path } = await monitoring()
  const input = { ...body(), title: 'Unique reference failure probe' }
  t.mock.method(Service, 'find', () => {
    throw new Error('synthetic response reference read failure')
  })
  await engineer.write('post', '/incidents', input).expect(500)
  assert.equal(await Incident.countDocuments({ reportKey: input.reportKey }), 0)
  assert.equal(
    await Event.countDocuments({
      'changes.title.after': input.title,
      kind: 'created',
    }),
    0,
  )
  await engineer
    .write('post', path + '/transitions', {
      expectedVersion: 4,
      to: 'resolved',
      note: 'Recovery verified',
    })
    .expect(500)
  const stored = await Incident.findById(id)
  assert.equal(stored.version, 4)
  assert.equal(stored.status, 'monitoring')
  assert.equal(await Event.countDocuments({ incidentId: id }), 4)
})

test('authenticated sessions require a valid future application deadline', async () => {
  const instance = application({ secret, origin })
  const sessions = mongoose.connection.db.collection('sessions')
  for (const deadline of [Date.now() - 1, undefined, null, 0, 'invalid']) {
    const { cookie } = await login(
      engineer.user.email,
      passwords.engineer,
      instance,
    )
    const sid = decodeURIComponent(cookie.split('=')[1]).slice(2).split('.')[0]
    const row = await sessions.findOne({ _id: sid })
    assert.ok(row.expires > new Date())
    const session = JSON.parse(row.session)
    assert.equal(session.userId, engineer.user.id)
    session.until = deadline
    await sessions.updateOne(
      { _id: sid },
      { $set: { session: JSON.stringify(session) } },
    )
    const expired = await request(instance)
      .get(prefix + '/services')
      .set('Cookie', cookie)
      .expect(401)
    assert.equal(expired.body.error.code, 'AUTH_REQUIRED')
    const bootstrap = await request(instance)
      .get(prefix + '/auth/session')
      .set('Cookie', cookie)
      .expect(200)
    assert.equal(bootstrap.body.data.user, null)
    assert.ok(bootstrap.body.data.csrfToken)
  }
})

test('known and unknown accounts both verify a password and return the same error', async (t) => {
  const agent = request.agent(application({ secret, origin }))
  const bootstrap = await agent.get(prefix + '/auth/session').expect(200)
  const verify = t.mock.method(argon2, 'verify')
  for (const email of [engineer.user.email, 'unknown@incidentops.example']) {
    const result = await agent
      .post(prefix + '/auth/login')
      .set('Origin', origin)
      .set('X-CSRF-Token', bootstrap.body.data.csrfToken)
      .send({ email, password: randomUUID() })
      .expect(401)
    assert.deepEqual(result.body.error, {
      code: 'INVALID_CREDENTIALS',
      message: 'invalid credentials',
    })
  }
  assert.equal(verify.mock.callCount(), 2)
})

test('bootstrap and login report session-store failure before issuing a cookie', async (t) => {
  const agent = request.agent(app)
  const bootstrap = await agent.get(prefix + '/auth/session').expect(200)
  t.mock.method(MongoStore.prototype, 'set', (_sid, _data, callback) =>
    callback(new Error('synthetic store failure')),
  )
  const loginRequest = agent
    .post(prefix + '/auth/login')
    .set('Origin', origin)
    .set('X-CSRF-Token', bootstrap.body.data.csrfToken)
    .send({ email: engineer.user.email, password: passwords.engineer })
  for (const req of [
    request(app).get(prefix + '/auth/session'),
    loginRequest,
  ]) {
    const result = await req.expect(500)
    assert.equal(result.body.error.code, 'INTERNAL_ERROR')
    assert.ok(!result.headers['set-cookie'])
    assert.ok(!result.body.data)
  }
  await agent.get(prefix + '/services').expect(401)
})
