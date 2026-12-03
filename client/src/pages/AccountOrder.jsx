import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink, FileDown, Package, Printer, Truck } from 'lucide-react'
import { call } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useResource } from '../hooks/useResource.js'
import { useSeo } from '../hooks/useSeo.js'
import { cldImage, formatPrice } from '../lib/format.js'
import { date, dateTime } from '../lib/display.js'
import { BUSINESS } from '../content/business.js'
import { LOGO } from '../config.js'
import ImagePlaceholder from '../components/ImagePlaceholder.jsx'
import { Badge, Field, Notice, Panel } from '../components/StoreUI.jsx'

const REASONS = ['Too small', 'Too big', 'Faulty or damaged', 'Wrong item sent', 'Not as described', 'Changed my mind', 'Other']

function useOrder() {
  const { orderNumber } = useParams()
  return { orderNumber, ...useResource(() => call.get(`/account/orders/${orderNumber}`), [orderNumber]) }
}

export default function AccountOrder() {
  const { user, ready } = useAuth()
  const { orderNumber, data, error, reload } = useOrder()
  const [returning, setReturning] = useState(false)
  useSeo({ title: `Order ${orderNumber}`, noindex: true })

  if (ready && !user) return <Navigate to="/login" state={{ from: `/account/orders/${orderNumber}` }} replace />
  const order = data?.order

  return (
    <div className="container-x min-h-[70vh] pt-28 md:pt-36">
      <Link to="/account" className="inline-flex items-center gap-2 text-sm font-bold text-mute hover:text-bone">
        <ArrowLeft size={15} /> My account
      </Link>
      {error ? (
        <div className="mt-6">
          <Notice tone="error">{error.status === 404 ? "We couldn't find that order on your account." : error.message}</Notice>
        </div>
      ) : !order ? (
        <div className="mt-6 h-40 animate-pulse rounded-2xl bg-coal" />
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow mb-2">Order</p>
              <h1 className="font-display text-5xl uppercase md:text-6xl">{order.orderNumber}</h1>
              <p className="mt-2 text-mute">Placed {dateTime(order.createdAt)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge status={order.paymentStatus} />
              <Badge status={order.shipmentStatus} />
              <Link to={`/account/orders/${order.orderNumber}/receipt`} target="_blank" className="btn btn-ghost !px-4 !py-2">
                <span className="flex items-center gap-2">
                  <Printer size={15} /> Receipt
                </span>
              </Link>
              <a href={`/api/account/orders/${order.orderNumber}/invoice.pdf`} className="btn btn-ghost !px-4 !py-2">
                <span className="flex items-center gap-2">
                  <FileDown size={15} /> Invoice PDF
                </span>
              </a>
            </div>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <Panel title="Items">
                <ul className="divide-y divide-line">
                  {order.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-4 py-3">
                      <div className="h-16 w-13 shrink-0 overflow-hidden rounded-lg bg-steel">{item.imageUrl ? <img src={cldImage(item.imageUrl, 120)} alt="" className="h-full w-full object-cover" /> : <ImagePlaceholder small />}</div>
                      <div className="min-w-0 flex-1">
                        {item.productSlug ? (
                          <Link to={`/product/${item.productSlug}`} className="font-bold hover:text-blaze">
                            {item.productName}
                          </Link>
                        ) : (
                          <p className="font-bold">{item.productName}</p>
                        )}
                        <p className="text-sm text-mute">{[item.colorName, item.size, `Qty ${item.quantity}`].filter(Boolean).join(' · ')}</p>
                      </div>
                      <p className="font-bold">{formatPrice(item.unitPricePence * item.quantity)}</p>
                    </li>
                  ))}
                </ul>
                <Totals order={order} />
              </Panel>

              <Panel title="Delivery" description={order.shippingMethod ? `Service: ${order.shippingMethod}` : undefined}>
                {order.shipments.length === 0 ? (
                  <p className="flex items-center gap-2 text-sm text-mute">
                    <Package size={16} /> Not sent yet. We'll email you when it's on its way.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {order.shipments.map((s, i) => (
                      <li key={i} className="rounded-xl border border-line bg-ink p-4 text-sm">
                        <p className="flex items-center gap-2 font-bold">
                          <Truck size={16} className="text-blaze" /> Sent {date(s.shippedAt)} with {s.carrier}
                          {s.deliveredAt && <Badge status="DELIVERED" />}
                        </p>
                        {s.trackingNumber && <p className="mt-1 text-mute">Tracking number: {s.trackingNumber}</p>}
                        {s.trackingUrl && (
                          <a href={s.trackingUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 font-bold text-blaze hover:underline">
                            Track parcel <ExternalLink size={13} />
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              {(order.returns.length > 0 || order.returnable.length > 0) && (
                <Panel
                  title="Returns"
                  description="Please read our returns policy before sending anything back."
                  actions={
                    order.returnable.length > 0 &&
                    !returning && (
                      <button type="button" className="btn btn-ghost !px-4 !py-2" onClick={() => setReturning(true)}>
                        <span>Return items</span>
                      </button>
                    )
                  }
                >
                  {order.returns.map((r) => (
                    <div key={r.reference} className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-ink p-3 text-sm">
                      <span className="font-bold">{r.reference}</span>
                      <span className="text-mute">
                        {r.type} · {r.reason} · {date(r.createdAt)}
                      </span>
                      <span className="ml-auto">
                        <Badge status={r.status} />
                      </span>
                      {r.decisionNote && <p className="w-full text-mute">Note from us: {r.decisionNote}</p>}
                    </div>
                  ))}
                  {returning && (
                    <ReturnForm
                      order={order}
                      onDone={() => {
                        setReturning(false)
                        reload()
                      }}
                    />
                  )}
                  <Link to="/returns" className="text-sm font-bold text-blaze hover:underline">
                    Returns policy
                  </Link>
                </Panel>
              )}
            </div>

            <div className="space-y-6">
              {order.shipping && (
                <Panel title="Delivery address">
                  <p className="text-sm leading-relaxed text-bone/85">{[order.shipping.name, order.shipping.line1, order.shipping.line2, order.shipping.city, order.shipping.county, order.shipping.postcode].filter(Boolean).join(', ')}</p>
                </Panel>
              )}
              {order.billing && (
                <Panel title="Billing address">
                  <p className="text-sm leading-relaxed text-bone/85">{[order.billing.name, order.billing.line1, order.billing.line2, order.billing.city, order.billing.county, order.billing.postcode].filter(Boolean).join(', ')}</p>
                </Panel>
              )}
              {order.refunds.length > 0 && (
                <Panel title="Refunds">
                  <ul className="space-y-1 text-sm">
                    {order.refunds.map((r, i) => (
                      <li key={i} className="flex justify-between">
                        <span className="text-mute">{date(r.createdAt)}</span>
                        <span className="font-bold">{formatPrice(r.amountPence)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-mute">Refunds can take a few working days to reach your account.</p>
                </Panel>
              )}
              <Panel title="Need help?">
                <p className="text-sm text-mute">Contact us with your order number and we'll sort it out.</p>
                <Link to="/contact" className="mt-3 inline-block text-sm font-bold text-blaze hover:underline">
                  Contact us
                </Link>
              </Panel>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function Totals({ order }) {
  return (
    <dl className="mt-4 space-y-1 border-t border-line pt-4 text-sm">
      <div className="flex justify-between text-mute">
        <dt>Subtotal</dt>
        <dd>{formatPrice(order.subtotalPence)}</dd>
      </div>
      {order.groupDiscountPence > 0 && (
        <div className="flex justify-between text-blaze">
          <dt>Club pricing</dt>
          <dd>−{formatPrice(order.groupDiscountPence)}</dd>
        </div>
      )}
      {order.discountPence - (order.groupDiscountPence ?? 0) > 0 && (
        <div className="flex justify-between text-blaze">
          <dt>Discount{order.promotionCode && ` (${order.promotionCode})`}</dt>
          <dd>−{formatPrice(order.discountPence - (order.groupDiscountPence ?? 0))}</dd>
        </div>
      )}
      <div className="flex justify-between text-mute">
        <dt>Delivery</dt>
        <dd>{order.shippingPence ? formatPrice(order.shippingPence) : 'Free'}</dd>
      </div>
      <div className="flex justify-between text-base font-bold">
        <dt>Total</dt>
        <dd>{formatPrice(order.totalPence)}</dd>
      </div>
      {order.vat && (
        <div className="flex justify-between text-xs text-mute">
          <dt>Includes VAT at {order.vat.ratePercent}%</dt>
          <dd>{formatPrice(order.vat.includedPence)}</dd>
        </div>
      )}
    </dl>
  )
}

function ReturnForm({ order, onDone }) {
  const [qty, setQty] = useState({})
  const [form, setForm] = useState({ type: 'return', reason: '', details: '' })
  const [state, setState] = useState({ busy: false, error: '' })
  const chosen = order.returnable.filter((i) => qty[i.orderItemId] > 0).map((i) => ({ orderItemId: i.orderItemId, quantity: qty[i.orderItemId] }))

  async function submit(e) {
    e.preventDefault()
    setState({ busy: true, error: '' })
    try {
      await call.post(`/account/orders/${order.orderNumber}/returns`, { ...form, details: form.details || null, items: chosen })
      onDone()
    } catch (err) {
      setState({ busy: false, error: Object.values(err.errors ?? {})[0] ?? err.message })
    }
  }

  return (
    <form onSubmit={submit} className="mb-4 space-y-4 rounded-xl border border-line bg-ink p-4">
      <p className="text-sm font-bold">Which items?</p>
      <ul className="space-y-2">
        {order.returnable.map((i) => (
          <li key={i.orderItemId} className="flex items-center justify-between gap-3 text-sm">
            <span>
              {i.productName} <span className="text-mute">({[i.colorName, i.size].filter(Boolean).join(', ')})</span>
            </span>
            <select className="input !w-24 !py-2" value={qty[i.orderItemId] ?? 0} onChange={(e) => setQty((q) => ({ ...q, [i.orderItemId]: Number(e.target.value) }))} aria-label={`Quantity of ${i.productName} to return`}>
              {Array.from({ length: i.quantity + 1 }, (_, n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Return or exchange">
          <select className="input" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
            <option value="return">Return for a refund</option>
            <option value="exchange">Exchange (e.g. another size)</option>
          </select>
        </Field>
        <Field label="Reason">
          <select className="input" value={form.reason} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}>
            <option value="">Choose…</option>
            {REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Anything else? (optional)" hint={form.type === 'exchange' ? 'Tell us which size or colour you would like instead.' : undefined}>
        <textarea className="input min-h-20" maxLength={1000} value={form.details} onChange={(e) => setForm((f) => ({ ...f, details: e.target.value }))} />
      </Field>
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary" disabled={state.busy || !chosen.length || !form.reason}>
          <span>{state.busy ? 'Sending…' : 'Send return request'}</span>
        </button>
        <button type="button" className="btn btn-ghost" onClick={onDone}>
          <span>Cancel</span>
        </button>
      </div>
    </form>
  )
}

// Printable receipt (opens in a new tab; use the browser's Print → Save as PDF).
export function OrderReceipt() {
  const { orderNumber, data, error } = useOrder()
  useSeo({ title: `Receipt ${orderNumber}`, noindex: true })
  const order = data?.order
  if (error) return <p className="p-10 text-center">{error.message}</p>
  if (!order) return null
  const seller = [BUSINESS.legalName || BUSINESS.tradingName, BUSINESS.address, BUSINESS.vatNumber && `VAT ${BUSINESS.vatNumber}`, BUSINESS.companyNumber && `Company ${BUSINESS.companyNumber}`].filter(Boolean)
  return (
    <div className="min-h-screen bg-white px-6 py-10 text-black print:p-0">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-start justify-between">
          <img src={LOGO} alt="Mako Sports" className="h-12 invert" />
          <button type="button" onClick={() => window.print()} className="rounded-full bg-black px-4 py-2 text-sm font-bold text-white print:hidden">
            Print or save as PDF
          </button>
        </div>
        <h1 className="mt-8 text-2xl font-bold">Receipt</h1>
        <p className="mt-1 text-sm">
          Order {order.orderNumber} · {date(order.paidAt ?? order.createdAt)}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-6 text-sm">
          <div>
            <p className="font-bold">From</p>
            {seller.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </div>
          {order.shipping && (
            <div>
              <p className="font-bold">To</p>
              <p>{order.shipping.name}</p>
              <p>{[order.shipping.line1, order.shipping.line2, order.shipping.city, order.shipping.postcode].filter(Boolean).join(', ')}</p>
            </div>
          )}
        </div>
        <table className="mt-8 w-full text-left text-sm">
          <thead className="border-b border-black">
            <tr>
              <th className="py-2">Item</th>
              <th className="py-2">Qty</th>
              <th className="py-2 text-right">Price</th>
              <th className="py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((i) => (
              <tr key={i.id} className="border-b border-black/10">
                <td className="py-2">
                  {i.productName}
                  <span className="block text-xs text-black/60">{[i.colorName, i.size, i.sku].filter(Boolean).join(' · ')}</span>
                </td>
                <td className="py-2">{i.quantity}</td>
                <td className="py-2 text-right">{formatPrice(i.unitPricePence)}</td>
                <td className="py-2 text-right">{formatPrice(i.unitPricePence * i.quantity)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="ml-auto mt-4 w-64 space-y-1 text-sm">
          <p className="flex justify-between">
            <span>Subtotal</span> <span>{formatPrice(order.subtotalPence)}</span>
          </p>
          {order.discountPence > 0 && (
            <p className="flex justify-between">
              <span>Discount</span> <span>−{formatPrice(order.discountPence)}</span>
            </p>
          )}
          <p className="flex justify-between">
            <span>Delivery</span> <span>{formatPrice(order.shippingPence)}</span>
          </p>
          <p className="flex justify-between border-t border-black pt-1 font-bold">
            <span>Total paid</span> <span>{formatPrice(order.totalPence)}</span>
          </p>
          {order.vat ? (
            <p className="flex justify-between text-xs text-black/60">
              <span>Includes VAT at {order.vat.ratePercent}%</span> <span>{formatPrice(order.vat.includedPence)}</span>
            </p>
          ) : (
            <p className="text-xs text-black/60">No VAT charged.</p>
          )}
        </div>
      </div>
    </div>
  )
}
