import mongoose from 'mongoose'
import { createHash } from 'node:crypto'
import { incident, joins } from './views.js'
import { User, Service, Incident, Event } from './models.js'
import {
  Fault,
  severities,
  states,
  transition,
  checkChange,
} from './lifecycle.js'
const rank = (s) => severities.indexOf(s) + 1
async function references(fields, session) {
  if (
    fields.serviceId &&
    !(await Service.exists({ _id: fields.serviceId }).session(session))
  )
    throw new Fault(422, 'INVALID_SERVICE')
  if (
    fields.assigneeId &&
    !(await User.exists({ _id: fields.assigneeId, role: 'engineer' }).session(
      session,
    ))
  )
    throw new Fault(422, 'INVALID_ASSIGNEE')
}
function atomic(existing, work) {
  return existing ? work(existing) : mongoose.connection.transaction(work)
}
async function responseDetail(doc, session) {
  // The driver requires operations within a transaction to run sequentially.
  for (const join of joins) {
    await doc.populate({ ...join, options: { session } })
  }
  return incident(doc)
}
export async function report(input, actor, now = new Date(), existing) {
  const { reportKey, ...fields } = input
  fields.assigneeId ??= null
  const fingerprint = createHash('sha256')
    .update(JSON.stringify(fields, Object.keys(fields).sort()))
    .digest('hex')
  const key = { reporterId: actor, reportKey }
  try {
    return await atomic(existing, async (session) => {
      await references(fields, session)
      const { severity, ...rest } = fields
      const [doc] = await Incident.create(
        [
          {
            ...rest,
            ...key,
            fingerprint,
            severityRank: rank(severity),
            status: 'open',
            version: 1,
            createdAt: now,
            updatedAt: now,
          },
        ],
        { session },
      )
      const changes = Object.fromEntries(
        Object.entries({ ...fields, status: 'open' }).map(([k, v]) => [
          k,
          { before: null, after: v },
        ]),
      )
      await Event.create(
        [
          {
            incidentId: doc.id,
            actorId: actor,
            at: now,
            version: 1,
            kind: 'created',
            changes,
          },
        ],
        { session },
      )
      return {
        id: doc.id,
        created: true,
        detail: await responseDetail(doc, session),
      }
    })
  } catch (e) {
    if (existing || e.code !== 11000 || !e.keyPattern?.reportKey) throw e
    const prior = await Incident.findOne(key)
    if (prior?.fingerprint !== fingerprint)
      throw new Fault(409, 'REPORT_KEY_REUSED')
    return { id: prior.id, created: false, detail: await responseDetail(prior) }
  }
}
export async function mutate(
  id,
  input,
  actor,
  { afterRead, now = new Date(), existing } = {},
) {
  return atomic(existing, async (session) => {
    const doc = await Incident.findById(id).session(session)
    if (!doc) throw new Fault(404, 'NOT_FOUND')
    await afterRead?.({ id, input, version: doc.version })
    checkChange(doc, input.expectedVersion)
    const { expectedVersion, to, note, ...edit } = input
    const updates = to ? transition(doc, to, note, now) : edit
    await references(updates, session)
    if (updates.assigneeId === null && doc.status !== 'open')
      throw new Fault(422, 'ASSIGNEE_REQUIRED')
    const changes = {}
    for (const [key, value] of Object.entries(updates)) {
      const old =
        key === 'severity' ? severities[doc.severityRank - 1] : doc[key]
      if (String(old) === String(value)) continue
      changes[key] = { before: old, after: value }
      if (key === 'severity') doc.severityRank = rank(value)
      else doc[key] = value
    }
    if (!Object.keys(changes).length) throw new Fault(422, 'NO_CHANGE')
    doc.version++
    doc.updatedAt = now
    doc.$where = { version: expectedVersion }
    await doc.save({ session })
    await Event.create(
      [
        {
          incidentId: id,
          actorId: actor,
          at: now,
          kind: to ? 'transitioned' : 'edited',
          version: doc.version,
          changes,
          note,
        },
      ],
      { session },
    )
    return responseDetail(doc, session)
  })
}
export async function analytics() {
  const rows = await Incident.aggregate([
    {
      $group: {
        _id: { status: '$status', severity: '$severityRank' },
        count: { $sum: 1 },
        duration: { $sum: { $subtract: ['$resolvedAt', '$createdAt'] } },
      },
    },
  ])
  const byStatus = Object.fromEntries(states.map((s) => [s, 0]))
  const activeBySeverity = Object.fromEntries(severities.map((s) => [s, 0]))
  let activeCount = 0,
    duration = 0
  for (const row of rows) {
    byStatus[row._id.status] += row.count
    if (row._id.status === 'resolved') duration += row.duration
    else {
      activeCount += row.count
      activeBySeverity[severities[row._id.severity - 1]] += row.count
    }
  }
  return {
    activeCount,
    resolvedCount: byStatus.resolved,
    byStatus,
    activeBySeverity,
    meanResolutionMinutes: byStatus.resolved
      ? duration / byStatus.resolved / 60000
      : null,
  }
}
