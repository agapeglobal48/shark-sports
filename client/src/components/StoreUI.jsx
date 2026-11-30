// Small building blocks for the account, club portal and Kit Builder request pages.
import { cx } from '../lib/format.js'
import { STATUS_LABELS, TONES } from '../lib/display.js'

export function Panel({ title, description, actions, children, className }) {
  return (
    <section className={cx('rounded-2xl border border-line bg-coal p-5 md:p-7', className)}>
      {(title || actions) && (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && <h2 className="font-display text-2xl uppercase md:text-3xl">{title}</h2>}
            {description && <p className="mt-1 text-sm text-mute">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

export function Field({ label, error, hint, children, className }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-2 block text-xs font-bold uppercase tracking-widest text-mute">{label}</span>
      {children}
      {error ? <span className="mt-1.5 block text-sm text-blaze">{error}</span> : hint && <span className="mt-1.5 block text-xs text-mute">{hint}</span>}
    </label>
  )
}

export function Notice({ tone = 'info', children }) {
  const cls = {
    info: 'border-line bg-ink text-bone/85',
    success: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200',
    error: 'border-blaze/40 bg-blaze/10 text-blaze',
    warn: 'border-amber-400/30 bg-amber-400/10 text-amber-100',
  }[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('rounded-xl border px-4 py-3 text-sm', cls)}>
      {children}
    </div>
  )
}

export function Badge({ status, label, tone }) {
  const [text, t] = STATUS_LABELS[status] ?? [label ?? String(status).toLowerCase().replace(/_/g, ' '), tone ?? 'grey']
  return <span className={cx('inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold', TONES[tone ?? t])}>{label ?? text}</span>
}

