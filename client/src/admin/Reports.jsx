import { useState } from 'react'
import { Download, Table2 } from 'lucide-react'
import { call } from '../api/client.js'
import { useResource } from '../hooks/useResource.js'
import { cx, formatPrice } from '../lib/format.js'
import { Button, Card, Input, PageHeader, Spinner } from './ui.jsx'

// Bar colour: Mako cyan, one step darker so it sits in the readable lightness band on the
// dark admin surface (checked with the dataviz palette validator).
const BAR = '#0a9fb0'
const BAR_HOVER = '#22e4f6'

const day = (d) => d.toISOString().slice(0, 10)
const FORMATS = [
  ['xlsx', 'Excel'],
  ['csv', 'CSV'],
  ['pdf', 'PDF'],
]
const EXPORTS = [
  ['sales', 'Sales by day (this period)'],
  ['orders', 'Orders (this period)'],
  ['inventory', 'Stock levels'],
  ['customers', 'Customers'],
]
const PRESETS = [
  ['7', 'Last 7 days'],
  ['30', 'Last 30 days'],
  ['90', 'Last 90 days'],
]

export default function Reports() {
  const today = new Date()
  const [range, setRange] = useState({ preset: '30', from: day(new Date(today.getTime() - 29 * 86400000)), to: day(today) })
  const { data, error, loading } = useResource(() => call.get('/admin/reports/sales', { from: range.from, to: range.to }), [range.from, range.to])
  const { data: newsletter } = useResource(() => call.get('/admin/newsletter'))

  function preset(days) {
    const to = new Date()
    setRange({ preset: days, from: day(new Date(to.getTime() - (Number(days) - 1) * 86400000)), to: day(to) })
  }

  const [format, setFormat] = useState('xlsx')
  const exportUrl = (type) => `/api/admin/reports/export?type=${type}&format=${format}${['orders', 'sales'].includes(type) ? `&from=${range.from}&to=${range.to}` : ''}`

  return (
    <>
      <PageHeader title="Reports" subtitle="Sales by payment date, including VAT and delivery. Net = paid totals minus refunds in the period." />

      {/* Filters: one row above everything they affect */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        {PRESETS.map(([v, label]) => (
          <button key={v} type="button" onClick={() => preset(v)} aria-pressed={range.preset === v} className={cx('rounded-full border px-4 py-2 text-sm font-bold', range.preset === v ? 'border-blaze bg-blaze text-ink' : 'border-line hover:border-bone/50')}>
            {label}
          </button>
        ))}
        <Input type="date" className="!w-auto" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange((r) => ({ ...r, preset: '', from: e.target.value }))} aria-label="From" />
        <span className="text-mute">to</span>
        <Input type="date" className="!w-auto" value={range.to} min={range.from} onChange={(e) => e.target.value && setRange((r) => ({ ...r, preset: '', to: e.target.value }))} aria-label="To" />
      </div>

      {error ? (
        <p className="text-red-400">{error.message}</p>
      ) : !data ? (
        <Spinner />
      ) : (
        <div className={cx('space-y-6', loading && 'opacity-60')}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Tile label="Net sales" value={formatPrice(data.totals.netPence)} note={data.totals.refundedPence ? `${formatPrice(data.totals.grossPence)} paid − ${formatPrice(data.totals.refundedPence)} refunded` : 'No refunds'} />
            <Tile label="Orders" value={data.totals.orders} />
            <Tile label="Average order" value={formatPrice(data.totals.averageOrderPence)} />
            <Tile label="Discounts given" value={formatPrice(data.totals.discountsPence)} />
            <Tile label="Club orders" value={data.totals.b2bOrders} note={formatPrice(data.totals.b2bPence)} />
          </div>

          <DailyChart days={data.daily} />

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Sales by category">
              <SimpleTable head={['Category', 'Sales']} rows={data.byCategory.map((c) => [c.name, formatPrice(c.salesPence)])} empty="No sales in this period." />
            </Card>
            <Card title="Top products">
              <SimpleTable head={['Product', 'Units', 'Sales']} rows={data.topProducts.map((p) => [p.name, p.units, formatPrice(p.salesPence)])} empty="No sales in this period." />
            </Card>
            <Card title="Orders by status" description="Orders placed in this period.">
              <SimpleTable head={['Status', 'Orders']} rows={Object.entries(data.statusCounts).map(([s, n]) => [s.toLowerCase(), n])} empty="No orders." />
              <p className="mt-3 text-sm text-mute">{data.totals.returns} return request(s) in this period.</p>
            </Card>
            <Card title="Newsletter">
              {newsletter ? (
                <p className="text-sm">
                  <strong className="font-display text-3xl">{newsletter.subscribed}</strong> subscribed · {newsletter.unsubscribed} unsubscribed
                </p>
              ) : (
                <Spinner />
              )}
            </Card>
          </div>

          <Card title="Export" description="Excel and CSV open in any spreadsheet app; PDF is ready to print or send. Exports are recorded in the audit log.">
            <div className="mb-4 flex flex-wrap gap-2" role="radiogroup" aria-label="File format">
              {FORMATS.map(([v, label]) => (
                <button key={v} type="button" role="radio" aria-checked={format === v} onClick={() => setFormat(v)} className={cx('rounded-full border px-4 py-1.5 text-sm font-bold', format === v ? 'border-blaze bg-blaze text-ink' : 'border-line hover:border-bone/50')}>
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {EXPORTS.map(([type, label]) => (
                <a key={type} href={exportUrl(type)} download>
                  <Button icon={Download}>{label}</Button>
                </a>
              ))}
            </div>
          </Card>
        </div>
      )}
    </>
  )
}

function Tile({ label, value, note }) {
  return (
    <div className="rounded-2xl border border-line bg-coal p-5">
      <p className="text-xs font-bold uppercase tracking-widest text-mute">{label}</p>
      <p className="mt-2 font-display text-3xl">{value}</p>
      {note && <p className="mt-1 text-xs text-mute">{note}</p>}
    </div>
  )
}

function SimpleTable({ head, rows, empty }) {
  if (!rows.length) return <p className="text-sm text-mute">{empty}</p>
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-xs uppercase tracking-widest text-mute">
        <tr>
          {head.map((h, i) => (
            <th key={h} className={cx('py-1.5', i > 0 && 'text-right')}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t border-line">
            {r.map((c, j) => (
              <td key={j} className={cx('py-2', j > 0 && 'text-right tabular-nums')}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// Single series, so no legend: the card title names it. Hover shows the day's figures.
function DailyChart({ days }) {
  const [hover, setHover] = useState(null)
  const [asTable, setAsTable] = useState(false)
  const W = 800
  const H = 220
  const pad = { top: 12, right: 8, bottom: 24, left: 56 }
  const max = Math.max(...days.map((d) => d.salesPence), 0)
  const niceMax = max === 0 ? 1000 : niceCeil(max)
  const plotW = W - pad.left - pad.right
  const plotH = H - pad.top - pad.bottom
  const slot = plotW / days.length
  const barW = Math.max(1, Math.min(28, slot - 2)) // 2px gap between bars
  const y = (v) => pad.top + plotH - (v / niceMax) * plotH
  const ticks = [0, 0.5, 1].map((t) => t * niceMax)
  const labelEvery = Math.ceil(days.length / 8)
  const h = hover != null ? days[hover] : null

  return (
    <Card
      title="Sales per day"
      actions={
        <Button size="sm" variant="ghost" icon={Table2} onClick={() => setAsTable((t) => !t)}>
          {asTable ? 'Show chart' : 'Show as table'}
        </Button>
      }
    >
      {asTable ? (
        <div className="max-h-80 overflow-y-auto">
          <SimpleTable head={['Day', 'Orders', 'Sales']} rows={days.map((d) => [d.date, d.orders, formatPrice(d.salesPence)])} empty="No days" />
        </div>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Sales per day, highest ${formatPrice(max)}`} onMouseLeave={() => setHover(null)}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.left} x2={W - pad.right} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth="1" />
                <text x={pad.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-mute)">
                  {formatPrice(t).replace('.00', '')}
                </text>
              </g>
            ))}
            {days.map((d, i) => {
              const x = pad.left + i * slot + (slot - barW) / 2
              const top = y(d.salesPence)
              const height = pad.top + plotH - top
              return (
                <g key={d.date}>
                  {height > 0 && <path d={roundedTop(x, top, barW, height, Math.min(4, barW / 2))} fill={hover === i ? BAR_HOVER : BAR} />}
                  {/* Hit target: the whole column, bigger than the bar */}
                  <rect x={pad.left + i * slot} y={pad.top} width={slot} height={plotH} fill="transparent" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0} aria-label={`${d.date}: ${d.orders} orders, ${formatPrice(d.salesPence)}`} />
                  {i % labelEvery === 0 && (
                    <text x={pad.left + i * slot + slot / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--color-mute)">
                      {new Date(`${d.date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
          {h && (
            <div className="pointer-events-none absolute top-0 rounded-lg border border-line bg-ink px-3 py-2 text-xs shadow-xl" style={{ left: `clamp(0px, calc(${((pad.left + hover * slot + slot / 2) / W) * 100}% - 70px), calc(100% - 140px))` }}>
              <p className="font-bold">{new Date(`${h.date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</p>
              <p>{formatPrice(h.salesPence)}</p>
              <p className="text-mute">
                {h.orders} order{h.orders === 1 ? '' : 's'}
              </p>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}

// Bar with rounded top corners, square at the baseline.
function roundedTop(x, y, w, h, r) {
  const rr = Math.min(r, h)
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`
}

// Rounds an axis maximum up to a tidy number (e.g. 1,234 → 1,500).
function niceCeil(v) {
  const pow = 10 ** Math.floor(Math.log10(v))
  const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
  return steps.map((s) => s * pow).find((s) => s >= v) ?? 10 * pow
}
