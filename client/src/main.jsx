import { useEffect, useEffectEvent, useRef, useState } from 'react'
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
import { Detail, ReportIncident } from './Incidents.jsx'
import { Services } from './Services.jsx'
const dateFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})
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
        <div className="login-intro">
          <p>Incident response workspace</p>
          <small>
            Report incidents, coordinate investigations and record service
            recovery.
          </small>
        </div>
      </section>
      <main>
        <form onSubmit={submit} className="panel form" aria-busy={busy}>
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
          <Notice error focus>
            {error}
          </Notice>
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
    [signingOut, setSigningOut] = useState(false),
    [logoutError, setLogoutError] = useState(''),
    [attempt, retry] = useState(0)
  const { pathname, state } = useLocation()
  const lastPath = useRef(pathname)
  const main = useRef(null)
  const menuButton = useRef(null)
  const closeButton = useRef(null)
  const applySession = useEffectEvent((nextUser, recovered) => {
    const changedAccount = user && nextUser && user.id !== nextUser.id
    setUser(nextUser)
    if (!nextUser || changedAccount) {
      toggle(false)
      setLogoutError('')
    }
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
    if (lastPath.current === pathname) return
    if (menu) {
      toggle(false)
      return
    }
    lastPath.current = pathname
    main.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [pathname, menu])
  useEffect(() => {
    if (!menu) return
    closeButton.current?.focus()
    const desktop = window.matchMedia('(min-width: 901px)')
    const reset = () => {
      if (desktop.matches) {
        toggle(false)
        requestAnimationFrame(() =>
          main.current?.focus({ preventScroll: true }),
        )
      }
    }
    desktop.addEventListener('change', reset)
    return () => desktop.removeEventListener('change', reset)
  }, [menu])
  function closeMenu(moveToContent = false) {
    toggle(false)
    requestAnimationFrame(() => {
      if (moveToContent) {
        main.current?.focus({ preventScroll: true })
        window.scrollTo(0, 0)
      } else menuButton.current?.focus()
    })
  }
  async function logout() {
    setSigningOut(true)
    setLogoutError('')
    try {
      await api('/auth/logout', 'POST')
      toggle(false)
      setUser(undefined)
      say('Signed out.')
      retry((v) => v + 1)
    } catch (e) {
      setLogoutError(e.message)
    } finally {
      setSigningOut(false)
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
        <Pending label="Connecting to IncidentOps…" />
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
      ? links[2][2]
      : pathname === '/incidents/new'
        ? 'Report incident'
        : pathname.startsWith('/incidents')
          ? 'Incident queue'
          : 'Overview'
  return (
    <div
      className={'workspace' + (menu ? ' navigation-open' : '')}
      key={user.id}
    >
      <a className="skip" href="#main" inert={menu}>
        Skip navigation
      </a>
      <aside
        id="workspace-navigation"
        className={menu ? 'visible' : ''}
        role={menu ? 'dialog' : undefined}
        aria-modal={menu || undefined}
        aria-label={menu ? 'Workspace navigation' : undefined}
        onKeyDown={(event) => {
          if (!menu) return
          if (event.key === 'Escape') {
            event.preventDefault()
            closeMenu()
          } else if (event.key === 'Tab') {
            const controls = event.currentTarget.querySelectorAll(
              'a[href], button:not(:disabled)',
            )
            const first = controls[0]
            const last = controls[controls.length - 1]
            if (
              (event.shiftKey && event.target === first) ||
              (!event.shiftKey && event.target === last)
            ) {
              event.preventDefault()
              const target = event.shiftKey ? last : first
              target.focus()
            }
          }
        }}
      >
        <Link
          className="brand-link"
          to="/"
          onClick={() => {
            if (menu) closeMenu(true)
          }}
        >
          <Brand />
        </Link>
        <button
          className="mobile close"
          aria-label="Close navigation"
          ref={closeButton}
          onClick={() => closeMenu()}
        >
          <X />
        </button>
        <nav aria-label="Workspace">
          {links.map(([url, Icon, label]) => (
            <NavLink
              end={url === '/'}
              key={url}
              to={url}
              onClick={() => {
                if (menu) closeMenu(true)
              }}
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        {menu && <Notice error>{logoutError}</Notice>}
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
          <button
            aria-label="Sign out"
            title="Sign out"
            disabled={signingOut}
            onClick={logout}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      {menu && (
        <div className="scrim" aria-hidden="true" onClick={() => closeMenu()} />
      )}
      <div className="surface" inert={menu}>
        <div className="topbar">
          <button
            className="mobile"
            aria-label="Open navigation"
            aria-controls="workspace-navigation"
            aria-expanded={menu}
            ref={menuButton}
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
            {dateFormat.format(new Date())}
          </time>
        </div>
        <main id="main" ref={main} tabIndex={-1}>
          {!menu && <Notice error>{logoutError}</Notice>}
          <Notice>{message}</Notice>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/incidents" element={<Queue />} />
            <Route path="/incidents/new" element={<ReportIncident />} />
            <Route
              path="/incidents/:id"
              element={<Detail key={pathname} reported={state?.message} />}
            />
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
