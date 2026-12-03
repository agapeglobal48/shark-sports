import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ExternalLink, Truck, Undo2, Wallet } from 'lucide-react'
import { call } from '../api/client.js'
import { formatPrice } from '../lib/format.js'
import { dateTime } from '../lib/display.js'
import { Button, Card, Field, Input, useToast } from './ui.jsx'

const pounds = (text) => Math.round(Number(String(text).replace(/[£,\s]/g, '')) * 100)

/** Shipments, refunds, bank-transfer payments, returns and stock history for one order. */
export default function OrderOps({ order, onChange }) {
  const paid = ['PAID', 'PARTIALLY_REFUNDED'].includes(order.paymentStatus)
  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <Shipments order={order} onChange={onChange} />
      <div className="space-y-6">
        {order.paymentProvider === 'manual' && order.paymentStatus === 'UNPAID' && <MarkPaid order={order} onChange={onChange} />}
        {(paid || order.refunds.length > 0) && <Refunds order={order} onChange={onChange} />}
        {order.returns.length > 0 && (
          <Card title="Returns">
            <ul className="space-y-2 text-sm">
              {order.returns.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3">
                  <Link to={`/admin/returns?open=${r.id}`} className="font-bold hover:text-blaze">
                    {r.reference}
                  </Link>
                  <span className="text-mute">
                    {r.type} · {r.reason} · {r.status.toLowerCase()}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {order.stockMovements.length > 0 && (
          <Card title="Stock changes">
            <ul className="space-y-1 text-xs text-mute">
              {order.stockMovements.map((m) => (
                <li key={m.id}>
                  {dateTime(m.createdAt)} · {m.variant?.sku} · {m.change > 0 ? '+' : ''}
                  {m.change} ({m.reason.toLowerCase()}) → {m.stockAfter}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  )
}

function Shipments({ order, onChange }) {
  const toast = useToast()
  const [form, setForm] = useState({ carrier: '', trackingNumber: '', trackingUrl: '' })
  const [busy, setBusy] = useState(false)
  const sent = new Map()
  for (const s of order.shipments) for (const i of s.items) sent.set(i.orderItemId, (sent.get(i.orderItemId) ?? 0) + i.quantity)
  const remaining = order.items.map((i) => ({ ...i, left: i.quantity - (sent.get(i.id) ?? 0) })).filter((i) => i.left > 0)
  const [qty, setQty] = useState({})
  const canShip = remaining.length > 0 && order.status !== 'CANCELLED' && (order.paidAt || order.paymentProvider === 'manual')

  async function ship(e) {
    e.preventDefault()
    setBusy(true)
    const items = remaining.map((i) => ({ orderItemId: i.id, quantity: qty[i.id] ?? i.left })).filter((i) => i.quantity > 0)
    try {
      await call.post(`/admin/orders/${order.id}/shipments`, { carrier: form.carrier, trackingNumber: form.trackingNumber || null, trackingUrl: form.trackingUrl || null, items })
      toast('Shipment recorded. The customer has been emailed.')
      setForm({ carrier: '', trackingNumber: '', trackingUrl: '' })
      setQty({})
      onChange()
    } catch (err) {
      toast(Object.values(err.errors ?? {})[0] ?? err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="Delivery" description={order.shippingMethod ? `Customer chose: ${order.shippingMethod}` : undefined}>
      {order.shipments.length > 0 && (
        <ul className="mb-5 space-y-3 text-sm">
          {order.shipments.map((s) => (
            <li key={s.id} className="rounded-xl border border-line bg-ink p-3">
              <p className="flex items-center gap-2 font-bold">
                <Truck size={15} className="text-blaze" /> {s.carrier} · {dateTime(s.shippedAt)}
              </p>
              <p className="mt-1 text-mute">
                {s.items.reduce((n, i) => n + i.quantity, 0)} item(s){s.trackingNumber && ` · ${s.trackingNumber}`}
                {s.trackingUrl && (
                  <a href={s.trackingUrl} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-1 font-bold text-bone hover:text-blaze">
                    Track <ExternalLink size={12} />
                  </a>
                )}
              </p>
              <button
                type="button"
                className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-blaze hover:underline"
                onClick={() => call.patch(`/admin/orders/${order.id}/shipments/${s.id}`, { delivered: !s.deliveredAt }).then(onChange, (err) => toast(err.message, 'error'))}
              >
                <Check size={12} /> {s.deliveredAt ? `Delivered ${dateTime(s.deliveredAt)} (undo)` : 'Mark delivered'}
              </button>
            </li>
          ))}
        </ul>
      )}
      {canShip ? (
        <form onSubmit={ship} className="space-y-3">
          <p className="text-sm font-bold">Send {order.shipments.length ? 'the rest' : 'this order'}</p>
          {remaining.length > 1 || remaining[0]?.left > 1 ? (
            <ul className="space-y-1 text-sm">
              {remaining.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    {i.productName} <span className="text-mute">({i.size})</span>
                  </span>
                  <select className="rounded-lg border border-line bg-ink px-2 py-1" value={qty[i.id] ?? i.left} onChange={(e) => setQty((q) => ({ ...q, [i.id]: Number(e.target.value) }))} aria-label={`How many ${i.productName} in this parcel`}>
                    {Array.from({ length: i.left + 1 }, (_, n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Delivery company">
              <Input value={form.carrier} onChange={(e) => setForm((f) => ({ ...f, carrier: e.target.value }))} placeholder="e.g. Royal Mail" />
            </Field>
            <Field label="Tracking number (optional)">
              <Input value={form.trackingNumber} onChange={(e) => setForm((f) => ({ ...f, trackingNumber: e.target.value }))} />
            </Field>
          </div>
          <Field label="Tracking link (optional)">
            <Input value={form.trackingUrl} onChange={(e) => setForm((f) => ({ ...f, trackingUrl: e.target.value }))} placeholder="https://" />
          </Field>
          <Button type="submit" variant="primary" icon={Truck} loading={busy} disabled={form.carrier.trim().length < 2}>
            Record shipment
          </Button>
        </form>
      ) : (
        order.shipments.length === 0 && <p className="text-sm text-mute">Nothing to send.</p>
      )}
    </Card>
  )
}

function Refunds({ order, onChange }) {
  const toast = useToast()
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [returnId, setReturnId] = useState('')
  const [busy, setBusy] = useState(false)

  async function refund(e) {
    e.preventDefault()
    const pence = pounds(amount)
    if (!(pence > 0)) return toast('Enter an amount, e.g. 12.50', 'error')
    if (!window.confirm(`Refund ${formatPrice(pence)} to the customer? This can't be undone.`)) return
    setBusy(true)
    try {
      const { refund: r } = await call.post(`/admin/orders/${order.id}/refunds`, { amountPence: pence, reason, returnId: returnId || null })
      toast(r.status === 'SUCCEEDED' ? 'Refund done' : r.status === 'PENDING' ? 'Refund started – Stripe will confirm it' : 'Refund failed', r.status === 'FAILED' ? 'error' : undefined)
      setAmount('')
      setReason('')
      onChange()
    } catch (err) {
      toast(Object.values(err.errors ?? {})[0] ?? err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="Refunds" description={order.paymentProvider === 'stripe' ? 'Card refunds go back through Stripe to the card used.' : 'Paid by bank transfer: pay the money back yourself, then record it here.'}>
      {order.refunds.length > 0 && (
        <ul className="mb-4 space-y-1 text-sm">
          {order.refunds.map((r) => (
            <li key={r.id} className="flex justify-between gap-3">
              <span className="text-mute">
                {dateTime(r.createdAt)} · {r.reason}
              </span>
              <span className={r.status === 'FAILED' ? 'text-red-400 line-through' : 'font-bold'}>
                {formatPrice(r.amountPence)} {r.status !== 'SUCCEEDED' && `(${r.status.toLowerCase()})`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {order.refundablePence > 0 ? (
        <form onSubmit={refund} className="space-y-3">
          <p className="text-sm text-mute">Up to {formatPrice(order.refundablePence)} can be refunded.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Amount (£)">
              <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder={(order.refundablePence / 100).toFixed(2)} />
            </Field>
            {order.returns.length > 0 && (
              <Field label="For return (optional)">
                <select className="w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-sm" value={returnId} onChange={(e) => setReturnId(e.target.value)}>
                  <option value="">None</option>
                  {order.returns.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.reference}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>
          <Field label="Reason">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Returned – too small" />
          </Field>
          <Button type="submit" variant="danger" icon={Undo2} loading={busy} disabled={reason.trim().length < 3 || !amount}>
            Refund
          </Button>
        </form>
      ) : (
        <p className="text-sm text-mute">Nothing left to refund.</p>
      )}
    </Card>
  )
}

function MarkPaid({ order, onChange }) {
  const toast = useToast()
  const [reference, setReference] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await call.post(`/admin/orders/${order.id}/mark-paid`, { reference })
      toast('Payment recorded')
      onChange()
    } catch (err) {
      toast(Object.values(err.errors ?? {})[0] ?? err.message, 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card title="Payment" description="This club order is waiting for payment by the agreed terms. Record the payment when it arrives; this is logged in the audit log.">
      <form onSubmit={save} className="flex flex-wrap items-end gap-2">
        <Field label="Payment reference" className="min-w-48 flex-1">
          <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. bank transfer reference" />
        </Field>
        <Button type="submit" variant="primary" icon={Wallet} loading={busy} disabled={reference.trim().length < 2}>
          Record payment
        </Button>
      </form>
    </Card>
  )
}
