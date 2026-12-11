import { useEffect, useState } from 'react'
let token = ''
export async function api(path, method = 'GET', body, signal) {
  const response = await fetch('/api/v1' + path, {
    method,
    signal,
    credentials: 'same-origin',
    headers:
      method === 'GET'
        ? {}
        : { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch((error) => {
    if (signal?.aborted) throw error
    throw new Error(
      'Could not reach IncidentOps. Check your connection and try again.',
    )
  })
  if (response.status === 204) {
    return null
  }
  const result = await response.json().catch(() => {
    throw new Error('IncidentOps returned an unexpected response. Try again.')
  })
  if (!response.ok) {
    const error = Object.assign(
      new Error(result.error?.message || 'Request failed'),
      { code: result.error?.code, fields: result.error?.fields },
    )
    if (
      (response.status === 401 && path !== '/auth/login') ||
      error.code === 'CSRF_INVALID'
    )
      window.dispatchEvent(new Event('session-refresh'))
    throw error
  }
  if (result.data?.csrfToken) token = result.data.csrfToken
  return result
}
export function useRead(path, revision = 0) {
  const [state, set] = useState({})
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    api(path, 'GET', undefined, ctrl.signal)
      .then((result) => {
        if (!ctrl.signal.aborted) set({ path, revision, attempt, ...result })
      })
      .catch((e) => {
        if (!ctrl.signal.aborted)
          set({ path, revision, attempt, error: e.message, code: e.code })
      })
    return () => ctrl.abort()
  }, [path, revision, attempt])
  const current =
    state.path === path &&
    state.revision === revision &&
    state.attempt === attempt
  return {
    ...(current ? state : {}),
    retry: () => setAttempt((value) => value + 1),
  }
}
