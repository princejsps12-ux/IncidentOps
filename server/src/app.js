import { resolve } from 'node:path'
import { isIP } from 'node:net'
import express from 'express'
import session from 'express-session'
import MongoStore from 'connect-mongo'
import mongoose from 'mongoose'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import argon2 from 'argon2'
import { randomBytes, randomUUID } from 'node:crypto'
import { promisify } from 'node:util'
import { User, Service, Incident, Event } from './models.js'
import { Fault, severities } from './lifecycle.js'
import * as schema from './inputs.js'
import * as view from './views.js'
import { report, mutate, analytics } from './incidents.js'
const token = () => randomBytes(32).toString('hex')
// Keep password verification work comparable for unknown and known accounts.
const dummyHash = await argon2.hash(randomBytes(32), { type: argon2.argon2id })
const ok = (res, data, status = 200) => res.status(status).json({ data })
async function persistSession(req) {
  try {
    await promisify(req.session.save.bind(req.session))()
  } catch (error) {
    // Keep the response from issuing a cookie or retrying a failed store write.
    req.session = null
    throw error
  }
}
function limit(max) {
  return rateLimit({
    windowMs: 60000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res, next) => next(new Fault(429, 'RATE_LIMITED')),
  })
}
async function paged(res, query, sort, { page, pageSize }, map) {
  const total = await query.model.countDocuments(query.getFilter())
  const rows = await query
    .sort(sort)
    .skip((page - 1) * pageSize)
    .limit(pageSize)
  res.json({
    data: rows.map(map),
    meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  })
}
export function application({
  secret,
  origin,
  production = false,
  trustedProxyIp,
  trustRenderProxy = false,
  clientDir,
  afterRead,
  bootstrapMax = 60,
}) {
  if (!origin && !production) origin = 'http://localhost:5173'
  const url = URL.parse(origin)
  if (
    typeof secret !== 'string' ||
    secret.length < 32 ||
    !url ||
    url.origin !== origin ||
    !(url.protocol === 'https:' || (!production && url.protocol === 'http:'))
  )
    throw Error('Invalid server configuration')
  const accountAllowed = (user) =>
    user && !(production && user.email.endsWith('@incidentops.example'))
  const app = express(),
    api = express.Router()
  const cookieName = 'incidentops.sid'
  const store = MongoStore.create({
    client: mongoose.connection.getClient(),
    dbName: mongoose.connection.name,
  })
  if (trustedProxyIp) {
    if (!isIP(trustedProxyIp)) throw Error('Expected one proxy IP address')
    app.set('trust proxy', trustedProxyIp)
  } else if (production && trustRenderProxy) {
    // Render Free accepts inbound traffic only through its managed ingress.
    app.set('trust proxy', 1)
  }
  app.set('query parser', 'simple')
  app.disable('x-powered-by')
  const localHttp =
    url.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { upgradeInsecureRequests: localHttp ? null : [] },
      },
    }),
    (req, res, next) => {
      res.locals.id = randomUUID()
      res.set('Cache-Control', 'no-store')
      next()
    },
  )
  app.use('/api/v1', api)
  api.use((req, res, next) => {
    const path = req.path.replace(/\/$/, '').toLowerCase()
    const pagedRead =
      ['GET', 'HEAD'].includes(req.method) &&
      (path === '/incidents' || /^\/incidents\/[^/]+\/activity$/.test(path))
    if (!pagedRead && Object.keys(req.query).length)
      throw new Fault(400, 'UNKNOWN_QUERY')
    next()
  })
  api.get('/auth/session', limit(bootstrapMax))
  api.post('/auth/login', limit(15))
  api.use(
    express.json({ limit: '32kb' }),
    session({
      name: cookieName,
      secret,
      store,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: production,
        maxAge: 600000,
      },
    }),
  )
  api.use(async (req, res, next) => {
    const { userId, csrf, until } = req.session
    if (
      (userId || csrf) &&
      (!Number.isSafeInteger(until) || until <= Date.now())
    )
      await promisify(req.session.regenerate.bind(req.session))()
    req.user = req.session.userId
      ? await User.findById(req.session.userId)
      : null
    if (req.session.userId && !accountAllowed(req.user)) {
      await promisify(req.session.regenerate.bind(req.session))()
      req.user = null
    }
    if (!req.user && !['/auth/session', '/auth/login'].includes(req.path))
      throw new Fault(401, 'AUTH_REQUIRED')
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (
        req.get('origin') !== origin ||
        !req.session.csrf ||
        req.get('x-csrf-token') !== req.session.csrf
      )
        throw new Fault(403, 'CSRF_INVALID')
      if (req.path !== '/auth/logout' && !req.is('application/json'))
        throw new Fault(415, 'JSON_REQUIRED')
    }
    next()
  })
  api.get('/auth/session', async (req, res) => {
    if (!req.session.csrf) {
      req.session.csrf = token()
      req.session.until ??= Date.now() + 600000
      await persistSession(req)
    }
    ok(res, { user: view.profile(req.user), csrfToken: req.session.csrf })
  })
  api.post('/auth/login', async (req, res) => {
    const body = schema.parse(schema.credentials, req.body)
    const user = await User.findOne({ email: body.email }).select(
      '+passwordHash',
    )
    const matches = await argon2.verify(
      user?.passwordHash ?? dummyHash,
      body.password,
    )
    if (!matches || !accountAllowed(user))
      throw new Fault(401, 'INVALID_CREDENTIALS')
    await promisify(req.session.regenerate.bind(req.session))()
    Object.assign(req.session, {
      userId: user.id,
      csrf: token(),
      until: Date.now() + 28800000,
    })
    req.session.cookie.maxAge = 28800000
    await persistSession(req)
    ok(res, { user: view.profile(user), csrfToken: req.session.csrf })
  })
  api.post('/auth/logout', async (req, res) => {
    await promisify(req.session.destroy.bind(req.session))()
    res.clearCookie(cookieName, { path: '/' }).sendStatus(204)
  })
  api.param('id', (req, res, next, id) => {
    schema.parse(schema.id, id, 400)
    next()
  })
  const admin = (req, res, next) => {
    if (req.user.role !== 'admin') throw new Fault(403, 'ADMIN_REQUIRED')
    next()
  }
  api.get('/users/assignees', async (req, res) =>
    ok(
      res,
      (
        await User.find({ role: 'engineer' }).sort({ displayName: 1, _id: 1 })
      ).map(view.person),
    ),
  )
  api.get('/services', async (req, res) =>
    ok(res, (await Service.find().sort({ name: 1, _id: 1 })).map(view.catalog)),
  )
  api.post('/services', admin, async (req, res) =>
    ok(
      res,
      view.catalog(
        await Service.create(schema.parse(schema.catalog, req.body)),
      ),
      201,
    ),
  )
  api.patch('/services/:id', admin, async (req, res) => {
    const { expectedVersion, ...fields } = schema.parse(schema.rename, req.body)
    const current = await Service.findById(req.params.id)
    if (!current) throw new Fault(404, 'NOT_FOUND')
    if (current.version !== expectedVersion)
      throw new Fault(409, 'STALE_VERSION')
    if (!Object.entries(fields).some(([k, v]) => current[k] !== v))
      throw new Fault(422, 'NO_CHANGE')
    const doc = await Service.findOneAndUpdate(
      { _id: current.id, version: expectedVersion },
      { $set: fields, $inc: { version: 1 } },
      { returnDocument: 'after' },
    )
    if (!doc) throw new Fault(409, 'STALE_VERSION')
    ok(res, view.catalog(doc))
  })
  api.get('/incidents', async (req, res) => {
    const { q, status, severity, assigneeId, serviceId, sort, ...page } =
      schema.parse(schema.queue, req.query, 400)
    const filter = {}
    if (q) filter.$text = { $search: q }
    if (status) filter.status = status
    if (severity) filter.severityRank = severities.indexOf(severity) + 1
    if (serviceId) filter.serviceId = serviceId
    if (assigneeId)
      filter.assigneeId = assigneeId === 'unassigned' ? null : assigneeId
    const order =
      sort === 'severity_asc'
        ? { severityRank: 1, updatedAt: -1, _id: -1 }
        : { updatedAt: -1, _id: -1 }
    await paged(
      res,
      Incident.find(filter).populate(view.joins),
      order,
      page,
      (d) => view.incident(d, false),
    )
  })
  async function detail(id) {
    const doc = await Incident.findById(id).populate(view.joins)
    if (!doc) throw new Fault(404, 'NOT_FOUND')
    return view.incident(doc)
  }
  api.get('/incidents/:id', async (req, res) =>
    ok(res, await detail(req.params.id)),
  )
  api.post('/incidents', async (req, res) => {
    const result = await report(
      schema.parse(schema.create, req.body),
      req.user.id,
    )
    ok(res, result.detail, result.created ? 201 : 200)
  })
  function change(shape) {
    return async (req, res) => {
      const result = await mutate(
        req.params.id,
        schema.parse(shape, req.body),
        req.user.id,
        { afterRead },
      )
      ok(res, result)
    }
  }
  api.patch('/incidents/:id', change(schema.edit))
  api.post('/incidents/:id/transitions', change(schema.advance))
  api.get('/incidents/:id/activity', async (req, res) => {
    if (!(await Incident.exists({ _id: req.params.id })))
      throw new Fault(404, 'NOT_FOUND')
    await paged(
      res,
      Event.find({ incidentId: req.params.id }).populate(
        'actorId',
        'displayName',
      ),
      { version: -1 },
      schema.parse(schema.paging, req.query, 400),
      view.event,
    )
  })
  api.get('/analytics/summary', async (req, res) => ok(res, await analytics()))
  if (clientDir) {
    app.use(express.static(clientDir, { index: false }))
    app.get(/^\/(?!api(?:\/|$))[^.]*$/, (req, res) =>
      res.sendFile(resolve(clientDir, 'index.html')),
    )
  }
  app.use((req, res, next) => next(new Fault(404, 'NOT_FOUND')))
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err)
    let fault = err
    if (!(err instanceof Fault)) {
      if (err.type === 'entity.parse.failed')
        fault = new Fault(400, 'MALFORMED_JSON')
      else if (
        err.type === 'charset.unsupported' ||
        err.type === 'encoding.unsupported'
      )
        fault = new Fault(415, 'UNSUPPORTED_ENCODING')
      else if (err.type === 'entity.too.large')
        fault = new Fault(413, 'BODY_TOO_LARGE')
      else if (err.code === 11000 && err.keyPattern?.key)
        fault = new Fault(409, 'SERVICE_KEY_EXISTS')
      else if (err.name === 'MongoServerSelectionError')
        fault = new Fault(503, 'DATABASE_UNAVAILABLE')
      else fault = new Fault(500, 'INTERNAL_ERROR')
    }
    res.status(fault.status).json({
      error: {
        code: fault.code,
        message: fault.message,
        fields: fault.fields,
      },
      requestId: res.locals.id,
    })
  })
  return app
}
