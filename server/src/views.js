import { severities } from './lifecycle.js'
export const person = (u) =>
  u ? { id: u.id, displayName: u.displayName } : null
export const profile = (u) =>
  u ? { ...person(u), email: u.email, role: u.role } : null
export const catalog = (s) => ({
  id: s.id,
  key: s.key,
  name: s.name,
  description: s.description,
  version: s.version,
})
export const joins = ['reporterId', 'assigneeId', 'serviceId'].map((path) => ({
  path,
  select: path === 'serviceId' ? 'key name' : 'displayName',
}))
export function incident(d, detail = true) {
  const base = {
    id: d.id,
    title: d.title,
    status: d.status,
    severity: severities[d.severityRank - 1],
    service: {
      id: d.serviceId.id,
      key: d.serviceId.key,
      name: d.serviceId.name,
    },
    assignee: person(d.assigneeId),
    version: d.version,
    updatedAt: d.updatedAt,
  }
  return detail
    ? {
        ...base,
        description: d.description,
        reporter: person(d.reporterId),
        createdAt: d.createdAt,
        resolvedAt: d.resolvedAt,
      }
    : base
}
export const event = (e) => ({
  version: e.version,
  actor: person(e.actorId),
  at: e.at,
  kind: e.kind,
  changes: e.changes,
  note: e.note ?? null,
})
