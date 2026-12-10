import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Ruler } from 'lucide-react'
import { COLUMNS, GUIDES, RANGE_LABELS, SIZE_PRODUCTS, formatValue, hasMeasurements } from '../content/sizes.js'
import { cx } from '../lib/format.js'

/**
 * A size chart that opens in place, below its button, so the visitor doesn't leave the page.
 * `slug` is the product's size guide (see content/sizes.js); `sizes` is a fallback list for
 * items without a guide (e.g. helmets).
 */
export default function SizeChartPanel({ slug, sizes, label = 'Size Guide', className }) {
  const [open, setOpen] = useState(false)
  const guide = slug ? SIZE_PRODUCTS.find((p) => p.slug === slug) : null
  if (!guide && !sizes?.length) return null
  const panelId = `size-panel-${slug ?? 'list'}`

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        className="inline-flex items-center gap-2 bg-bone px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-blaze"
      >
        <Ruler size={16} /> {label}
        <span aria-hidden="true" className={cx('transition-transform duration-300', open && 'rotate-180')}>
          ▾
        </span>
      </button>
      <div id={panelId} hidden={!open} className="mt-3">
        {open && (guide ? <GuideChart guide={guide} /> : <SizeList sizes={sizes} />)}
      </div>
    </div>
  )
}

function SizeList({ sizes }) {
  return (
    <div className="rounded-2xl border border-line bg-coal p-5 text-sm">
      <p className="font-bold">Available sizes</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {sizes.map((s) => (
          <li key={s} className="rounded-full border border-line px-3 py-1">
            {s}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-mute">
        Not sure which size? <Link to="/contact" className="font-bold text-blaze hover:underline">Ask us</Link>.
      </p>
    </div>
  )
}

function GuideChart({ guide }) {
  const ranges = Object.keys(guide.charts)
  const [range, setRange] = useState(ranges.includes('adult') ? 'adult' : ranges[0])
  const [useInches, setUseInches] = useState(false)
  const chart = guide.charts[range]
  const how = GUIDES[guide.kind]
  const measured = hasMeasurements(chart)

  return (
    <div className="rounded-2xl border border-line bg-coal p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-bold">{guide.name}: size chart</p>
        <div className="flex rounded-full border border-line p-0.5 text-xs font-bold" role="group" aria-label="Units">
          {[
            ['CM', false],
            ['IN', true],
          ].map(([unit, inches]) => (
            <button key={unit} type="button" onClick={() => setUseInches(inches)} aria-pressed={useInches === inches} className={cx('rounded-full px-3 py-1 transition-colors', useInches === inches ? 'bg-blaze text-ink' : 'text-bone/75 hover:text-bone')}>
              {unit}
            </button>
          ))}
        </div>
      </div>

      {ranges.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Size range">
          {ranges.map((r) => (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={r === range}
              onClick={() => setRange(r)}
              className={cx('rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-widest transition-colors', r === range ? 'border-blaze bg-blaze text-ink' : 'border-line text-bone/80 hover:border-blaze/60')}
            >
              {RANGE_LABELS[r]}
            </button>
          ))}
        </div>
      )}

      {measured ? (
        <div className="mt-3 max-h-72 overflow-auto rounded-xl border border-line">
          <table className="w-full whitespace-nowrap text-left text-xs">
            <caption className="sr-only">
              {guide.name}, {RANGE_LABELS[range]} sizes, in {useInches ? 'inches' : 'centimetres'}
            </caption>
            <thead className="sticky top-0 bg-ink text-[10px] uppercase tracking-widest text-mute">
              <tr>
                <th scope="col" className="px-3 py-2">Size</th>
                {chart.columns.map((c) => (
                  <th key={c} scope="col" className="px-3 py-2">
                    {COLUMNS[c].label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {chart.rows.map((row) => (
                <tr key={row.size} className="border-t border-line">
                  <th scope="row" className="whitespace-nowrap px-3 py-2 font-bold text-blaze">{row.size}</th>
                  {chart.columns.map((c) => (
                    <td key={c} className="px-3 py-2 tabular-nums">{formatValue(row[c], c, useInches)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <p className="mt-3 text-sm text-bone/80">{RANGE_LABELS[range]} sizes:</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {chart.rows.map((row) => (
              <li key={row.size} className="rounded-full border border-line px-3 py-1 text-xs">
                {row.size}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-mute">
            Measurements for this range are coming soon. Need help now? <Link to="/contact" className="font-bold text-blaze hover:underline">Ask us</Link>.
          </p>
        </>
      )}

      {how && (
        <ul className="mt-4 space-y-1 text-xs text-bone/75">
          <li>
            <strong className="text-bone">{COLUMNS[how.a].label}:</strong> {how.aText}.
          </li>
          <li>
            <strong className="text-bone">{COLUMNS[how.b].label}:</strong> {how.bText}.
          </li>
          <li>Between sizes? Choose the larger one.</li>
          <li>Measurements are a guide and can vary by about 2 cm.</li>
        </ul>
      )}

      <Link to={`/size-guide/${guide.slug}`} target="_blank" rel="noopener" className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-blaze hover:underline">
        {/* A new tab, so an unsaved kit design isn't lost */}
        Full size guide (opens in a new tab) <ArrowRight size={13} />
      </Link>
    </div>
  )
}
