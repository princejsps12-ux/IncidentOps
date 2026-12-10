export const states = [
  'open',
  'investigating',
  'identified',
  'monitoring',
  'resolved',
]
export const severities = ['critical', 'high', 'medium', 'low']
const nextState = new Map([
  ['open', 'investigating'],
  ['investigating', 'identified'],
  ['identified', 'monitoring'],
  ['monitoring', 'resolved'],
])
export class Fault extends Error {
  constructor(status, code, message = code.replaceAll('_', ' ').toLowerCase()) {
    super(message)
    this.status = status
    this.code = code
  }
}
export function checkChange(current, expectedVersion) {
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1)
    throw new Fault(422, 'INVALID_INPUT')
  if (!states.includes(current.status)) throw new Fault(500, 'INTERNAL_ERROR')
  if (current.version !== expectedVersion) throw new Fault(409, 'STALE_VERSION')
  if (current.status === 'resolved') throw new Fault(409, 'INCIDENT_RESOLVED')
}
export function transition(current, to, note, now) {
  if (
    !states.includes(to) ||
    (note !== undefined && (typeof note !== 'string' || note.length > 1000))
  )
    throw new Fault(422, 'INVALID_INPUT')
  if (!states.includes(current.status)) throw new Fault(500, 'INTERNAL_ERROR')
  if (nextState.get(current.status) !== to)
    throw new Fault(409, 'INVALID_TRANSITION')
  if (!current.assigneeId) throw new Fault(422, 'ASSIGNEE_REQUIRED')
  if (to !== 'investigating' && !note?.trim())
    throw new Fault(422, 'NOTE_REQUIRED')
  if (
    !(now instanceof Date) ||
    !Number.isFinite(+now) ||
    now < current.createdAt
  )
    throw new Fault(500, 'INTERNAL_ERROR')
  return to === 'resolved' ? { status: to, resolvedAt: now } : { status: to }
}
