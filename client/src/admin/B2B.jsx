import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Download, Plus, Trash2 } from 'lucide-react'
import { call } from '../api/client.js'
import { useResource } from '../hooks/useResource.js'
import { cx, formatPrice } from '../lib/format.js'
import { date, dateTime } from '../lib/display.js'
import { Button, Card, EmptyState, Field, Input, PageHeader, Select, Spinner, Textarea, useConfirm, useToast } from './ui.jsx'

const firstError = (err) => Object.values(err.errors ?? {}).find((v) => typeof v === 'string') ?? err.message
const toPence = (t) => Math.round(Number(String(t ?? '').replace(/[£,\s]/g, '') || 0) * 100)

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

const pill = (s) => <span className="rounded-full bg-bone/10 px-2.5 py-1 text-[11px] font-bold uppercase">{s.toLowerCase().replace(/_/g, ' ')}</span>

// ─── Organisations ───────────────────────────────────────

export function Organisations() {
  const [status, setStatus] = useState('PENDING')
  const [open, setOpen] = useState(null)
  const { data, reload } = useResource(() => call.get('/admin/organisations', { status: status || undefined }), [status])
  return (
    <>
      <PageHeader title="Clubs" subtitle="Organisations applying for a club account. Approving gives them the portal; prices and credit terms are agreed separately." />
      <Tabs
        value={status}
        onChange={setStatus}
        options={[
          ['PENDING', 'Waiting'],
          ['APPROVED', 'Approved'],
          ['REJECTED', 'Rejected'],
          ['SUSPENDED', 'Suspended'],
          ['', 'All'],
        ]}
      />
      {open && <OrgDetail id={open} onClose={() => setOpen(null)} onChange={reload} />}
      {!data ? (
        <Spinner />
      ) : data.organisations.length === 0 ? (
        <EmptyState title="Nothing here" text="No organisations with this status." />
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-coal">
          {data.organisations.map((o) => (
            <li key={o.id}>
              <button type="button" onClick={() => setOpen(o.id)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left text-sm hover:bg-steel/50">
                <span className="font-bold">{o.name}</span>
                <span className="text-mute">
                  {o.type} · {o.contactName} · {o.contactEmail}
                </span>
                {o.priceGroup && <span className="rounded-full bg-blaze/15 px-2 py-0.5 text-[11px] font-bold text-blaze">{o.priceGroup.name}</span>}
                <span className="ml-auto text-mute">
                  {o.memberCount} people · {o.teamCount} teams · {o.orderCount} orders
                </span>
                {pill(o.status)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function OrgDetail({ id, onClose, onChange }) {
  const toast = useToast()
  const { data, reload } = useResource(() => call.get(`/admin/organisations/${id}`), [id])
  const [note, setNote] = useState('')
  const o = data?.organisation
  if (!o) return <Spinner />

  async function decide(status) {
    try {
      await call.patch(`/admin/organisations/${id}`, { status, reviewNote: note || null })
      toast(`${o.name}: ${status.toLowerCase()}. They have been emailed.`)
      setNote('')
      reload()
      onChange()
    } catch (err) {
      toast(firstError(err), 'error')
    }
  }

  return (
    <Card title={o.name} description={`${o.type} · applied ${date(o.createdAt)}`} actions={<Button size="sm" variant="ghost" onClick={onClose}>Close</Button>} className="mb-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <dl className="space-y-1 text-sm">
          {[
            ['Address', o.address],
            ['Website', o.website],
            ['Registration no.', o.regNumber],
            ['Contact', `${o.contactName}${o.contactRole ? ` (${o.contactRole})` : ''}`],
            ['Email', o.contactEmail],
            ['Phone', o.phone],
            ['Sports', o.sports],
            ['Teams (estimate)', o.teamCount],
            ['Notes', o.notes],
            ['Review note', o.reviewNote],
          ]
            .filter(([, v]) => v != null && v !== '')
            .map(([k, v]) => (
              <div key={k} className="flex gap-3">
                <dt className="w-36 shrink-0 text-mute">{k}</dt>
                <dd className="whitespace-pre-line">{v}</dd>
              </div>
            ))}
          <div className="flex gap-3 pt-2">
            <dt className="w-36 shrink-0 text-mute">People</dt>
            <dd>{o.members.map((m) => `${m.user.name} (${m.role.toLowerCase().replace('_', ' ')})`).join(', ')}</dd>
          </div>
        </dl>
        <div className="space-y-3">
          <Field label="Note to the organisation" hint="Required when rejecting or suspending.">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} className="min-h-20" />
          </Field>
          <div className="flex flex-wrap gap-2">
            {o.status !== 'APPROVED' && (
              <Button variant="primary" onClick={() => decide('APPROVED')}>
                Approve
              </Button>
            )}
            {o.status === 'PENDING' && (
              <Button variant="danger" onClick={() => decide('REJECTED')}>
                Reject
              </Button>
            )}
            {o.status === 'APPROVED' && (
              <Button variant="danger" onClick={() => decide('SUSPENDED')}>
                Suspend
              </Button>
            )}
          </div>
          {o.orders.length > 0 && (
            <div className="pt-3 text-sm">
              <p className="mb-1 text-xs font-bold uppercase tracking-widest text-mute">Orders</p>
              {o.orders.map((ord) => (
                <p key={ord.id}>
                  <Link to={`/admin/orders/${ord.id}`} className="font-bold hover:text-blaze">
                    {ord.orderNumber}
                  </Link>{' '}
                  <span className="text-mute">
                    {date(ord.createdAt)} · {ord.paymentStatus.toLowerCase()} · {formatPrice(ord.totalPence)}
                  </span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
      <AccountTerms org={o} onSaved={reload} />
    </Card>
  )
}

// Trade price group, payment terms, credit limit and account owner for one organisation.
function AccountTerms({ org, onSaved }) {
  const toast = useToast()
  const { data: groups } = useResource(() => call.get('/admin/price-groups'))
  const { data: staff } = useResource(() => call.get('/admin/sales-owners'))
  const [form, setForm] = useState({
    priceGroupId: org.priceGroupId ?? '',
    paymentTerms: org.paymentTerms ?? '',
    creditLimit: org.creditLimitPence != null ? (org.creditLimitPence / 100).toFixed(2) : '',
    salesOwnerId: org.salesOwnerId ?? '',
  })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await call.patch(`/admin/organisations/${org.id}/account`, {
        priceGroupId: form.priceGroupId || null,
        paymentTerms: form.paymentTerms || null,
        creditLimitPence: form.creditLimit.trim() ? toPence(form.creditLimit) : null,
        salesOwnerId: form.salesOwnerId || null,
      })
      toast('Account terms saved')
      onSaved()
    } catch (err) {
      toast(firstError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="mt-6 border-t border-line pt-6">
      <p className="mb-1 font-bold">Account terms</p>
      <p className="mb-4 text-sm text-mute">
        Members of an approved organisation get their price group's discount automatically at checkout. The credit limit caps unpaid invoiced orders (currently{' '}
        <strong className="text-bone">{formatPrice(org.outstandingPence ?? 0)}</strong> unpaid).
      </p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Field label="Price group" hint={<Link to="/admin/price-groups" className="underline">Manage price groups</Link>}>
          <Select value={form.priceGroupId} onChange={set('priceGroupId')}>
            <option value="">Standard prices</option>
            {groups?.priceGroups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({Number(g.discountPercent)}% off)
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Payment terms" hint="e.g. Pay on order, 30 days">
          <Input value={form.paymentTerms} onChange={set('paymentTerms')} maxLength={100} />
        </Field>
        <Field label="Credit limit (£)" hint="Leave empty for no limit">
          <Input inputMode="decimal" value={form.creditLimit} onChange={set('creditLimit')} placeholder="No limit" />
        </Field>
        <Field label="Account owner">
          <Select value={form.salesOwnerId} onChange={set('salesOwnerId')}>
            <option value="">Nobody</option>
            {staff?.staff.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Button type="submit" variant="primary" loading={busy} className="mt-4">
        Save terms
      </Button>
    </form>
  )
}

// ─── Trade pricing (price groups) ────────────────────────

export function PriceGroups() {
  const toast = useToast()
  const confirm = useConfirm()
  const { data, reload } = useResource(() => call.get('/admin/price-groups'))
  const [edit, setEdit] = useState(null) // { id?, name, discountPercent, description }
  const [busy, setBusy] = useState(false)

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      const body = { name: edit.name, discountPercent: Number(edit.discountPercent), description: edit.description || null }
      if (edit.id) await call.patch(`/admin/price-groups/${edit.id}`, body)
      else await call.post('/admin/price-groups', body)
      toast('Price group saved')
      setEdit(null)
      reload()
    } catch (err) {
      toast(firstError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function remove(g) {
    if (!(await confirm({ title: `Delete ${g.name}?`, message: `${g.orgCount} organisation(s) will go back to standard prices.` }))) return
    try {
      await call.del(`/admin/price-groups/${g.id}`)
      reload()
    } catch (err) {
      toast(firstError(err), 'error')
    }
  }

  return (
    <>
      <PageHeader
        title="Trade pricing"
        subtitle="Price groups give approved clubs a percentage off catalogue prices. Assign a group to an organisation on the Clubs page. Discount codes still apply on top."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => setEdit({ name: '', discountPercent: '10', description: '' })}>
            New price group
          </Button>
        }
      />
      {edit && (
        <Card title={edit.id ? `Edit ${edit.name}` : 'New price group'} className="mb-6">
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-3">
            <Field label="Name">
              <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required maxLength={60} placeholder="e.g. Schools" />
            </Field>
            <Field label="Discount (%)">
              <Input type="number" min="0" max="90" step="0.5" value={edit.discountPercent} onChange={(e) => setEdit({ ...edit, discountPercent: e.target.value })} required />
            </Field>
            <Field label="Description (optional)">
              <Input value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} maxLength={300} />
            </Field>
            <div className="flex gap-2 sm:col-span-3">
              <Button type="submit" variant="primary" loading={busy}>
                Save
              </Button>
              <Button type="button" variant="ghost" onClick={() => setEdit(null)}>
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}
      {!data ? (
        <Spinner />
      ) : data.priceGroups.length === 0 ? (
        <EmptyState title="No price groups yet" text="Create one (for example Schools at 10% off) and assign it to clubs." />
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-coal">
          {data.priceGroups.map((g) => (
            <li key={g.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <span className="font-bold">{g.name}</span>
              <span className="rounded-full bg-blaze/15 px-2.5 py-1 text-xs font-bold text-blaze">{Number(g.discountPercent)}% off</span>
              {g.description && <span className="text-mute">{g.description}</span>}
              <span className="ml-auto text-mute">
                {g.orgCount} organisation{g.orgCount === 1 ? '' : 's'}
              </span>
              <Button size="sm" variant="ghost" onClick={() => setEdit({ ...g, discountPercent: String(Number(g.discountPercent)) })}>
                Edit
              </Button>
              <Button size="sm" variant="ghost" icon={Trash2} onClick={() => remove(g)} aria-label={`Delete ${g.name}`} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

// ─── Bulk requests ───────────────────────────────────────

export function BulkRequests() {
  const navigate = useNavigate()
  const [status, setStatus] = useState('SUBMITTED')
  const [open, setOpen] = useState(null)
  const { data, reload } = useResource(() => call.get('/admin/bulk-requests', { status: status || undefined }), [status])
  return (
    <>
      <PageHeader title="Bulk requests" subtitle="Requests from club accounts. Make a quote from a request to reply." />
      <Tabs
        value={status}
        onChange={setStatus}
        options={[
          ['SUBMITTED', 'New'],
          ['QUOTED', 'Quoted'],
          ['CLOSED', 'Closed'],
          ['', 'All'],
        ]}
      />
      {!data ? (
        <Spinner />
      ) : data.requests.length === 0 ? (
        <EmptyState title="Nothing here" text="No requests with this status." />
      ) : (
        <ul className="space-y-3">
          {data.requests.map((r) => (
            <li key={r.id} className="rounded-2xl border border-line bg-coal p-4 text-sm">
              <button type="button" className="flex w-full flex-wrap items-center gap-3 text-left" onClick={() => setOpen(open === r.id ? null : r.id)}>
                <span className="font-bold">{r.reference}</span>
                <span>{r.org.name}</span>
                <span className="text-mute">
                  {r.team?.name ?? 'No team'} · {r.lines.reduce((n, l) => n + l.quantity, 0)} items · sent {date(r.submittedAt)}
                  {r.requestedDate && ` · wanted by ${date(r.requestedDate)}`}
                </span>
                <span className="ml-auto">{pill(r.status)}</span>
              </button>
              {open === r.id && (
                <div className="mt-3 border-t border-line pt-3">
                  <table className="w-full text-left">
                    <tbody>
                      {r.lines.map((l, i) => (
                        <tr key={i} className="border-b border-line/50">
                          <td className="py-1">{l.description}</td>
                          <td className="py-1 text-mute">{[l.colour, l.size].filter(Boolean).join(' · ')}</td>
                          <td className="py-1 text-right">{l.quantity}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {r.notes && <p className="mt-2 text-mute">“{r.notes}”</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button variant="primary" onClick={() => navigate(`/admin/quotes/new?request=${r.id}`)}>
                      Make quote
                    </Button>
                    {r.status !== 'CLOSED' && <Button variant="ghost" onClick={() => call.patch(`/admin/bulk-requests/${r.id}`, { status: 'CLOSED' }).then(reload)}>Close request</Button>}
                    {r.quotes.map((q) => (
                      <Link key={q.id} to={`/admin/quotes/${q.id}`} className="self-center text-blaze hover:underline">
                        {q.number} v{q.version} ({q.status.toLowerCase()})
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

// ─── Quotes ──────────────────────────────────────────────

export function Quotes() {
  const [status, setStatus] = useState('')
  const { data } = useResource(() => call.get('/admin/quotes', { status: status || undefined }), [status])
  return (
    <>
      <PageHeader
        title="Quotes"
        subtitle="Draft, send and revise quotes. Totals are always worked out by the server."
        actions={
          <Link to="/admin/quotes/new">
            <Button variant="primary" icon={Plus}>
              New quote
            </Button>
          </Link>
        }
      />
      <Tabs
        value={status}
        onChange={setStatus}
        options={[
          ['', 'All'],
          ['DRAFT', 'Drafts'],
          ['ISSUED', 'Sent'],
          ['REVISION_REQUESTED', 'Changes asked'],
          ['CONVERTED', 'Accepted'],
          ['EXPIRED', 'Expired'],
        ]}
      />
      {!data ? (
        <Spinner />
      ) : data.quotes.length === 0 ? (
        <EmptyState title="No quotes" text="Make one from a bulk request or a Kit Builder request." />
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-coal">
          {data.quotes.map((q) => (
            <li key={q.id}>
              <Link to={`/admin/quotes/${q.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm hover:bg-steel/50">
                <span className="font-bold">
                  {q.number} <span className="text-mute">v{q.version}</span>
                </span>
                <span>{q.org?.name ?? 'Customer'}</span>
                <span className="text-mute">{date(q.createdAt)}</span>
                {q.expiresAt && q.status === 'ISSUED' && <span className="text-mute">expires {date(q.expiresAt)}</span>}
                <span className="ml-auto font-bold">{formatPrice(q.totalPence)}</span>
                {pill(q.status)}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

const BLANK_LINE = { description: '', colour: '', size: '', quantity: 1, price: '' }

/** /admin/quotes/new?request=… | ?kit=…, and /admin/quotes/:id */
export function QuoteEditor() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const requestId = params.get('request')
  const kitId = params.get('kit')
  const existing = useResource(() => (id ? call.get(`/admin/quotes/${id}`) : Promise.resolve(null)), [id])
  const source = useResource(() => (requestId ? call.get(`/admin/bulk-requests/${requestId}`) : kitId ? call.get(`/admin/kit/requests/${kitId}`) : Promise.resolve(null)), [requestId, kitId])
  const [form, setForm] = useState(null)
  const [target, setTarget] = useState({ orgId: '', search: '' })
  const targets = useResource(() => call.get('/admin/quote-targets', { search: target.search || undefined }), [target.search])
  const [validDays, setValidDays] = useState(30)
  const [busy, setBusy] = useState(false)

  const q = existing.data?.quote
  // Start the form once the quote or its source has loaded.
  if (!form && (id ? q : !requestId && !kitId ? true : source.data)) {
    if (q) {
      setForm({ lines: q.lines.map((l) => ({ ...l, colour: l.colour ?? '', size: l.size ?? '', price: (l.unitPricePence / 100).toFixed(2) })), shipping: (q.shippingPence / 100).toFixed(2), discount: (q.discountPence / 100).toFixed(2), notes: q.notes ?? '', terms: q.terms ?? '' })
    } else if (source.data?.request?.lines && requestId) {
      setForm({ lines: source.data.request.lines.map((l) => ({ ...BLANK_LINE, ...l, colour: l.colour ?? '', size: l.size ?? '' })), shipping: '0', discount: '0', notes: '', terms: '' })
    } else if (kitId && source.data?.request) {
      const d = source.data.request
      const players = (d.config.players ?? []).filter((p) => p.name || p.number || p.size)
      const bySize = players.reduce((m, p) => m.set(p.size || '', (m.get(p.size || '') ?? 0) + 1), new Map())
      setForm({ lines: [...bySize].map(([size, n]) => ({ ...BLANK_LINE, description: `${d.name} (${d.product.replace(/-/g, ' ')}, custom)`, size, quantity: n })), shipping: '0', discount: '0', notes: `For kit request ${d.reference} version ${d.version}.`, terms: '' })
    } else {
      setForm({ lines: [{ ...BLANK_LINE }], shipping: '0', discount: '0', notes: '', terms: '' })
    }
  }
  if (!form) return <Spinner />

  const editable = !q || q.status === 'DRAFT'
  const lines = form.lines.map((l) => ({ ...l, unitPricePence: toPence(l.price), quantity: Number(l.quantity) || 0 }))
  const subtotal = lines.reduce((n, l) => n + l.unitPricePence * l.quantity, 0)
  const total = subtotal - toPence(form.discount) + toPence(form.shipping)
  const setLine = (i, k, v) => setForm((f) => ({ ...f, lines: f.lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)) }))

  async function save() {
    setBusy(true)
    const body = {
      lines: lines.filter((l) => l.description.trim()).map((l) => ({ description: l.description, colour: l.colour || null, size: l.size || null, quantity: l.quantity, unitPricePence: l.unitPricePence })),
      shippingPence: toPence(form.shipping),
      discountPence: toPence(form.discount),
      notes: form.notes || null,
      terms: form.terms || null,
    }
    try {
      if (q) {
        await call.patch(`/admin/quotes/${q.id}`, body)
        toast('Draft saved')
        existing.reload()
      } else {
        const created = await call.post('/admin/quotes', { ...body, ...(requestId && { bulkRequestId: requestId }), ...(kitId && { kitDesignId: kitId }), ...(!requestId && !kitId && { orgId: target.orgId || null }) })
        toast('Draft created')
        navigate(`/admin/quotes/${created.quote.id}`, { replace: true })
      }
    } catch (err) {
      toast(firstError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function action(path, body, done) {
    setBusy(true)
    try {
      const res = await call.post(`/admin/quotes/${q.id}/${path}`, body)
      toast(done)
      if (path === 'revise') {
        setForm(null)
        navigate(`/admin/quotes/${res.quote.id}`)
      } else existing.reload()
    } catch (err) {
      toast(firstError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Link to="/admin/quotes" className="mb-4 inline-flex items-center gap-1.5 text-sm text-mute hover:text-bone">
        <ArrowLeft size={16} /> Quotes
      </Link>
      <PageHeader
        title={q ? `${q.number} v${q.version}` : 'New quote'}
        subtitle={q ? `For ${q.org?.name ?? 'a customer'}${q.kitDesign ? ` · kit request ${q.kitDesign.reference}` : ''}${q.bulkRequest ? ` · request ${q.bulkRequest.reference}` : ''}` : requestId ? 'From a bulk request' : kitId ? 'From a Kit Builder request' : 'Choose who it is for'}
        actions={
          q && (
            <div className="flex items-center gap-2">
              {q.status !== 'DRAFT' && (
                <a href={`/api/admin/quotes/${q.id}/pdf`} download>
                  <Button size="sm" icon={Download}>
                    PDF
                  </Button>
                </a>
              )}
              {pill(q.status)}
            </div>
          )
        }
      />
      {q?.responseNote && <p className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm">Customer's reply: “{q.responseNote}”</p>}

      {!q && !requestId && !kitId && (
        <Card title="Who is it for?" className="mb-6">
          <div className="grid gap-2 sm:grid-cols-2">
            <Input placeholder="Search approved clubs (press Enter)" onKeyDown={(e) => e.key === 'Enter' && setTarget((t) => ({ ...t, search: e.target.value.trim() }))} aria-label="Search clubs" />
            <Select value={target.orgId} onChange={(e) => setTarget((t) => ({ ...t, orgId: e.target.value }))} aria-label="Club">
              <option value="">Choose a club…</option>
              {(targets.data?.organisations ?? []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
          </div>
        </Card>
      )}

      <Card title="Lines">
        <div className="space-y-2">
          {form.lines.map((l, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[3fr_1.2fr_1.2fr_0.8fr_1fr_auto]">
              <Input value={l.description} onChange={(e) => setLine(i, 'description', e.target.value)} placeholder="Description" disabled={!editable} aria-label={`Line ${i + 1} description`} />
              <Input value={l.colour} onChange={(e) => setLine(i, 'colour', e.target.value)} placeholder="Colour" disabled={!editable} aria-label={`Line ${i + 1} colour`} />
              <Input value={l.size} onChange={(e) => setLine(i, 'size', e.target.value)} placeholder="Size" disabled={!editable} aria-label={`Line ${i + 1} size`} />
              <Input value={l.quantity} onChange={(e) => setLine(i, 'quantity', e.target.value.replace(/\D/g, ''))} disabled={!editable} aria-label={`Line ${i + 1} quantity`} />
              <Input value={l.price} onChange={(e) => setLine(i, 'price', e.target.value)} placeholder="£ each" inputMode="decimal" disabled={!editable} aria-label={`Line ${i + 1} price each`} />
              {editable && <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setForm((f) => ({ ...f, lines: f.lines.length > 1 ? f.lines.filter((_, j) => j !== i) : [{ ...BLANK_LINE }] }))} aria-label={`Remove line ${i + 1}`} />}
            </div>
          ))}
        </div>
        {editable && (
          <Button size="sm" className="mt-3" icon={Plus} onClick={() => setForm((f) => ({ ...f, lines: [...f.lines, { ...BLANK_LINE }] }))}>
            Add line
          </Button>
        )}
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Delivery £">
              <Input value={form.shipping} onChange={(e) => setForm((f) => ({ ...f, shipping: e.target.value }))} disabled={!editable} inputMode="decimal" />
            </Field>
            <Field label="Discount £">
              <Input value={form.discount} onChange={(e) => setForm((f) => ({ ...f, discount: e.target.value }))} disabled={!editable} inputMode="decimal" />
            </Field>
          </div>
          <dl className="space-y-1 self-end text-sm">
            <div className="flex justify-between text-mute">
              <dt>Items</dt>
              <dd>{formatPrice(subtotal)}</dd>
            </div>
            <div className="flex justify-between text-base font-bold">
              <dt>Total (checked by the server on save)</dt>
              <dd>{formatPrice(total)}</dd>
            </div>
          </dl>
          <Field label="Notes for the customer">
            <Textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} disabled={!editable} className="min-h-20" />
          </Field>
          <Field label="Terms" hint="e.g. payment terms and what's included. Shown on the quote.">
            <Textarea value={form.terms} onChange={(e) => setForm((f) => ({ ...f, terms: e.target.value }))} disabled={!editable} className="min-h-20" />
          </Field>
        </div>
        <div className="mt-6 flex flex-wrap items-end gap-2 border-t border-line pt-5">
          {editable && (
            <Button variant="secondary" loading={busy} onClick={save} disabled={!q && !requestId && !kitId && !target.orgId}>
              Save draft
            </Button>
          )}
          {q?.status === 'DRAFT' && (
            <>
              <Field label="Valid for (days)">
                <Input className="!w-24" value={validDays} onChange={(e) => setValidDays(e.target.value.replace(/\D/g, ''))} />
              </Field>
              <Button variant="primary" loading={busy} onClick={() => action('issue', { validDays: Number(validDays) }, 'Quote sent to the customer')}>
                Send quote
              </Button>
            </>
          )}
          {q && ['ISSUED', 'REVISION_REQUESTED', 'EXPIRED', 'REJECTED', 'WITHDRAWN'].includes(q.status) && (
            <Button variant="primary" loading={busy} onClick={() => action('revise', undefined, 'New version drafted')}>
              Make a new version
            </Button>
          )}
          {q && ['DRAFT', 'ISSUED', 'REVISION_REQUESTED'].includes(q.status) && (
            <Button variant="danger" loading={busy} onClick={() => window.confirm('Withdraw this quote?') && action('withdraw', undefined, 'Quote withdrawn')}>
              Withdraw
            </Button>
          )}
          {q?.order && (
            <Link to={`/admin/orders/${q.order.id}`} className="font-bold text-blaze hover:underline">
              Order {q.order.orderNumber}
            </Link>
          )}
        </div>
        {q && existing.data.versions.length > 1 && (
          <p className="mt-4 text-sm text-mute">
            Versions:{' '}
            {existing.data.versions.map((v) => (
              <Link key={v.id} to={`/admin/quotes/${v.id}`} onClick={() => setForm(null)} className={cx('mr-3 hover:text-blaze', v.id === q.id && 'font-bold text-bone')}>
                v{v.version} ({v.status.toLowerCase()})
              </Link>
            ))}
          </p>
        )}
        {q?.issuedAt && <p className="mt-2 text-xs text-mute">Sent {dateTime(q.issuedAt)}{q.expiresAt && `, valid until ${dateTime(q.expiresAt)}`}</p>}
      </Card>
    </>
  )
}
