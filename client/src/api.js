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
  })
  if (response.status === 204) {
    return null
  }
  const result = await response.json()
  if (!response.ok) {
    const error = Object.assign(
      new Error(result.error?.message || 'Request failed'),
      { code: result.error?.code },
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
  useEffect(() => {
    const ctrl = new AbortController()
    api(path, 'GET', undefined, ctrl.signal)
      .then((result) => set({ path, revision, ...result }))
      .catch((e) => {
        if (!ctrl.signal.aborted) set({ path, revision, error: e.message })
      })
    return () => ctrl.abort()
  }, [path, revision])
  return state.path === path && state.revision === revision ? state : {}
}
