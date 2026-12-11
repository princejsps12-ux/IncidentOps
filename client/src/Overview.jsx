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
  Empty,
  Heading,
  Pager,
  Pending,
  ReportLink,
} from './ui.jsx'
export function Dashboard() {
  const stats = useRead('/analytics/summary'),
    recent = useRead('/incidents?pageSize=5')
  const d = stats.data
  const total = d ? d.activeCount + d.resolvedCount : 0
  return (
    <>
      <Heading
        title="Operations overview"
        subtitle="Incident activity and service recovery across your workspace."
        action={<ReportLink />}
      />
      {!d ? (
        <Pending
          error={stats.error}
          retry={stats.retry}
          label="Loading incident metrics…"
        />
      ) : (
        <>
          <div className="metrics">
            {[
              [
                Activity,
                'Active incidents',
                d.activeCount,
                'Across all active statuses',
              ],
              [
                TriangleAlert,
                'Critical incidents',
                d.activeBySeverity.critical,
                'Active incidents only',
              ],
              [
                CheckCheck,
                'Resolved incidents',
                d.resolvedCount,
                'All-time recoveries',
              ],
              [
                Clock3,
                'Mean time to resolve',
                d.meanResolutionMinutes === null
                  ? '—'
                  : Number(d.meanResolutionMinutes.toFixed(1)),
                d.resolvedCount
                  ? 'From report to resolution'
                  : 'No resolved incidents yet',
              ],
            ].map(([Icon, label, n, sub], i) => (
              <article className={'metric metric-' + i} key={label}>
                <div>
                  <span>{label}</span>
                  <span className="metric-icon">
                    <Icon size={17} />
                  </span>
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
              <p>Share of all incidents by current status</p>
              <div className="bars">
                {states.map((s) => (
                  <Link key={s} to={'/incidents?status=' + s}>
                    <span>{cap(s)}</span>
                    <i aria-hidden="true">
                      <b
                        className={'fill ' + s}
                        style={{
                          width:
                            (100 * d.byStatus[s]) / Math.max(1, total) + '%',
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
              <div className="stack" aria-hidden="true">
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
        {!recent.data ? (
          <Pending
            error={recent.error}
            retry={recent.retry}
            label="Loading recent incidents…"
          />
        ) : recent.data.length ? (
          <Rows rows={recent.data} label="Recent incidents" />
        ) : (
          <Empty title="No incidents reported yet">
            <p>New reports will appear here.</p>
          </Empty>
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
    if (key !== 'q' && key !== 'page') {
      const term = search.trim()
      if (term) n.set('q', term)
      else n.delete('q')
    }
    if (value) n.set(key, value)
    else n.delete(key)
    if (key !== 'page') n.delete('page')
    set(n)
  }
  const hasFilters = Boolean(
    search || [...params.keys()].some((key) => key !== 'page'),
  )
  function clear() {
    setDraft({ appliedSearch, text: '' })
    set(new URLSearchParams())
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
            <div className="search-field">
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search incidents"
                maxLength={80}
                value={search}
                onChange={(event) =>
                  setDraft({ appliedSearch, text: event.target.value })
                }
                placeholder="Search by keyword"
              />
            </div>
            <button>Search</button>
            {hasFilters && (
              <button className="text-button" type="button" onClick={clear}>
                Clear filters
              </button>
            )}
          </form>
          <div className="filter-row">
            {filters.map(([k, label, values]) => (
              <label key={k}>
                {label}
                <select
                  disabled={
                    (k === 'serviceId' && !services.data) ||
                    (k === 'assigneeId' && !people.data)
                  }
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
          {services.error && (
            <Pending
              error="Service filters could not load."
              retry={services.retry}
            />
          )}
          {people.error && (
            <Pending
              error="Assignee filters could not load."
              retry={people.retry}
            />
          )}
        </div>
        {result.data ? (
          <>
            {result.data.length ? (
              <>
                <Rows rows={result.data} label="Incident queue" />
                <Pager
                  meta={result.meta}
                  change={(p) => update('page', String(p))}
                />
              </>
            ) : result.meta.total ? (
              <Empty title="No incidents on this page">
                <button onClick={() => update('page', '')}>
                  Go to first page
                </button>
              </Empty>
            ) : hasFilters ? (
              <Empty title="No incidents match your filters">
                <p>Try a different keyword or clear your filters.</p>
              </Empty>
            ) : (
              <Empty title="No incidents reported yet">
                <p>New reports will appear here.</p>
              </Empty>
            )}
          </>
        ) : (
          <Pending
            error={
              result.code === 'INVALID_INPUT' &&
              /[^\p{L}\p{N} ]/u.test(appliedSearch)
                ? 'Use letters, numbers and spaces when searching incidents.'
                : result.error
            }
            retry={result.code === 'INVALID_INPUT' ? undefined : result.retry}
            label="Loading incidents…"
          />
        )}
      </section>
    </>
  )
}
