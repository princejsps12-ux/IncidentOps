import { Link, useNavigationType, useSearchParams } from 'react-router-dom'
import { useState } from 'react'
import {
  Activity,
  ArrowRight,
  CheckCheck,
  Clock3,
  TriangleAlert,
  Search,
} from 'lucide-react'
import { useRead } from './api.js'
import {
  cap,
  states,
  levels,
  Rows,
  Heading,
  Pager,
  Pending,
  ReportLink,
} from './ui.jsx'
export function Dashboard() {
  const stats = useRead('/analytics/summary'),
    recent = useRead('/incidents?pageSize=5')
  const d = stats.data
  return (
    <>
      <Heading
        title="Operations overview"
        subtitle="Incident activity and service recovery across your workspace."
        action={<ReportLink />}
      />
      {!d ? (
        <Pending error={stats.error} />
      ) : (
        <>
          <div className="metrics">
            {[
              [
                Activity,
                'Active incidents',
                d.activeCount,
                'Across open investigations',
              ],
              [
                TriangleAlert,
                'Critical incidents',
                d.activeBySeverity.critical,
                'Highest priority · active',
              ],
              [
                CheckCheck,
                'Resolved incidents',
                d.resolvedCount,
                'All-time recoveries',
              ],
              [
                Clock3,
                'Mean resolution',
                d.meanResolutionMinutes === null
                  ? '—'
                  : Number(d.meanResolutionMinutes.toFixed(1)),
                'Across ' +
                  d.resolvedCount +
                  ' resolved incident' +
                  (d.resolvedCount === 1 ? '' : 's'),
              ],
            ].map(([Icon, label, n, sub], i) => (
              <article className={'metric metric-' + i} key={label}>
                <div>
                  <span>{label}</span>
                  <Icon size={17} />
                </div>
                <strong>
                  {n}
                  {i === 3 && n !== '—' && <em>min</em>}
                </strong>
                <small>{sub}</small>
              </article>
            ))}
          </div>
          <div className="charts">
            <section className="panel">
              <h2>Incident lifecycle</h2>
              <p>Incidents by current status</p>
              <div className="bars">
                {states.map((s) => (
                  <Link key={s} to={'/incidents?status=' + s}>
                    <span>{cap(s)}</span>
                    <i>
                      <b
                        className={'fill ' + s}
                        style={{
                          width:
                            (100 * d.byStatus[s]) /
                              Math.max(1, ...Object.values(d.byStatus)) +
                            '%',
                        }}
                      />
                    </i>
                    <strong>{d.byStatus[s]}</strong>
                  </Link>
                ))}
              </div>
            </section>
            <section className="panel">
              <h2>Severity breakdown</h2>
              <p>Priority of active incidents</p>
              <div className="severity-total">
                <strong>{d.activeCount}</strong>
                <span>active incidents</span>
              </div>
              <div className="stack">
                {levels.map(
                  (s) =>
                    d.activeBySeverity[s] > 0 && (
                      <i
                        className={'fill ' + s}
                        style={{ flex: d.activeBySeverity[s] }}
                        key={s}
                      />
                    ),
                )}
              </div>
              <div className="legend">
                {levels.map((s) => (
                  <div key={s}>
                    <i className={'fill ' + s} />
                    {cap(s)}
                    <b>{d.activeBySeverity[s]}</b>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
      <section className="panel table-panel">
        <div className="panel-head">
          <h2>Recent incidents</h2>
          <Link to="/incidents">
            View queue <ArrowRight size={15} />
          </Link>
        </div>
        {recent.data ? (
          <Rows rows={recent.data} />
        ) : (
          <Pending error={recent.error} />
        )}
      </section>
    </>
  )
}
export function Queue() {
  const [params, set] = useSearchParams()
  const navigationType = useNavigationType()
  const appliedSearch = params.get('q') || ''
  const [draft, setDraft] = useState({ appliedSearch, text: appliedSearch })
  // History restores the URL's search. A pending search navigation can
  // finish after the user has already started typing the next search.
  if (draft.appliedSearch !== appliedSearch) {
    const restore =
      navigationType === 'POP' || draft.text === draft.appliedSearch
    setDraft({ appliedSearch, text: restore ? appliedSearch : draft.text })
  }
  const search = draft.text
  const services = useRead('/services'),
    people = useRead('/users/assignees')
  const query = new URLSearchParams(params)
  query.set('pageSize', '5')
  const result = useRead('/incidents?' + query)
  function update(key, value) {
    const n = new URLSearchParams(params)
    if (key !== 'q') {
      const term = search.trim()
      if (term) n.set('q', term)
      else n.delete('q')
    }
    if (value) n.set(key, value)
    else n.delete(key)
    if (key !== 'page') n.delete('page')
    set(n)
  }
  const filters = [
    ['status', 'Status', states.map((s) => [s, cap(s)])],
    ['severity', 'Severity', levels.map((s) => [s, cap(s)])],
    ['serviceId', 'Service', (services.data || []).map((s) => [s.id, s.name])],
    [
      'assigneeId',
      'Assignee',
      [
        ['unassigned', 'Unassigned'],
        ...(people.data || []).map((u) => [u.id, u.displayName]),
      ],
    ],
    [
      'sort',
      'Sort order',
      [
        ['updated_desc', 'Recently updated'],
        ['severity_asc', 'Highest priority'],
      ],
    ],
  ]
  return (
    <>
      <Heading
        title="Incident queue"
        subtitle="Find, prioritize and investigate service incidents."
        action={<ReportLink />}
      />
      <section className="panel table-panel">
        <div className="filters">
          <form
            className="search"
            onSubmit={(e) => {
              e.preventDefault()
              update('q', search.trim())
            }}
          >
            <Search size={17} />
            <input
              aria-label="Search incidents"
              maxLength={80}
              value={search}
              onChange={(event) =>
                setDraft({ appliedSearch, text: event.target.value })
              }
              placeholder="Search incidents by keyword"
            />
            <button>Search</button>
          </form>
          <div className="filter-row">
            {filters.map(([k, label, values]) => (
              <label key={k}>
                {label}
                <select
                  value={params.get(k) || (k === 'sort' ? 'updated_desc' : '')}
                  onChange={(e) => update(k, e.target.value)}
                >
                  {k !== 'sort' && <option value="">All</option>}
                  {values.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </div>
        {result.data ? (
          <>
            <Rows rows={result.data} />
            <Pager
              meta={result.meta}
              change={(p) => update('page', String(p))}
            />
          </>
        ) : (
          <Pending error={result.error} />
        )}
      </section>
    </>
  )
}
