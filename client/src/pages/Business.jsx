import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Building2, ClipboardList, FileText, Package, Plus, Trash2, Upload, Users } from 'lucide-react'
import { call } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useResource } from '../hooks/useResource.js'
import { useSeo } from '../hooks/useSeo.js'
import { cx, formatPrice } from '../lib/format.js'
import { date, isoDate } from '../lib/display.js'
import { Badge, Field, Notice, Panel } from '../components/StoreUI.jsx'
import { useDialog } from '../components/Dialogs.jsx'

const ORG_TYPES = ['Club', 'School', 'University', 'Academy', 'League or association', 'Business', 'Other']
const ROLE_NAMES = { ORG_ADMIN: 'Account admin', BUYER: 'Buyer', TEAM_MANAGER: 'Team manager', FINANCE_VIEWER: 'Finance (view only)' }
const firstError = (err) => Object.values(err.errors ?? {}).find((v) => typeof v === 'string') ?? err.message

function Shell({ children, title = 'Club account' }) {
  return (
    <div className="container-x min-h-[70vh] pt-28 md:pt-36">
      <p className="eyebrow mb-3">Clubs, schools and organisations</p>
      <h1 className="font-display text-5xl uppercase md:text-7xl">{title}</h1>
      <div className="mt-10">{children}</div>
    </div>
  )
}

/** /business and its sections. Shows the application, its status, or the portal. */
export default function Business() {
  const { user, ready } = useAuth()
  const { section } = useParams()
  const { data, error, reload } = useResource(() => (user ? call.get('/business/me') : Promise.resolve(null)), [user?.id])
  useSeo({ title: 'Club account', description: 'Club accounts for teams, schools and organisations: rosters, bulk orders and quotes.' })

  if (!ready) return <Shell />
  if (!user) {
    return (
      <Shell>
        <Intro />
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/login" state={{ from: '/business' }} className="btn btn-primary">
            <span>Log in to apply</span>
          </Link>
          <Link to="/register" state={{ from: '/business' }} className="btn btn-ghost">
            <span>Create an account</span>
          </Link>
        </div>
      </Shell>
    )
  }
  if (error) return <Shell><Notice tone="error">{error.message}</Notice></Shell>
  if (!data) return <Shell />

  const membership = data.membership
  if (!membership) {
    return (
      <Shell>
        <Intro />
        <div className="mt-10">
          <OrgForm onDone={reload} />
        </div>
      </Shell>
    )
  }
  const { org, role } = membership
  if (org.status !== 'APPROVED') {
    return (
      <Shell title={org.name}>
        <div className="space-y-6">
          <Notice tone={org.status === 'REJECTED' || org.status === 'SUSPENDED' ? 'error' : 'warn'}>
            {org.status === 'PENDING' && "Thanks for applying. We're checking your details and will email you when your club account is approved."}
            {org.status === 'REJECTED' && `We couldn't approve this application.${org.reviewNote ? ` Reason: ${org.reviewNote}` : ''} You can update the details below and send it again.`}
            {org.status === 'SUSPENDED' && `This club account is suspended.${org.reviewNote ? ` ${org.reviewNote}` : ''} Please contact us.`}
          </Notice>
          {org.status === 'REJECTED' && role === 'ORG_ADMIN' && <OrgForm org={org} onDone={reload} />}
        </div>
      </Shell>
    )
  }

  const tabs = [
    ['', 'Overview', Building2],
    ['teams', 'Teams', Users],
    ['requests', 'Bulk requests', ClipboardList],
    ['quotes', 'Quotes', FileText],
    ['orders', 'Orders', Package],
    ['members', 'People', Users],
  ]
  return (
    <Shell title={org.name}>
      <nav className="no-scrollbar -mx-4 mb-8 flex gap-2 overflow-x-auto px-4" aria-label="Club account">
        {tabs.map(([path, label, Icon]) => (
          <NavLink key={path} to={`/business${path ? `/${path}` : ''}`} end className={({ isActive }) => cx('flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold', isActive ? 'border-blaze bg-blaze text-ink' : 'border-line hover:border-bone/50')}>
            <Icon size={15} /> {label}
          </NavLink>
        ))}
      </nav>
      {!section && <Overview />}
      {section === 'teams' && <Teams role={role} />}
      {section === 'requests' && <Requests role={role} />}
      {section === 'quotes' && <Quotes role={role} />}
      {section === 'orders' && <Orders />}
      {section === 'members' && <Members role={role} />}
    </Shell>
  )
}

function Intro() {
  return (
    <div className="max-w-2xl space-y-3 text-bone/85">
      <p>A club account lets your organisation manage teams and rosters, send us bulk kit requests and accept quotes online.</p>
      <p className="text-mute">Applying is free. We check each application before it's approved. An approved account doesn't automatically include special prices or credit terms; we agree those with you separately.</p>
    </div>
  )
}

function OrgForm({ org, onDone }) {
  const [form, setForm] = useState({
    name: org?.name ?? '', type: org?.type ?? '', website: org?.website ?? '', regNumber: org?.regNumber ?? '', address: org?.address ?? '', phone: org?.phone ?? '',
    contactName: org?.contactName ?? '', contactRole: org?.contactRole ?? '', contactEmail: org?.contactEmail ?? '', sports: org?.sports ?? '', teamCount: org?.teamCount ?? '', notes: org?.notes ?? '', declaration: false,
  })
  const [errors, setErrors] = useState({})
  const [state, setState] = useState({ busy: false, error: '' })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  async function submit(e) {
    e.preventDefault()
    setState({ busy: true, error: '' })
    setErrors({})
    const body = { ...form, website: form.website || null, regNumber: form.regNumber || null, phone: form.phone || null, contactRole: form.contactRole || null, sports: form.sports || null, notes: form.notes || null, teamCount: form.teamCount === '' ? null : Number(form.teamCount) }
    try {
      if (org) {
        delete body.declaration
        await call.patch('/business/org', body)
      } else await call.post('/business/apply', body)
      onDone()
    } catch (err) {
      setErrors(err.errors ?? {})
      setState({ busy: false, error: Object.keys(err.errors ?? {}).length ? '' : err.message })
    }
  }

  return (
    <Panel title={org ? 'Update and send again' : 'Apply for a club account'}>
      <form onSubmit={submit} className="grid gap-4 md:grid-cols-2" noValidate>
        <Field label="Organisation name" error={errors.name}>
          <input className="input" value={form.name} onChange={set('name')} />
        </Field>
        <Field label="Type" error={errors.type}>
          <select className="input" value={form.type} onChange={set('type')}>
            <option value="">Choose…</option>
            {ORG_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Address" error={errors.address} className="md:col-span-2">
          <textarea className="input min-h-20" value={form.address} onChange={set('address')} />
        </Field>
        <Field label="Website (optional)" error={errors.website}>
          <input className="input" value={form.website} onChange={set('website')} placeholder="https://" />
        </Field>
        <Field label="Registration or charity number (optional)">
          <input className="input" value={form.regNumber} onChange={set('regNumber')} />
        </Field>
        <Field label="Contact name" error={errors.contactName}>
          <input className="input" value={form.contactName} onChange={set('contactName')} />
        </Field>
        <Field label="Their role (optional)" hint="e.g. Kit secretary">
          <input className="input" value={form.contactRole} onChange={set('contactRole')} />
        </Field>
        <Field label="Contact email" error={errors.contactEmail}>
          <input className="input" type="email" value={form.contactEmail} onChange={set('contactEmail')} />
        </Field>
        <Field label="Phone (optional)">
          <input className="input" value={form.phone} onChange={set('phone')} />
        </Field>
        <Field label="Sports (optional)" hint="e.g. Football, Netball">
          <input className="input" value={form.sports} onChange={set('sports')} />
        </Field>
        <Field label="Roughly how many teams? (optional)">
          <input className="input" type="number" min="0" value={form.teamCount} onChange={set('teamCount')} />
        </Field>
        <Field label="Anything else? (optional)" className="md:col-span-2">
          <textarea className="input min-h-20" value={form.notes} onChange={set('notes')} />
        </Field>
        {!org && (
          <label className="flex items-start gap-3 text-sm md:col-span-2">
            <input type="checkbox" checked={form.declaration} onChange={set('declaration')} className="mt-1 accent-[var(--color-blaze)]" />
            <span>
              I'm allowed to apply on behalf of this organisation, and I agree to the{' '}
              <Link to="/terms" className="font-bold underline">
                terms
              </Link>{' '}
              and{' '}
              <Link to="/privacy" className="font-bold underline">
                privacy policy
              </Link>
              .
            </span>
          </label>
        )}
        {errors.declaration && <p className="text-sm text-blaze md:col-span-2">{errors.declaration}</p>}
        {state.error && (
          <div className="md:col-span-2">
            <Notice tone="error">{state.error}</Notice>
          </div>
        )}
        <div className="md:col-span-2">
          <button type="submit" className="btn btn-primary" disabled={state.busy}>
            <span>{state.busy ? 'Sending…' : org ? 'Send again' : 'Send application'}</span>
          </button>
        </div>
      </form>
    </Panel>
  )
}

// ─── Overview ───
function Overview() {
  const { data } = useResource(() => call.get('/business/summary'))
  if (!data) return <div className="h-40 animate-pulse rounded-2xl bg-coal" />
  const cards = [
    ['Teams', data.teams, '/business/teams'],
    ['Open bulk requests', data.openRequests, '/business/requests'],
    ['Quotes waiting for you', data.quotesWaiting, '/business/quotes'],
    ['Active orders', data.activeOrders, '/business/orders'],
  ]
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(([label, n, to]) => (
          <Link key={label} to={to} className="rounded-2xl border border-line bg-coal p-5 hover:border-blaze">
            <p className="font-display text-4xl">{n}</p>
            <p className="text-sm text-mute">{label}</p>
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        <Link to="/business/teams" className="btn btn-ghost">
          <span>Add a team</span>
        </Link>
        <Link to="/business/requests?new=1" className="btn btn-primary">
          <span>Start a bulk request</span>
        </Link>
        <Link to="/kit-builder" className="btn btn-ghost">
          <span>Design custom kit</span>
        </Link>
      </div>
      {data.spendPence != null && <p className="text-sm text-mute">Paid orders so far: {formatPrice(data.spendPence)}</p>}
      <Panel title="Recent orders">
        {data.recentOrders.length === 0 ? <p className="text-sm text-mute">No orders yet. Accept a quote to create one.</p> : <OrderRows orders={data.recentOrders} />}
      </Panel>
    </div>
  )
}

function OrderRows({ orders }) {
  return (
    <ul className="divide-y divide-line text-sm">
      {orders.map((o) => (
        <li key={o.orderNumber} className="flex flex-wrap items-center gap-3 py-3">
          <span className="font-bold">{o.orderNumber}</span>
          <span className="text-mute">{date(o.createdAt)}</span>
          <Badge status={o.paymentStatus} />
          {o.shipmentStatus && <Badge status={o.shipmentStatus} />}
          <span className="ml-auto font-bold">{formatPrice(o.totalPence)}</span>
        </li>
      ))}
    </ul>
  )
}

// ─── Teams ───
const MANAGERS = ['ORG_ADMIN', 'BUYER', 'TEAM_MANAGER']

function Teams({ role }) {
  const [params, setParams] = useSearchParams()
  const teamId = params.get('team')
  const { data, reload } = useResource(() => call.get('/business/teams'))
  const [form, setForm] = useState({ name: '', sport: '', ageGroup: '', season: '' })
  const [error, setError] = useState('')
  const canEdit = MANAGERS.includes(role)

  if (teamId) return <TeamDetail id={teamId} canEdit={canEdit} onBack={() => setParams({})} />

  async function add(e) {
    e.preventDefault()
    setError('')
    try {
      await call.post('/business/teams', { ...form, ageGroup: form.ageGroup || null, season: form.season || null })
      setForm({ name: '', sport: '', ageGroup: '', season: '' })
      reload()
    } catch (err) {
      setError(firstError(err))
    }
  }

  return (
    <div className="space-y-6">
      <Panel title="Teams">
        {!data ? null : data.teams.length === 0 ? (
          <p className="text-sm text-mute">No teams yet.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.teams.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => setParams({ team: t.id })} className={cx('w-full rounded-xl border border-line bg-ink p-4 text-left hover:border-blaze', t.archived && 'opacity-60')}>
                  <span className="block font-bold">{t.name}</span>
                  <span className="block text-sm text-mute">
                    {[t.sport, t.ageGroup, t.season].filter(Boolean).join(' · ')} · {t.memberCount} players{t.archived && ' · archived'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {canEdit && (
        <Panel title="Add a team">
          <form onSubmit={add} className="grid gap-3 sm:grid-cols-5">
            <input className="input sm:col-span-2" placeholder="Team name, e.g. Under 12s" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} aria-label="Team name" />
            <input className="input" placeholder="Sport" value={form.sport} onChange={(e) => setForm((f) => ({ ...f, sport: e.target.value }))} aria-label="Sport" />
            <input className="input" placeholder="Season (optional)" value={form.season} onChange={(e) => setForm((f) => ({ ...f, season: e.target.value }))} aria-label="Season" />
            <button type="submit" className="btn btn-primary">
              <span>Add team</span>
            </button>
          </form>
          {error && <p className="mt-2 text-sm text-blaze">{error}</p>}
        </Panel>
      )}
    </div>
  )
}

function TeamDetail({ id, canEdit, onBack }) {
  const { data, reload } = useResource(() => call.get(`/business/teams/${id}`), [id])
  const [row, setRow] = useState({ name: '', number: '', size: '' })
  const [message, setMessage] = useState(null)
  const file = useRef(null)
  const team = data?.team

  async function add(e) {
    e.preventDefault()
    setMessage(null)
    try {
      const res = await call.post(`/business/teams/${id}/members`, { name: row.name, number: row.number || null, size: row.size || null })
      setRow({ name: '', number: '', size: '' })
      if (res.warning) setMessage({ tone: 'warn', text: res.warning })
      reload()
    } catch (err) {
      setMessage({ tone: 'error', text: firstError(err) })
    }
  }

  // Spreadsheet saved as CSV: Name, Number, Size (first row is the header).
  async function importFile(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setMessage(null)
    const rows = (await f.text())
      .split(/\r?\n/)
      .slice(1)
      .filter((l) => l.trim())
      .map((l) => {
        const [name = '', number = '', size = ''] = l.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
        return { name, number, size }
      })
    try {
      const res = await call.post(`/business/teams/${id}/import`, { rows })
      setMessage({ tone: 'success', text: `${res.imported} players imported.` })
      reload()
    } catch (err) {
      const list = err.errors?.rows
      setMessage({ tone: 'error', text: list ? `${err.message} ${list.slice(0, 8).map((r) => `Row ${r.row}, ${r.column}: ${r.message}`).join('. ')}` : firstError(err) })
    }
  }

  function template() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob(['Name,Number,Size\nSam Smith,7,Medium Adult\n'], { type: 'text/csv' }))
    link.download = 'roster-template.csv'
    link.click()
  }

  if (!team) return <div className="h-40 animate-pulse rounded-2xl bg-coal" />
  return (
    <div className="space-y-6">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm font-bold text-mute hover:text-bone">
        <ArrowLeft size={15} /> All teams
      </button>
      <Panel
        title={team.name}
        description={[team.sport, team.ageGroup, team.season].filter(Boolean).join(' · ')}
        actions={
          canEdit && (
            <button type="button" className="text-sm font-bold text-mute hover:text-bone" onClick={() => call.patch(`/business/teams/${id}`, { archived: !team.archived }).then(reload)}>
              {team.archived ? 'Reactivate team' : 'Archive team'}
            </button>
          )
        }
      >
        <p className="mb-4 text-xs text-mute">We only need what goes on the kit: a name (or initials), number and size. Please don't add other personal details, especially for young players.</p>
        {message && (
          <div className="mb-4">
            <Notice tone={message.tone}>{message.text}</Notice>
          </div>
        )}
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-widest text-mute">
            <tr>
              <th className="py-2">Name</th>
              <th className="py-2">No.</th>
              <th className="py-2">Size</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {team.members.map((m) => (
              <tr key={m.id} className="border-t border-line">
                <td className="py-2">{m.name}</td>
                <td className="py-2">{m.number ?? '–'}</td>
                <td className="py-2">{m.size ?? '–'}</td>
                <td className="py-2 text-right">
                  {canEdit && (
                    <button type="button" className="text-mute hover:text-red-300" aria-label={`Remove ${m.name}`} onClick={() => call.del(`/business/teams/${id}/members/${m.id}`).then(reload)}>
                      <Trash2 size={14} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {team.members.length === 0 && (
              <tr>
                <td colSpan={4} className="py-3 text-mute">
                  No players yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {canEdit && !team.archived && (
          <>
            <form onSubmit={add} className="mt-4 grid gap-2 sm:grid-cols-[2fr_1fr_2fr_auto]">
              <input className="input" placeholder="Name" value={row.name} onChange={(e) => setRow((r) => ({ ...r, name: e.target.value }))} aria-label="Player name" />
              <input className="input" placeholder="No." inputMode="numeric" value={row.number} onChange={(e) => setRow((r) => ({ ...r, number: e.target.value.replace(/\D/g, '').slice(0, 3) }))} aria-label="Shirt number" />
              <input className="input" placeholder="Size" value={row.size} onChange={(e) => setRow((r) => ({ ...r, size: e.target.value }))} aria-label="Size" />
              <button type="submit" className="btn btn-primary" disabled={!row.name.trim()}>
                <span>Add</span>
              </button>
            </form>
            <div className="mt-4 flex flex-wrap gap-4 text-sm">
              <button type="button" onClick={template} className="font-bold text-blaze hover:underline">
                Download template
              </button>
              <button type="button" onClick={() => file.current?.click()} className="inline-flex items-center gap-1 font-bold text-blaze hover:underline">
                <Upload size={14} /> Import from spreadsheet (CSV)
              </button>
              <input ref={file} type="file" accept=".csv,text/csv" className="hidden" onChange={importFile} />
            </div>
          </>
        )}
      </Panel>
    </div>
  )
}

// ─── Bulk requests ───
function Requests({ role }) {
  const [params, setParams] = useSearchParams()
  const editId = params.get('edit')
  const isNew = params.get('new') === '1'
  const { data, reload } = useResource(() => call.get('/business/requests'))
  const canEdit = MANAGERS.includes(role)
  if ((isNew || editId) && canEdit) return <RequestEditor id={editId} onDone={() => setParams({}) || reload()} />
  return (
    <Panel
      title="Bulk requests"
      description="Tell us what you need in each size. We'll reply with a quote; nothing is ordered until you accept it."
      actions={
        canEdit && (
          <button type="button" className="btn btn-primary !px-4 !py-2" onClick={() => setParams({ new: '1' })}>
            <span className="flex items-center gap-2">
              <Plus size={15} /> New request
            </span>
          </button>
        )
      }
    >
      {!data ? null : data.requests.length === 0 ? (
        <p className="text-sm text-mute">No requests yet.</p>
      ) : (
        <ul className="divide-y divide-line text-sm">
          {data.requests.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="font-bold">{r.reference}</span>
              <span className="text-mute">
                {r.team?.name ?? 'No team'} · {r.lines.reduce((n, l) => n + l.quantity, 0)} items · {date(r.createdAt)}
              </span>
              <Badge status={r.status === 'QUOTED' ? 'QUOTED_REQ' : r.status} label={r.status === 'SUBMITTED' ? 'Sent to us' : undefined} tone={r.status === 'SUBMITTED' ? 'blue' : undefined} />
              {r.status === 'DRAFT' && canEdit && (
                <button type="button" className="ml-auto font-bold text-blaze hover:underline" onClick={() => setParams({ edit: r.id })}>
                  Continue
                </button>
              )}
              {r.quotes.length > 0 && (
                <Link to="/business/quotes" className="ml-auto font-bold text-blaze hover:underline">
                  See quote
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

const BLANK_LINE = { description: '', colour: '', size: '', quantity: 1 }

function RequestEditor({ id, onDone }) {
  const { data: teams } = useResource(() => call.get('/business/teams'))
  const [form, setForm] = useState({ teamId: '', requestedDate: '', notes: '', lines: [{ ...BLANK_LINE }] })
  const [state, setState] = useState({ busy: false, error: '' })
  const [loaded, setLoaded] = useState(!id)

  useEffect(() => {
    if (!id) return
    call.get(`/business/requests/${id}`).then(({ request: r }) => {
      setForm({ teamId: r.teamId ?? '', requestedDate: r.requestedDate ? r.requestedDate.slice(0, 10) : '', notes: r.notes ?? '', lines: r.lines.length ? r.lines : [{ ...BLANK_LINE }] })
      setLoaded(true)
    })
  }, [id])

  const setLine = (i, k, v) => setForm((f) => ({ ...f, lines: f.lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)) }))
  const total = form.lines.reduce((n, l) => n + (Number(l.quantity) || 0), 0)

  async function save(submit) {
    setState({ busy: true, error: '' })
    const body = { teamId: form.teamId || null, requestedDate: isoDate(form.requestedDate), notes: form.notes || null, lines: form.lines.filter((l) => l.description.trim()).map((l) => ({ ...l, colour: l.colour || null, size: l.size || null, quantity: Number(l.quantity) })) }
    try {
      const saved = id ? await call.patch(`/business/requests/${id}`, body) : await call.post('/business/requests', body)
      if (submit) await call.post(`/business/requests/${saved.request.id}/submit`)
      onDone()
    } catch (err) {
      setState({ busy: false, error: firstError(err) })
    }
  }

  if (!loaded) return null
  return (
    <Panel title={id ? 'Edit request' : 'New bulk request'} description="Save as a draft any time. Once sent, it can't be changed (contact us instead).">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Team (optional)">
          <select className="input" value={form.teamId} onChange={(e) => setForm((f) => ({ ...f, teamId: e.target.value }))}>
            <option value="">No team</option>
            {(teams?.teams ?? []).filter((t) => !t.archived).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Needed by (optional)" hint="A request, not a guaranteed date. We'll confirm timings with the quote.">
          <input className="input" type="date" value={form.requestedDate} onChange={(e) => setForm((f) => ({ ...f, requestedDate: e.target.value }))} />
        </Field>
      </div>
      <p className="mb-2 mt-6 text-xs font-bold uppercase tracking-widest text-mute">What you need</p>
      <div className="space-y-2">
        {form.lines.map((l, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[3fr_1.5fr_1.5fr_1fr_auto]">
            <input className="input" placeholder="Item, e.g. Football shirt" value={l.description} onChange={(e) => setLine(i, 'description', e.target.value)} aria-label={`Line ${i + 1} item`} />
            <input className="input" placeholder="Colour" value={l.colour ?? ''} onChange={(e) => setLine(i, 'colour', e.target.value)} aria-label={`Line ${i + 1} colour`} />
            <input className="input" placeholder="Size" value={l.size ?? ''} onChange={(e) => setLine(i, 'size', e.target.value)} aria-label={`Line ${i + 1} size`} />
            <input className="input" type="number" min="1" value={l.quantity} onChange={(e) => setLine(i, 'quantity', e.target.value)} aria-label={`Line ${i + 1} quantity`} />
            <button type="button" className="px-2 text-mute hover:text-red-300" aria-label={`Remove line ${i + 1}`} onClick={() => setForm((f) => ({ ...f, lines: f.lines.length > 1 ? f.lines.filter((_, j) => j !== i) : [{ ...BLANK_LINE }] }))}>
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
      <button type="button" className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-blaze hover:underline" onClick={() => setForm((f) => ({ ...f, lines: [...f.lines, { ...BLANK_LINE }] }))}>
        <Plus size={14} /> Add a line
      </button>
      <p className="mt-2 text-sm text-mute">{total} items in total</p>
      <Field label="Notes (optional)" className="mt-4">
        <textarea className="input min-h-20" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
      </Field>
      {state.error && (
        <div className="mt-4">
          <Notice tone="error">{state.error}</Notice>
        </div>
      )}
      <div className="mt-6 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" disabled={state.busy} onClick={() => save(true)}>
          <span>Send to Mako</span>
        </button>
        <button type="button" className="btn btn-ghost" disabled={state.busy} onClick={() => save(false)}>
          <span>Save draft</span>
        </button>
        <button type="button" className="btn btn-ghost" onClick={onDone}>
          <span>Cancel</span>
        </button>
      </div>
    </Panel>
  )
}

// ─── Quotes ───
export function QuoteCard({ quote, canRespond, respondUrl, onDone }) {
  const [note, setNote] = useState('')
  const [state, setState] = useState({ busy: false, error: '', done: '' })
  const navigate = useNavigate()
  const { confirm } = useDialog()
  const open = quote.status === 'ISSUED'

  async function respond(action) {
    if (action === 'accept' && !(await confirm({ title: `Accept quote ${quote.number}?`, text: `This accepts the quote for ${formatPrice(quote.totalPence)} and creates an order.`, confirmLabel: 'Accept quote' }))) return
    setState({ busy: true, error: '', done: '' })
    try {
      const res = await call.post(respondUrl, { action, note: note || null })
      setState({ busy: false, error: '', done: res.orderNumber ? `Accepted. Your order number is ${res.orderNumber}.` : 'Thanks, we have your reply.' })
      onDone?.()
      if (res.orderNumber && respondUrl.startsWith('/business')) navigate('/business/orders')
    } catch (err) {
      setState({ busy: false, error: firstError(err), done: '' })
    }
  }

  return (
    <article className="rounded-2xl border border-line bg-ink p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-display text-2xl uppercase">
          {quote.number} <span className="text-base text-mute">v{quote.version}</span>
        </h3>
        <Badge status={quote.status === 'CONVERTED' ? 'CONVERTED' : quote.status} />
        <span className="ml-auto text-sm text-mute">{quote.expiresAt && (open ? `Valid until ${date(quote.expiresAt)}` : `Issued ${date(quote.issuedAt)}`)}</span>
        {respondUrl && (
          <a href={`/api${respondUrl.replace(/\/respond$/, '/pdf')}`} download className="text-sm font-bold text-blaze hover:underline">
            PDF
          </a>
        )}
      </div>
      <table className="mt-4 w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-widest text-mute">
          <tr>
            <th className="py-1">Item</th>
            <th className="py-1">Qty</th>
            <th className="py-1 text-right">Each</th>
            <th className="py-1 text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {quote.lines.map((l, i) => (
            <tr key={i} className="border-t border-line">
              <td className="py-2">
                {l.description}
                <span className="block text-xs text-mute">{[l.colour, l.size].filter(Boolean).join(' · ')}</span>
              </td>
              <td className="py-2">{l.quantity}</td>
              <td className="py-2 text-right">{formatPrice(l.unitPricePence)}</td>
              <td className="py-2 text-right">{formatPrice(l.unitPricePence * l.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="ml-auto mt-3 w-60 space-y-1 text-sm">
        {quote.discountPence > 0 && (
          <div className="flex justify-between text-blaze">
            <dt>Discount</dt>
            <dd>−{formatPrice(quote.discountPence)}</dd>
          </div>
        )}
        <div className="flex justify-between text-mute">
          <dt>Delivery</dt>
          <dd>{quote.shippingPence ? formatPrice(quote.shippingPence) : 'Included'}</dd>
        </div>
        <div className="flex justify-between font-bold">
          <dt>Total</dt>
          <dd>{formatPrice(quote.totalPence)}</dd>
        </div>
      </dl>
      {quote.notes && <p className="mt-3 whitespace-pre-line text-sm text-bone/85">{quote.notes}</p>}
      {quote.terms && <p className="mt-2 whitespace-pre-line text-xs text-mute">{quote.terms}</p>}
      {quote.orderNumber && <p className="mt-3 text-sm font-bold text-emerald-300">Order {quote.orderNumber}</p>}
      {state.done && <div className="mt-3"><Notice tone="success">{state.done}</Notice></div>}
      {state.error && <div className="mt-3"><Notice tone="error">{state.error}</Notice></div>}
      {open && canRespond && !state.done && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <textarea className="input min-h-16" placeholder="Note or purchase order number (needed if you ask for changes)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} aria-label="Note" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" disabled={state.busy} onClick={() => respond('accept')}>
              <span>Accept quote</span>
            </button>
            <button type="button" className="btn btn-ghost" disabled={state.busy} onClick={() => respond('revise')}>
              <span>Ask for changes</span>
            </button>
            <button type="button" className="btn btn-ghost" disabled={state.busy} onClick={() => respond('reject')}>
              <span>Decline</span>
            </button>
          </div>
        </div>
      )}
    </article>
  )
}

function Quotes({ role }) {
  const { data, reload } = useResource(() => call.get('/business/quotes'))
  const canRespond = ['ORG_ADMIN', 'BUYER'].includes(role)
  return (
    <Panel title="Quotes" description={canRespond ? 'Accepting a quote creates an order. We will confirm payment and delivery with you.' : 'Only account admins and buyers can accept quotes.'}>
      {!data ? null : data.quotes.length === 0 ? (
        <p className="text-sm text-mute">No quotes yet. Send us a bulk request or a Kit Builder design to get one.</p>
      ) : (
        <div className="space-y-4">
          {data.quotes.map((q) => (
            <QuoteCard key={q.id} quote={q} canRespond={canRespond} respondUrl={`/business/quotes/${q.id}/respond`} onDone={reload} />
          ))}
        </div>
      )}
    </Panel>
  )
}

// ─── Orders ───
function Orders() {
  const { data } = useResource(() => call.get('/business/orders'))
  return (
    <Panel title="Orders">
      {!data ? null : data.orders.length === 0 ? (
        <p className="text-sm text-mute">No orders yet.</p>
      ) : (
        <ul className="space-y-3">
          {data.orders.map((o) => (
            <li key={o.orderNumber} className="rounded-xl border border-line bg-ink p-4 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-bold">{o.orderNumber}</span>
                <span className="text-mute">{date(o.createdAt)}</span>
                {o.quote && <span className="text-mute">from quote {o.quote.number}</span>}
                <Badge status={o.paymentStatus} />
                <Badge status={o.shipmentStatus} />
                <span className="ml-auto font-bold">{formatPrice(o.totalPence)}</span>
                <a href={`/api/business/orders/${o.orderNumber}/invoice.pdf`} download className="font-bold text-blaze hover:underline">
                  Invoice
                </a>
              </div>
              {o.shipments.map((s, i) => (
                <p key={i} className="mt-2 text-mute">
                  Sent {date(s.shippedAt)} with {s.carrier}
                  {s.trackingNumber && ` · ${s.trackingNumber}`}
                  {s.trackingUrl && (
                    <>
                      {' · '}
                      <a href={s.trackingUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-blaze hover:underline">
                        Track
                      </a>
                    </>
                  )}
                </p>
              ))}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

// ─── People ───
function Members({ role }) {
  const { user } = useAuth()
  const { confirm } = useDialog()
  const { data, reload } = useResource(() => call.get('/business/members'))
  const [invite, setInvite] = useState({ email: '', role: 'BUYER' })
  const [message, setMessage] = useState(null)
  const isAdmin = role === 'ORG_ADMIN'

  async function send(e) {
    e.preventDefault()
    setMessage(null)
    try {
      const res = await call.post('/business/invitations', invite)
      setMessage(res.inviteUrl ? { tone: 'warn', text: `Email isn't set up yet, so send this link yourself (valid 7 days): ${res.inviteUrl}` } : { tone: 'success', text: `Invitation sent to ${invite.email}.` })
      setInvite({ email: '', role: 'BUYER' })
      reload()
    } catch (err) {
      setMessage({ tone: 'error', text: firstError(err) })
    }
  }

  async function run(fn) {
    setMessage(null)
    try {
      await fn()
      reload()
    } catch (err) {
      setMessage({ tone: 'error', text: firstError(err) })
    }
  }

  return (
    <div className="space-y-6">
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      <Panel title="People" description="Account admins manage people and details. Buyers can accept quotes. Team managers look after teams and requests. Finance can see orders and spend.">
        <ul className="divide-y divide-line text-sm">
          {(data?.members ?? []).map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="font-bold">
                {m.user.name} {m.user.id === user.id && <span className="font-normal text-mute">(you)</span>}
              </span>
              <span className="text-mute">{m.user.email}</span>
              <span className="ml-auto">
                {isAdmin ? (
                  <select className="input !w-auto !py-1.5" value={m.role} onChange={(e) => run(() => call.patch(`/business/members/${m.id}`, { role: e.target.value }))} aria-label={`Role for ${m.user.name}`}>
                    {Object.entries(ROLE_NAMES).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Badge label={ROLE_NAMES[m.role]} tone="grey" />
                )}
              </span>
              {isAdmin && m.user.id !== user.id && (
                <button type="button" className="text-mute hover:text-red-300" onClick={async () => (await confirm({ title: `Remove ${m.user.name}?`, text: 'They will lose access to your club account.', confirmLabel: 'Remove', danger: true })) && run(() => call.del(`/business/members/${m.id}`))} aria-label={`Remove ${m.user.name}`}>
                  <Trash2 size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
        {data?.invitations?.length > 0 && (
          <p className="mt-3 text-xs text-mute">
            Waiting to join: {data.invitations.map((i) => `${i.email} (${ROLE_NAMES[i.role]})`).join(', ')}
          </p>
        )}
      </Panel>
      {isAdmin && (
        <Panel title="Invite someone">
          <form onSubmit={send} className="grid gap-2 sm:grid-cols-[2fr_1fr_auto]">
            <input className="input" type="email" placeholder="Their email" value={invite.email} onChange={(e) => setInvite((i) => ({ ...i, email: e.target.value }))} aria-label="Email to invite" />
            <select className="input" value={invite.role} onChange={(e) => setInvite((i) => ({ ...i, role: e.target.value }))} aria-label="Role">
              {Object.entries(ROLE_NAMES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn-primary" disabled={!invite.email}>
              <span>Send invite</span>
            </button>
          </form>
        </Panel>
      )}
    </div>
  )
}

/** /business/join?token=… — accept an invitation. */
export function BusinessJoin() {
  const { user, ready } = useAuth()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [state, setState] = useState({ busy: false, done: '', error: '' })
  useSeo({ title: 'Join a club account', noindex: true })
  if (ready && !user) return <Navigate to="/login" state={{ from: `/business/join?token=${token}` }} replace />

  async function join() {
    setState({ busy: true, done: '', error: '' })
    try {
      const { org } = await call.post('/business/join', { token })
      setState({ busy: false, done: `You've joined ${org.name}.`, error: '' })
    } catch (err) {
      setState({ busy: false, done: '', error: err.message })
    }
  }

  return (
    <Shell title="Join a club account">
      <div className="max-w-xl space-y-4">
        {state.done ? (
          <>
            <Notice tone="success">{state.done}</Notice>
            <Link to="/business" className="btn btn-primary w-fit">
              <span>Open the club account</span>
            </Link>
          </>
        ) : (
          <>
            <p className="text-mute">You've been invited to a club account. Joining links it to your login ({user?.email}).</p>
            {state.error && <Notice tone="error">{state.error}</Notice>}
            <button type="button" className="btn btn-primary w-fit" disabled={state.busy || !token} onClick={join}>
              <span>{state.busy ? 'Joining…' : 'Join'}</span>
            </button>
          </>
        )}
      </div>
    </Shell>
  )
}
