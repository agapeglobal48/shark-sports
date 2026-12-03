import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Table2 } from 'lucide-react'
import { call } from '../api/client.js'
import { useResource } from '../hooks/useResource.js'
import { cx, formatPrice } from '../lib/format.js'
import { Button, Card, Input, Spinner } from './ui.jsx'

// Sales insight for the dashboard: KPIs, sales over time (shop vs clubs), sales by category
// and order status, for a chosen date range. Data comes from /admin/reports/sales.
//
// Colours (checked with the dataviz validator on the admin surface #0e0f11, all checks pass):
// shop = Mako cyan, one step darker for the dark surface; clubs = orange. Same entity, same colour everywhere.
const SERIES = [
  { key: 'b2cPence', label: 'Shop', color: '#0a9fb0' },
  { key: 'b2bPence', label: 'Clubs', color: '#e76624' },
]
const SINGLE = '#0a9fb0'

const day = (d) => d.toISOString().slice(0, 10)
const PRESETS = [
  ['7', '7 days'],
  ['30', '30 days'],
  ['90', '90 days'],
  ['365', '12 months'],
]
const STATUS_LABEL = { PAID: 'Paid', PROCESSING: 'Processing', SHIPPED: 'Shipped', DELIVERED: 'Delivered', CANCELLED: 'Cancelled', REFUNDED: 'Refunded' }
const short = (p) => formatPrice(p).replace(/\.00$/, '')

export default function DashboardInsights() {
  const [range, setRange] = useState(() => {
    const to = new Date()
    return { preset: '30', from: day(new Date(to.getTime() - 29 * 86400000)), to: day(to) }
  })
  const { data, error, loading } = useResource(() => call.get('/admin/reports/sales', { from: range.from, to: range.to }), [range.from, range.to])

  function preset(days) {
    const to = new Date()
    setRange({ preset: days, from: day(new Date(to.getTime() - (Number(days) - 1) * 86400000)), to: day(to) })
  }

  return (
    <section className="mt-6" aria-label="Sales overview">
      {/* Filters: one row, above everything they affect */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {PRESETS.map(([v, label]) => (
          <button key={v} type="button" onClick={() => preset(v)} aria-pressed={range.preset === v} className={cx('rounded-full border px-3.5 py-1.5 text-sm font-bold', range.preset === v ? 'border-blaze bg-blaze text-ink' : 'border-line hover:border-bone/50')}>
            {label}
          </button>
        ))}
        <Input type="date" className="!w-auto" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange((r) => ({ ...r, preset: '', from: e.target.value }))} aria-label="From" />
        <span className="text-mute">to</span>
        <Input type="date" className="!w-auto" value={range.to} min={range.from} onChange={(e) => e.target.value && setRange((r) => ({ ...r, preset: '', to: e.target.value }))} aria-label="To" />
        <Link to="/admin/reports" className="ml-auto text-sm text-mute hover:text-bone">
          Full reports →
        </Link>
      </div>

      {error ? (
        <p className="text-red-400">{error.message}</p>
      ) : !data ? (
        <Spinner />
      ) : (
        <div className={cx('space-y-6', loading && 'opacity-60 transition-opacity')}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Kpi label="Net sales" value={short(data.totals.netPence)} note={data.totals.vatPence ? `incl. ${short(data.totals.vatPence)} VAT` : data.totals.refundedPence ? `after ${short(data.totals.refundedPence)} refunds` : 'incl. delivery'} />
            <Kpi label="Orders" value={data.totals.orders} note={`${data.totals.b2bOrders} from clubs`} />
            <Kpi label="Average order" value={short(data.totals.averageOrderPence)} />
            <Kpi label="To pack" value={data.pending.toFulfil} to="/admin/orders" attention={data.pending.toFulfil > 0} />
            <Kpi label="Open returns" value={data.pending.returnsOpen} to="/admin/returns" attention={data.pending.returnsOpen > 0} />
            <Kpi
              label="Club pipeline"
              value={short(data.pipeline.quotesOpenPence)}
              note={`${data.pipeline.quotesOpen} open quote${data.pipeline.quotesOpen === 1 ? '' : 's'} · ${data.pipeline.requestsOpen + data.pipeline.kitWaiting} request${data.pipeline.requestsOpen + data.pipeline.kitWaiting === 1 ? '' : 's'} waiting`}
              to="/admin/quotes"
            />
          </div>
          {data.pipeline.invoicedUnpaid > 0 && (
            <p className="text-sm text-mute">
              {data.pipeline.invoicedUnpaid} invoiced club order{data.pipeline.invoicedUnpaid === 1 ? '' : 's'} awaiting payment ({formatPrice(data.pipeline.invoicedUnpaidPence)}).
            </p>
          )}

          <SalesOverTime days={data.daily} />

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Sales by category">
              <BarList rows={data.byCategory.map((c) => ({ label: c.name, value: c.salesPence, text: short(c.salesPence) }))} empty="No sales in this period." />
            </Card>
            <Card title="Orders by status" description="Orders placed in this period.">
              <BarList rows={Object.entries(data.statusCounts).map(([s, n]) => ({ label: STATUS_LABEL[s] ?? s.toLowerCase(), value: n, text: String(n) }))} empty="No orders in this period." />
            </Card>
          </div>
        </div>
      )}
    </section>
  )
}

function Kpi({ label, value, note, to, attention }) {
  const body = (
    <div className={cx('h-full rounded-2xl border bg-coal p-4 transition-colors', attention ? 'border-blaze/50' : 'border-line', to && 'hover:border-bone/30')}>
      <p className="text-[11px] font-bold uppercase tracking-widest text-mute">{label}</p>
      <p className="mt-2 font-display text-3xl tabular-nums">{value}</p>
      {note && <p className="mt-1 text-xs text-mute">{note}</p>}
    </div>
  )
  return to ? <Link to={to}>{body}</Link> : body
}

// Horizontal bars, one series: the card title names it, values sit in text beside each bar.
function BarList({ rows, empty }) {
  if (!rows.length) return <p className="text-sm text-mute">{empty}</p>
  const max = Math.max(...rows.map((r) => r.value), 1)
  const shown = rows.slice(0, 8)
  const rest = rows.slice(8)
  const all = rest.length ? [...shown, { label: `Other (${rest.length})`, value: rest.reduce((n, r) => n + r.value, 0), text: '' }] : shown
  return (
    <ul className="space-y-2.5">
      {all.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm" title={`${r.label}: ${r.text}`}>
          <span className="truncate">{r.label}</span>
          <span className="h-2.5 rounded-r bg-line/40" aria-hidden>
            <span className="block h-full rounded-r" style={{ width: `${Math.max(1, (r.value / max) * 100)}%`, background: SINGLE }} />
          </span>
          <span className="tabular-nums text-mute">{r.text || short(r.value)}</span>
        </li>
      ))}
    </ul>
  )
}

// Stacked bars per day: shop (bottom) + clubs (top), 2px surface gap between segments.
function SalesOverTime({ days }) {
  const [hover, setHover] = useState(null)
  const [asTable, setAsTable] = useState(false)
  // Long ranges are grouped by week so bars stay readable.
  const buckets = days.length > 92 ? byWeek(days) : days
  const W = 800
  const H = 240
  const pad = { top: 12, right: 8, bottom: 24, left: 56 }
  const max = Math.max(...buckets.map((d) => d.b2cPence + d.b2bPence), 0)
  const niceMax = max === 0 ? 1000 : niceCeil(max)
  const plotW = W - pad.left - pad.right
  const plotH = H - pad.top - pad.bottom
  const slot = plotW / buckets.length
  const barW = Math.max(1, Math.min(28, slot - 2))
  const y = (v) => pad.top + plotH - (v / niceMax) * plotH
  const labelEvery = Math.ceil(buckets.length / 8)
  const h = hover != null ? buckets[hover] : null
  const label = (d) => new Date(`${d.date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  const anyClub = buckets.some((d) => d.b2bPence > 0)

  return (
    <Card
      title={buckets === days ? 'Sales per day' : 'Sales per week'}
      actions={
        <Button size="sm" variant="ghost" icon={Table2} onClick={() => setAsTable((t) => !t)}>
          {asTable ? 'Show chart' : 'Show as table'}
        </Button>
      }
    >
      {/* Legend: always shown for two series */}
      <div className="mb-3 flex gap-4 text-xs text-mute">
        {SERIES.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} aria-hidden />
            {s.label}
          </span>
        ))}
      </div>
      {asTable ? (
        <div className="max-h-80 overflow-y-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-widest text-mute">
              <tr>
                <th className="py-1.5">{buckets === days ? 'Day' : 'Week from'}</th>
                <th className="text-right">Orders</th>
                <th className="text-right">Shop</th>
                <th className="text-right">Clubs</th>
                <th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {buckets.map((d) => (
                <tr key={d.date} className="border-t border-line tabular-nums">
                  <td className="py-1.5">{d.date}</td>
                  <td className="text-right">{d.orders}</td>
                  <td className="text-right">{formatPrice(d.b2cPence)}</td>
                  <td className="text-right">{formatPrice(d.b2bPence)}</td>
                  <td className="text-right">{formatPrice(d.b2cPence + d.b2bPence)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Sales over time, highest ${formatPrice(max)}${anyClub ? ', split into shop and club sales' : ''}`} onMouseLeave={() => setHover(null)}>
            {[0, 0.5, 1].map((t) => (
              <g key={t}>
                <line x1={pad.left} x2={W - pad.right} y1={y(t * niceMax)} y2={y(t * niceMax)} stroke="var(--color-line)" strokeWidth="1" />
                <text x={pad.left - 8} y={y(t * niceMax) + 4} textAnchor="end" fontSize="11" fill="var(--color-mute)">
                  {short(t * niceMax)}
                </text>
              </g>
            ))}
            {buckets.map((d, i) => {
              const x = pad.left + i * slot + (slot - barW) / 2
              const base = pad.top + plotH
              const shopH = (d.b2cPence / niceMax) * plotH
              const clubH = (d.b2bPence / niceMax) * plotH
              const gap = shopH > 0 && clubH > 0 ? 2 : 0
              const dim = hover != null && hover !== i
              return (
                <g key={d.date} opacity={dim ? 0.55 : 1}>
                  {/* The top segment of the stack gets the rounded end; the lower one stays square. */}
                  {shopH > 0 && (clubH > 0 ? <rect x={x} y={base - shopH} width={barW} height={shopH} fill={SERIES[0].color} /> : <path d={roundedTop(x, base - shopH, barW, shopH, Math.min(4, barW / 2))} fill={SERIES[0].color} />)}
                  {clubH > 0 && <path d={roundedTop(x, base - shopH - gap - clubH, barW, clubH, Math.min(4, barW / 2))} fill={SERIES[1].color} />}
                  <rect x={pad.left + i * slot} y={pad.top} width={slot} height={plotH} fill="transparent" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0} aria-label={`${d.date}: shop ${formatPrice(d.b2cPence)}, clubs ${formatPrice(d.b2bPence)}, ${d.orders} orders`} />
                  {i % labelEvery === 0 && (
                    <text x={pad.left + i * slot + slot / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--color-mute)">
                      {label(d)}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
          {h && (
            <div className="pointer-events-none absolute top-0 min-w-[9rem] rounded-lg border border-line bg-ink px-3 py-2 text-xs shadow-xl" style={{ left: `clamp(0px, calc(${((pad.left + hover * slot + slot / 2) / W) * 100}% - 75px), calc(100% - 150px))` }}>
              <p className="font-bold">{buckets === days ? new Date(`${h.date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : `Week of ${label(h)}`}</p>
              {SERIES.map((s) => (
                <p key={s.key} className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 text-mute">
                    <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} aria-hidden />
                    {s.label}
                  </span>
                  <span className="tabular-nums">{formatPrice(h[s.key])}</span>
                </p>
              ))}
              <p className="mt-1 border-t border-line pt-1 text-mute">
                {h.orders} order{h.orders === 1 ? '' : 's'}
              </p>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}

function byWeek(days) {
  const out = []
  for (let i = 0; i < days.length; i += 7) {
    const chunk = days.slice(i, i + 7)
    out.push({
      date: chunk[0].date,
      orders: chunk.reduce((n, d) => n + d.orders, 0),
      b2cPence: chunk.reduce((n, d) => n + d.b2cPence, 0),
      b2bPence: chunk.reduce((n, d) => n + d.b2bPence, 0),
    })
  }
  return out
}

function roundedTop(x, y, w, h, r) {
  const rr = Math.min(r, h)
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`
}

function niceCeil(v) {
  const pow = 10 ** Math.floor(Math.log10(v))
  const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
  return steps.map((s) => s * pow).find((s) => s >= v) ?? 10 * pow
}
