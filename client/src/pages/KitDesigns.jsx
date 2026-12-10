import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, FileText, Pencil, Send } from 'lucide-react'
import { call } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useResource } from '../hooks/useResource.js'
import { useSeo } from '../hooks/useSeo.js'
import { cx } from '../lib/format.js'
import { date, dateTime, isoDate } from '../lib/display.js'
import { KitFace } from '../kitbuilder/KitRender.jsx'
import { findColourway, findDesign, findProduct, findSport, kitPath } from '../kitbuilder/data.js'
import { Badge, Field, Notice, Panel } from '../components/StoreUI.jsx'
import { QuoteCard } from './Business.jsx'
import { useDialog } from '../components/Dialogs.jsx'

const EDITABLE = ['DRAFT', 'CHANGES_REQUESTED']

function names(d) {
  const sport = findSport(d.sport)
  const product = findProduct(sport, d.product)
  return { sport, product, design: findDesign(d.design), colourway: findColourway(d.colourway) }
}

function Preview({ d, className }) {
  const { product, design } = names(d)
  if (!product || !design) return <div className={cx('grid place-items-center bg-steel text-xs text-mute', className)}>No preview</div>
  return <KitFace kit={{ garment: product.garment, pattern: design.pattern, ...d.config }} className={className} label={d.name} />
}

function Frame({ children }) {
  return (
    <div className="container-x min-h-[70vh] pt-28 md:pt-36">
      <Link to="/account" className="inline-flex items-center gap-2 text-sm font-bold text-mute hover:text-bone">
        <ArrowLeft size={15} /> My account
      </Link>
      {children}
    </div>
  )
}

export default function KitDesigns() {
  const { user, ready } = useAuth()
  const { data } = useResource(() => (user ? call.get('/kit/designs') : Promise.resolve(null)), [user?.id])
  useSeo({ title: 'My kit designs', noindex: true })
  if (ready && !user) return <Navigate to="/login" state={{ from: '/account/kit' }} replace />
  const designs = data?.designs ?? []
  return (
    <Frame>
      <h1 className="mt-4 font-display text-5xl uppercase md:text-7xl">My kit designs</h1>
      <p className="mt-3 max-w-2xl text-mute">Designs saved to your account from the Kit Builder. Send one to us to get a quote; we'll review the artwork and sizes with you first.</p>
      <div className="mt-10">
        {designs.length === 0 ? (
          <Panel>
            <p className="text-mute">No designs saved yet.</p>
            <Link to="/kit-builder" className="btn btn-primary mt-4 w-fit">
              <span>Open the Kit Builder</span>
            </Link>
          </Panel>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {designs.map((d) => (
              <li key={d.id}>
                <Link to={`/account/kit/${d.id}`} className="group block rounded-2xl border border-line bg-coal p-5 hover:border-blaze">
                  <Preview d={d} className="mx-auto aspect-[400/440] w-40" />
                  <p className="mt-4 font-bold group-hover:text-blaze">{d.name}</p>
                  <p className="text-sm text-mute">
                    {d.reference} · {date(d.updatedAt)}
                  </p>
                  <div className="mt-2">
                    <Badge status={d.status} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Frame>
  )
}

export function KitDesignDetail() {
  const { id } = useParams()
  const { user, ready } = useAuth()
  const navigate = useNavigate()
  const { confirm, toast } = useDialog()
  const { data, error, reload } = useResource(() => (user ? call.get(`/kit/designs/${id}`) : Promise.resolve(null)), [id, user?.id])
  const [message, setMessage] = useState('')
  const [note, setNote] = useState(null)
  useSeo({ title: 'Kit request', noindex: true })
  if (ready && !user) return <Navigate to="/login" state={{ from: `/account/kit/${id}` }} replace />
  if (error) return <Frame><div className="mt-6"><Notice tone="error">{error.status === 404 ? "We couldn't find that design." : error.message}</Notice></div></Frame>
  if (!data) return <Frame><div className="mt-6 h-60 animate-pulse rounded-2xl bg-coal" /></Frame>

  const d = data.design
  const n = names(d)
  const editable = EDITABLE.includes(d.status)
  const players = (d.config.players ?? []).filter((p) => p.name || p.number || p.size)
  const sizeTotals = players.reduce((m, p) => m.set(p.size || 'No size yet', (m.get(p.size || 'No size yet') ?? 0) + 1), new Map())

  function edit() {
    navigate(kitPath(d.sport, d.product, d.design, d.colourway), { state: { load: d.config, accountDesignId: d.id } })
  }

  async function removeDesign() {
    const yes = await confirm({ title: 'Delete this design?', text: `“${d.name}” and its uploaded artwork will be deleted. This can't be undone.`, confirmLabel: 'Delete design', danger: true })
    if (!yes) return
    try {
      await call.del(`/kit/designs/${d.id}`)
      toast({ title: 'Design deleted', text: `“${d.name}” has been deleted.` })
      navigate('/account/kit')
    } catch (err) {
      setNote({ tone: 'error', text: err.message })
    }
  }

  async function withdraw() {
    const yes = await confirm({ title: 'Withdraw this request?', text: 'We will stop work on it and any open quote will be cancelled.', confirmLabel: 'Withdraw request', cancelLabel: 'Keep it', danger: true })
    if (yes) act(() => call.post(`/kit/designs/${d.id}/withdraw`), 'Request withdrawn.')
  }

  async function act(fn, success) {
    setNote(null)
    try {
      await fn()
      if (success) setNote({ tone: 'success', text: success })
      reload()
    } catch (err) {
      setNote({ tone: 'error', text: err.message })
    }
  }

  return (
    <Frame>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-2">
            {d.reference}
            {d.version > 0 && ` · version ${d.version}`}
          </p>
          <h1 className="font-display text-5xl uppercase md:text-6xl">{d.name}</h1>
          <p className="mt-2 text-mute">{[n.product?.name, n.design?.name, n.colourway?.name].filter(Boolean).join(' · ')}</p>
        </div>
        <Badge status={d.status} />
      </div>

      {note && (
        <div className="mt-6">
          <Notice tone={note.tone}>{note.text}</Notice>
        </div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-6">
          <Panel>
            <div className="grid grid-cols-2 gap-3">
              <Preview d={d} className="aspect-[400/440] w-full" />
              <div className="aspect-[400/440] w-full">
                {n.product && n.design && <KitFace kit={{ garment: n.product.garment, pattern: n.design.pattern, ...d.config }} side="back" label={`${d.name}, back`} />}
              </div>
            </div>
            <p className="mt-3 text-xs text-mute">The preview is a guide. Colours on screen can look different from the finished fabric and print.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {editable && (
                <button type="button" className="btn btn-primary !px-4 !py-2" onClick={edit}>
                  <span className="flex items-center gap-2">
                    <Pencil size={15} /> Edit in Kit Builder
                  </span>
                </button>
              )}
              {d.status === 'DRAFT' && (
                <button type="button" className="btn btn-ghost !px-4 !py-2" onClick={removeDesign}>
                  <span>Delete</span>
                </button>
              )}
              {!['DRAFT', 'CONVERTED', 'WITHDRAWN', 'REJECTED', 'ACCEPTED'].includes(d.status) && (
                <button type="button" className="btn btn-ghost !px-4 !py-2" onClick={withdraw}>
                  <span>Withdraw request</span>
                </button>
              )}
            </div>
          </Panel>

          <Panel title="Sizes and quantities">
            {players.length === 0 ? (
              <p className="text-sm text-mute">No players yet. Add them in Team Details in the Kit Builder.</p>
            ) : (
              <>
                <ul className="flex flex-wrap gap-2">
                  {[...sizeTotals].map(([size, count]) => (
                    <li key={size} className="rounded-full bg-steel px-3 py-1 text-sm">
                      {size}: <strong>{count}</strong>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sm text-mute">{players.length} items in total</p>
              </>
            )}
          </Panel>

          {d.artwork.length > 0 && (
            <Panel title="Artwork">
              <ul className="space-y-2 text-sm">
                {d.artwork.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-ink p-3">
                    <FileText size={16} className="text-blaze" />
                    <span className="min-w-0 flex-1 truncate">{a.filename}</span>
                    <Badge label={a.status === 'PENDING' ? 'Not checked yet' : a.status === 'APPROVED' ? 'Approved' : 'Needs replacing'} tone={a.status === 'APPROVED' ? 'green' : a.status === 'REJECTED' ? 'red' : 'grey'} />
                    {a.reviewNote && <p className="w-full text-mute">{a.reviewNote}</p>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <div className="space-y-6">
          {editable && <SubmitForm design={d} onDone={reload} />}

          {data.quotes.length > 0 && (
            <Panel title="Quotes">
              <div className="space-y-4">
                {data.quotes.map((q) => (
                  <QuoteCard key={q.id} quote={q} canRespond respondUrl={`/kit/quotes/${q.id}/respond`} onDone={reload} />
                ))}
              </div>
            </Panel>
          )}

          {d.status !== 'DRAFT' && (
            <Panel title="Updates and messages">
              <ol className="space-y-3">
                {data.activity.map((a) => (
                  <li key={a.id} className={cx('rounded-xl border p-3 text-sm', a.isStaff ? 'border-blaze/30 bg-blaze/5' : 'border-line bg-ink')}>
                    <p className="text-xs text-mute">
                      {a.actorName ?? 'You'} · {dateTime(a.createdAt)}
                      {a.toStatus && (
                        <>
                          {' · '}
                          <Badge status={a.toStatus} />
                        </>
                      )}
                    </p>
                    {a.message && <p className="mt-1 whitespace-pre-line">{a.message}</p>}
                  </li>
                ))}
              </ol>
              {!['CONVERTED', 'WITHDRAWN', 'REJECTED'].includes(d.status) && (
                <form
                  className="mt-4 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    act(() => call.post(`/kit/designs/${d.id}/messages`, { message }).then(() => setMessage('')))
                  }}
                >
                  <input className="input" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Write a message to the Mako team" aria-label="Message" maxLength={2000} />
                  <button type="submit" className="btn btn-primary !px-4" disabled={message.trim().length < 2} aria-label="Send message">
                    <Send size={16} />
                  </button>
                </form>
              )}
            </Panel>
          )}
        </div>
      </div>
    </Frame>
  )
}

function SubmitForm({ design: d, onDone }) {
  const { user } = useAuth()
  const [form, setForm] = useState({ contactName: d.contactName ?? user.name, contactEmail: d.contactEmail ?? user.email, contactPhone: d.contactPhone ?? '', requestedDate: d.requestedDate?.slice(0, 10) ?? '', notes: d.notes ?? '' })
  const [state, setState] = useState({ busy: false, checklist: [], error: '' })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    setState({ busy: true, checklist: [], error: '' })
    try {
      await call.post(`/kit/designs/${d.id}/submit`, { ...form, contactPhone: form.contactPhone || null, notes: form.notes || null, requestedDate: isoDate(form.requestedDate) })
      onDone()
    } catch (err) {
      setState({ busy: false, checklist: err.errors?.checklist ?? [], error: err.errors?.checklist ? err.message : Object.values(err.errors ?? {})[0] ?? err.message })
    }
  }

  return (
    <Panel title={d.status === 'CHANGES_REQUESTED' ? 'Send your changes' : 'Send to Mako for a quote'} description="We'll check your design, artwork and sizes, then send you a quote. Nothing is ordered until you accept it.">
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Field label="Contact name">
          <input className="input" value={form.contactName} onChange={set('contactName')} />
        </Field>
        <Field label="Contact email">
          <input className="input" type="email" value={form.contactEmail} onChange={set('contactEmail')} />
        </Field>
        <Field label="Phone (optional)">
          <input className="input" value={form.contactPhone} onChange={set('contactPhone')} />
        </Field>
        <Field label="Needed by (optional)" hint="A request, not a guaranteed date.">
          <input className="input" type="date" value={form.requestedDate} onChange={set('requestedDate')} />
        </Field>
        <Field label="Notes (optional)" className="sm:col-span-2">
          <textarea className="input min-h-20" value={form.notes} onChange={set('notes')} maxLength={2000} />
        </Field>
        {state.error && (
          <div className="sm:col-span-2">
            <Notice tone="error">
              {state.error}
              {state.checklist.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {state.checklist.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              )}
            </Notice>
          </div>
        )}
        <div className="sm:col-span-2">
          <button type="submit" className="btn btn-primary" disabled={state.busy}>
            <span>{state.busy ? 'Sending…' : 'Send to Mako'}</span>
          </button>
        </div>
      </form>
    </Panel>
  )
}
