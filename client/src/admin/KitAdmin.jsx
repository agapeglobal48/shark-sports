import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { call } from '../api/client.js'
import { useResource } from '../hooks/useResource.js'
import { useAuth } from '../context/AuthContext.jsx'
import { cx } from '../lib/format.js'
import { date, dateTime } from '../lib/display.js'
import { KitFace } from '../kitbuilder/KitRender.jsx'
import { COLOURWAYS, DESIGNS, SPORTS, findDesign, findProduct, findSport } from '../kitbuilder/data.js'
import { Button, Card, EmptyState, Field, Input, PageHeader, Spinner, Textarea, Toggle, useToast } from './ui.jsx'

const firstError = (err) => Object.values(err.errors ?? {}).find((v) => typeof v === 'string') ?? err.message
const label = (s) => s.toLowerCase().replace(/_/g, ' ')

// ─── Requests ────────────────────────────────────────────

export function KitRequests() {
  const [status, setStatus] = useState('SUBMITTED')
  const { data } = useResource(() => call.get('/admin/kit/requests', { status: status || undefined }), [status])
  return (
    <>
      <PageHeader title="Kit requests" subtitle="Designs customers have sent from the Kit Builder. Check the artwork and sizes, then send a quote." />
      <div className="mb-6 flex flex-wrap gap-1 rounded-xl border border-line bg-coal p-1">
        {[
          ['SUBMITTED', 'New'],
          ['UNDER_REVIEW', 'Reviewing'],
          ['CHANGES_REQUESTED', 'Waiting for customer'],
          ['ARTWORK_APPROVED', 'Ready to quote'],
          ['QUOTED', 'Quoted'],
          ['', 'All'],
        ].map(([v, l]) => (
          <button key={v} type="button" onClick={() => setStatus(v)} className={cx('rounded-lg px-3 py-1.5 text-sm font-bold', status === v ? 'bg-blaze text-ink' : 'text-bone/70 hover:text-bone')}>
            {l}
          </button>
        ))}
      </div>
      {!data ? (
        <Spinner />
      ) : data.requests.length === 0 ? (
        <EmptyState title="Nothing here" text="No kit requests with this status." />
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-coal">
          {data.requests.map((r) => (
            <li key={r.id}>
              <Link to={`/admin/kit-requests/${r.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm hover:bg-steel/50">
                <span className="font-bold">{r.reference}</span>
                <span>{r.name}</span>
                <span className="text-mute">
                  {r.org?.name ?? r.contactName ?? r.user.email} · {r.sport} / {r.product} · v{r.version} · {r._count.artwork} file(s)
                </span>
                <span className="ml-auto text-mute">sent {date(r.submittedAt)}</span>
                <span className="rounded-full bg-bone/10 px-2.5 py-1 text-[11px] font-bold uppercase">{label(r.status)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export function KitRequestDetail() {
  const { id } = useParams()
  const toast = useToast()
  const { can } = useAuth()
  const { data, reload } = useResource(() => call.get(`/admin/kit/requests/${id}`), [id])
  const [message, setMessage] = useState('')
  const [internal, setInternal] = useState(false)
  const [notes, setNotes] = useState({})
  const d = data?.request
  if (!d) return <Spinner />

  const sport = findSport(d.sport)
  const product = findProduct(sport, d.product)
  const design = findDesign(d.design)
  const kit = product && design ? { garment: product.garment, pattern: design.pattern, ...d.config } : null
  const players = (d.config.players ?? []).filter((p) => p.name || p.number || p.size)
  const sizes = players.reduce((m, p) => m.set(p.size || '(no size)', (m.get(p.size || '(no size)') ?? 0) + 1), new Map())

  async function run(fn, done) {
    try {
      await fn()
      if (done) toast(done)
      setMessage('')
      reload()
    } catch (err) {
      toast(firstError(err), 'error')
    }
  }
  const status = (s) => run(() => call.post(`/admin/kit/requests/${id}/status`, { status: s, message: message || null }), `Moved to ${label(s)}. The customer has been emailed.`)

  return (
    <>
      <Link to="/admin/kit-requests" className="mb-4 inline-flex items-center gap-1.5 text-sm text-mute hover:text-bone">
        <ArrowLeft size={16} /> Kit requests
      </Link>
      <PageHeader
        title={`${d.reference} · ${d.name}`}
        subtitle={`Version ${d.version} · ${d.org?.name ? `${d.org.name} · ` : ''}${d.contactName ?? d.user.name} (${d.contactEmail ?? d.user.email}${d.contactPhone ? `, ${d.contactPhone}` : ''})`}
        actions={<span className="rounded-full bg-blaze/15 px-3 py-1 text-xs font-bold uppercase text-blaze">{label(d.status)}</span>}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card title="Design" description={`${sport?.name ?? d.sport} · ${product?.name ?? d.product} · ${design?.name ?? d.design} · ${d.colourway}`}>
            {kit ? (
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-ink p-3">
                <KitFace kit={kit} className="aspect-[400/440] w-full" label="Front" />
                <KitFace kit={kit} side="back" className="aspect-[400/440] w-full" label="Back" />
              </div>
            ) : (
              <p className="text-sm text-mute">This item is no longer in the Kit Builder, so it can't be drawn. The saved details are below.</p>
            )}
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              {[
                ['Main colour', d.config.primary],
                ['Pattern colour', d.config.secondary],
                ['Trim', d.config.trim],
                ['Text colour', d.config.textColor],
                ['Outline', d.config.outlineColor],
                ['Front sponsor', d.config.sponsorFront],
                ['Back text', [d.config.backUpper, d.config.backLower].filter(Boolean).join(' / ')],
                ['Sleeves', `${d.config.sleeveRight ?? 'none'} / ${d.config.sleeveLeft ?? 'none'}`],
                ['Logo position', d.config.placedLogo != null ? `${d.config.logoPlace ?? 'left'}, size ${d.config.logoSize ?? 56}` : 'no logo'],
                ['Needed by', d.requestedDate ? date(d.requestedDate) : '–'],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-mute">{k}</dt>
                    <dd className="flex items-center gap-2">
                      {/^#[0-9a-f]{6}$/i.test(v) && <span className="h-3 w-3 rounded-full border border-line" style={{ background: v }} />}
                      {v}
                    </dd>
                  </div>
                ))}
            </dl>
            {d.notes && <p className="mt-3 text-sm">Customer notes: “{d.notes}”</p>}
          </Card>

          <Card title="Roster and sizes" description={`${players.length} items`}>
            <ul className="mb-3 flex flex-wrap gap-2 text-sm">
              {[...sizes].map(([s, n]) => (
                <li key={s} className="rounded-full bg-steel px-3 py-1">
                  {s}: <strong>{n}</strong>
                </li>
              ))}
            </ul>
            <table className="w-full text-left text-sm">
              <tbody>
                {players.map((p, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="py-1">{p.number || '–'}</td>
                    <td className="py-1">{p.name || '–'}</td>
                    <td className="py-1 text-mute">{p.size || 'no size'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Artwork" description="Original files as uploaded. Approve each one before approving the request.">
            {d.artwork.length === 0 ? (
              <p className="text-sm text-mute">No files uploaded.</p>
            ) : (
              <ul className="space-y-3">
                {d.artwork.map((a) => (
                  <li key={a.id} className="rounded-xl border border-line bg-ink p-3 text-sm">
                    <div className="flex flex-wrap items-center gap-3">
                      {a.previewable && <img src={a.url} alt="" className="h-14 w-14 rounded bg-white object-contain p-1" />}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold">{a.filename}</span>
                        <span className="text-xs text-mute">
                          {a.mimeType} · {(a.bytes / 1024).toFixed(0)} KB{a.width && ` · ${a.width}×${a.height}px`}
                        </span>
                      </span>
                      <a href={a.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-blaze hover:underline">
                        Open original <ExternalLink size={12} />
                      </a>
                      <span className="rounded-full bg-bone/10 px-2 py-0.5 text-[11px] font-bold uppercase">{label(a.status)}</span>
                    </div>
                    {a.reviewNote && <p className="mt-1 text-xs text-mute">{a.reviewNote}</p>}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Input className="min-w-40 flex-1 !py-1.5" placeholder="Reason (needed to reject)" value={notes[a.id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [a.id]: e.target.value }))} aria-label={`Note for ${a.filename}`} />
                      <Button size="sm" variant="primary" onClick={() => run(() => call.patch(`/admin/kit/requests/${id}/artwork/${a.id}`, { status: 'APPROVED', reviewNote: notes[a.id] || null }), 'Artwork approved')}>
                        Approve
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => run(() => call.patch(`/admin/kit/requests/${id}/artwork/${a.id}`, { status: 'REJECTED', reviewNote: notes[a.id] || null }), 'Artwork rejected')}>
                        Reject
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Next step">
            <Field label="Message to the customer" hint="Required when asking for changes or declining. Sent by email.">
              <Textarea value={message} onChange={(e) => setMessage(e.target.value)} className="min-h-20" />
            </Field>
            <div className="mt-3 flex flex-wrap gap-2">
              {d.status === 'SUBMITTED' && <Button onClick={() => status('UNDER_REVIEW')}>Start review</Button>}
              {['UNDER_REVIEW'].includes(d.status) && (
                <Button variant="primary" onClick={() => status('ARTWORK_APPROVED')}>
                  Approve artwork and design
                </Button>
              )}
              {['SUBMITTED', 'UNDER_REVIEW', 'ARTWORK_APPROVED', 'QUOTED'].includes(d.status) && <Button onClick={() => status('CHANGES_REQUESTED')}>Ask for changes</Button>}
              {['ARTWORK_APPROVED', 'UNDER_REVIEW'].includes(d.status) && can('quotes.manage') && (
                <Link to={`/admin/quotes/new?kit=${d.id}`}>
                  <Button variant="primary">Make quote</Button>
                </Link>
              )}
              {!['CONVERTED', 'REJECTED', 'WITHDRAWN'].includes(d.status) && (
                <Button variant="danger" onClick={() => status('REJECTED')}>
                  Decline
                </Button>
              )}
            </div>
            {d.quotes.length > 0 && (
              <p className="mt-3 text-sm">
                Quotes:{' '}
                {d.quotes.map((q) => (
                  <Link key={q.id} to={`/admin/quotes/${q.id}`} className="mr-3 text-blaze hover:underline">
                    {q.number} v{q.version} ({label(q.status)})
                  </Link>
                ))}
              </p>
            )}
          </Card>

          <Card title="History and messages">
            <ol className="max-h-96 space-y-2 overflow-y-auto">
              {d.activity.map((a) => (
                <li key={a.id} className={cx('rounded-lg border p-2 text-sm', a.internal ? 'border-amber-400/30 bg-amber-400/5' : a.isStaff ? 'border-blaze/30' : 'border-line')}>
                  <p className="text-xs text-mute">
                    {a.actorName ?? 'Customer'} · {dateTime(a.createdAt)}
                    {a.toStatus && ` · ${label(a.fromStatus ?? '')} → ${label(a.toStatus)}`}
                    {a.internal && ' · staff only'}
                  </p>
                  {a.message && <p className="whitespace-pre-line">{a.message}</p>}
                </li>
              ))}
            </ol>
            <form
              className="mt-3 space-y-2"
              onSubmit={(e) => {
                e.preventDefault()
                run(() => call.post(`/admin/kit/requests/${id}/messages`, { message, internal }), internal ? 'Note added' : 'Message sent')
              }}
            >
              <Textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Message or note" className="min-h-16" />
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} className="accent-[var(--color-blaze)]" /> Staff-only note
                </label>
                <Button type="submit" size="sm" disabled={message.trim().length < 2}>
                  {internal ? 'Add note' : 'Send to customer'}
                </Button>
              </div>
            </form>
          </Card>

          {d.versions.length > 1 && (
            <Card title="Versions" description="Each time the customer sends the design, that version is kept unchanged.">
              <ul className="text-sm">
                {d.versions.map((v) => (
                  <li key={v.id} className="text-mute">
                    Version {v.version} · {dateTime(v.createdAt)}
                    {v.options?.minQuantity && ` · minimum then ${v.options.minQuantity}`}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  )
}

// ─── Settings ────────────────────────────────────────────

export function KitSettings() {
  const toast = useToast()
  const { data, reload } = useResource(() => call.get('/admin/kit/options'))
  const map = new Map((data?.options ?? []).map((o) => [`${o.kind}:${o.key}`, o]))
  const get = (kind, key) => map.get(`${kind}:${key}`) ?? { isActive: true }

  async function save(kind, key, patch) {
    try {
      await call.put('/admin/kit/options', { kind, key, ...patch })
      reload()
    } catch (err) {
      toast(firstError(err), 'error')
    }
  }

  if (!data) return <Spinner />
  return (
    <>
      <PageHeader title="Kit Builder settings" subtitle="Switch things off to hide them from the Kit Builder, and set minimums and guide prices per item. Designs already sent keep the settings they were sent with." />
      <div className="space-y-6">
        {SPORTS.map((s) => (
          <Card key={s.slug} title={s.name} actions={<Toggle checked={get('SPORT', s.slug).isActive} onChange={(on) => save('SPORT', s.slug, { isActive: on })} label={get('SPORT', s.slug).isActive ? 'Shown' : 'Hidden'} />}>
            <ul className="divide-y divide-line">
              {s.products.map((p) => (
                <ProductRow key={p.slug} name={p.name} option={get('PRODUCT', `${s.slug}/${p.slug}`)} onSave={(patch) => save('PRODUCT', `${s.slug}/${p.slug}`, patch)} />
              ))}
            </ul>
          </Card>
        ))}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Designs">
            <ul className="grid grid-cols-2 gap-2">
              {DESIGNS.map((d) => (
                <li key={d.slug}>
                  <Toggle checked={get('DESIGN', d.slug).isActive} onChange={(on) => save('DESIGN', d.slug, { isActive: on })} label={d.only ? `${d.name} (cricket)` : d.name} />
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Colourways">
            <ul className="grid grid-cols-2 gap-2">
              {COLOURWAYS.map((c) => (
                <li key={c.slug}>
                  <Toggle checked={get('COLOURWAY', c.slug).isActive} onChange={(on) => save('COLOURWAY', c.slug, { isActive: on })} label={c.only ? `${c.name} (cricket)` : c.name} />
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  )
}

function ProductRow({ name, option, onSave }) {
  const [min, setMin] = useState(option.minQuantity ?? '')
  const [price, setPrice] = useState(option.priceFromPence != null ? (option.priceFromPence / 100).toFixed(2) : '')
  const [lead, setLead] = useState(option.leadTimeNote ?? '')
  const changed = String(min) !== String(option.minQuantity ?? '') || price !== (option.priceFromPence != null ? (option.priceFromPence / 100).toFixed(2) : '') || lead !== (option.leadTimeNote ?? '')
  return (
    <li className="grid items-center gap-2 py-3 md:grid-cols-[1.5fr_auto_0.8fr_0.8fr_2fr_auto]">
      <span className="font-bold">{name}</span>
      <Toggle checked={option.isActive} onChange={(on) => onSave({ isActive: on })} />
      <Input value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ''))} placeholder="Min qty" aria-label={`${name} minimum quantity`} />
      <Input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="From £" inputMode="decimal" aria-label={`${name} guide price`} />
      <Input value={lead} onChange={(e) => setLead(e.target.value)} placeholder="Timing note, e.g. Usually 3–4 weeks" maxLength={120} aria-label={`${name} timing note`} />
      {changed ? (
        <Button size="sm" variant="primary" onClick={() => onSave({ minQuantity: min === '' ? null : Number(min), priceFromPence: price === '' ? null : Math.round(Number(price) * 100), leadTimeNote: lead || null })}>
          Save
        </Button>
      ) : (
        <span />
      )}
    </li>
  )
}
