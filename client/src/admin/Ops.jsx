import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { History, Plus, Trash2 } from 'lucide-react'
import { call } from '../api/client.js'
import { useResource } from '../hooks/useResource.js'
import { useAuth } from '../context/AuthContext.jsx'
import { cx, formatPrice } from '../lib/format.js'
import { date, dateTime } from '../lib/display.js'
import { Button, Card, EmptyState, Field, Input, PageHeader, Select, Spinner, StatusPill, Textarea, Toggle, useConfirm, useToast } from './ui.jsx'

const firstError = (err) => Object.values(err.errors ?? {}).find((v) => typeof v === 'string') ?? err.message
const toPence = (t) => (t === '' || t == null ? null : Math.round(Number(String(t).replace(/[£,\s]/g, '')) * 100))
const toPounds = (p) => (p == null ? '' : (p / 100).toFixed(2))
const localInput = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function Tabs({ value, onChange, options }) {
  return (
    <div className="mb-6 flex flex-wrap gap-1 rounded-xl border border-line bg-coal p-1">
      {options.map(([v, label]) => (
        <button key={v} type="button" onClick={() => onChange(v)} className={cx('rounded-lg px-3 py-1.5 text-sm font-bold', value === v ? 'bg-blaze text-ink' : 'text-bone/70 hover:text-bone')}>
          {label}
        </button>
      ))}
    </div>
  )
}

function Pager({ pagination, onPage }) {
  if (!pagination || pagination.pages <= 1) return null
  return (
    <div className="mt-4 flex items-center justify-center gap-3 text-sm">
      <Button size="sm" disabled={pagination.page <= 1} onClick={() => onPage(pagination.page - 1)}>
        Previous
      </Button>
      <span className="text-mute">
        Page {pagination.page} of {pagination.pages}
      </span>
      <Button size="sm" disabled={pagination.page >= pagination.pages} onClick={() => onPage(pagination.page + 1)}>
        Next
      </Button>
    </div>
  )
}

// ─── Inventory ───────────────────────────────────────────

const REASONS = [
  ['RECEIVED', 'Delivery received'],
  ['COUNT', 'Stock count correction'],
  ['DAMAGED', 'Damaged or lost'],
  ['ADJUSTMENT', 'Other adjustment'],
]

export function Inventory() {
  const { can } = useAuth()
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const { data, reload } = useResource(() => call.get('/admin/inventory', { filter: filter || undefined, search: search || undefined, page }), [filter, search, page])
  const [open, setOpen] = useState(null)

  return (
    <>
      <PageHeader title="Inventory" subtitle="Stock for every size. Every change is recorded with a reason, so totals can always be traced." />
      <div className="mb-4 flex flex-wrap gap-2">
        <Tabs
          value={filter}
          onChange={(v) => {
            setFilter(v)
            setPage(1)
          }}
          options={[
            ['', 'All'],
            ['low', `Low (≤ ${data?.threshold ?? 5})`],
            ['out', 'Out of stock'],
            ['reserved', 'In checkouts'],
          ]}
        />
        <Input className="max-w-xs" placeholder="Search SKU or product" defaultValue={search} onKeyDown={(e) => e.key === 'Enter' && (setSearch(e.target.value.trim()), setPage(1))} aria-label="Search inventory" />
      </div>
      {!data ? (
        <Spinner />
      ) : data.variants.length === 0 ? (
        <EmptyState title="Nothing here" text="No sizes match." />
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-coal">
          {data.variants.map((v) => (
            <li key={v.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="font-mono text-xs text-mute">{v.sku}</span>
                <Link to={`/admin/products/${v.productId}`} className="font-bold hover:text-blaze">
                  {v.productName}
                </Link>
                <span className="text-mute">
                  {v.colorName} · {v.size}
                </span>
                {v.reserved > 0 && (
                  <span className="ml-auto text-xs text-mute" title="Held by shoppers who are paying right now. Released automatically if they don't finish.">
                    {v.reserved} in checkouts · {v.available} available
                  </span>
                )}
                <span className={cx('rounded-full px-2.5 py-1 text-xs font-bold', !v.reserved && 'ml-auto', v.stock === 0 ? 'bg-red-500/15 text-red-300' : v.stock <= data.threshold ? 'bg-amber-500/15 text-amber-200' : 'bg-bone/10')}>{v.stock} on hand</span>
                <Button size="sm" variant="ghost" icon={History} onClick={() => setOpen(open === v.id ? null : v.id)}>
                  {can('inventory.edit') ? 'Adjust / history' : 'History'}
                </Button>
              </div>
              {open === v.id && <StockPanel variant={v} canEdit={can('inventory.edit')} onChange={reload} />}
            </li>
          ))}
        </ul>
      )}
      <Pager pagination={data?.pagination} onPage={setPage} />
    </>
  )
}

function StockPanel({ variant, canEdit, onChange }) {
  const toast = useToast()
  const { data, reload } = useResource(() => call.get(`/admin/inventory/${variant.id}/movements`), [variant.id])
  const [form, setForm] = useState({ change: '', reason: 'RECEIVED', note: '' })
  const [busy, setBusy] = useState(false)

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      const { stock } = await call.post(`/admin/inventory/${variant.id}/adjust`, { change: Number(form.change), reason: form.reason, note: form.note || null })
      toast(`Stock is now ${stock}`)
      setForm({ change: '', reason: 'RECEIVED', note: '' })
      reload()
      onChange()
    } catch (err) {
      toast(firstError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-3 grid gap-4 rounded-xl border border-line bg-ink p-4 lg:grid-cols-2">
      {canEdit && (
        <form onSubmit={save} className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Change" hint="e.g. 24 to add, -2 to remove">
              <Input value={form.change} onChange={(e) => setForm((f) => ({ ...f, change: e.target.value.replace(/[^\d-]/g, '') }))} inputMode="numeric" />
            </Field>
            <Field label="Reason">
              <Select value={form.reason} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}>
                {REASONS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Note (optional)">
            <Input value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} placeholder="e.g. supplier delivery 1234" />
          </Field>
          <Button type="submit" variant="primary" loading={busy} disabled={!form.change || form.change === '-' || Number(form.change) === 0}>
            Save change
          </Button>
        </form>
      )}
      <div className={canEdit ? '' : 'lg:col-span-2'}>
        <p className="mb-2 text-xs font-bold uppercase tracking-widest text-mute">History</p>
        {!data ? (
          <Spinner />
        ) : data.movements.length === 0 ? (
          <p className="text-sm text-mute">No changes recorded yet.</p>
        ) : (
          <ul className="max-h-64 space-y-1 overflow-y-auto text-xs">
            {data.movements.map((m) => (
              <li key={m.id} className="flex flex-wrap gap-x-2">
                <span className="text-mute">{dateTime(m.createdAt)}</span>
                <span className={m.change > 0 ? 'text-emerald-300' : 'text-red-300'}>
                  {m.change > 0 ? '+' : ''}
                  {m.change}
                </span>
                <span>→ {m.stockAfter}</span>
                <span className="text-mute">{m.reason.toLowerCase()}</span>
                {m.order && (
                  <Link to={`/admin/orders/${m.order.id}`} className="text-blaze hover:underline">
                    {m.order.orderNumber}
                  </Link>
                )}
                {m.note && <span className="text-mute">· {m.note}</span>}
                {m.actorEmail && <span className="text-mute">· {m.actorEmail}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

// ─── Returns ─────────────────────────────────────────────

export function Returns() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? 'REQUESTED'
  const openId = params.get('open')
  const { data, reload } = useResource(() => call.get('/admin/returns', { status: status || undefined }), [status])
  return (
    <>
      <PageHeader title="Returns" subtitle="Approve or reject requests, record when items arrive, then refund from the order." />
      <Tabs
        value={status}
        onChange={(v) => setParams(v ? { status: v } : { status: '' })}
        options={[
          ['REQUESTED', 'New'],
          ['APPROVED', 'Waiting for items'],
          ['RECEIVED', 'Received'],
          ['', 'All'],
        ]}
      />
      {openId && <ReturnDetail id={openId} onClose={() => setParams(status ? { status } : {})} onChange={reload} />}
      {!data ? (
        <Spinner />
      ) : data.returns.length === 0 ? (
        <EmptyState title="No returns here" text="Nothing waiting." />
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-coal">
          {data.returns.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => setParams({ status, open: r.id })} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left text-sm hover:bg-steel/50">
                <span className="font-bold">{r.reference}</span>
                <span className="text-mute">
                  {r.order.orderNumber} · {r.order.shipFullName ?? r.order.email}
                </span>
                <span className="text-mute">
                  {r.type} · {r.reason}
                </span>
                <span className="ml-auto text-xs uppercase text-mute">{r.status.toLowerCase()}</span>
                <span className="text-xs text-mute">{date(r.createdAt)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function ReturnDetail({ id, onClose, onChange }) {
  const toast = useToast()
  const { data, reload } = useResource(() => call.get(`/admin/returns/${id}`), [id])
  const [note, setNote] = useState('')
  const [restock, setRestock] = useState(true)
  const [busy, setBusy] = useState(false)
  const r = data?.return

  async function act(action) {
    setBusy(true)
    try {
      await call.patch(`/admin/returns/${id}`, { action, note: note || null, restock })
      toast(`Return ${action === 'receive' ? 'received' : action + 'd'}. The customer has been emailed.`)
      setNote('')
      reload()
      onChange()
    } catch (err) {
      toast(firstError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  if (!r) return <Spinner />
  const byId = new Map(r.order.items.map((i) => [i.id, i]))
  return (
    <Card title={`Return ${r.reference}`} actions={<Button size="sm" variant="ghost" onClick={onClose}>Close</Button>} className="mb-6">
      <p className="text-sm">
        <Link to={`/admin/orders/${r.orderId}`} className="font-bold text-blaze hover:underline">
          Order {r.order.orderNumber}
        </Link>{' '}
        · {r.type} · {r.reason} · requested {dateTime(r.createdAt)} · status <strong>{r.status.toLowerCase()}</strong>
      </p>
      {r.details && <p className="mt-2 text-sm text-bone/85">“{r.details}”</p>}
      <ul className="mt-3 space-y-1 text-sm">
        {r.items.map((i) => (
          <li key={i.orderItemId}>
            {i.quantity} × {byId.get(i.orderItemId)?.productName} <span className="text-mute">({byId.get(i.orderItemId)?.size})</span>
          </li>
        ))}
      </ul>
      {!['REJECTED', 'CLOSED', 'REFUNDED'].includes(r.status) && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <Field label="Message to the customer" hint="Required when rejecting.">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} className="min-h-16" />
          </Field>
          {r.status === 'APPROVED' && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} className="accent-[var(--color-blaze)]" /> Items checked and can be sold again (put back in stock)
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            {r.status === 'REQUESTED' && (
              <>
                <Button variant="primary" loading={busy} onClick={() => act('approve')}>
                  Approve
                </Button>
                <Button variant="danger" loading={busy} onClick={() => act('reject')}>
                  Reject
                </Button>
              </>
            )}
            {r.status === 'APPROVED' && (
              <Button variant="primary" loading={busy} onClick={() => act('receive')}>
                Items received
              </Button>
            )}
            {r.status === 'RECEIVED' && (
              <Link to={`/admin/orders/${r.orderId}`}>
                <Button variant="primary">Refund on the order page</Button>
              </Link>
            )}
            <Button variant="ghost" loading={busy} onClick={() => act('close')}>
              Close request
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}

// ─── Customers ───────────────────────────────────────────

export function Customers() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState(null)
  const { data, reload } = useResource(() => call.get('/admin/customers', { search: search || undefined, page }), [search, page])
  return (
    <>
      <PageHeader title="Customers" subtitle="People with an account. Payment card details are never stored or shown." />
      <Input className="mb-4 max-w-sm" placeholder="Search name or email (press Enter)" onKeyDown={(e) => e.key === 'Enter' && (setSearch(e.target.value.trim()), setPage(1))} aria-label="Search customers" />
      {open && <CustomerDetail id={open} onClose={() => setOpen(null)} onChange={reload} />}
      {!data ? (
        <Spinner />
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-coal">
          {data.customers.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setOpen(c.id)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left text-sm hover:bg-steel/50">
                <span className="font-bold">{c.name}</span>
                <span className="text-mute">{c.email}</span>
                {c.orgMember && <span className="text-xs text-sky-300">{c.orgMember.org.name}</span>}
                <span className="ml-auto text-mute">
                  {c.orderCount} orders · {formatPrice(c.spentPence)}
                </span>
                <StatusPill active={c.isActive} labels={['Active', 'Suspended']} />
              </button>
            </li>
          ))}
          {data.customers.length === 0 && <li className="px-4 py-6 text-sm text-mute">No customers found.</li>}
        </ul>
      )}
      <Pager pagination={data?.pagination} onPage={setPage} />
    </>
  )
}

function CustomerDetail({ id, onClose, onChange }) {
  const { can } = useAuth()
  const toast = useToast()
  const { data, reload } = useResource(() => call.get(`/admin/customers/${id}`), [id])
  const [note, setNote] = useState(null)
  const c = data?.customer
  if (!c) return <Spinner />
  const staffNote = note ?? c.staffNote ?? ''

  async function patch(body, done) {
    try {
      await call.patch(`/admin/customers/${id}`, body)
      toast(done)
      reload()
      onChange()
    } catch (err) {
      toast(firstError(err), 'error')
    }
  }

  return (
    <Card title={c.name} description={c.email} actions={<Button size="sm" variant="ghost" onClick={onClose}>Close</Button>} className="mb-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-2 text-sm">
          <p>Joined {date(c.createdAt)} · last login {dateTime(c.lastLoginAt)}</p>
          <p>Email {c.emailVerifiedAt ? 'confirmed' : 'not confirmed'} · marketing emails {c.marketingConsent ? `yes (${date(c.marketingConsentAt)})` : 'no'}</p>
          <p className="text-mute">
            Agreed to terms {c.termsAcceptedAt ? `${date(c.termsAcceptedAt)} (version ${c.termsVersion})` : 'before records began'}
          </p>
          {c.orgMember && <p>Club account: {c.orgMember.org.name}</p>}
          <p className="pt-2 text-xs font-bold uppercase tracking-widest text-mute">Orders</p>
          <ul className="space-y-1">
            {c.orders.map((o) => (
              <li key={o.id}>
                <Link to={`/admin/orders/${o.id}`} className="font-bold hover:text-blaze">
                  {o.orderNumber}
                </Link>{' '}
                <span className="text-mute">
                  {date(o.createdAt)} · {o.status.toLowerCase()} · {formatPrice(o.totalPence)}
                </span>
              </li>
            ))}
            {c.orders.length === 0 && <li className="text-mute">None</li>}
          </ul>
          {c.addresses.length > 0 && <p className="pt-2 text-mute">{c.addresses.length} saved address(es)</p>}
        </div>
        {can('customers.manage') && (
          <div className="space-y-3">
            <Field label="Staff note (only staff see this)">
              <Textarea value={staffNote} onChange={(e) => setNote(e.target.value)} className="min-h-24" />
            </Field>
            <Button onClick={() => patch({ staffNote }, 'Note saved')}>Save note</Button>
            <div className="border-t border-line pt-3">
              {c.isActive ? (
                <Button
                  variant="danger"
                  onClick={() => {
                    const reason = window.prompt('Why are you suspending this account? (kept in the audit log)')
                    if (reason) patch({ isActive: false, reason }, 'Account suspended')
                  }}
                >
                  Suspend account
                </Button>
              ) : (
                <Button variant="primary" onClick={() => patch({ isActive: true }, 'Account reactivated')}>
                  Reactivate account
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </Card>
  )
}

// ─── Contact form messages ───────────────────────────────

export function Messages() {
  const toast = useToast()
  const [status, setStatus] = useState('OPEN')
  const { data, reload } = useResource(() => call.get('/admin/enquiries', { status: status || undefined }), [status])
  async function set(e, body) {
    try {
      await call.patch(`/admin/enquiries/${e.id}`, body)
      reload()
    } catch (err) {
      toast(err.message, 'error')
    }
  }
  return (
    <>
      <PageHeader title="Messages" subtitle="From the contact form. Reply by email, then mark them answered." />
      <Tabs
        value={status}
        onChange={setStatus}
        options={[
          ['OPEN', `Open${data?.open != null ? ` (${data.open})` : ''}`],
          ['ANSWERED', 'Answered'],
          ['CLOSED', 'Closed'],
          ['', 'All'],
        ]}
      />
      {!data ? (
        <Spinner />
      ) : data.enquiries.length === 0 ? (
        <EmptyState title="No messages" text="Nothing here." />
      ) : (
        <ul className="space-y-3">
          {data.enquiries.map((e) => (
            <li key={e.id} className="rounded-2xl border border-line bg-coal p-4 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-bold">{e.reference}</span>
                <span>{e.topic}</span>
                <span className="text-mute">
                  {e.name} · <a href={`mailto:${e.email}?subject=${encodeURIComponent(`Re: your message ${e.reference}`)}`} className="hover:text-blaze">{e.email}</a>
                </span>
                {e.orderNumber && <span className="text-mute">Order {e.orderNumber}</span>}
                <span className="ml-auto text-mute">{dateTime(e.createdAt)}</span>
              </div>
              <p className="mt-2 whitespace-pre-line text-bone/85">{e.message}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {e.status !== 'ANSWERED' && <Button size="sm" onClick={() => set(e, { status: 'ANSWERED' })}>Mark answered</Button>}
                {e.status !== 'CLOSED' && <Button size="sm" variant="ghost" onClick={() => set(e, { status: 'CLOSED' })}>Close</Button>}
                {e.status !== 'OPEN' && <Button size="sm" variant="ghost" onClick={() => set(e, { status: 'OPEN' })}>Reopen</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

// ─── Discount codes ──────────────────────────────────────

const BLANK_PROMO = { code: '', description: '', type: 'PERCENT', value: '', minSpend: '', maxDiscount: '', startsAt: '', endsAt: '', maxUses: '', perCustomerLimit: '', isActive: true }

export function Discounts() {
  const toast = useToast()
  const confirm = useConfirm()
  const { data, reload } = useResource(() => call.get('/admin/promotions'))
  const [editing, setEditing] = useState(null)
  const [now] = useState(() => Date.now())

  if (editing) return <PromoForm promo={editing} onDone={() => setEditing(null) || reload()} />
  async function remove(p) {
    if (!(await confirm({ title: `Delete ${p.code}?`, message: 'This cannot be undone.' }))) return
    try {
      await call.del(`/admin/promotions/${p.id}`)
      reload()
    } catch (err) {
      toast(err.message, 'error')
    }
  }
  const state = (p) => (!p.isActive ? 'Off' : p.endsAt && new Date(p.endsAt) <= now ? 'Expired' : p.startsAt && new Date(p.startsAt) > now ? 'Scheduled' : p.maxUses != null && p.usedCount >= p.maxUses ? 'Used up' : 'Live')
  return (
    <>
      <PageHeader title="Discount codes" subtitle="Codes customers enter in their bag. The server checks every rule at checkout." actions={<Button variant="primary" icon={Plus} onClick={() => setEditing(BLANK_PROMO)}>New code</Button>} />
      {!data ? (
        <Spinner />
      ) : data.promotions.length === 0 ? (
        <EmptyState title="No codes yet" text="Create a percentage, fixed amount or free delivery code." />
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-coal">
          {data.promotions.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <span className="font-mono font-bold">{p.code}</span>
              <span>{p.type === 'PERCENT' ? `${p.value}% off` : p.type === 'FIXED' ? `${formatPrice(p.value)} off` : 'Free delivery'}</span>
              <span className="text-mute">
                used {p.usedCount}
                {p.maxUses != null && ` of ${p.maxUses}`}
                {p.endsAt && ` · ends ${date(p.endsAt)}`}
              </span>
              <span className="ml-auto text-xs font-bold uppercase text-mute">{state(p)}</span>
              <Button size="sm" variant="ghost" onClick={() => setEditing(p)}>
                Edit
              </Button>
              {p.usedCount === 0 && <Button size="sm" variant="ghost" icon={Trash2} onClick={() => remove(p)} aria-label={`Delete ${p.code}`} />}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function PromoForm({ promo, onDone }) {
  const toast = useToast()
  const used = promo.usedCount > 0
  const [f, setF] = useState(
    promo.id
      ? { ...BLANK_PROMO, ...promo, value: promo.type === 'FIXED' ? toPounds(promo.value) : String(promo.value), minSpend: toPounds(promo.minSpendPence), maxDiscount: toPounds(promo.maxDiscountPence), startsAt: localInput(promo.startsAt), endsAt: localInput(promo.endsAt), maxUses: promo.maxUses ?? '', perCustomerLimit: promo.perCustomerLimit ?? '', description: promo.description ?? '' }
      : BLANK_PROMO,
  )
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e?.target ? e.target.value : e }))

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    const body = {
      code: f.code.trim().toUpperCase(),
      description: f.description || null,
      type: f.type,
      value: f.type === 'FIXED' ? toPence(f.value) : f.type === 'PERCENT' ? Number(f.value) : 0,
      minSpendPence: toPence(f.minSpend),
      maxDiscountPence: toPence(f.maxDiscount),
      startsAt: f.startsAt ? new Date(f.startsAt).toISOString() : null,
      endsAt: f.endsAt ? new Date(f.endsAt).toISOString() : null,
      maxUses: f.maxUses === '' ? null : Number(f.maxUses),
      perCustomerLimit: f.perCustomerLimit === '' ? null : Number(f.perCustomerLimit),
      isActive: f.isActive,
    }
    if (used) {
      delete body.code
      delete body.type
      delete body.value
    }
    try {
      if (promo.id) await call.patch(`/admin/promotions/${promo.id}`, body)
      else await call.post('/admin/promotions', body)
      toast('Saved')
      onDone()
    } catch (err) {
      toast(firstError(err), 'error')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save}>
      <PageHeader title={promo.id ? `Edit ${promo.code}` : 'New discount code'} />
      <Card>
        {used && <p className="mb-4 text-sm text-amber-200">This code has been used, so its code, type and amount are fixed.</p>}
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Code">
            <Input value={f.code} onChange={set('code')} disabled={used} className="uppercase" placeholder="e.g. WELCOME10" />
          </Field>
          <Field label="Type">
            <Select value={f.type} onChange={set('type')} disabled={used}>
              <option value="PERCENT">Percentage off</option>
              <option value="FIXED">Amount off (£)</option>
              <option value="FREE_SHIPPING">Free delivery</option>
            </Select>
          </Field>
          {f.type !== 'FREE_SHIPPING' && (
            <Field label={f.type === 'PERCENT' ? 'Percent (1–100)' : 'Amount (£)'}>
              <Input value={f.value} onChange={set('value')} inputMode="decimal" disabled={used} />
            </Field>
          )}
          <Field label="Description (staff only, optional)">
            <Input value={f.description} onChange={set('description')} />
          </Field>
          <Field label="Minimum spend £ (optional)">
            <Input value={f.minSpend} onChange={set('minSpend')} inputMode="decimal" />
          </Field>
          {f.type === 'PERCENT' && (
            <Field label="Maximum discount £ (optional)">
              <Input value={f.maxDiscount} onChange={set('maxDiscount')} inputMode="decimal" />
            </Field>
          )}
          <Field label="Starts (optional)">
            <Input type="datetime-local" value={f.startsAt} onChange={set('startsAt')} />
          </Field>
          <Field label="Ends (optional)">
            <Input type="datetime-local" value={f.endsAt} onChange={set('endsAt')} />
          </Field>
          <Field label="Total uses allowed (optional)">
            <Input value={f.maxUses} onChange={set('maxUses')} inputMode="numeric" />
          </Field>
          <Field label="Uses per customer (optional)">
            <Input value={f.perCustomerLimit} onChange={set('perCustomerLimit')} inputMode="numeric" />
          </Field>
          <Toggle checked={f.isActive} onChange={set('isActive')} label="Switched on" />
        </div>
        <div className="mt-6 flex gap-2">
          <Button type="submit" variant="primary" loading={busy}>
            Save
          </Button>
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </Card>
    </form>
  )
}

// ─── Delivery methods ────────────────────────────────────

export function Delivery() {
  const toast = useToast()
  const { data, reload } = useResource(() => call.get('/admin/shipping-methods'))
  const [draft, setDraft] = useState({ name: '', price: '', freeOver: '', minDays: '', maxDays: '' })

  async function run(fn, done) {
    try {
      await fn()
      if (done) toast(done)
      reload()
    } catch (err) {
      toast(firstError(err), 'error')
    }
  }
  const body = (d) => ({ name: d.name, pricePence: toPence(d.price) ?? 0, freeOverPence: toPence(d.freeOver), minDays: d.minDays === '' ? null : Number(d.minDays), maxDays: d.maxDays === '' ? null : Number(d.maxDays) })

  return (
    <>
      <PageHeader title="Delivery" subtitle="Options customers choose from in their bag. Delivery days are shown as estimates." />
      {!data ? (
        <Spinner />
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {data.methods.map((m) => (
              <DeliveryRow key={m.id} method={m} onSave={(d) => run(() => call.patch(`/admin/shipping-methods/${m.id}`, body(d)), 'Saved')} onToggle={() => run(() => call.patch(`/admin/shipping-methods/${m.id}`, { isActive: !m.isActive }))} onDelete={() => window.confirm(`Delete ${m.name}?`) && run(() => call.del(`/admin/shipping-methods/${m.id}`), 'Deleted')} />
            ))}
          </ul>
          <form
            className="mt-4 grid gap-2 border-t border-line pt-4 sm:grid-cols-6"
            onSubmit={(e) => {
              e.preventDefault()
              run(() => call.post('/admin/shipping-methods', body(draft)), 'Added').then(() => setDraft({ name: '', price: '', freeOver: '', minDays: '', maxDays: '' }))
            }}
          >
            <Input className="sm:col-span-2" placeholder="Name, e.g. Next day" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} aria-label="Name" />
            <Input placeholder="Price £" value={draft.price} onChange={(e) => setDraft((d) => ({ ...d, price: e.target.value }))} aria-label="Price" />
            <Input placeholder="Free over £" value={draft.freeOver} onChange={(e) => setDraft((d) => ({ ...d, freeOver: e.target.value }))} aria-label="Free over" />
            <Input placeholder="Days, e.g. 2" value={draft.minDays} onChange={(e) => setDraft((d) => ({ ...d, minDays: e.target.value, maxDays: d.maxDays || e.target.value }))} aria-label="Minimum days" />
            <Button type="submit" variant="primary" icon={Plus} disabled={draft.name.trim().length < 2}>
              Add
            </Button>
          </form>
        </Card>
      )}
    </>
  )
}

function DeliveryRow({ method: m, onSave, onToggle, onDelete }) {
  const [d, setD] = useState({ name: m.name, price: toPounds(m.pricePence), freeOver: toPounds(m.freeOverPence), minDays: m.minDays ?? '', maxDays: m.maxDays ?? '' })
  const changed = d.name !== m.name || toPence(d.price) !== m.pricePence || toPence(d.freeOver) !== m.freeOverPence || String(d.minDays) !== String(m.minDays ?? '') || String(d.maxDays) !== String(m.maxDays ?? '')
  return (
    <li className="grid items-center gap-2 py-3 sm:grid-cols-[2fr_1fr_1fr_0.7fr_0.7fr_auto_auto]">
      <Input value={d.name} onChange={(e) => setD((x) => ({ ...x, name: e.target.value }))} aria-label="Name" />
      <Input value={d.price} onChange={(e) => setD((x) => ({ ...x, price: e.target.value }))} aria-label="Price £" title="Price £" />
      <Input value={d.freeOver} onChange={(e) => setD((x) => ({ ...x, freeOver: e.target.value }))} placeholder="Free over £" aria-label="Free over £" />
      <Input value={d.minDays} onChange={(e) => setD((x) => ({ ...x, minDays: e.target.value }))} placeholder="Min days" aria-label="Minimum days" />
      <Input value={d.maxDays} onChange={(e) => setD((x) => ({ ...x, maxDays: e.target.value }))} placeholder="Max days" aria-label="Maximum days" />
      <Toggle checked={m.isActive} onChange={onToggle} />
      <span className="flex gap-1">
        {changed && (
          <Button size="sm" variant="primary" onClick={() => onSave(d)}>
            Save
          </Button>
        )}
        <Button size="sm" variant="ghost" icon={Trash2} onClick={onDelete} aria-label={`Delete ${m.name}`} />
      </span>
    </li>
  )
}
