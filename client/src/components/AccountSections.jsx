import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, MapPin, Pencil, Plus, Trash2, Undo2 } from 'lucide-react'
import { call } from '../api/client.js'
import { useResource } from '../hooks/useResource.js'
import { useCart } from '../context/CartContext.jsx'
import { cldImage, formatPrice } from '../lib/format.js'
import { date } from '../lib/display.js'
import ImagePlaceholder from './ImagePlaceholder.jsx'
import { Badge, Field, Notice, Panel } from './StoreUI.jsx'
import { useDialog } from './Dialogs.jsx'

// ─── Address book ────────────────────────────────────────

const BLANK = { fullName: '', line1: '', line2: '', city: '', county: '', postcode: '', phone: '', isDefault: false }

export function AddressBook() {
  const { data, reload } = useResource(() => call.get('/account/addresses'))
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const { confirm } = useDialog()
  const addresses = data?.addresses ?? []

  async function remove(a) {
    if (!(await confirm({ title: 'Delete this address?', text: `The address for ${a.fullName} will be removed from your account.`, confirmLabel: 'Delete address', danger: true }))) return
    try {
      await call.del(`/account/addresses/${a.id}`)
      reload()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <Panel
      title="Addresses"
      description="Saved delivery addresses. Past orders keep the address they were sent to."
      actions={
        !editing && (
          <button type="button" className="btn btn-ghost !px-4 !py-2" onClick={() => setEditing(BLANK)}>
            <span className="flex items-center gap-2">
              <Plus size={15} /> Add address
            </span>
          </button>
        )
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
      {editing ? (
        <AddressForm
          address={editing}
          onDone={() => {
            setEditing(null)
            reload()
          }}
        />
      ) : addresses.length === 0 ? (
        <p className="text-sm text-mute">No saved addresses yet.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {addresses.map((a) => (
            <li key={a.id} className="rounded-xl border border-line bg-ink p-4 text-sm">
              <p className="flex items-center gap-2 font-bold">
                <MapPin size={15} className="text-blaze" /> {a.fullName} {a.isDefault && <Badge label="Default" tone="blue" />}
              </p>
              <p className="mt-2 text-bone/80">{[a.line1, a.line2, a.city, a.county, a.postcode].filter(Boolean).join(', ')}</p>
              {a.phone && <p className="text-mute">{a.phone}</p>}
              <div className="mt-3 flex gap-3">
                <button type="button" className="inline-flex items-center gap-1 font-bold text-blaze hover:underline" onClick={() => setEditing(a)}>
                  <Pencil size={13} /> Edit
                </button>
                {!a.isDefault && (
                  <button type="button" className="font-bold text-mute hover:text-bone" onClick={() => call.patch(`/account/addresses/${a.id}`, { isDefault: true }).then(reload)}>
                    Make default
                  </button>
                )}
                <button type="button" className="inline-flex items-center gap-1 text-mute hover:text-red-300" onClick={() => remove(a)}>
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function AddressForm({ address, onDone }) {
  const [form, setForm] = useState({ ...BLANK, ...address, line2: address.line2 ?? '', county: address.county ?? '', phone: address.phone ?? '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    const body = { fullName: form.fullName, line1: form.line1, line2: form.line2 || null, city: form.city, county: form.county || null, postcode: form.postcode, phone: form.phone || null, isDefault: form.isDefault }
    try {
      if (address.id) await call.patch(`/account/addresses/${address.id}`, body)
      else await call.post('/account/addresses', body)
      onDone()
    } catch (err) {
      setErrors({ ...err.errors, _: Object.keys(err.errors ?? {}).length ? '' : err.message })
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label="Full name" error={errors.fullName} className="sm:col-span-2">
        <input className="input" value={form.fullName} onChange={set('fullName')} autoComplete="name" />
      </Field>
      <Field label="Address line 1" error={errors.line1}>
        <input className="input" value={form.line1} onChange={set('line1')} autoComplete="address-line1" />
      </Field>
      <Field label="Address line 2 (optional)">
        <input className="input" value={form.line2} onChange={set('line2')} autoComplete="address-line2" />
      </Field>
      <Field label="Town or city" error={errors.city}>
        <input className="input" value={form.city} onChange={set('city')} autoComplete="address-level2" />
      </Field>
      <Field label="County (optional)">
        <input className="input" value={form.county} onChange={set('county')} autoComplete="address-level1" />
      </Field>
      <Field label="Postcode" error={errors.postcode} hint="UK addresses only for now.">
        <input className="input uppercase" value={form.postcode} onChange={set('postcode')} autoComplete="postal-code" />
      </Field>
      <Field label="Phone (optional)">
        <input className="input" value={form.phone} onChange={set('phone')} autoComplete="tel" />
      </Field>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" checked={form.isDefault} onChange={set('isDefault')} className="accent-[var(--color-blaze)]" /> Use as my default address
      </label>
      {errors._ && (
        <div className="sm:col-span-2">
          <Notice tone="error">{errors._}</Notice>
        </div>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          <span>{busy ? 'Saving…' : 'Save address'}</span>
        </button>
        <button type="button" className="btn btn-ghost" onClick={onDone}>
          <span>Cancel</span>
        </button>
      </div>
    </form>
  )
}

// ─── Wishlist ────────────────────────────────────────────

export function Wishlist() {
  const { data, reload } = useResource(() => call.get('/account/wishlist'))
  const items = data?.items ?? []
  return (
    <Panel title="Wishlist" description="Saving something doesn't hold it for you. Prices and stock shown are current.">
      {items.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-mute">
          <Heart size={16} /> Nothing saved yet. Tap the heart on a product to save it.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((i) => (
            <li key={i.productId} className="flex gap-3 rounded-xl border border-line bg-ink p-3">
              <Link to={`/product/${i.slug}`} className="h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-steel">
                {i.image ? <img src={cldImage(i.image, 160)} alt="" className="h-full w-full object-cover" /> : <ImagePlaceholder small />}
              </Link>
              <div className="min-w-0 flex-1 text-sm">
                <Link to={`/product/${i.slug}`} className="block truncate font-bold hover:text-blaze">
                  {i.name}
                </Link>
                <p className="mt-1">
                  {formatPrice(i.pricePence)} {!i.available && <span className="text-mute">· not available right now</span>}
                </p>
                <div className="mt-2 flex gap-3">
                  {i.available && (
                    <Link to={`/product/${i.slug}`} className="font-bold text-blaze hover:underline">
                      Choose size
                    </Link>
                  )}
                  <button type="button" className="text-mute hover:text-bone" onClick={() => call.del(`/account/wishlist/${i.productId}`).then(reload)}>
                    Remove
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

// ─── Returns ─────────────────────────────────────────────

export function ReturnsList() {
  const { data } = useResource(() => call.get('/account/returns'))
  const returns = data?.returns ?? []
  if (!returns.length) return null
  return (
    <Panel title="Returns" description="Start a return from the order it belongs to.">
      <ul className="divide-y divide-line">
        {returns.map((r) => (
          <li key={r.reference} className="flex flex-wrap items-center gap-3 py-3 text-sm">
            <Undo2 size={16} className="text-blaze" />
            <span className="font-bold">{r.reference}</span>
            <Link to={`/account/orders/${r.orderNumber}`} className="text-mute hover:text-bone">
              Order {r.orderNumber}
            </Link>
            <span className="text-mute">{date(r.createdAt)}</span>
            <span className="ml-auto">
              <Badge status={r.status} />
            </span>
            {r.decisionNote && <p className="w-full text-mute">Note from us: {r.decisionNote}</p>}
          </li>
        ))}
      </ul>
    </Panel>
  )
}

// Heart button for product pages.
export function WishlistButton({ productId, user }) {
  const { data, reload } = useResource(() => (user ? call.get('/account/wishlist') : Promise.resolve({ items: [] })), [user?.id])
  const saved = Boolean(data?.items.some((i) => i.productId === productId))
  const [busy, setBusy] = useState(false)
  const { setOpen } = useCart()
  if (!user) {
    return (
      <Link to="/login" state={{ from: window.location.pathname }} onClick={() => setOpen(false)} className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-line text-mute hover:border-bone/50 hover:text-bone" aria-label="Log in to save to your wishlist" title="Log in to save to your wishlist">
        <Heart size={20} />
      </Link>
    )
  }
  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={saved}
      aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
      title={saved ? 'Saved to your wishlist' : 'Save to wishlist'}
      onClick={async () => {
        setBusy(true)
        try {
          if (saved) await call.del(`/account/wishlist/${productId}`)
          else await call.post('/account/wishlist', { productId })
          await reload()
        } finally {
          setBusy(false)
        }
      }}
      className={`grid h-14 w-14 shrink-0 place-items-center rounded-full border transition-colors ${saved ? 'border-blaze text-blaze' : 'border-line text-mute hover:border-bone/50 hover:text-bone'}`}
    >
      <Heart size={20} className={saved ? 'fill-blaze' : ''} />
    </button>
  )
}
