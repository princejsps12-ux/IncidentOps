import { useState } from 'react'
import { Boxes, Plus } from 'lucide-react'
import { api, useRead } from './api.js'
import { Heading, Pending, Notice, Empty } from './ui.jsx'
export function Services({ admin }) {
  const [rev, reload] = useState(0),
    result = useRead('/services', rev),
    [item, set] = useState(null),
    [msg, say] = useState(''),
    [error, fail] = useState(''),
    [busy, lock] = useState(false)
  function open(s) {
    set(s)
    say('')
    fail('')
  }
  async function save(e) {
    e.preventDefault()
    if (busy) return
    lock(true)
    fail('')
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
      fail(
        e.code === 'STALE_VERSION'
          ? 'Service changed. Review the current catalog entry and reopen the editor.'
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
              onClick={() => open({ name: '', description: '', key: '' })}
            >
              <Plus size={16} />
              Add service
            </button>
          )
        }
      />
      <Notice>{msg}</Notice>
      {item && (
        <form onSubmit={save} className="panel form">
          <h2>{item.id ? 'Edit service' : 'New service'}</h2>
          {['name', 'key', 'description'].map((k) => (
            <label key={k}>
              {k === 'name'
                ? 'Service name'
                : k === 'key'
                  ? 'Service key'
                  : 'Description'}
              <input
                required={k !== 'description'}
                disabled={busy || (k === 'key' && Boolean(item.id))}
                maxLength={{ name: 80, key: 16, description: 500 }[k]}
                pattern={
                  k === 'key' ? '[A-Za-z][A-Za-z0-9\\-]{1,15}' : undefined
                }
                value={item[k]}
                onChange={(e) => set({ ...item, [k]: e.target.value })}
              />
            </label>
          ))}
          <Notice error>{error}</Notice>
          <div className="actions">
            <button className="primary" disabled={busy}>
              Save service
            </button>
            <button type="button" disabled={busy} onClick={() => set(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      <div className="service-grid">
        {!result.data ? (
          <Pending error={result.error} />
        ) : result.data.length ? (
          result.data.map((s) => (
            <article className="panel service" key={s.id}>
              <div className="service-icon">
                <Boxes size={22} />
              </div>
              <small>{s.key}</small>
              <h2>{s.name}</h2>
              <p>{s.description || 'No description provided.'}</p>
              {admin && (
                <button disabled={busy} onClick={() => open({ ...s })}>
                  Edit service
                </button>
              )}
            </article>
          ))
        ) : (
          <Empty>The catalog is empty.</Empty>
        )}
      </div>
    </>
  )
}
