import { Router } from 'express'
import { body, param } from 'express-validator'
import { prisma } from '../config/db.js'
import { stripe } from '../config/stripe.js'
import { requirePermission } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError } from '../utils/AppError.js'
import { audit } from '../utils/audit.js'
import { toInt } from '../utils/query.js'
import { restockOrder } from '../services/stock.js'
import { orderShipped } from '../services/notify.js'
import { invoicePdf, packingSlipPdf } from '../services/pdf.js'

// Mounted at /api/admin/orders
const router = Router()
router.use(requirePermission('orders.view', 'orders.manage'))

// Order statuses staff can set. PENDING is set only by checkout.
const ADMIN_STATUSES = ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED']
const LIVE = ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED']

// GET /api/admin/orders?status=PAID&channel=B2B&payment=UNPAID&search=SS-7K2&page=1
// By default hides abandoned checkouts (PENDING); pass status=PENDING to see them.
router.get('/', async (req, res) => {
  const { status, search, channel, payment } = req.query
  if (status && status !== 'open' && ![...ADMIN_STATUSES, 'PENDING'].includes(status)) throw new AppError(400, 'Unknown status')
  const page = toInt(req.query.page, 1, { min: 1 })
  const limit = toInt(req.query.limit, 25, { min: 1, max: 100 })
  const s = String(search ?? '').trim()

  const where = {
    ...(status === 'open' ? { status: { in: ['PAID', 'PROCESSING'] } } : status ? { status: String(status) } : { status: { not: 'PENDING' } }),
    ...(channel && ['B2C', 'B2B'].includes(channel) && { channel }),
    ...(payment && { paymentStatus: String(payment) }),
    ...(s && {
      OR: [
        { orderNumber: { contains: s, mode: 'insensitive' } },
        { email: { contains: s, mode: 'insensitive' } },
        { shipFullName: { contains: s, mode: 'insensitive' } },
        { shipPostcode: { contains: s, mode: 'insensitive' } },
        { org: { name: { contains: s, mode: 'insensitive' } } },
      ],
    }),
  }

  const [total, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentStatus: true,
        shipmentStatus: true,
        channel: true,
        email: true,
        shipFullName: true,
        totalPence: true,
        createdAt: true,
        paidAt: true,
        userId: true,
        org: { select: { id: true, name: true } },
        _count: { select: { items: true } },
        items: { select: { quantity: true } },
      },
    }),
  ])

  res.json({
    orders: orders.map(({ _count, items, ...o }) => ({ ...o, lines: _count.items, units: items.reduce((n, i) => n + i.quantity, 0) })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  })
})

const detailInclude = {
  items: true,
  user: { select: { id: true, name: true, email: true } },
  org: { select: { id: true, name: true } },
  shipments: { orderBy: { shippedAt: 'asc' } },
  refunds: { orderBy: { createdAt: 'asc' } },
  returns: { orderBy: { createdAt: 'desc' }, select: { id: true, reference: true, status: true, type: true, reason: true, createdAt: true } },
  stockMovements: { orderBy: { createdAt: 'asc' }, include: { variant: { select: { sku: true } } } },
}

const refundedSoFar = (order) => order.refunds.filter((r) => r.status === 'SUCCEEDED').reduce((n, r) => n + r.amountPence, 0)

// GET /api/admin/orders/:id — everything about one order
// GET /api/admin/orders/:id/invoice.pdf and /packing-slip.pdf
const pdfInclude = { items: true, refunds: true, org: { select: { name: true, paymentTerms: true } } }
router.get('/:id/invoice.pdf', async (req, res) => {
  const order = await prisma.order.findUnique({ where: { id: req.params.id }, include: pdfInclude })
  if (!order) throw new AppError(404, 'Order not found')
  await invoicePdf(res, order, { inline: true })
})
router.get('/:id/packing-slip.pdf', async (req, res) => {
  const order = await prisma.order.findUnique({ where: { id: req.params.id }, include: pdfInclude })
  if (!order) throw new AppError(404, 'Order not found')
  await packingSlipPdf(res, order)
})

router.get('/:id', async (req, res) => {
  const order = await prisma.order.findUnique({ where: { id: req.params.id }, include: detailInclude })
  if (!order) throw new AppError(404, 'Order not found')
  res.json({ order: { ...order, refundablePence: order.paymentStatus === 'PAID' || order.paymentStatus === 'PARTIALLY_REFUNDED' ? order.totalPence - refundedSoFar(order) : 0 } })
})

const manage = requirePermission('orders.manage')
const wasPaid = (o) => Boolean(o.paidAt) || o.paymentProvider === 'manual'

// PATCH /api/admin/orders/:id  { status, restock? }
// restock: true puts the items back in stock when cancelling an order.
router.patch(
  '/:id',
  manage,
  param('id').isString(),
  body('status', 'Invalid status').isIn(ADMIN_STATUSES),
  body('restock').optional().isBoolean().toBoolean(),
  validate,
  async (req, res) => {
    const { status, restock } = req.body
    const order = await prisma.order.findUnique({ where: { id: req.params.id }, include: { items: true } })
    if (!order) throw new AppError(404, 'Order not found')
    // Abandoned or expired checkouts were never paid, so there is nothing to ship or refund.
    if (!wasPaid(order)) throw new AppError(400, 'This checkout was never paid, so it cannot be updated')
    if (status === 'REFUNDED') throw new AppError(400, 'Use “Refund” to give money back. The status changes when the refund goes through.')
    if (order.status === 'CANCELLED' && status !== 'CANCELLED') throw new AppError(400, 'Cancelled orders cannot be reopened')

    const putBack = restock && LIVE.includes(order.status) && status === 'CANCELLED'
    const shipmentStatus = status === 'DELIVERED' ? 'DELIVERED' : status === 'SHIPPED' && order.shipmentStatus === 'UNFULFILLED' ? 'SHIPPED' : undefined

    const updated = await prisma.$transaction(
      async (tx) => {
        const o = await tx.order.update({ where: { id: order.id }, data: { status, ...(shipmentStatus && { shipmentStatus }) } })
        if (putBack) await restockOrder(tx, order, { actorId: req.user.id, note: `Order ${order.orderNumber} cancelled` })
        return o
      },
      { timeout: 20_000, maxWait: 10_000 },
    )
    await audit(req, {
      action: 'order.status',
      entityType: 'Order',
      entityId: order.id,
      summary: `Order ${order.orderNumber}: ${order.status} → ${status}${putBack ? ' (items restocked)' : ''}`,
      before: { status: order.status },
      after: { status, restocked: Boolean(putBack) },
    })
    res.json({ order: updated, restocked: Boolean(putBack) })
  },
)

// POST /api/admin/orders/:id/shipments { carrier, trackingNumber?, trackingUrl?, items?: [{ orderItemId, quantity }] }
// Without items, everything not yet sent goes in this parcel.
router.post(
  '/:id/shipments',
  manage,
  body('carrier').trim().isLength({ min: 2, max: 60 }).withMessage('Enter the delivery company'),
  body('trackingNumber').optional({ values: 'falsy' }).trim().isLength({ max: 80 }),
  body('trackingUrl').optional({ values: 'falsy' }).isURL({ protocols: ['https'], require_protocol: true }).withMessage('Tracking link must start with https://'),
  body('items').optional().isArray({ max: 50 }),
  body('items.*.orderItemId').isString(),
  body('items.*.quantity').isInt({ min: 1 }).toInt(),
  validate,
  async (req, res) => {
    const order = await prisma.order.findUnique({ where: { id: req.params.id }, include: { items: true, shipments: true } })
    if (!order) throw new AppError(404, 'Order not found')
    if (!wasPaid(order) || order.status === 'CANCELLED') throw new AppError(400, 'Only paid, active orders can be sent')

    // What has already been sent, so the same item is never sent twice.
    const sent = new Map()
    for (const s of order.shipments) for (const i of s.items) sent.set(i.orderItemId, (sent.get(i.orderItemId) ?? 0) + i.quantity)
    const remaining = new Map(order.items.map((i) => [i.id, i.quantity - (sent.get(i.id) ?? 0)]))
    const items = req.body.items?.length ? req.body.items : order.items.filter((i) => remaining.get(i.id) > 0).map((i) => ({ orderItemId: i.id, quantity: remaining.get(i.id) }))
    if (!items.length) throw new AppError(400, 'Everything in this order has already been sent')
    for (const i of items) {
      if (!remaining.has(i.orderItemId)) throw new AppError(400, 'That item is not in this order')
      if (i.quantity > remaining.get(i.orderItemId)) throw new AppError(400, `Only ${remaining.get(i.orderItemId)} of one item is left to send`)
      remaining.set(i.orderItemId, remaining.get(i.orderItemId) - i.quantity)
    }
    const allSent = [...remaining.values()].every((n) => n === 0)

    const shipment = await prisma.$transaction(async (tx) => {
      const s = await tx.shipment.create({
        data: { orderId: order.id, carrier: req.body.carrier, trackingNumber: req.body.trackingNumber || null, trackingUrl: req.body.trackingUrl || null, items, createdById: req.user.id },
      })
      await tx.order.update({ where: { id: order.id }, data: { shipmentStatus: allSent ? 'SHIPPED' : 'PARTIALLY_SHIPPED', status: allSent ? 'SHIPPED' : 'PROCESSING' } })
      return s
    })
    await audit(req, { action: 'order.ship', entityType: 'Order', entityId: order.id, summary: `Order ${order.orderNumber}: sent with ${shipment.carrier}${shipment.trackingNumber ? ` (${shipment.trackingNumber})` : ''}${allSent ? '' : ' – part of the order'}`, after: { carrier: shipment.carrier, trackingNumber: shipment.trackingNumber, items } })
    await orderShipped(order, shipment)
    res.status(201).json({ shipment, shipmentStatus: allSent ? 'SHIPPED' : 'PARTIALLY_SHIPPED' })
  },
)

// PATCH /api/admin/orders/:id/shipments/:shipmentId { delivered: true }
router.patch('/:id/shipments/:shipmentId', manage, body('delivered').isBoolean().toBoolean(), validate, async (req, res) => {
  const shipment = await prisma.shipment.findFirst({ where: { id: req.params.shipmentId, orderId: req.params.id } })
  if (!shipment) throw new AppError(404, 'Shipment not found')
  await prisma.shipment.update({ where: { id: shipment.id }, data: { deliveredAt: req.body.delivered ? new Date() : null } })
  const order = await prisma.order.findUnique({ where: { id: req.params.id }, include: { shipments: true } })
  const allDelivered = order.shipmentStatus === 'SHIPPED' && order.shipments.every((s) => s.deliveredAt)
  if (allDelivered) await prisma.order.update({ where: { id: order.id }, data: { shipmentStatus: 'DELIVERED', status: 'DELIVERED' } })
  await audit(req, { action: 'order.delivered', entityType: 'Order', entityId: order.id, summary: `Order ${order.orderNumber}: parcel with ${shipment.carrier} marked ${req.body.delivered ? 'delivered' : 'not delivered'}` })
  res.json({ delivered: req.body.delivered, orderDelivered: allDelivered })
})

// POST /api/admin/orders/:id/refunds { amountPence, reason, returnId? }
// Card payments are refunded through Stripe; Stripe's answer decides whether it worked.
router.post(
  '/:id/refunds',
  requirePermission('refunds.issue'),
  body('amountPence').isInt({ min: 1 }).withMessage('Enter an amount').toInt(),
  body('reason').trim().isLength({ min: 3, max: 300 }).withMessage('Give a reason'),
  body('returnId').optional({ values: 'falsy' }).isString(),
  validate,
  async (req, res) => {
    const order = await prisma.order.findUnique({ where: { id: req.params.id }, include: { refunds: true } })
    if (!order) throw new AppError(404, 'Order not found')
    if (!['PAID', 'PARTIALLY_REFUNDED'].includes(order.paymentStatus)) throw new AppError(400, 'Only paid orders can be refunded')
    if (order.refunds.some((r) => r.status === 'PENDING')) throw new AppError(409, 'Another refund for this order is still being processed')
    const refundable = order.totalPence - refundedSoFar(order)
    if (req.body.amountPence > refundable) throw new AppError(400, `You can refund at most £${(refundable / 100).toFixed(2)}`)

    const refund = await prisma.refund.create({
      data: { orderId: order.id, amountPence: req.body.amountPence, reason: req.body.reason, returnId: req.body.returnId || null, createdById: req.user.id },
    })

    let status = 'SUCCEEDED'
    let providerRef = null
    if (order.paymentProvider === 'stripe') {
      if (!order.paymentRef) {
        await prisma.refund.update({ where: { id: refund.id }, data: { status: 'FAILED' } })
        throw new AppError(400, "This order has no Stripe payment reference, so it can't be refunded automatically")
      }
      try {
        const r = await stripe().refunds.create({ payment_intent: order.paymentRef, amount: req.body.amountPence, metadata: { orderNumber: order.orderNumber, refundId: refund.id } }, { idempotencyKey: `refund-${refund.id}` })
        providerRef = r.id
        status = r.status === 'succeeded' ? 'SUCCEEDED' : r.status === 'failed' || r.status === 'canceled' ? 'FAILED' : 'PENDING'
      } catch (err) {
        await prisma.refund.update({ where: { id: refund.id }, data: { status: 'FAILED' } })
        throw err instanceof AppError ? err : new AppError(502, `Stripe could not refund this payment: ${err.message}`)
      }
    }
    // Manual payments (e.g. a club paying by bank transfer) are refunded by you outside the system,
    // so the refund is recorded as done.

    const fully = status === 'SUCCEEDED' && req.body.amountPence === refundable
    await prisma.$transaction(async (tx) => {
      await tx.refund.update({ where: { id: refund.id }, data: { status, providerRef } })
      if (status === 'SUCCEEDED') {
        await tx.order.update({ where: { id: order.id }, data: { paymentStatus: fully ? 'REFUNDED' : 'PARTIALLY_REFUNDED', ...(fully && { status: 'REFUNDED' }) } })
        if (req.body.returnId) await tx.returnRequest.updateMany({ where: { id: req.body.returnId, orderId: order.id }, data: { status: 'REFUNDED' } })
      }
    })
    await audit(req, { action: 'order.refund', entityType: 'Order', entityId: order.id, summary: `Order ${order.orderNumber}: refund £${(req.body.amountPence / 100).toFixed(2)} – ${status.toLowerCase()} (${req.body.reason})`, after: { amountPence: req.body.amountPence, status, providerRef } })
    res.status(201).json({ refund: { ...refund, status, providerRef } })
  },
)

// POST /api/admin/orders/:id/mark-paid { reference } — club orders paid by bank transfer.
// Card payments are confirmed by Stripe and can't be marked paid by hand.
router.post('/:id/mark-paid', manage, body('reference').trim().isLength({ min: 2, max: 100 }).withMessage('Enter the payment reference (e.g. the bank transfer reference)'), validate, async (req, res) => {
  const order = await prisma.order.findUnique({ where: { id: req.params.id } })
  if (!order) throw new AppError(404, 'Order not found')
  if (order.paymentProvider !== 'manual') throw new AppError(400, 'Card orders are confirmed by Stripe and cannot be marked paid by hand')
  if (order.paymentStatus === 'PAID') throw new AppError(409, 'This order is already paid')
  const updated = await prisma.order.update({ where: { id: order.id }, data: { paymentStatus: 'PAID', paidAt: new Date(), paymentProvider: 'manual', paymentRef: req.body.reference } })
  await audit(req, { action: 'order.mark-paid', entityType: 'Order', entityId: order.id, summary: `Order ${order.orderNumber}: payment recorded by hand (${req.body.reference})`, before: { paymentStatus: order.paymentStatus }, after: { paymentStatus: 'PAID', reference: req.body.reference } })
  res.json({ order: updated })
})

export default router
