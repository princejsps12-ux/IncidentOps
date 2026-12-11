import { useEffect, useEffectEvent, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  useLocation,
  Link,
} from 'react-router-dom'
import {
  PanelsTopLeft,
  ListFilter,
  Boxes,
  LogOut,
  ChevronRight,
  CalendarDays,
  ArrowRight,
  Menu,
  X,
  Layers3,
} from 'lucide-react'
import '@fontsource-variable/dm-sans'
import './style.css'
import { api } from './api.js'
import { Brand, Notice, Pending, cap } from './ui.jsx'
import { Dashboard, Queue } from './Overview.jsx'
import { Detail, IncidentForm } from './Incidents.jsx'
import { Services } from './Services.jsx'
function Login({ onAuth, message }) {
  const [error, fail] = useState(''),
    [busy, lock] = useState(false)
  async function submit(e) {
    e.preventDefault()
    lock(true)
    fail('')
    try {
      const body = Object.fromEntries(new FormData(e.currentTarget))
      onAuth((await api('/auth/login', 'POST', body)).data.user)
    } catch (e) {
      fail(e.message)
    } finally {
      lock(false)
    }
  }
  return (
    <div className="login">
      <section className="login-art">
        <Brand />
        <div className="signal" aria-hidden="true">
          {Array.from({ length: 24 }, (_, i) => (
            <i
              key={i}
              style={{
                height: 15 + Math.sin(i * 0.64) ** 2 * 110 + i * 3 + 'px',
              }}
            />
          ))}
        </div>
        <div>
          <span>OPERATIONS CONSOLE</span>
          <h1>
            Incident response
            <br />
            workspace.
          </h1>
        </div>
      </section>
      <main>
        <form onSubmit={submit} className="form">
          <h1>Sign in</h1>
          <p>Use your IncidentOps workspace account.</p>
          <Notice>{message}</Notice>
          <label>
            Email address
            <input autoComplete="username" type="email" name="email" required />
          </label>
          <label>
            Password
            <input
              autoComplete="current-password"
              type="password"
              name="password"
              required
            />
          </label>
          <Notice error>{error}</Notice>
          <button className="primary" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
            <ArrowRight size={16} />
          </button>
        </form>
      </main>
    </div>
  )
}
function App() {
  const [user, setUser] = useState(undefined),
    [error, fail] = useState(''),
    [message, say] = useState(''),
    [menu, toggle] = useState(false),
    [attempt, retry] = useState(0)
  const { pathname, state } = useLocation()
  const applySession = useEffectEvent((nextUser, recovered) => {
    const changedAccount = user && nextUser && user.id !== nextUser.id
    setUser(nextUser)
    fail('')
    if (changedAccount) say('Account changed. Previous drafts were cleared.')
    else if (recovered)
      say(
        nextUser
          ? 'Session refreshed. Try your action again.'
          : 'Your session expired. Sign in again.',
      )
  })
  useEffect(() => {
    let alive = true
    let refreshing = false
    async function refresh(e) {
      if (refreshing) return
      refreshing = true
      try {
        const { data } = await api('/auth/session')
        if (alive) applySession(data.user, Boolean(e))
      } catch (err) {
        if (alive) fail(err.message)
      } finally {
        refreshing = false
      }
    }
    refresh()
    window.addEventListener('session-refresh', refresh)
    return () => {
      alive = false
      window.removeEventListener('session-refresh', refresh)
    }
  }, [attempt])
  useEffect(() => {
    toggle(false)
    window.scrollTo(0, 0)
  }, [pathname])
  async function logout() {
    try {
      await api('/auth/logout', 'POST')
      setUser(undefined)
      say('Signed out.')
      retry((v) => v + 1)
    } catch (e) {
      fail(e.message)
    }
  }
  if (error)
    return (
      <div className="startup">
        <Notice error>{error}</Notice>
        <button onClick={() => retry((v) => v + 1)}>Retry connection</button>
      </div>
    )
  if (user === undefined)
    return (
      <div className="startup">
        <Pending />
      </div>
    )
  if (!user)
    return (
      <Login
        onAuth={(u) => {
          setUser(u)
          say('')
        }}
        message={message}
      />
    )
  const links = [
    ['/', PanelsTopLeft, 'Overview'],
    ['/incidents', ListFilter, 'Incident queue'],
    [
      '/services',
      Boxes,
      user.role === 'admin' ? 'Manage services' : 'Service catalog',
    ],
  ]
  const here =
    pathname === '/services'
      ? 'Service catalog'
      : pathname.startsWith('/incidents')
        ? 'Incident queue'
        : 'Overview'
  return (
    <div className="workspace" key={user.id}>
      <a className="skip" href="#main">
        Skip navigation
      </a>
      <aside className={menu ? 'visible' : ''}>
        <Link className="brand-link" to="/">
          <Brand />
        </Link>
        <button
          className="mobile close"
          aria-label="Close navigation"
          onClick={() => toggle(false)}
        >
          <X />
        </button>
        <div className="side-label">WORKSPACE</div>
        <nav>
          {links.map(([url, Icon, label]) => (
            <NavLink end={url === '/'} key={url} to={url}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="account">
          <div className="avatar">
            {user.displayName
              .split(' ')
              .map((w) => w[0])
              .join('')}
          </div>
          <div>
            <b>{user.displayName}</b>
            <small>
              {user.role === 'admin' ? 'Administrator' : cap(user.role)}
            </small>
          </div>
          <button aria-label="Sign out" onClick={logout}>
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      {menu && (
        <button
          className="scrim"
          aria-label="Dismiss navigation"
          onClick={() => toggle(false)}
        />
      )}
      <div className="surface">
        <div className="topbar">
          <button
            className="mobile"
            aria-label="Open navigation"
            onClick={() => toggle(true)}
          >
            <Menu size={19} />
          </button>
          <Layers3 size={15} />
          <span>Workspace</span>
          <ChevronRight size={14} />
          <b>{here}</b>
          <time>
            <CalendarDays size={15} />
            {new Intl.DateTimeFormat(undefined, {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            }).format(new Date())}
          </time>
        </div>
        <main id="main">
          <Notice>{message || state?.message}</Notice>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/incidents" element={<Queue />} />
            <Route path="/incidents/new" element={<IncidentForm />} />
            <Route path="/incidents/:id" element={<Detail key={pathname} />} />
            <Route
              path="/services"
              element={<Services admin={user.role === 'admin'} />}
            />
            <Route
              path="*"
              element={
                <>
                  <h1>Page unavailable</h1>
                  <Link to="/">Return to overview</Link>
                </>
              }
            />
          </Routes>
        </main>
      </div>
    </div>
  )
}
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
