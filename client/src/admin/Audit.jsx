import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import { adminApi } from '../api/client.js'
import { useApi } from '../hooks/useApi.js'
import { cx } from '../lib/format.js'
import { Button, Card, EmptyState, Input, PageHeader, Select, Spinner } from './ui.jsx'

const dateTime = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })

export default function Audit() {
  const [params, setParams] = useSearchParams()
  const query = Object.fromEntries(['search', 'entityType', 'actor', 'from', 'to', 'page'].map((k) => [k, params.get(k) || undefined]))
  const { data, loading, error } = useApi(() => adminApi.audit(query), JSON.stringify(query))
  const [open, setOpen] = useState(null)

  function update(changes) {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) v ? next.set(k, v) : next.delete(k)
    if (!('page' in changes)) next.delete('page')
    setParams(next)
  }

  return (
    <>
      <PageHeader title="Audit log" subtitle="Every change made in the admin: who, what and when. Entries can't be edited or deleted." />
      <Card>
        <div className="grid gap-2 md:grid-cols-5">
          <Input defaultValue={query.search} placeholder="Search…" aria-label="Search" onKeyDown={(e) => e.key === 'Enter' && update({ search: e.target.value.trim() })} onBlur={(e) => e.target.value.trim() !== (query.search ?? '') && update({ search: e.target.value.trim() })} />
          <Select value={query.entityType ?? ''} onChange={(e) => update({ entityType: e.target.value })} aria-label="Type">
            <option value="">All types</option>
            {(data?.entityTypes ?? []).map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
          <Input defaultValue={query.actor} placeholder="Staff email" aria-label="Staff email" onKeyDown={(e) => e.key === 'Enter' && update({ actor: e.target.value.trim() })} onBlur={(e) => e.target.value.trim() !== (query.actor ?? '') && update({ actor: e.target.value.trim() })} />
          <Input type="date" value={query.from ?? ''} onChange={(e) => update({ from: e.target.value })} aria-label="From" />
          <Input type="date" value={query.to ?? ''} onChange={(e) => update({ to: e.target.value })} aria-label="To" />
        </div>
      </Card>

      <div className="mt-6">
        {error ? (
          <p className="text-red-400">{error.message}</p>
        ) : loading && !data ? (
          <Spinner />
        ) : data.events.length === 0 ? (
          <EmptyState title="Nothing found" text="No changes match these filters." />
        ) : (
          <ul className={cx('divide-y divide-line rounded-2xl border border-line bg-coal', loading && 'opacity-60')}>
            {data.events.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => setOpen(open === e.id ? null : e.id)} aria-expanded={open === e.id} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-steel/50">
                  <span className="w-44 shrink-0 text-xs text-mute">{dateTime.format(new Date(e.createdAt))}</span>
                  <span className="w-48 shrink-0 truncate text-xs font-bold">{e.actorEmail ?? 'System'}</span>
                  <span className="min-w-0 flex-1 text-sm">{e.summary}</span>
                  {(e.before || e.after) && <ChevronDown size={16} className={cx('shrink-0 text-mute transition-transform', open === e.id && 'rotate-180')} />}
                </button>
                {open === e.id && (e.before || e.after) && (
                  <div className="grid gap-3 border-t border-line px-4 py-3 md:grid-cols-2">
                    {e.before && <JsonBox title="Before" value={e.before} />}
                    {e.after && <JsonBox title="After" value={e.after} />}
                    <p className="text-xs text-mute md:col-span-2">
                      {e.action} · {e.entityType} {e.entityId} {e.ip && `· IP ${e.ip}`}
                    </p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {data?.pagination.pages > 1 && (
          <div className="mt-4 flex items-center justify-center gap-3 text-sm">
            <Button size="sm" disabled={data.pagination.page <= 1} onClick={() => update({ page: String(data.pagination.page - 1) })}>
              Newer
            </Button>
            <span className="text-mute">
              Page {data.pagination.page} of {data.pagination.pages}
            </span>
            <Button size="sm" disabled={data.pagination.page >= data.pagination.pages} onClick={() => update({ page: String(data.pagination.page + 1) })}>
              Older
            </Button>
          </div>
        )}
      </div>
    </>
  )
}

function JsonBox({ title, value }) {
  return (
    <div>
      <p className="mb-1 text-xs font-bold uppercase tracking-widest text-mute">{title}</p>
      <pre className="max-h-64 overflow-auto rounded-lg bg-ink p-3 text-xs text-bone/80">{JSON.stringify(value, null, 2)}</pre>
    </div>
  )
}
