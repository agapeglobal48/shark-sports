import { Router } from 'express'
import { body, query } from 'express-validator'
import { prisma } from '../config/db.js'
import { requirePermission } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError } from '../utils/AppError.js'
import { audit, auditRequests } from '../utils/audit.js'
import { pick, toInt } from '../utils/query.js'
import { MANUAL_REASONS, moveStock } from '../services/stock.js'
import { returnUpdated } from '../services/notify.js'
import { getSetting } from '../services/settings.js'
import { reportPdf } from '../services/pdf.js'
import ExcelJS from 'exceljs'

// Mounted at /api/admin (after the staff check in admin.routes.js)
const router = Router()
const nullable = { values: 'null' }
const pageOf = (req, def = 25) => ({ page: toInt(req.query.page, 1, { min: 1 }), limit: toInt(req.query.limit, def, { min: 1, max: 200 }) })
const paginate = (page, limit, total) => ({ page, limit, total, pages: Math.ceil(total / limit) })

// ─── Inventory ────────────────────────────────────────────
const inventoryView = requirePermission('inventory.edit', 'products.view')

// GET /api/admin/inventory?search=&filter=low|out&page=
router.get('/inventory', inventoryView, async (req, res) => {
  const { page, limit } = pageOf(req, 50)
  const s = String(req.query.search ?? '').trim()
  const threshold = toInt(req.query.threshold, Number((await getSetting('operations')).lowStockThreshold) || 5, { min: 0, max: 1000 })
  const where = {
    ...(req.query.filter === 'low' && { stock: { gt: 0, lte: threshold } }),
    ...(req.query.filter === 'out' && { stock: 0 }),
    ...(req.query.filter === 'reserved' && { reserved: { gt: 0 } }),
    ...(s && { OR: [{ sku: { contains: s, mode: 'insensitive' } }, { color: { product: { name: { contains: s, mode: 'insensitive' } } } }] }),
  }
  const [total, rows] = await Promise.all([
    prisma.variant.count({ where }),
    prisma.variant.findMany({
      where,
      orderBy: [{ stock: 'asc' }, { sku: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
      select: { id: true, sku: true, size: true, stock: true, reserved: true, color: { select: { name: true, product: { select: { id: true, name: true, status: true } } } } },
    }),
  ])
  res.json({
    // stock = on hand; reserved = held by unpaid checkouts; available = what shoppers can buy.
    variants: rows.map((v) => ({ id: v.id, sku: v.sku, size: v.size, stock: v.stock, reserved: v.reserved, available: Math.max(0, v.stock - v.reserved), colorName: v.color.name, productId: v.color.product.id, productName: v.color.product.name, productStatus: v.color.product.status })),
    threshold,
    pagination: paginate(page, limit, total),
  })
})

// POST /api/admin/inventory/:variantId/adjust { change, reason, note }
router.post(
  '/inventory/:variantId/adjust',
  requirePermission('inventory.edit'),
  body('change').isInt({ min: -100000, max: 100000 }).toInt().custom((v) => v !== 0).withMessage('Enter how many to add (e.g. 10) or remove (e.g. -2)'),
  body('reason').isIn(MANUAL_REASONS).withMessage('Choose a reason'),
  body('note').optional(nullable).trim().isLength({ max: 200 }),
  validate,
  async (req, res) => {
    const stock = await prisma.$transaction((tx) => moveStock(tx, { variantId: req.params.variantId, change: req.body.change, reason: req.body.reason, note: req.body.note || null, actorId: req.user.id }))
    const v = await prisma.variant.findUnique({ where: { id: req.params.variantId }, select: { sku: true } })
    await audit(req, { action: 'stock.adjust', entityType: 'Variant', entityId: req.params.variantId, summary: `${v.sku}: ${req.body.change > 0 ? '+' : ''}${req.body.change} (${req.body.reason.toLowerCase()}) → ${stock} in stock`, after: req.body })
    res.json({ stock })
  },
)

// GET /api/admin/inventory/:variantId/movements
router.get('/inventory/:variantId/movements', inventoryView, async (req, res) => {
  const movements = await prisma.stockMovement.findMany({
    where: { variantId: req.params.variantId },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: { order: { select: { id: true, orderNumber: true } } },
  })
  const actors = await prisma.user.findMany({ where: { id: { in: [...new Set(movements.map((m) => m.actorId).filter(Boolean))] } }, select: { id: true, email: true } })
  const email = new Map(actors.map((a) => [a.id, a.email]))
  res.json({ movements: movements.map((m) => ({ ...m, actorEmail: m.actorId ? email.get(m.actorId) ?? null : null })) })
})

// ─── Delivery methods ─────────────────────────────────────
const shippingRules = (isUpdate) => {
  const req = (c) => (isUpdate ? c.optional() : c)
  return [
    req(body('name').trim().isLength({ min: 2, max: 60 }).withMessage('Enter a name')),
    body('description').optional(nullable).trim().isLength({ max: 200 }),
    req(body('pricePence').isInt({ min: 0, max: 100000 }).withMessage('Enter a price in pence').toInt()),
    body('freeOverPence').optional(nullable).isInt({ min: 0 }).toInt(),
    body('minDays').optional(nullable).isInt({ min: 0, max: 60 }).toInt(),
    body('maxDays').optional(nullable).isInt({ min: 0, max: 60 }).toInt(),
    body('sortOrder').optional().isInt({ min: 0 }).toInt(),
    body('isActive').optional().isBoolean().toBoolean(),
    body().custom((b) => !(b.minDays != null && b.maxDays != null && b.maxDays < b.minDays)).withMessage('Maximum days must be at least the minimum'),
  ]
}
const SHIPPING_FIELDS = ['name', 'description', 'pricePence', 'freeOverPence', 'minDays', 'maxDays', 'sortOrder', 'isActive']
const shippingEdit = requirePermission('shipping.edit')
router.use('/shipping-methods', auditRequests('ShippingMethod'))
router.get('/shipping-methods', shippingEdit, async (req, res) => res.json({ methods: await prisma.shippingMethod.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }) }))
router.post('/shipping-methods', shippingEdit, shippingRules(false), validate, async (req, res) => {
  const method = await prisma.shippingMethod.create({ data: pick(req.body, SHIPPING_FIELDS) })
  res.locals.createdId = method.id
  res.status(201).json({ method })
})
router.patch('/shipping-methods/:id', shippingEdit, shippingRules(true), validate, async (req, res) => {
  res.json({ method: await prisma.shippingMethod.update({ where: { id: req.params.id }, data: pick(req.body, SHIPPING_FIELDS) }) })
})
router.delete('/shipping-methods/:id', shippingEdit, async (req, res) => {
  // Past orders keep the method's name, so deleting is safe. At least one must stay switched on.
  const others = await prisma.shippingMethod.count({ where: { isActive: true, id: { not: req.params.id } } })
  if (!others) throw new AppError(409, 'Keep at least one delivery method switched on')
  await prisma.shippingMethod.delete({ where: { id: req.params.id } })
  res.status(204).end()
})

// ─── Discount codes ───────────────────────────────────────
const promoRules = (isUpdate) => {
  const req = (c) => (isUpdate ? c.optional() : c)
  return [
    req(body('code').trim().toUpperCase().matches(/^[A-Z0-9_-]{3,30}$/).withMessage('Codes are 3–30 letters, numbers, - or _')),
    body('description').optional(nullable).trim().isLength({ max: 200 }),
    req(body('type').isIn(['PERCENT', 'FIXED', 'FREE_SHIPPING']).withMessage('Choose a discount type')),
    body('value').optional().isInt({ min: 0, max: 10_000_000 }).toInt(),
    body('minSpendPence').optional(nullable).isInt({ min: 0 }).toInt(),
    body('maxDiscountPence').optional(nullable).isInt({ min: 1 }).toInt(),
    body('startsAt').optional(nullable).isISO8601().toDate(),
    body('endsAt').optional(nullable).isISO8601().toDate(),
    body('maxUses').optional(nullable).isInt({ min: 1 }).toInt(),
    body('perCustomerLimit').optional(nullable).isInt({ min: 1 }).toInt(),
    body('isActive').optional().isBoolean().toBoolean(),
    body().custom((b) => !(b.type === 'PERCENT' && (b.value < 1 || b.value > 100))).withMessage('A percentage must be 1–100'),
    body().custom((b) => !(b.type === 'FIXED' && !(b.value > 0))).withMessage('Enter the amount off in pence'),
    body().custom((b) => !(b.startsAt && b.endsAt && new Date(b.endsAt) <= new Date(b.startsAt))).withMessage('The end must be after the start'),
  ]
}
const PROMO_FIELDS = ['code', 'description', 'type', 'value', 'minSpendPence', 'maxDiscountPence', 'startsAt', 'endsAt', 'maxUses', 'perCustomerLimit', 'isActive']
const promoEdit = requirePermission('promotions.edit')
router.use('/promotions', auditRequests('Promotion'))
router.get('/promotions', promoEdit, async (req, res) => res.json({ promotions: await prisma.promotion.findMany({ orderBy: { createdAt: 'desc' } }) }))
router.post('/promotions', promoEdit, promoRules(false), validate, async (req, res) => {
  const promotion = await prisma.promotion.create({ data: pick(req.body, PROMO_FIELDS) })
  res.locals.createdId = promotion.id
  res.status(201).json({ promotion })
})
router.patch('/promotions/:id', promoEdit, promoRules(true), validate, async (req, res) => {
  const current = await prisma.promotion.findUnique({ where: { id: req.params.id } })
  if (!current) throw new AppError(404, 'Discount code not found')
  // Once used, the code and its maths are fixed so past orders still make sense.
  if (current.usedCount > 0 && ['code', 'type', 'value'].some((k) => req.body[k] !== undefined && req.body[k] !== current[k])) {
    throw new AppError(409, 'This code has been used, so its code, type and amount can no longer change. Create a new code instead.')
  }
  res.json({ promotion: await prisma.promotion.update({ where: { id: req.params.id }, data: pick(req.body, PROMO_FIELDS) }) })
})
router.delete('/promotions/:id', promoEdit, async (req, res) => {
  const p = await prisma.promotion.findUnique({ where: { id: req.params.id } })
  if (p?.usedCount) throw new AppError(409, 'This code has been used. Switch it off instead of deleting it.')
  await prisma.promotion.delete({ where: { id: req.params.id } })
  res.status(204).end()
})

// ─── Returns ──────────────────────────────────────────────
const returnsManage = requirePermission('returns.manage')
router.get('/returns', returnsManage, async (req, res) => {
  const { page, limit } = pageOf(req)
  const where = req.query.status ? { status: String(req.query.status) } : {}
  const [total, rows] = await Promise.all([
    prisma.returnRequest.count({ where }),
    prisma.returnRequest.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit, include: { order: { select: { id: true, orderNumber: true, email: true, shipFullName: true } } } }),
  ])
  res.json({ returns: rows, pagination: paginate(page, limit, total) })
})

router.get('/returns/:id', returnsManage, async (req, res) => {
  const ret = await prisma.returnRequest.findUnique({
    where: { id: req.params.id },
    include: { order: { include: { items: true, refunds: true } }, refunds: true },
  })
  if (!ret) throw new AppError(404, 'Return not found')
  res.json({ return: ret })
})

// PATCH /api/admin/returns/:id { action: approve|reject|receive|close, note, restock }
const NEXT = { approve: ['REQUESTED', 'APPROVED'], reject: ['REQUESTED', 'REJECTED'], receive: ['APPROVED', 'RECEIVED'], close: [null, 'CLOSED'] }
router.patch(
  '/returns/:id',
  returnsManage,
  body('action').isIn(Object.keys(NEXT)).withMessage('Unknown action'),
  body('note').optional(nullable).trim().isLength({ max: 500 }),
  body('restock').optional().isBoolean().toBoolean(),
  body().custom((b) => b.action !== 'reject' || (b.note && b.note.trim().length >= 3)).withMessage('Give the customer a reason for rejecting'),
  validate,
  async (req, res) => {
    const ret = await prisma.returnRequest.findUnique({ where: { id: req.params.id }, include: { order: { include: { items: true } } } })
    if (!ret) throw new AppError(404, 'Return not found')
    const [from, to] = NEXT[req.body.action]
    if (from && ret.status !== from) throw new AppError(409, `This return is ${ret.status.toLowerCase()}, so it can't be ${req.body.action}d now`)
    if (req.body.action === 'close' && ['CLOSED', 'REJECTED'].includes(ret.status)) throw new AppError(409, 'This return is already closed')

    const updated = await prisma.$transaction(async (tx) => {
      // Returned items go back on sale only after they've arrived and been checked.
      let restocked = ret.restocked
      if (req.body.action === 'receive' && req.body.restock) {
        const byId = new Map(ret.order.items.map((i) => [i.id, i]))
        for (const line of ret.items) {
          const item = byId.get(line.orderItemId)
          if (item?.variantId) await moveStock(tx, { variantId: item.variantId, change: line.quantity, reason: 'RETURN', orderId: ret.orderId, actorId: req.user.id, note: `Return ${ret.reference}` })
        }
        restocked = true
      }
      return tx.returnRequest.update({ where: { id: ret.id }, data: { status: to, decisionNote: req.body.note ?? ret.decisionNote, restocked } })
    })
    await audit(req, { action: `return.${req.body.action}`, entityType: 'ReturnRequest', entityId: ret.id, summary: `Return ${ret.reference}: ${ret.status} → ${to}${updated.restocked && !ret.restocked ? ' (restocked)' : ''}`, before: { status: ret.status }, after: { status: to, note: req.body.note } })
    await returnUpdated(updated, ret.order.email)
    res.json({ return: updated })
  },
)

// ─── Customers ────────────────────────────────────────────
const customersView = requirePermission('customers.view')
router.get('/customers', customersView, async (req, res) => {
  const { page, limit } = pageOf(req)
  const s = String(req.query.search ?? '').trim()
  const where = { role: 'CUSTOMER', ...(s && { OR: [{ email: { contains: s, mode: 'insensitive' } }, { name: { contains: s, mode: 'insensitive' } }] }) }
  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      select: { id: true, name: true, email: true, isActive: true, createdAt: true, marketingConsent: true, emailVerifiedAt: true, orgMember: { select: { org: { select: { id: true, name: true } } } } },
    }),
  ])
  const spend = await prisma.order.groupBy({ by: ['userId'], where: { userId: { in: users.map((u) => u.id) }, paymentStatus: { in: ['PAID', 'PARTIALLY_REFUNDED'] } }, _count: true, _sum: { totalPence: true } })
  const byUser = new Map(spend.map((s) => [s.userId, s]))
  res.json({
    customers: users.map((u) => ({ ...u, orderCount: byUser.get(u.id)?._count ?? 0, spentPence: byUser.get(u.id)?._sum.totalPence ?? 0 })),
    pagination: paginate(page, limit, total),
  })
})

router.get('/customers/:id', customersView, async (req, res) => {
  const user = await prisma.user.findFirst({
    where: { id: req.params.id, role: 'CUSTOMER' },
    select: {
      id: true, name: true, email: true, phone: true, isActive: true, createdAt: true, lastLoginAt: true, emailVerifiedAt: true,
      termsAcceptedAt: true, termsVersion: true, marketingConsent: true, marketingConsentAt: true, staffNote: true,
      addresses: true,
      orders: { where: { status: { not: 'PENDING' } }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, orderNumber: true, status: true, paymentStatus: true, totalPence: true, createdAt: true } },
      returns: { orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, reference: true, status: true, createdAt: true } },
      enquiries: { orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, reference: true, topic: true, status: true, createdAt: true } },
      orgMember: { select: { role: true, org: { select: { id: true, name: true } } } },
    },
  })
  if (!user) throw new AppError(404, 'Customer not found')
  res.json({ customer: user })
})

router.patch(
  '/customers/:id',
  requirePermission('customers.manage'),
  body('isActive').optional().isBoolean().toBoolean(),
  body('staffNote').optional(nullable).trim().isLength({ max: 2000 }),
  body().custom((b) => b.isActive !== false || (b.reason && b.reason.trim().length >= 3)).withMessage('Give a reason for suspending this account'),
  validate,
  async (req, res) => {
    const user = await prisma.user.findFirst({ where: { id: req.params.id, role: 'CUSTOMER' } })
    if (!user) throw new AppError(404, 'Customer not found')
    const data = pick(req.body, ['isActive', 'staffNote'])
    // Suspending signs them out everywhere.
    if (data.isActive === false) data.tokenVersion = { increment: 1 }
    await prisma.user.update({ where: { id: user.id }, data })
    await audit(req, {
      action: req.body.isActive === false ? 'customer.suspend' : req.body.isActive === true ? 'customer.reactivate' : 'customer.note',
      entityType: 'User',
      entityId: user.id,
      summary: `${user.email}: ${req.body.isActive === false ? `suspended (${req.body.reason})` : req.body.isActive === true ? 'reactivated' : 'note updated'}`,
    })
    res.json({ ok: true })
  },
)

// ─── Contact form messages ────────────────────────────────
const supportManage = requirePermission('support.manage')
router.get('/enquiries', supportManage, async (req, res) => {
  const { page, limit } = pageOf(req)
  const where = req.query.status ? { status: String(req.query.status) } : {}
  const [total, enquiries, open] = await Promise.all([
    prisma.enquiry.count({ where }),
    prisma.enquiry.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
    prisma.enquiry.count({ where: { status: 'OPEN' } }),
  ])
  res.json({ enquiries, open, pagination: paginate(page, limit, total) })
})
router.patch(
  '/enquiries/:id',
  supportManage,
  body('status').optional().isIn(['OPEN', 'ANSWERED', 'CLOSED']),
  body('staffNote').optional(nullable).trim().isLength({ max: 2000 }),
  validate,
  async (req, res) => {
    const enquiry = await prisma.enquiry.update({ where: { id: req.params.id }, data: pick(req.body, ['status', 'staffNote']) })
    await audit(req, { action: 'enquiry.update', entityType: 'Enquiry', entityId: enquiry.id, summary: `Message ${enquiry.reference}: ${enquiry.status.toLowerCase()}` })
    res.json({ enquiry })
  },
)

// ─── Newsletter list ──────────────────────────────────────
router.get('/newsletter', requirePermission('reports.view', 'customers.view'), async (req, res) => {
  const [subscribed, unsubscribed, recent] = await Promise.all([
    prisma.newsletterSubscriber.count({ where: { subscribed: true } }),
    prisma.newsletterSubscriber.count({ where: { subscribed: false } }),
    prisma.newsletterSubscriber.findMany({ orderBy: { createdAt: 'desc' }, take: 50, select: { email: true, subscribed: true, consentAt: true, unsubscribedAt: true, source: true } }),
  ])
  res.json({ subscribed, unsubscribed, recent })
})

// ─── Reports ──────────────────────────────────────────────
const reportsView = requirePermission('reports.view')
const SOLD = { paymentStatus: { in: ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'] } }

function range(req) {
  const to = req.query.to ? new Date(`${req.query.to}T23:59:59.999Z`) : new Date()
  const from = req.query.from ? new Date(`${req.query.from}T00:00:00.000Z`) : new Date(to.getTime() - 29 * 24 * 60 * 60 * 1000)
  if (Number.isNaN(from) || Number.isNaN(to)) throw new AppError(400, 'Invalid dates')
  if (from > to) throw new AppError(400, 'The start date must be before the end date')
  if (to - from > 366 * 24 * 60 * 60 * 1000) throw new AppError(400, 'Choose a period of up to a year')
  return { from, to }
}

// GET /api/admin/reports/sales?from=2026-11-01&to=2026-11-30
// Figures are by payment date, in pounds incl. VAT. Net = paid total − refunds.
router.get(
  '/reports/sales',
  reportsView,
  query('from').optional({ values: 'falsy' }).isISO8601(),
  query('to').optional({ values: 'falsy' }).isISO8601(),
  validate,
  async (req, res) => {
    const { from, to } = range(req)
    const where = { ...SOLD, paidAt: { gte: from, lte: to } }
    const [orders, refunds, items, statusCounts, returns] = await Promise.all([
      prisma.order.findMany({ where, select: { paidAt: true, totalPence: true, discountPence: true, shippingPence: true, taxPence: true, channel: true } }),
      prisma.refund.findMany({ where: { status: 'SUCCEEDED', createdAt: { gte: from, lte: to } }, select: { amountPence: true } }),
      prisma.orderItem.findMany({ where: { order: where }, select: { productName: true, productSlug: true, quantity: true, unitPricePence: true, variant: { select: { color: { select: { product: { select: { category: { select: { name: true } } } } } } } } } }),
      prisma.order.groupBy({ by: ['status'], where: { createdAt: { gte: from, lte: to }, status: { not: 'PENDING' } }, _count: true }),
      prisma.returnRequest.count({ where: { createdAt: { gte: from, lte: to } } }),
    ])
    const gross = orders.reduce((n, o) => n + o.totalPence, 0)
    const refunded = refunds.reduce((n, r) => n + r.amountPence, 0)
    const days = new Map()
    for (let d = new Date(from); d <= to; d = new Date(d.getTime() + 86400000)) days.set(d.toISOString().slice(0, 10), { date: d.toISOString().slice(0, 10), orders: 0, salesPence: 0, b2cPence: 0, b2bPence: 0 })
    for (const o of orders) {
      const day = days.get(o.paidAt.toISOString().slice(0, 10))
      if (day) {
        day.orders += 1
        day.salesPence += o.totalPence
        day[o.channel === 'B2B' ? 'b2bPence' : 'b2cPence'] += o.totalPence
      }
    }
    // Work in progress right now (not limited to the period).
    const [toFulfil, returnsOpen, quotesOpen, requestsOpen, kitWaiting, invoicedUnpaid] = await Promise.all([
      prisma.order.count({ where: { status: { in: ['PAID', 'PROCESSING'] } } }),
      prisma.returnRequest.count({ where: { status: { in: ['REQUESTED', 'APPROVED', 'RECEIVED'] } } }),
      prisma.quote.aggregate({ where: { status: { in: ['ISSUED', 'REVISION_REQUESTED'] } }, _count: true, _sum: { totalPence: true } }),
      prisma.bulkRequest.count({ where: { status: 'SUBMITTED' } }),
      prisma.kitDesign.count({ where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } } }),
      prisma.order.aggregate({ where: { paymentProvider: 'manual', paymentStatus: 'UNPAID', status: { not: 'CANCELLED' } }, _count: true, _sum: { totalPence: true } }),
    ])
    const byProduct = new Map()
    const byCategory = new Map()
    for (const i of items) {
      const p = byProduct.get(i.productName) ?? { name: i.productName, slug: i.productSlug, units: 0, salesPence: 0 }
      p.units += i.quantity
      p.salesPence += i.quantity * i.unitPricePence
      byProduct.set(i.productName, p)
      const cat = i.variant?.color.product.category.name ?? 'Unknown (product deleted)'
      byCategory.set(cat, (byCategory.get(cat) ?? 0) + i.quantity * i.unitPricePence)
    }
    res.json({
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
      totals: {
        orders: orders.length,
        grossPence: gross,
        refundedPence: refunded,
        netPence: gross - refunded,
        averageOrderPence: orders.length ? Math.round(gross / orders.length) : 0,
        discountsPence: orders.reduce((n, o) => n + o.discountPence, 0),
        b2bOrders: orders.filter((o) => o.channel === 'B2B').length,
        b2bPence: orders.filter((o) => o.channel === 'B2B').reduce((n, o) => n + o.totalPence, 0),
        vatPence: orders.reduce((n, o) => n + (o.taxPence ?? 0), 0),
        returns,
      },
      pending: { toFulfil, returnsOpen },
      pipeline: {
        quotesOpen: quotesOpen._count,
        quotesOpenPence: quotesOpen._sum.totalPence ?? 0,
        requestsOpen,
        kitWaiting,
        invoicedUnpaid: invoicedUnpaid._count,
        invoicedUnpaidPence: invoicedUnpaid._sum.totalPence ?? 0,
      },
      daily: [...days.values()],
      topProducts: [...byProduct.values()].sort((a, b) => b.salesPence - a.salesPence).slice(0, 10),
      byCategory: [...byCategory.entries()].map(([name, salesPence]) => ({ name, salesPence })).sort((a, b) => b.salesPence - a.salesPence),
      statusCounts: Object.fromEntries(statusCounts.map((s) => [s.status, s._count])),
    })
  },
)

const csvCell = (v) => {
  const s = v == null ? '' : v instanceof Date ? v.toISOString() : String(v)
  // Quote everything, and stop spreadsheet apps treating text as a formula.
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`
}
const toCsv = (header, rows) => [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')
const pounds = (p) => (p / 100).toFixed(2)

// The rows behind each export: { title, columns: [{ label, width?, align?, money? }], rows }
async function exportData(type, req) {
  if (type === 'orders') {
    const { from, to } = range(req)
    const orders = await prisma.order.findMany({ where: { createdAt: { gte: from, lte: to }, status: { not: 'PENDING' } }, orderBy: { createdAt: 'asc' }, include: { org: { select: { name: true } } } })
    return {
      title: `Orders ${from.toISOString().slice(0, 10)} to ${to.toISOString().slice(0, 10)}`,
      columns: [
        { label: 'Order', width: 1.3 },
        { label: 'Date', width: 1.1, date: true },
        { label: 'Channel', width: 0.8 },
        { label: 'Organisation', width: 1.4 },
        { label: 'Email', width: 2 },
        { label: 'Status', width: 1 },
        { label: 'Payment', width: 1 },
        { label: 'Delivery', width: 1.1 },
        { label: 'Subtotal £', money: true },
        { label: 'Discount £', money: true },
        { label: 'Delivery £', money: true },
        { label: 'VAT incl. £', money: true },
        { label: 'Total £', money: true },
        { label: 'Code', width: 1 },
      ],
      rows: orders.map((o) => [o.orderNumber, o.createdAt, o.channel, o.org?.name, o.email, o.status, o.paymentStatus, o.shipmentStatus, o.subtotalPence, o.discountPence, o.shippingPence, o.taxPence, o.totalPence, o.promotionCode]),
    }
  }
  if (type === 'inventory') {
    const variants = await prisma.variant.findMany({ orderBy: { sku: 'asc' }, include: { color: { include: { product: { select: { name: true, status: true } } } } } })
    return {
      title: `Inventory on ${new Date().toISOString().slice(0, 10)}`,
      columns: [{ label: 'SKU', width: 2 }, { label: 'Product', width: 2.5 }, { label: 'Colour' }, { label: 'Size', width: 0.7 }, { label: 'On hand', align: 'right', width: 0.8 }, { label: 'Reserved', align: 'right', width: 0.8 }, { label: 'Available', align: 'right', width: 0.8 }, { label: 'Status' }],
      rows: variants.map((v) => [v.sku, v.color.product.name, v.color.name, v.size, v.stock, v.reserved, Math.max(0, v.stock - v.reserved), v.color.product.status]),
    }
  }
  if (type === 'sales') {
    const { from, to } = range(req)
    const orders = await prisma.order.findMany({ where: { ...SOLD, paidAt: { gte: from, lte: to } }, select: { paidAt: true, totalPence: true, taxPence: true, discountPence: true, channel: true } })
    const days = new Map()
    for (const o of orders) {
      const k = o.paidAt.toISOString().slice(0, 10)
      const d = days.get(k) ?? { orders: 0, b2c: 0, b2b: 0, discount: 0, vat: 0 }
      d.orders++
      d[o.channel === 'B2B' ? 'b2b' : 'b2c'] += o.totalPence
      d.discount += o.discountPence
      d.vat += o.taxPence ?? 0
      days.set(k, d)
    }
    return {
      title: `Sales by day ${from.toISOString().slice(0, 10)} to ${to.toISOString().slice(0, 10)}`,
      columns: [{ label: 'Date' }, { label: 'Orders', align: 'right' }, { label: 'Shop £', money: true }, { label: 'Clubs £', money: true }, { label: 'Discounts £', money: true }, { label: 'VAT incl. £', money: true }, { label: 'Total £', money: true }],
      rows: [...days.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, d]) => [k, d.orders, d.b2c, d.b2b, d.discount, d.vat, d.b2c + d.b2b]),
    }
  }
  // Customers: only details needed for running the shop (no addresses), and marketing consent.
  const users = await prisma.user.findMany({ where: { role: 'CUSTOMER' }, orderBy: { createdAt: 'asc' }, select: { name: true, email: true, createdAt: true, isActive: true, marketingConsent: true } })
  return {
    title: 'Customers',
    columns: [{ label: 'Name', width: 1.5 }, { label: 'Email', width: 2.5 }, { label: 'Joined', date: true }, { label: 'Active', width: 0.6 }, { label: 'Marketing emails', width: 1 }],
    rows: users.map((u) => [u.name, u.email, u.createdAt, u.isActive ? 'yes' : 'no', u.marketingConsent ? 'yes' : 'no']),
  }
}

// Formats a cell for CSV/PDF: money columns in pounds, dates as yyyy-mm-dd.
const display = (col, v) => (v == null ? '' : col.money ? pounds(v) : v instanceof Date ? v.toISOString().slice(0, 10) : v)

// GET /api/admin/reports/export?type=orders|inventory|customers|sales&format=csv|xlsx|pdf&from&to
router.get(
  '/reports/export',
  reportsView,
  query('type').isIn(['orders', 'inventory', 'customers', 'sales']),
  query('format').optional().isIn(['csv', 'xlsx', 'pdf']),
  validate,
  async (req, res) => {
    const type = req.query.type
    const format = req.query.format ?? 'csv'
    const data = await exportData(type, req)
    await audit(req, { action: 'report.export', entityType: 'Report', summary: `Exported ${type} as ${format.toUpperCase()}${req.query.from ? ` ${req.query.from} to ${req.query.to ?? 'today'}` : ''}` })
    const base = `mako-${type}-${new Date().toISOString().slice(0, 10)}`

    if (format === 'pdf') {
      return reportPdf(res, {
        filename: `${base}.pdf`,
        title: data.title,
        subtitle: `${data.rows.length} rows · exported ${new Date().toLocaleString('en-GB')}`,
        columns: data.columns.map((c) => ({ ...c, align: c.money ? 'right' : c.align })),
        rows: data.rows.map((r) => r.map((v, i) => display(data.columns[i], v))),
      })
    }

    if (format === 'xlsx') {
      const wb = new ExcelJS.Workbook()
      wb.creator = 'Mako Sports'
      const ws = wb.addWorksheet(type[0].toUpperCase() + type.slice(1), { views: [{ state: 'frozen', ySplit: 1 }] })
      ws.columns = data.columns.map((c) => ({
        header: c.label,
        width: Math.round(12 * (c.width ?? 1)) + 4,
        style: c.money ? { numFmt: '£#,##0.00' } : c.date ? { numFmt: 'dd/mm/yyyy' } : {},
      }))
      ws.getRow(1).font = { bold: true }
      // Real numbers and dates (not text), so totals and filters work in Excel. Text that looks like a formula is prefixed.
      for (const r of data.rows) ws.addRow(r.map((v, i) => (v == null ? null : data.columns[i].money ? v / 100 : typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : v)))
      ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: data.columns.length } }
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.setHeader('Content-Disposition', `attachment; filename="${base}.xlsx"`)
      await wb.xlsx.write(res)
      return res.end()
    }

    const csv = toCsv(
      data.columns.map((c) => c.label),
      data.rows.map((r) => r.map((v, i) => display(data.columns[i], v))),
    )
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="${base}.csv"`)
    res.send('\ufeff' + csv)
  },
)

export default router
