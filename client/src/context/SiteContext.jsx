import { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../api/client.js'

// Content edited in Admin → Content: homepage slides, the announcement bar and menu links.
// Everything has a built-in fallback, so the site looks complete before anything is set up
// (or if this request fails).
const EMPTY = { slides: [], announcement: null, menus: {} }
const SiteContext = createContext(EMPTY)

export function SiteProvider({ children }) {
  const [site, setSite] = useState(EMPTY)
  useEffect(() => {
    api
      .site()
      .then(setSite)
      .catch(() => {})
  }, [])
  return <SiteContext.Provider value={site}>{children}</SiteContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useSite = () => useContext(SiteContext)

/** True for links to pages on this site ("/kit-builder"), which use client-side routing. */
// eslint-disable-next-line react-refresh/only-export-components
export const isInternal = (url) => typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')
