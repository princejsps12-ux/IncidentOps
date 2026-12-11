import { useEffect, useRef, useState } from 'react'
import { Boxes, Pencil, Plus } from 'lucide-react'
import { api, useRead } from './api.js'
import { Heading, Pending, Notice, Empty, FieldError } from './ui.jsx'
export function Services({ admin }) {
  const [rev, reload] = useState(0),
    result = useRead('/services', rev),
    [item, set] = useState(null),
    [msg, say] = useState(''),
    [error, fail] = useState(''),
    [busy, lock] = useState(false),
    [keyError, setKeyError] = useState('')
  const editor = useRef(null)
  const opener = useRef(null)
  const editorKey = item?.id || (item ? 'new' : null)
  useEffect(() => {
    if (editorKey) editor.current?.focus()
  }, [editorKey])
  function open(s, trigger) {
    opener.current = trigger
    set(s)
    say('')
    fail('')
    setKeyError('')
  }
  async function save(e) {
    e.preventDefault()
    if (busy) return
    lock(true)
    fail('')
    setKeyError('')
    try {
      await api(
        '/services' + (item.id ? '/' + item.id : ''),
        item.id ? 'PATCH' : 'POST',
        {
          name: item.name,
          description: item.description,
          ...(item.id ? { expectedVersion: item.version } : { key: item.key }),
        },
      )
      say('Service saved.')
      set(null)
      reload(rev + 1)
    } catch (e) {
      if (e.code === 'SERVICE_KEY_EXISTS' || e.fields?.key)
        setKeyError(
          e.code === 'SERVICE_KEY_EXISTS'
            ? 'This key belongs to another service. Enter a unique key.'
            : 'Enter 2–16 letters, numbers or hyphens, starting with a letter.',
        )
      fail(
        e.code === 'STALE_VERSION'
          ? 'Service changed. Review the current catalog entry and reopen the editor.'
          : e.code === 'SERVICE_KEY_EXISTS' || e.fields?.key
            ? 'Check the service key and try again.'
            : e.code === 'NO_CHANGE'
              ? 'These values are already saved. Change a field or cancel.'
              : e.message,
      )
      if (e.code === 'STALE_VERSION') reload(rev + 1)
    } finally {
      lock(false)
    }
  }
  return (
    <>
      <Heading
        title="Service catalog"
        subtitle="Services tracked by your incident response team."
        action={
          admin && (
            <button
              className="primary"
              disabled={busy}
              onClick={(event) =>
                open(
                  { name: '', description: '', key: '' },
                  event.currentTarget,
                )
              }
            >
              <Plus size={16} />
              Add service
            </button>
          )
        }
      />
      <Notice success focus>
        {msg}
      </Notice>
      {item && (
        <form onSubmit={save} className="panel form" aria-busy={busy}>
          <h2 ref={editor} tabIndex={-1}>
            {item.id ? 'Edit service' : 'New service'}
          </h2>
          <Notice error focus>
            {error}
          </Notice>
          <label>
            Service name
            <input
              required
              maxLength={80}
              disabled={busy}
              value={item.name}
              onChange={(e) => set({ ...item, name: e.target.value })}
            />
          </label>
          <label>
            Service key
            <input
              required
              readOnly={Boolean(item.id)}
              disabled={busy}
              maxLength={16}
              pattern="[A-Za-z][A-Za-z0-9\-]{1,15}"
              aria-describedby={
                keyError ? 'service-key-error' : 'service-key-help'
              }
              aria-invalid={Boolean(keyError) || undefined}
              value={item.key}
              onChange={(e) => {
                setKeyError('')
                set({ ...item, key: e.target.value })
              }}
            />
          </label>
          {keyError ? (
            <FieldError id="service-key-error">{keyError}</FieldError>
          ) : (
            <p id="service-key-help" className="field-help">
              {item.id
                ? 'The key stays fixed so incident references remain identifiable.'
                : 'Use 2–16 letters, numbers or hyphens. Start with a letter.'}
            </p>
          )}
          <label>
            Description
            <textarea
              maxLength={500}
              disabled={busy}
              value={item.description}
              onChange={(e) => set({ ...item, description: e.target.value })}
            />
          </label>
          <div className="actions">
            <button className="primary" disabled={busy}>
              {busy ? 'Saving service…' : 'Save service'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                set(null)
                requestAnimationFrame(() => opener.current?.focus())
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      <div className="service-grid">
        {!result.data ? (
          <Pending
            error={result.error}
            retry={result.retry}
            label="Loading service catalog…"
          />
        ) : result.data.length ? (
          result.data.map((s) => (
            <article className="panel service" key={s.id}>
              <div className="service-top">
                <div className="service-icon">
                  <Boxes size={20} />
                </div>
                <code>{s.key}</code>
              </div>
              <h2>{s.name}</h2>
              <p>{s.description || 'No description provided.'}</p>
              {admin && (
                <button
                  disabled={busy}
                  onClick={(event) => open({ ...s }, event.currentTarget)}
                >
                  <Pencil size={14} />
                  Edit service
                </button>
              )}
            </article>
          ))
        ) : (
          <Empty title="No services in the catalog">
            <p>
              {admin
                ? 'Add a service so engineers can select it on new reports.'
                : 'Services will appear here once an administrator adds them.'}
            </p>
          </Empty>
        )}
      </div>
    </>
  )
}
