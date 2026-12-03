import { Router } from 'express'
import { body, param } from 'express-validator'
import rateLimit from 'express-rate-limit'
import { prisma } from '../config/db.js'
import { stripe, isStripeConfigured } from '../config/stripe.js'
import { SHIPPING, MAX_LINES, MAX_QTY_PER_LINE } from '../config/shop.js'
import { optionalAuth, requireAuth } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError } from '../utils/AppError.js'
import { startCheckout, fulfilSession, expireSession } from '../services/orders.js'
import { quoteBag, shippingMethods } from '../services/pricing.js'
import { invoicePdf } from '../services/pdf.js'

const router = Router()

// What the storefront needs to show delivery costs.
router.get('/checkout/config', async (req, res) => {
  const methods = await shippingMethods()
  const standard = methods[0]
  res.json({
    standardShippingPence: standard?.pricePence ?? SHIPPING.standardPence,
    freeShippingOverPence: standard?.freeOverPence ?? null,
    shippingMethods: methods.map(({ id, name, description, pricePence, freeOverPence, minDays, maxDays }) => ({ id, name, description, pricePence, freeOverPence, minDays, maxDays })),
    paymentsEnabled: isStripeConfigured(),
  })
})

const bagRules = [
  body('items', 'Your bag is empty').isArray({ min: 1, max: MAX_LINES }),
  body('items.*.variantId', 'Invalid item').isString().notEmpty(),
  body('items.*.quantity', `Quantity must be 1–${MAX_QTY_PER_LINE}`).isInt({ min: 1, max: MAX_QTY_PER_LINE }).toInt(),
  body('shippingMethodId').optional({ values: 'falsy' }).isString(),
  body('promoCode').optional({ values: 'falsy' }).isString().isLength({ max: 40 }),
]

// POST /api/checkout/quote — the server's totals for a bag, delivery choice and discount code.
// The bag drawer shows these, so what the shopper sees always matches what they'll pay.
router.post(
  '/checkout/quote',
  rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: 'draft-8', legacyHeaders: false }),
  optionalAuth,
  ...bagRules,
  validate,
  async (req, res) => {
    const q = await quoteBag(req.body.items, { shippingMethodId: req.body.shippingMethodId, promoCode: req.body.promoCode, user: req.user })
    res.json({
      subtotalPence: q.subtotalPence,
      discountPence: q.discountPence,
      groupDiscountPence: q.groupDiscountPence,
      priceGroup: q.priceGroup,
      vat: q.vat,
      shippingPence: q.shippingPence,
      totalPence: q.totalPence,
      shippingMethodId: q.shippingMethod.id,
      shippingMethods: q.shippingMethods,
      promotion: q.promotion,
    })
  },
)

// POST /api/checkout  { items: [{ variantId, quantity }] } → { url } (redirect the browser there)
// Works for guests and logged-in customers.
router.post(
  '/checkout',
  rateLimit({ windowMs: 60_000, limit: 15, standardHeaders: 'draft-8', legacyHeaders: false, message: { message: 'Too many checkout attempts, please wait a minute' } }),
  optionalAuth,
  ...bagRules,
  validate,
  async (req, res) => {
    const result = await startCheckout(req.body.items, req.user, { shippingMethodId: req.body.shippingMethodId, promoCode: req.body.promoCode })
    res.status(201).json(result)
  },
)

// GET /api/checkout/session/:id — order summary for the "thank you" page.
// Also confirms payment with Stripe directly, so orders complete even if the webhook is slow or not set up.
router.get('/checkout/session/:id', param('id').matches(/^cs_[A-Za-z0-9_]+$/), validate, async (req, res) => {
  let order = await prisma.order.findUnique({ where: { stripeSessionId: req.params.id }, include: { items: true } })
  if (!order) throw new AppError(404, 'Order not found')

  if (order.status === 'PENDING') {
    const session = await stripe().checkout.sessions.retrieve(req.params.id)
    if (await fulfilSession(session)) {
      order = await prisma.order.findUnique({ where: { id: order.id }, include: { items: true } })
    }
  }

  res.json({ order: publicOrder(order) })
})

// GET /api/checkout/session/:id/invoice.pdf — receipt for guests (the session id is the secret link)
router.get('/checkout/session/:id/invoice.pdf', param('id').matches(/^cs_[A-Za-z0-9_]+$/), validate, async (req, res) => {
  const order = await prisma.order.findUnique({ where: { stripeSessionId: req.params.id }, include: { items: true, refunds: true } })
  if (!order || !order.paidAt) throw new AppError(404, 'Order not found')
  await invoicePdf(res, order)
})

// GET /api/orders/mine — the logged-in customer's orders
router.get('/orders/mine', requireAuth, async (req, res) => {
  const orders = await prisma.order.findMany({
    where: { userId: req.user.id, status: { not: 'PENDING' }, channel: 'B2C' },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: { items: true },
  })
  res.json({ orders: orders.map(publicOrder) })
})

// Fields safe to show the customer.
export function publicOrder(o) {
  return {
    orderNumber: o.orderNumber,
    status: o.status,
    paymentStatus: o.paymentStatus,
    shipmentStatus: o.shipmentStatus,
    email: o.email,
    createdAt: o.createdAt,
    paidAt: o.paidAt,
    subtotalPence: o.subtotalPence,
    discountPence: o.discountPence,
    groupDiscountPence: o.groupDiscountPence ?? 0,
    shippingPence: o.shippingPence,
    vat: o.taxPence ? { includedPence: o.taxPence, ratePercent: Number(o.taxRate) } : null,
    totalPence: o.totalPence,
    shippingMethod: o.shippingMethod,
    promotionCode: o.promotionCode,
    shipping: o.shipFullName
      ? { name: o.shipFullName, line1: o.shipLine1, line2: o.shipLine2, city: o.shipCity, postcode: o.shipPostcode }
      : null,
    billing: o.billLine1
      ? { name: o.billFullName, line1: o.billLine1, line2: o.billLine2, city: o.billCity, postcode: o.billPostcode, country: o.billCountry }
      : null,
    items: o.items.map((i) => ({
      id: i.id,
      sku: i.sku,
      productName: i.productName,
      productSlug: i.productSlug,
      colorName: i.colorName,
      size: i.size,
      quantity: i.quantity,
      unitPricePence: i.unitPricePence,
      imageUrl: i.imageUrl,
    })),
  }
}

export default router

/**
 * POST /api/webhooks/stripe — Stripe tells us when a payment completes.
 * Must receive the raw request body (mounted before express.json in server.js).
 */
export async function stripeWebhook(req, res) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!secret) return res.status(503).json({ message: 'STRIPE_WEBHOOK_SECRET missing in .env' })

  let event
  try {
    event = stripe().webhooks.constructEvent(req.body, req.headers['stripe-signature'], secret)
  } catch (err) {
    return res.status(400).json({ message: `Webhook signature check failed: ${err.message}` })
  }

  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      await fulfilSession(event.data.object)
      break
    case 'checkout.session.expired':
      await expireSession(event.data.object)
      break
  }
  res.json({ received: true })
}
