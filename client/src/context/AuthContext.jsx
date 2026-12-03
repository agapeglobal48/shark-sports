import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../api/client.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false) // true once we know if someone is logged in

  const refresh = useCallback(
    () =>
      api
        .me()
        .then(setUser)
        .catch(() => setUser(null)),
    [],
  )

  useEffect(() => {
    refresh().finally(() => setReady(true))
  }, [refresh])

  // Returns { mfaRequired, mfaTicket } when a code is needed next (then call loginMfa).
  const login = useCallback(async (email, password) => {
    const d = await api.login({ email, password })
    if (d.mfaRequired) return d
    // /me includes staff permissions, which the login reply doesn't.
    await refresh()
    return d
  }, [refresh])

  const loginMfa = useCallback(async (ticket, code) => {
    const d = await api.loginMfa(ticket, code)
    await refresh()
    return d
  }, [refresh])

  // details: { name, email, password, acceptTerms, marketingConsent }
  const register = useCallback(async (details) => {
    const u = await api.register(details)
    await refresh()
    return u
  }, [refresh])

  const logout = useCallback(async () => {
    await api.logout().catch(() => {})
    setUser(null)
  }, [])

  const value = useMemo(() => {
    const permissions = user?.permissions ?? []
    // Staff permission check, e.g. can('products.edit'). '*' = Super admin.
    const can = (p) => permissions.includes('*') || permissions.includes(p)
    return { user, ready, isAdmin: user?.role === 'ADMIN' && permissions.length > 0, can, login, loginMfa, register, logout, refresh, setUser }
  }, [user, ready, login, loginMfa, register, logout, refresh])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)
