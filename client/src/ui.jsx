import { memo, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  Inbox,
  Info,
  Plus,
} from 'lucide-react'
export const states = [
    'open',
    'investigating',
    'identified',
    'monitoring',
    'resolved',
  ],
  levels = ['critical', 'high', 'medium', 'low']
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const timestamp = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
export const stamp = (value) => timestamp.format(new Date(value))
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
      <i aria-hidden="true" />
      {cap(value)}
    </span>
  )
}
export function Notice({ error, success, focus, children }) {
  const notice = useRef(null)
  const visible = Boolean(children)
  useEffect(() => {
    if (focus && visible) notice.current?.focus()
  }, [focus, visible])
  const Icon = error ? CircleAlert : success ? CheckCircle2 : Info
  return children ? (
    <div
      className={'notice ' + (error ? 'bad' : success ? 'good' : '')}
      role={error ? 'alert' : 'status'}
      ref={notice}
      tabIndex={focus ? -1 : undefined}
    >
      <Icon size={18} aria-hidden="true" />
      <div>{children}</div>
    </div>
  ) : null
}
export function FieldError({ id, children }) {
  return children ? (
    <p className="field-error" id={id}>
      {children}
    </p>
  ) : null
}
export function Pending({ error, retry, label = 'Loading workspace data…' }) {
  return error ? (
    <div className="load-state">
      <Notice error>{error}</Notice>
      {retry && <button onClick={retry}>Try again</button>}
    </div>
  ) : (
    <div className="load-state loading" role="status">
      <span aria-hidden="true" />
      {label}
    </div>
  )
}
export function Empty({ children, title }) {
  return (
    <div className="empty">
      <Inbox size={22} aria-hidden="true" />
      <strong>{title}</strong>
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
      <span role="status">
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
export const Rows = memo(function Rows({ rows, label }) {
  return (
    <div className="table-scroll">
      <table role="table" aria-label={label}>
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col">Incident / service</th>
            <th scope="col">Severity</th>
            <th scope="col">Status</th>
            <th scope="col">Assignee</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((r) => (
            <tr key={r.id} role="row">
              <td role="cell">
                <Link to={'/incidents/' + r.id}>{r.title}</Link>
                <small>{r.service.name}</small>
              </td>
              <td role="cell">
                <Badge value={r.severity} />
              </td>
              <td role="cell">
                <Badge value={r.status} />
              </td>
              <td role="cell" className={r.assignee ? '' : 'unassigned'}>
                {r.assignee?.displayName || 'Unassigned'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
})
