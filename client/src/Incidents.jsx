import { useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, History, Pencil } from 'lucide-react'
import { api, useRead } from './api.js'
import {
  Heading,
  Notice,
  Pending,
  Pager,
  Badge,
  cap,
  states,
  levels,
  stamp,
} from './ui.jsx'
function fields(d) {
  return {
    title: d?.title || '',
    description: d?.description || '',
    serviceId: d?.service.id || '',
    assigneeId: d?.assignee?.id || '',
    severity: d?.severity || 'medium',
  }
}
export function IncidentForm({ initial, onDone, onCancel }) {
  const nav = useNavigate(),
    services = useRead('/services'),
    people = useRead('/users/assignees')
  const [draft, set] = useState(() => fields(initial)),
    [reportKey] = useState(() => crypto.randomUUID()),
    [latest, update] = useState(null),
    [error, fail] = useState(''),
    [busy, lock] = useState(false)
  const props = (k) => ({
    value: draft[k],
    onChange: (e) => set({ ...draft, [k]: e.target.value }),
  })
  async function submit(e) {
    e.preventDefault()
    lock(true)
    fail('')
    try {
      const payload = { ...draft, assigneeId: draft.assigneeId || null }
      if (initial) {
        const edits = Object.fromEntries(
          Object.entries(payload).filter(
            ([k]) => draft[k] !== fields(initial)[k],
          ),
        )
        if (!Object.keys(edits).length)
          throw Error('Change at least one field.')
        await api('/incidents/' + initial.id, 'PATCH', {
          ...edits,
          expectedVersion: (latest || initial).version,
        })
        onDone()
      } else {
        const r = await api('/incidents', 'POST', { ...payload, reportKey })
        nav('/incidents/' + r.data.id, {
          state: { message: 'Incident reported.' },
        })
      }
    } catch (e) {
      if (initial && e.code === 'STALE_VERSION') {
        try {
          update((await api('/incidents/' + initial.id)).data)
        } catch (err) {
          fail(err.message)
        }
      } else fail(e.message)
    } finally {
      lock(false)
    }
  }
  const form = (
    <form className="panel form" onSubmit={submit}>
      <h2>{initial ? 'Edit incident' : 'Incident details'}</h2>
      {latest && (
        <div role="alert" className="notice bad">
          <strong>Another change was saved. Your draft is preserved.</strong>
          <p>
            Latest revision {latest.version} · {cap(latest.status)} ·{' '}
            {latest.title}
          </p>
          <p>
            {latest.description} · {latest.service.name} ·{' '}
            {cap(latest.severity)} ·{' '}
            {latest.assignee?.displayName || 'Unassigned'}
          </p>
          {latest.status === 'resolved'
            ? 'This incident is now read-only.'
            : 'Review the current values before reapplying your changes.'}
        </div>
      )}
      <label>
        Incident title
        <input required minLength={5} maxLength={120} {...props('title')} />
      </label>
      <label>
        Description
        <textarea
          required
          minLength={10}
          maxLength={4000}
          {...props('description')}
        />
      </label>
      <div className="pair">
        <label>
          Service
          <select required {...props('serviceId')}>
            <option value="">Select a service</option>
            {services.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Severity
          <select {...props('severity')}>
            {levels.map((s) => (
              <option key={s} value={s}>
                {cap(s)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Assigned engineer
        <select {...props('assigneeId')}>
          {(!initial || initial.status === 'open') && (
            <option value="">Unassigned</option>
          )}
          {people.data?.map((u) => (
            <option key={u.id} value={u.id}>
              {u.displayName}
            </option>
          ))}
        </select>
      </label>
      <Notice error>{error || services.error || people.error}</Notice>
      <div className="actions">
        <button
          className="primary"
          disabled={
            busy ||
            !services.data ||
            !people.data ||
            latest?.status === 'resolved'
          }
        >
          {busy
            ? 'Saving…'
            : latest
              ? 'Apply reviewed changes'
              : initial
                ? 'Save changes'
                : 'Create incident'}
        </button>
        <button
          type="button"
          onClick={() => (initial ? onCancel() : nav('/incidents'))}
        >
          Cancel
        </button>
      </div>
    </form>
  )
  return initial ? (
    form
  ) : (
    <>
      <Link className="back" to="/incidents">
        <ArrowLeft size={15} /> Incident queue
      </Link>
      <Heading
        title="Report incident"
        subtitle="Record the impact and assign an engineer to investigate."
      />
      {form}
    </>
  )
}
export function Detail() {
  const { id } = useParams(),
    [rev, reload] = useState(0),
    [page, setPage] = useState(1),
    [editing, edit] = useState(false),
    [msg, say] = useState(''),
    [error, fail] = useState(''),
    [notes, setNotes] = useState({}),
    [staleTarget, setStaleTarget] = useState(null),
    [busy, lock] = useState(false)
  const doc = useRead('/incidents/' + id, rev),
    history = useRead(
      '/incidents/' + id + '/activity?pageSize=10&page=' + page,
      rev,
    ),
    people = useRead('/users/assignees'),
    services = useRead('/services')
  const d = doc.data
  if (!d) return <Pending error={doc.error} />
  const next = states[states.indexOf(d.status) + 1]
  const note = notes[next] || ''
  function refresh() {
    reload((v) => v + 1)
    setPage(1)
  }
  async function advance(e) {
    e.preventDefault()
    lock(true)
    fail('')
    say('')
    try {
      await api('/incidents/' + id + '/transitions', 'POST', {
        expectedVersion: d.version,
        to: next,
        ...(note.trim() ? { note: note.trim() } : {}),
      })
      setNotes({})
      setStaleTarget(null)
      say('Status updated.')
      refresh()
    } catch (e) {
      if (e.code === 'STALE_VERSION') {
        setStaleTarget(next)
        fail(
          'The incident changed. Review its latest status before submitting again.',
        )
        refresh()
      } else fail(e.message)
    } finally {
      lock(false)
    }
  }
  const show = (k, v) =>
    v == null
      ? 'None'
      : k === 'assigneeId'
        ? people.data?.find((u) => u.id === v)?.displayName || 'Engineer'
        : k === 'serviceId'
          ? services.data?.find((s) => s.id === v)?.name || 'Service'
          : String(v)
  return (
    <>
      <Link className="back" to="/incidents">
        <ArrowLeft size={15} /> Incident queue
      </Link>
      <Heading
        title={d.title}
        subtitle={d.service.name + ' · Reported ' + stamp(d.createdAt)}
        action={
          !editing &&
          next && (
            <button onClick={() => edit(true)}>
              <Pencil size={15} />
              Edit incident
            </button>
          )
        }
      />
      <Notice>{msg}</Notice>
      <Notice error>{error}</Notice>
      {staleTarget && staleTarget !== next && notes[staleTarget] && (
        <p className="notice prose">
          Previous draft for {cap(staleTarget)}: {notes[staleTarget]}
        </p>
      )}
      {editing ? (
        <IncidentForm
          initial={d}
          onDone={() => {
            edit(false)
            say('Incident updated.')
            refresh()
          }}
          onCancel={() => {
            edit(false)
            refresh()
          }}
        />
      ) : (
        <div className="detail-grid">
          <div>
            <section className="panel">
              <div className="tag-row">
                <Badge value={d.severity} />
                <Badge value={d.status} />
              </div>
              <h2>Incident summary</h2>
              <p className="prose">{d.description}</p>
              <dl>
                <dt>Assigned engineer</dt>
                <dd>{d.assignee?.displayName || 'Unassigned'}</dd>
                <dt>Reported by</dt>
                <dd>{d.reporter.displayName}</dd>
                <dt>Last updated</dt>
                <dd>{stamp(d.updatedAt)}</dd>
                {d.resolvedAt && (
                  <>
                    <dt>Resolved</dt>
                    <dd>{stamp(d.resolvedAt)}</dd>
                  </>
                )}
              </dl>
            </section>
            {next && (
              <form className="panel form" onSubmit={advance}>
                <h2>Advance investigation</h2>
                {!d.assignee ? (
                  <p>
                    Assign an engineer using Edit incident to begin
                    investigating.
                  </p>
                ) : (
                  <>
                    <label>
                      {next === 'resolved'
                        ? 'Recovery note'
                        : 'Investigation note'}
                      {next === 'investigating' ? ' (optional)' : ''}
                      <textarea
                        maxLength={1000}
                        required={next !== 'investigating'}
                        value={note}
                        onChange={(e) =>
                          setNotes({ ...notes, [next]: e.target.value })
                        }
                      />
                    </label>
                    <button className="primary" disabled={busy}>
                      Move to {cap(next)} <ArrowRight size={15} />
                    </button>
                  </>
                )}
              </form>
            )}
          </div>
          <section className="panel">
            <h2>
              <History size={18} /> Activity timeline
            </h2>
            {!history.data ? (
              <Pending error={history.error} />
            ) : (
              <>
                <ol className="timeline">
                  {history.data.map((e) => (
                    <li key={e.version}>
                      <strong>
                        {e.kind === 'created'
                          ? 'Incident reported'
                          : e.kind === 'edited'
                            ? 'Incident edited'
                            : 'Moved to ' + cap(e.changes.status.after)}
                      </strong>
                      <small>
                        {e.actor.displayName} · {stamp(e.at)}
                      </small>
                      {e.note && <p>{e.note}</p>}
                      {e.kind === 'edited' &&
                        Object.entries(e.changes).map(([k, v]) => (
                          <p key={k}>
                            {k === 'assigneeId'
                              ? 'Assignee'
                              : k === 'serviceId'
                                ? 'Service'
                                : cap(k)}
                            : {show(k, v.before)} → {show(k, v.after)}
                          </p>
                        ))}
                    </li>
                  ))}
                </ol>
                <Pager meta={history.meta} change={setPage} />
              </>
            )}
          </section>
        </div>
      )}
    </>
  )
}
