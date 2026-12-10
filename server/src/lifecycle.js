export const states = ['open','investigating','identified','monitoring','resolved']
export const severities = ['critical','high','medium','low']
export class Fault extends Error {
  constructor(status, code, message = code) {
    super(message)
    this.status = status
    this.code = code
  }
}
export function checkChange(current, expectedVersion) {
  if (current.version !== expectedVersion) throw new Fault(409,'STALE_VERSION')
  if (current.status === 'resolved') throw new Fault(409,'INCIDENT_RESOLVED')
}
export function transition(current, to, note, now) {
  if (states[states.indexOf(current.status)+1] !== to) throw new Fault(409,'INVALID_TRANSITION')
  if (!current.assigneeId) throw new Fault(422,'ASSIGNEE_REQUIRED')
  if (to !== 'investigating' && !note?.trim()) throw new Fault(422,'NOTE_REQUIRED')
  return to === 'resolved' ? {status:to,resolvedAt:now} : {status:to}
}
