import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, History, Pencil } from 'lucide-react'
import { api, useRead } from './api.js'
import {
  Heading,
  FieldError,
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
const validationMessages = {
  title: 'Enter a title with 5–120 characters.',
  description: 'Enter a description with 10–4,000 characters.',
  serviceId: 'Select a service from the catalog.',
  assigneeId: 'Select an available engineer.',
  severity: 'Select one of the listed severity levels.',
}
function IncidentForm({ initial, services, people, onDone, onCancel }) {
  const nav = useNavigate()
  const editHeading = useRef(null)
  useEffect(() => {
    editHeading.current?.focus()
  }, [])
  const [original] = useState(() => fields(initial)),
    [draft, set] = useState(original),
    [reportKey] = useState(() => crypto.randomUUID()),
    [latest, update] = useState(null),
    [error, fail] = useState(''),
    [invalid, setInvalid] = useState({}),
    [busy, lock] = useState(false)
  const invalidField = (k) => 'incident-error-' + k
  const props = (k) => ({
    value: draft[k],
    disabled: busy,
    'aria-invalid': invalid[k] ? true : undefined,
    'aria-describedby': invalid[k] ? invalidField(k) : undefined,
    onChange: (e) => {
      set({ ...draft, [k]: e.target.value })
      if (invalid[k]) setInvalid({ ...invalid, [k]: false })
    },
  })
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    setInvalid({})
    lock(true)
    fail('')
    try {
      const payload = { ...draft, assigneeId: draft.assigneeId || null }
      if (initial) {
        const edits = Object.fromEntries(
          Object.entries(payload).filter(([k]) => draft[k] !== original[k]),
        )
        if (!Object.keys(edits).length)
          throw Error('Change at least one field.')
        const { data } = await api('/incidents/' + initial.id, 'PATCH', {
          ...edits,
          expectedVersion: (latest || initial).version,
        })
        onDone(data)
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
      } else {
        const invalidFields = { ...e.fields }
        if (e.code === 'INVALID_SERVICE') invalidFields.serviceId = true
        if (e.code === 'INVALID_ASSIGNEE' || e.code === 'ASSIGNEE_REQUIRED')
          invalidFields.assigneeId = true
        setInvalid(invalidFields)
        fail(
          Object.keys(invalidFields).some((key) => validationMessages[key])
            ? 'Check the highlighted fields and try again.'
            : e.code === 'NO_CHANGE'
              ? 'These values are already saved. Change a field or cancel.'
              : e.message,
        )
      }
    } finally {
      lock(false)
    }
  }
  const issue = (k) => (
    <FieldError id={invalidField(k)}>
      {invalid[k] && validationMessages[k]}
    </FieldError>
  )
  return (
    <form className="panel form" onSubmit={submit} aria-busy={busy}>
      <h2
        tabIndex={initial ? -1 : undefined}
        ref={initial ? editHeading : undefined}
      >
        {initial ? 'Edit incident' : 'Incident details'}
      </h2>
      {latest && (
        <Notice error focus={latest.version}>
          <strong>Another change was saved. Your draft is preserved.</strong>
          <p>
            {latest.status === 'resolved'
              ? 'This incident is now read-only.'
              : 'Review the latest saved values before reapplying your changes.'}
          </p>
          <dl className="conflict-values">
            <dt>Revision {latest.version}</dt>
            <dd>{cap(latest.status)}</dd>
            <dt>Title</dt>
            <dd>{latest.title}</dd>
            <dt>Description</dt>
            <dd className="prose">{latest.description}</dd>
            <dt>Service</dt>
            <dd>{latest.service.name}</dd>
            <dt>Severity</dt>
            <dd>{cap(latest.severity)}</dd>
            <dt>Assignee</dt>
            <dd>{latest.assignee?.displayName || 'Unassigned'}</dd>
          </dl>
        </Notice>
      )}
      <Notice error focus>
        {error}
      </Notice>
      <label>
        Incident title
        <input required minLength={5} maxLength={120} {...props('title')} />
      </label>
      {issue('title')}
      <label>
        Description
        <textarea
          required
          minLength={10}
          maxLength={4000}
          {...props('description')}
        />
      </label>
      {issue('description')}
      <div className="pair">
        <div className="field">
          <label>
            Service
            <select
              required
              {...props('serviceId')}
              disabled={busy || !services.data}
            >
              <option value="">Select a service</option>
              {services.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          {issue('serviceId')}
        </div>
        <div className="field">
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
          {issue('severity')}
        </div>
      </div>
      <label>
        Assigned engineer
        <select {...props('assigneeId')} disabled={busy || !people.data}>
          {(!initial || (latest || initial).status === 'open') && (
            <option value="">Unassigned</option>
          )}
          {people.data?.map((u) => (
            <option key={u.id} value={u.id}>
              {u.displayName}
            </option>
          ))}
        </select>
      </label>
      {issue('assigneeId')}
      {!services.data && (
        <Pending
          error={services.error}
          retry={services.retry}
          label="Loading services…"
        />
      )}
      {!people.data && (
        <Pending
          error={people.error}
          retry={people.retry}
          label="Loading engineers…"
        />
      )}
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
          disabled={busy}
          onClick={() => (initial ? onCancel(latest) : nav('/incidents'))}
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
export function ReportIncident() {
  const services = useRead('/services')
  const people = useRead('/users/assignees')
  return (
    <>
      <Link className="back" to="/incidents">
        <ArrowLeft size={15} /> Incident queue
      </Link>
      <Heading
        title="Report incident"
        subtitle="Describe the impact, identify the affected service and set a severity."
      />
      <IncidentForm services={services} people={people} />
    </>
  )
}
export function Detail({ reported }) {
  const { id } = useParams(),
    [historyRevision, reloadHistory] = useState(0),
    [page, setPage] = useState(1),
    [editing, edit] = useState(false),
    [msg, say] = useState(''),
    [error, fail] = useState(''),
    [notes, setNotes] = useState({}),
    [staleTarget, setStaleTarget] = useState(null),
    [busy, lock] = useState(false),
    [confirmed, setConfirmed] = useState(null)
  const editButton = useRef(null)
  const doc = useRead('/incidents/' + id),
    history = useRead(
      '/incidents/' + id + '/activity?pageSize=10&page=' + page,
      historyRevision,
    ),
    people = useRead('/users/assignees'),
    services = useRead('/services')
  const d =
    doc.data && (confirmed?.version > doc.data.version ? confirmed : doc.data)
  if (!d)
    return (
      <>
        <Link className="back" to="/incidents">
          <ArrowLeft size={15} /> Incident queue
        </Link>
        <Pending
          error={
            doc.code === 'NOT_FOUND'
              ? 'This incident could not be found.'
              : doc.error
          }
          retry={doc.code === 'NOT_FOUND' ? undefined : doc.retry}
          label="Loading incident…"
        />
      </>
    )
  const next = states[states.indexOf(d.status) + 1]
  const note = notes[next] || ''
  function refreshActivity() {
    reloadHistory((v) => v + 1)
    setPage(1)
  }
  async function advance(e) {
    e.preventDefault()
    if (busy) return
    if (next !== 'investigating' && !note.trim()) {
      fail('Enter a note with the evidence for this status change.')
      return
    }
    lock(true)
    fail('')
    say('')
    try {
      const { data } = await api('/incidents/' + id + '/transitions', 'POST', {
        expectedVersion: d.version,
        to: next,
        ...(note.trim() ? { note: note.trim() } : {}),
      })
      setNotes({})
      setStaleTarget(null)
      setConfirmed(data)
      say('Status updated.')
      refreshActivity()
    } catch (e) {
      if (e.code === 'STALE_VERSION') {
        setStaleTarget(next)
        fail(
          'The incident changed. Review its latest status before submitting again.',
        )
        doc.retry()
        refreshActivity()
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
            <button ref={editButton} disabled={busy} onClick={() => edit(true)}>
              <Pencil size={15} />
              Edit incident
            </button>
          )
        }
      />
      <Notice success focus={Boolean(msg)}>
        {msg || reported}
      </Notice>
      <Notice error focus>
        {error}
      </Notice>
      {staleTarget && staleTarget !== next && notes[staleTarget] && (
        <p className="notice prose">
          Previous draft for {cap(staleTarget)}: {notes[staleTarget]}
        </p>
      )}
      {editing ? (
        <IncidentForm
          initial={d}
          services={services}
          people={people}
          onDone={(data) => {
            setConfirmed(data)
            edit(false)
            say('Incident updated.')
            refreshActivity()
          }}
          onCancel={(latest) => {
            edit(false)
            if (latest) {
              setConfirmed(latest)
              refreshActivity()
            }
            requestAnimationFrame(() => editButton.current?.focus())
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
              <form className="panel form" onSubmit={advance} aria-busy={busy}>
                <h2>Advance investigation</h2>
                {!d.assignee ? (
                  <div className="assignment-prompt">
                    <p>
                      Assign an engineer before moving this incident to
                      Investigating.
                    </p>
                    <button type="button" onClick={() => edit(true)}>
                      Assign engineer
                    </button>
                  </div>
                ) : (
                  <>
                    <label>
                      {next === 'resolved'
                        ? 'Recovery note'
                        : 'Investigation note'}
                      {next === 'investigating' ? ' (optional)' : ''}
                      <textarea
                        maxLength={1000}
                        disabled={busy}
                        aria-describedby="transition-help"
                        required={next !== 'investigating'}
                        value={note}
                        onChange={(e) =>
                          setNotes({ ...notes, [next]: e.target.value })
                        }
                      />
                    </label>
                    <p id="transition-help" className="field-help">
                      {
                        {
                          investigating:
                            'Add initial context for the assigned engineer.',
                          identified: 'Record the suspected cause.',
                          monitoring:
                            'Describe the mitigation and what you are monitoring.',
                          resolved:
                            'Record the evidence that the service has recovered.',
                        }[next]
                      }
                    </p>
                    <button className="primary" disabled={busy}>
                      {busy ? 'Updating status…' : 'Move to ' + cap(next)}{' '}
                      <ArrowRight size={15} />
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
              <Pending
                error={history.error}
                retry={history.retry}
                label="Loading activity…"
              />
            ) : (
              <>
                <ol className="timeline">
                  {history.data.map((e) => (
                    <li key={e.version} className={'event-' + e.kind}>
                      <strong>
                        {e.kind === 'created'
                          ? 'Incident reported'
                          : e.kind === 'edited'
                            ? 'Incident edited'
                            : 'Moved to ' + cap(e.changes.status.after)}
                      </strong>
                      <small>
                        {e.actor.displayName} ·{' '}
                        <time dateTime={e.at}>{stamp(e.at)}</time>
                      </small>
                      {e.note && <p className="event-note">{e.note}</p>}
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
