import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Loads data and lets the page reload it after a change.
 * const { data, error, loading, reload } = useResource(() => call.get('/account/addresses'), [])
 */
export function useResource(fetcher, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  const fetchRef = useRef(fetcher)
  // Always call the latest fetcher (it may use new values from the page).
  useEffect(() => {
    fetchRef.current = fetcher
  })

  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true }))
    return fetchRef
      .current()
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((error) => setState((s) => ({ ...s, error, loading: false })))
  }, [])

  // First load (and loads when deps change): state is only set when the request finishes.
  useEffect(() => {
    let alive = true
    fetcher()
      .then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((error) => alive && setState((s) => ({ ...s, error, loading: false })))
    return () => {
      alive = false
    }
    // deps decide when to load again (e.g. a different id in the URL).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { ...state, reload }
}
