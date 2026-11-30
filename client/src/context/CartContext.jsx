import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { http } from '../api/client.js'
import { useAuth } from './AuthContext.jsx'

// The bag lives in the browser. When someone is logged in it is also saved to their account,
// so it follows them between devices. On login the guest bag and the saved bag are combined:
// the same size in both keeps the larger quantity.
const STORAGE_KEY = 'mako-cart-v1'
const OLD_STORAGE_KEY = 'shark-cart-v1' // name used before the rebrand
const CartContext = createContext(null)

function load() {
  try {
    const items = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(OLD_STORAGE_KEY))
    return Array.isArray(items) ? items : []
  } catch {
    return []
  }
}

function merge(local, saved) {
  const byId = new Map(saved.map((i) => [i.variantId, i]))
  for (const i of local) {
    const s = byId.get(i.variantId)
    byId.set(i.variantId, s ? { ...s, qty: Math.min(Math.max(s.qty, i.qty), s.stock) } : i)
  }
  return [...byId.values()]
}

export function CartProvider({ children }) {
  const { user } = useAuth()
  const [items, setItems] = useState(load)
  const [open, setOpen] = useState(false)
  const [lastAdded, setLastAdded] = useState(0) // bumps to animate the bag icon
  // Delivery choice and discount code for checkout.
  const [shippingMethodId, setShippingMethodId] = useState(null)
  const [promoCode, setPromoCode] = useState('')
  const synced = useRef(null) // user id whose saved bag has been merged in

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
      localStorage.removeItem(OLD_STORAGE_KEY)
    } catch {
      /* storage full or blocked: bag still works for this visit */
    }
  }, [items])

  // On login: combine with the saved bag once.
  useEffect(() => {
    if (!user) {
      synced.current = null
      return
    }
    if (synced.current === user.id) return
    synced.current = user.id
    http
      .get('/account/cart')
      .then(({ data }) => setItems((local) => merge(local, data.items)))
      .catch(() => {})
  }, [user])

  // While logged in, save changes (shortly after the last one).
  useEffect(() => {
    if (!user || synced.current !== user.id) return
    const t = setTimeout(() => {
      http.put('/account/cart', { items: items.map((i) => ({ variantId: i.variantId, quantity: Math.min(i.qty, 20) })) }).catch(() => {})
    }, 600)
    return () => clearTimeout(t)
  }, [items, user])

  /** item: { variantId, slug, name, colorName, size, pricePence, image, stock } */
  const add = useCallback((item, qty = 1) => {
    setItems((prev) => {
      const existing = prev.find((i) => i.variantId === item.variantId)
      if (existing) {
        return prev.map((i) => (i.variantId === item.variantId ? { ...i, ...item, qty: Math.min(i.qty + qty, item.stock) } : i))
      }
      return [...prev, { ...item, qty: Math.min(qty, item.stock) }]
    })
    setLastAdded(Date.now())
    setOpen(true)
  }, [])

  const setQty = useCallback((variantId, qty) => {
    setItems((prev) => prev.flatMap((i) => (i.variantId !== variantId ? [i] : qty <= 0 ? [] : [{ ...i, qty: Math.min(qty, i.stock) }])))
  }, [])

  const remove = useCallback((variantId) => setItems((prev) => prev.filter((i) => i.variantId !== variantId)), [])
  const clear = useCallback(() => {
    setItems([])
    setPromoCode('')
  }, [])

  const value = useMemo(() => {
    const count = items.reduce((n, i) => n + i.qty, 0)
    const subtotalPence = items.reduce((n, i) => n + i.qty * i.pricePence, 0)
    return { items, count, subtotalPence, open, setOpen, add, setQty, remove, clear, lastAdded, shippingMethodId, setShippingMethodId, promoCode, setPromoCode }
  }, [items, open, add, setQty, remove, clear, lastAdded, shippingMethodId, promoCode])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useCart = () => useContext(CartContext)
