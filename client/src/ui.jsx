import { Link } from 'react-router-dom'
import { Activity, ArrowLeft, ArrowRight, Inbox, Plus } from 'lucide-react'
export const states = [
    'open',
    'investigating',
    'identified',
    'monitoring',
    'resolved',
  ],
  levels = ['critical', 'high', 'medium', 'low']
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
export const stamp = (value) =>
  new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
export function Brand() {
  return (
    <span className="brand">
      <i>
        <Activity size={22} />
      </i>
      IncidentOps
    </span>
  )
}
export function Badge({ value }) {
  return (
    <span className={'badge ' + value}>
      <i />
      {cap(value)}
    </span>
  )
}
export function Notice({ error, children }) {
  return children ? (
    <div
      className={'notice ' + (error ? 'bad' : '')}
      role={error ? 'alert' : 'status'}
    >
      {children}
    </div>
  ) : null
}
export function Pending({ error }) {
  return (
    <Notice error={Boolean(error)}>{error || 'Loading workspace data…'}</Notice>
  )
}
export function Empty({ children }) {
  return (
    <div className="empty">
      <Inbox size={24} />
      {children}
    </div>
  )
}
export function Heading({ title, subtitle, action }) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </header>
  )
}
export function ReportLink() {
  return (
    <Link className="btn primary" to="/incidents/new">
      <Plus size={17} />
      Report incident
    </Link>
  )
}
export function Pager({ meta, change }) {
  if (!meta?.total) return null
  return (
    <div className="pager">
      <span>
        {(meta.page - 1) * meta.pageSize + 1}–
        {Math.min(meta.page * meta.pageSize, meta.total)} of {meta.total}
      </span>
      <button
        aria-label="Previous page"
        disabled={meta.page <= 1}
        onClick={() => change(meta.page - 1)}
      >
        <ArrowLeft size={15} />
      </button>
      <button
        aria-label="Next page"
        disabled={meta.page >= meta.totalPages}
        onClick={() => change(meta.page + 1)}
      >
        <ArrowRight size={15} />
      </button>
    </div>
  )
}
export function Rows({ rows }) {
  return rows.length ? (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Incident / service</th>
            <th>Severity</th>
            <th>Status</th>
            <th>Assignee</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <Link to={'/incidents/' + r.id}>{r.title}</Link>
                <small>{r.service.name}</small>
              </td>
              <td>
                <Badge value={r.severity} />
              </td>
              <td>
                <Badge value={r.status} />
              </td>
              <td>{r.assignee?.displayName || 'Unassigned'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty>No incidents found.</Empty>
  )
}
