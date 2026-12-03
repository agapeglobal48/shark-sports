import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Loader2, Lock, Minus, Plus, ShoppingBag, Tag, Truck, X } from 'lucide-react'
import { api } from '../api/client.js'
import { useApi } from '../hooks/useApi.js'
import { useCart } from '../context/CartContext.jsx'
import { cldImage, formatPrice } from '../lib/format.js'
import ImagePlaceholder from './ImagePlaceholder.jsx'

const EASE = [0.16, 1, 0.3, 1]

export default function CartDrawer() {
  const { items, open, setOpen, setQty, remove, subtotalPence, count, shippingMethodId, setShippingMethodId, promoCode, setPromoCode } = useCart()
  const { data: config } = useApi(api.checkoutConfig, 'checkout-config')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [quote, setQuote] = useState(null)
  const bag = items.map((i) => ({ variantId: i.variantId, quantity: i.qty }))
  const bagKey = JSON.stringify([bag, shippingMethodId, promoCode])

  // The server works out the real totals (delivery and discount included) whenever the bag changes.
  useEffect(() => {
    if (!open || !items.length) return
    let alive = true
    const t = setTimeout(() => {
      api
        .bagQuote({ items: bag, shippingMethodId, promoCode: promoCode || undefined })
        .then((q) => alive && setQuote(q))
        .catch(() => alive && setQuote(null))
    }, 250)
    return () => {
      alive = false
      clearTimeout(t)
    }
    // bagKey stands in for the bag, delivery choice and code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, bagKey])

  async function checkout() {
    setBusy(true)
    setError('')
    try {
      const { url } = await api.startCheckout(bag, { shippingMethodId: quote?.shippingMethodId ?? shippingMethodId, promoCode: quote?.promotion && !quote.promotion.error ? promoCode : undefined })
      window.location.assign(url) // off to Stripe's secure payment page
    } catch (err) {
      // Stock changed since it was added: fix the bag to what's available and explain.
      const problems = err.errors?.items
      if (Array.isArray(problems)) {
        for (const p of problems) setQty(p.variantId, p.available)
        setError(problems.map((p) => p.message).join('. ') + '. Your bag has been updated.')
      } else {
        setError(err.message)
      }
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, setOpen])

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70]">
          <motion.div
            className="absolute inset-0 bg-ink/70 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          />
          <motion.aside
            role="dialog"
            aria-label="Shopping bag"
            className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-line bg-coal"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.6, ease: EASE }}
          >
            <div className="flex items-center justify-between border-b border-line px-6 py-5">
              <h2 className="font-display text-2xl uppercase tracking-wide">
                Your bag <span className="text-blaze">({count})</span>
              </h2>
              <button onClick={() => setOpen(false)} className="rounded-full p-2 transition duration-300 hover:rotate-90 hover:bg-bone/10" aria-label="Close bag">
                <X size={22} />
              </button>
            </div>

            {items.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
                <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.2, type: 'spring' }} className="grid h-20 w-20 place-items-center rounded-full bg-steel">
                  <ShoppingBag size={30} className="text-mute" />
                </motion.div>
                <p className="font-display text-3xl uppercase">Your bag is empty</p>
                <p className="text-sm text-mute">Find something worth sinking your teeth into.</p>
                <Link to="/shop" onClick={() => setOpen(false)} className="btn btn-primary mt-2">
                  <span>Start shopping</span>
                </Link>
              </div>
            ) : (
              <>
                <ul className="flex-1 divide-y divide-line overflow-y-auto px-6">
                  <AnimatePresence initial={false}>
                    {items.map((item, i) => (
                      <motion.li
                        key={item.variantId}
                        layout
                        initial={{ opacity: 0, x: 40 }}
                        animate={{ opacity: 1, x: 0, transition: { delay: i * 0.05, ease: EASE, duration: 0.5 } }}
                        exit={{ opacity: 0, x: 60, height: 0, paddingTop: 0, paddingBottom: 0 }}
                        className="flex gap-4 overflow-hidden py-5"
                      >
                        <Link to={`/product/${item.slug}`} onClick={() => setOpen(false)} className="h-28 w-22 shrink-0 overflow-hidden rounded-lg bg-steel">
                          {item.image ? (
                            <img src={cldImage(item.image, 200)} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <ImagePlaceholder small />
                          )}
                        </Link>
                        <div className="flex min-w-0 flex-1 flex-col">
                          <div className="flex justify-between gap-3">
                            <Link to={`/product/${item.slug}`} onClick={() => setOpen(false)} className="truncate font-bold hover:text-blaze">
                              {item.name}
                            </Link>
                            <span className="shrink-0 font-bold">{formatPrice(item.pricePence * item.qty)}</span>
                          </div>
                          <p className="mt-1 text-sm text-mute">
                            {item.colorName} · {item.size}
                          </p>
                          <div className="mt-auto flex items-center justify-between pt-3">
                            <div className="flex items-center rounded-full border border-line">
                              <QtyButton onClick={() => setQty(item.variantId, item.qty - 1)} label="Decrease quantity">
                                <Minus size={14} />
                              </QtyButton>
                              <span className="w-8 text-center text-sm font-bold tabular-nums">{item.qty}</span>
                              <QtyButton onClick={() => setQty(item.variantId, item.qty + 1)} disabled={item.qty >= item.stock} label="Increase quantity">
                                <Plus size={14} />
                              </QtyButton>
                            </div>
                            <button onClick={() => remove(item.variantId)} className="link-sweep text-xs font-bold uppercase tracking-widest text-mute hover:text-bone">
                              Remove
                            </button>
                          </div>
                        </div>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>

                <div className="space-y-4 border-t border-line bg-ink/40 px-6 py-6">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-bold uppercase tracking-widest text-mute">Subtotal</span>
                    <motion.span key={subtotalPence} initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="font-display text-3xl">
                      {formatPrice(subtotalPence)}
                    </motion.span>
                  </div>
                  {config?.freeShippingOverPence != null && <DeliveryProgress subtotal={subtotalPence} config={config} />}

                  {quote?.shippingMethods?.length > 1 && (
                    <fieldset className="space-y-2">
                      <legend className="mb-2 text-xs font-bold uppercase tracking-widest text-mute">Delivery</legend>
                      {quote.shippingMethods.map((m) => (
                        <label key={m.id} className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line px-3 py-2 text-sm has-[:checked]:border-blaze">
                          <span className="flex items-center gap-2">
                            <input type="radio" name="delivery" checked={quote.shippingMethodId === m.id} onChange={() => setShippingMethodId(m.id)} className="accent-[var(--color-blaze)]" />
                            <span>
                              {m.name}
                              {m.minDays != null && <span className="block text-xs text-mute">{m.minDays === m.maxDays || m.maxDays == null ? `${m.minDays}` : `${m.minDays}–${m.maxDays}`} working days (estimate)</span>}
                            </span>
                          </span>
                          <span className="font-bold">{m.pricePence ? formatPrice(m.pricePence) : 'Free'}</span>
                        </label>
                      ))}
                    </fieldset>
                  )}

                  <PromoCode value={promoCode} onApply={setPromoCode} result={quote?.promotion} />

                  {quote && (
                    <dl className="space-y-1 text-sm">
                      {quote.groupDiscountPence > 0 && (
                        <div className="flex justify-between text-blaze">
                          <dt>{quote.priceGroup ? `${quote.priceGroup.orgName} pricing (${quote.priceGroup.discountPercent}% off)` : 'Club pricing'}</dt>
                          <dd>−{formatPrice(quote.groupDiscountPence)}</dd>
                        </div>
                      )}
                      {quote.discountPence - (quote.groupDiscountPence ?? 0) > 0 && (
                        <div className="flex justify-between text-blaze">
                          <dt>Discount{quote.promotion?.code ? ` (${quote.promotion.code})` : ''}</dt>
                          <dd>−{formatPrice(quote.discountPence - (quote.groupDiscountPence ?? 0))}</dd>
                        </div>
                      )}
                      <div className="flex justify-between text-mute">
                        <dt>Delivery</dt>
                        <dd>{quote.shippingPence ? formatPrice(quote.shippingPence) : 'Free'}</dd>
                      </div>
                      <div className="flex justify-between font-bold">
                        <dt>Total</dt>
                        <dd>{formatPrice(quote.totalPence)}</dd>
                      </div>
                      {quote.vat?.registered && quote.vat.includedPence > 0 && (
                        <div className="flex justify-between text-xs text-mute">
                          <dt>Includes VAT</dt>
                          <dd>{formatPrice(quote.vat.includedPence)}</dd>
                        </div>
                      )}
                    </dl>
                  )}

                  <AnimatePresence>
                    {error && (
                      <motion.p
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="rounded-xl border border-blaze/40 bg-blaze/10 px-3 py-2 text-sm text-blaze"
                        role="alert"
                      >
                        {error}
                      </motion.p>
                    )}
                  </AnimatePresence>

                  <button className="btn btn-primary group w-full" onClick={checkout} disabled={busy || config?.paymentsEnabled === false}>
                    {busy ? (
                      <span className="flex items-center gap-2">
                        <Loader2 size={18} className="animate-spin" /> Taking you to payment…
                      </span>
                    ) : config?.paymentsEnabled === false ? (
                      <span>Checkout unavailable</span>
                    ) : (
                      <span className="flex items-center gap-2">
                        <Lock size={16} /> Checkout · {formatPrice(quote?.totalPence ?? subtotalPence + shippingCost(subtotalPence, config))}
                      </span>
                    )}
                  </button>
                  <p className="text-center text-xs text-mute">Secure payment by Stripe · Cards, Apple Pay & Google Pay</p>
                </div>
              </>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  )
}

const shippingCost = (subtotal, config) =>
  !config ? 0 : config.freeShippingOverPence != null && subtotal >= config.freeShippingOverPence ? 0 : config.standardShippingPence

function PromoCode({ value, onApply, result }) {
  const [text, setText] = useState(value)
  const [show, setShow] = useState(Boolean(value))
  if (!show) {
    return (
      <button type="button" onClick={() => setShow(true)} className="flex items-center gap-2 text-sm font-bold text-blaze hover:underline">
        <Tag size={15} /> Have a discount code?
      </button>
    )
  }
  return (
    <div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          onApply(text.trim().toUpperCase())
        }}
      >
        <input className="input !py-2.5 uppercase" value={text} onChange={(e) => setText(e.target.value)} placeholder="Discount code" aria-label="Discount code" maxLength={40} />
        {value ? (
          <button
            type="button"
            className="shrink-0 rounded-xl border border-line px-4 text-sm font-bold hover:border-bone/50"
            onClick={() => {
              onApply('')
              setText('')
            }}
          >
            Remove
          </button>
        ) : (
          <button type="submit" className="shrink-0 rounded-xl bg-blaze px-4 text-sm font-bold text-ink disabled:opacity-50" disabled={!text.trim()}>
            Apply
          </button>
        )}
      </form>
      {value && result && (
        <p role="status" className={`mt-2 text-sm ${result.error ? 'text-amber-300' : 'text-emerald-300'}`}>
          {result.error ?? (result.freeShipping ? 'Free delivery applied' : `${result.code} applied`)}
        </p>
      )}
    </div>
  )
}

// "£12.50 away from free delivery" with a bar that fills up.
function DeliveryProgress({ subtotal, config }) {
  const free = subtotal >= config.freeShippingOverPence
  const pct = Math.min(100, (subtotal / config.freeShippingOverPence) * 100)
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 text-mute">
          <Truck size={16} className={free ? 'text-blaze' : ''} />
          {free ? (
            <span className="font-bold text-bone">You've got free UK delivery</span>
          ) : (
            <span>
              <span className="font-bold text-bone">{formatPrice(config.freeShippingOverPence - subtotal)}</span> away from free delivery
            </span>
          )}
        </span>
        <span className="font-bold">{free ? 'Free' : formatPrice(config.standardShippingPence)}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-line">
        <motion.div className="h-full rounded-full bg-blaze" initial={false} animate={{ width: `${pct}%` }} transition={{ duration: 0.6, ease: EASE }} />
      </div>
    </div>
  )
}

function QtyButton({ children, onClick, disabled, label }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label={label} className="grid h-8 w-8 place-items-center rounded-full transition hover:bg-bone/10 active:scale-90 disabled:opacity-30">
      {children}
    </button>
  )
}
