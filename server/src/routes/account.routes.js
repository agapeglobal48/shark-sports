import { Router } from 'express'
import { body, param } from 'express-validator'
import { prisma } from '../config/db.js'
import { getSetting } from '../services/settings.js'
import { invoicePdf } from '../services/pdf.js'
import { requireAuth } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError } from '../utils/AppError.js'
import { withReference } from '../utils/refs.js'
import { liveProductWhere } from '../utils/visibility.js'
import { MAX_LINES, MAX_QTY_PER_LINE } from '../config/shop.js'
import { publicOrder } from './checkout.routes.js'
import { returnUpdated } from '../services/notify.js'

// Mounted at /api/account — everything here is for the logged-in customer's own data.
const router = Router()
router.use(requireAuth)

const nullable = { values: 'null' }

// ─── Profile ───
router.patch(
  '/profile',
  body('name').optional().trim().isLength({ min: 2, max: 80 }).withMessage('Name must be 2–80 characters'),
  body('phone').optional(nullable).trim().isLength({ max: 30 }).withMessage('Phone number is too long'),
  validate,
  async (req, res) => {
    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: { ...(req.body.name !== undefined && { name: req.body.name }), ...(req.body.phone !== undefined && { phone: req.body.phone || null }) },
      select: { id: true, name: true, phone: true },
    })
    res.json({ user })
  },
)

// ─── Address book ───
const addressRules = (isUpdate) => {
  const req = (chain) => (isUpdate ? chain.optional() : chain)
  return [
    body('label').optional(nullable).trim().isLength({ max: 40 }),
    req(body('fullName').trim().isLength({ min: 2, max: 80 }).withMessage('Enter the name for delivery')),
    req(body('line1').trim().isLength({ min: 2, max: 120 }).withMessage('Enter the first line of the address')),
    body('line2').optional(nullable).trim().isLength({ max: 120 }),
    req(body('city').trim().isLength({ min: 2, max: 80 }).withMessage('Enter the town or city')),
    body('county').optional(nullable).trim().isLength({ max: 80 }),
    // UK postcodes (we deliver to the UK only for now).
    req(body('postcode').trim().toUpperCase().matches(/^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/).withMessage('Enter a valid UK postcode, e.g. SW1A 1AA')),
    body('phone').optional(nullable).trim().isLength({ max: 30 }),
    body('isDefault').optional().isBoolean().toBoolean(),
  ]
}
const ADDRESS_FIELDS = ['fullName', 'line1', 'line2', 'city', 'county', 'postcode', 'phone', 'isDefault']
const pickAddress = (b) => Object.fromEntries(ADDRESS_FIELDS.filter((k) => b[k] !== undefined).map((k) => [k, b[k] === '' ? null : b[k]]))

router.get('/addresses', async (req, res) => {
  res.json({ addresses: await prisma.address.findMany({ where: { userId: req.user.id }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] }) })
})

router.post('/addresses', addressRules(false), validate, async (req, res) => {
  const count = await prisma.address.count({ where: { userId: req.user.id } })
  if (count >= 20) throw new AppError(400, 'You can save up to 20 addresses')
  const data = { ...pickAddress(req.body), userId: req.user.id, country: 'GB' }
  // The first address becomes the default.
  if (count === 0) data.isDefault = true
  const address = await prisma.$transaction(async (tx) => {
    if (data.isDefault) await tx.address.updateMany({ where: { userId: req.user.id }, data: { isDefault: false } })
    return tx.address.create({ data })
  })
  res.status(201).json({ address })
})

async function ownAddress(req) {
  const a = await prisma.address.findFirst({ where: { id: req.params.id, userId: req.user.id } })
  if (!a) throw new AppError(404, 'Address not found')
  return a
}

router.patch('/addresses/:id', addressRules(true), validate, async (req, res) => {
  await ownAddress(req)
  const data = pickAddress(req.body)
  const address = await prisma.$transaction(async (tx) => {
    if (data.isDefault) await tx.address.updateMany({ where: { userId: req.user.id }, data: { isDefault: false } })
    return tx.address.update({ where: { id: req.params.id }, data })
  })
  res.json({ address })
})

router.delete('/addresses/:id', async (req, res) => {
  const a = await ownAddress(req)
  await prisma.$transaction(async (tx) => {
    await tx.address.delete({ where: { id: a.id } })
    // Past orders keep their own copy of the address, so nothing else changes.
    if (a.isDefault) {
      const next = await tx.address.findFirst({ where: { userId: req.user.id }, orderBy: { createdAt: 'asc' } })
      if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } })
    }
  })
  res.status(204).end()
})

// ─── Wishlist ───
router.get('/wishlist', async (req, res) => {
  const rows = await prisma.wishlistItem.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: 'desc' },
    include: {
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          pricePence: true,
          compareAtPricePence: true,
          status: true,
          publishAt: true,
          colors: { orderBy: { sortOrder: 'asc' }, select: { variants: { select: { stock: true } }, media: { where: { type: 'IMAGE' }, orderBy: { sortOrder: 'asc' }, take: 1, select: { url: true } } } },
        },
      },
    },
  })
  const now = new Date()
  res.json({
    items: rows.map(({ product: p, createdAt }) => ({
      productId: p.id,
      name: p.name,
      slug: p.slug,
      pricePence: p.pricePence,
      compareAtPricePence: p.compareAtPricePence,
      image: p.colors.find((c) => c.media.length)?.media[0]?.url ?? null,
      // Prices and stock are always current; saving to the wishlist doesn't hold stock.
      available: (p.status === 'PUBLISHED' || (p.status === 'SCHEDULED' && p.publishAt <= now)) && p.colors.some((c) => c.variants.some((v) => v.stock > 0)),
      addedAt: createdAt,
    })),
  })
})

router.post('/wishlist', body('productId').isString().notEmpty(), validate, async (req, res) => {
  const product = await prisma.product.findFirst({ where: { id: req.body.productId, ...liveProductWhere() }, select: { id: true } })
  if (!product) throw new AppError(404, 'Product not found')
  await prisma.wishlistItem.upsert({
    where: { userId_productId: { userId: req.user.id, productId: product.id } },
    update: {},
    create: { userId: req.user.id, productId: product.id },
  })
  res.status(201).json({ saved: true })
})

router.delete('/wishlist/:productId', async (req, res) => {
  await prisma.wishlistItem.deleteMany({ where: { userId: req.user.id, productId: req.params.productId } })
  res.status(204).end()
})

// ─── Saved bag (so it follows the customer between devices) ───
// Returns what the bag drawer shows, with current prices and stock. Sizes that are gone or no
// longer on sale are left out.
router.get('/cart', async (req, res) => {
  const cart = await prisma.cart.findUnique({
    where: { userId: req.user.id },
    include: {
      items: {
        include: {
          variant: {
            include: {
              color: { select: { name: true, media: { where: { type: 'IMAGE' }, orderBy: { sortOrder: 'asc' }, take: 1, select: { url: true } }, product: { select: { name: true, slug: true, pricePence: true, status: true, publishAt: true } } } },
            },
          },
        },
      },
    },
  })
  const now = new Date()
  const live = (p) => p.status === 'PUBLISHED' || (p.status === 'SCHEDULED' && p.publishAt <= now)
  const items = (cart?.items ?? [])
    .map((i) => ({ ...i, available: Math.max(0, i.variant.stock - i.variant.reserved) }))
    .filter((i) => live(i.variant.color.product) && i.available > 0)
    .map(({ variant: v, quantity, available }) => ({
      variantId: v.id,
      qty: Math.min(quantity, available),
      slug: v.color.product.slug,
      name: v.color.product.name,
      colorName: v.color.name,
      size: v.size,
      pricePence: v.pricePence ?? v.color.product.pricePence,
      image: v.color.media[0]?.url ?? null,
      stock: available,
    }))
  res.json({ items })
})

// PUT /api/account/cart { items } — replaces the saved bag. The browser merges its guest bag first
// (same size in both: the larger quantity is kept).
router.put(
  '/cart',
  body('items').isArray({ max: MAX_LINES }),
  body('items.*.variantId').isString().notEmpty(),
  body('items.*.quantity').isInt({ min: 1, max: MAX_QTY_PER_LINE }).toInt(),
  validate,
  async (req, res) => {
    const merged = new Map()
    for (const { variantId, quantity } of req.body.items) merged.set(variantId, Math.max(merged.get(variantId) ?? 0, quantity))
    const known = await prisma.variant.findMany({ where: { id: { in: [...merged.keys()] } }, select: { id: true } })
    const valid = known.map((v) => ({ variantId: v.id, quantity: merged.get(v.id) }))
    await prisma.$transaction(async (tx) => {
      const cart = await tx.cart.upsert({ where: { userId: req.user.id }, update: {}, create: { userId: req.user.id } })
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } })
      if (valid.length) await tx.cartItem.createMany({ data: valid.map((i) => ({ ...i, cartId: cart.id })) })
    })
    res.json({ items: valid })
  },
)

// ─── Orders ───
const orderInclude = {
  items: true,
  shipments: { orderBy: { shippedAt: 'asc' } },
  returns: { orderBy: { createdAt: 'desc' } },
  refunds: { where: { status: 'SUCCEEDED' }, orderBy: { createdAt: 'asc' } },
}

async function ownOrder(req) {
  const order = await prisma.order.findFirst({
    where: { orderNumber: req.params.orderNumber, userId: req.user.id, status: { not: 'PENDING' } },
    include: orderInclude,
  })
  if (!order) throw new AppError(404, 'Order not found')
  return order
}

const addressOf = (o, p) =>
  o[`${p}FullName`] || o[`${p}Line1`]
    ? { name: o[`${p}FullName`], line1: o[`${p}Line1`], line2: o[`${p}Line2`], city: o[`${p}City`], county: o[`${p}County`], postcode: o[`${p}Postcode`], country: o[`${p}Country`] }
    : null

function orderDetail(o, returnDays) {
  return {
    ...publicOrder(o),
    shipping: o.shipFullName
      ? { name: o.shipFullName, line1: o.shipLine1, line2: o.shipLine2, city: o.shipCity, county: o.shipCounty, postcode: o.shipPostcode, country: o.shipCountry }
      : null,
    billing: addressOf(o, 'bill'),
    vat: o.taxPence ? { includedPence: o.taxPence, ratePercent: Number(o.taxRate) } : null,
    groupDiscountPence: o.groupDiscountPence,
    shipments: o.shipments.map((s) => ({ carrier: s.carrier, trackingNumber: s.trackingNumber, trackingUrl: s.trackingUrl, shippedAt: s.shippedAt, deliveredAt: s.deliveredAt, items: s.items })),
    refunds: o.refunds.map((r) => ({ amountPence: r.amountPence, createdAt: r.createdAt })),
    returns: o.returns.map((r) => ({ reference: r.reference, status: r.status, type: r.type, reason: r.reason, items: r.items, decisionNote: r.decisionNote, createdAt: r.createdAt })),
    returnable: returnableItems(o, returnDays),
  }
}

// Days after delivery (or dispatch) that a return can be requested: Admin → Settings → Operations.
const returnWindow = async () => Number((await getSetting('operations')).returnWindowDays) || null

/** How many of each item can still be returned. Invoiced (quote) orders are handled by staff. */
function returnableItems(order, RETURN_DAYS) {
  const paid = ['PAID', 'PARTIALLY_REFUNDED'].includes(order.paymentStatus)
  const sent = ['SHIPPED', 'PARTIALLY_SHIPPED', 'DELIVERED'].includes(order.shipmentStatus)
  if (!paid || !sent || order.paymentProvider === 'manual') return []
  if (RETURN_DAYS) {
    const from = order.shipments.at(-1)?.deliveredAt ?? order.shipments.at(-1)?.shippedAt ?? order.paidAt
    if (from && Date.now() - new Date(from).getTime() > RETURN_DAYS * 24 * 60 * 60 * 1000) return []
  }
  const already = new Map()
  for (const r of order.returns) {
    if (r.status === 'REJECTED') continue
    for (const i of r.items) already.set(i.orderItemId, (already.get(i.orderItemId) ?? 0) + i.quantity)
  }
  return order.items
    .map((i) => ({ orderItemId: i.id, productName: i.productName, colorName: i.colorName, size: i.size, quantity: i.quantity - (already.get(i.id) ?? 0) }))
    .filter((i) => i.quantity > 0)
}

// GET /api/account/orders/:orderNumber/invoice.pdf
router.get('/orders/:orderNumber/invoice.pdf', async (req, res) => {
  const order = await ownOrder(req)
  await invoicePdf(res, order)
})

router.get('/orders/:orderNumber', async (req, res) => {
  const [order, days] = await Promise.all([ownOrder(req), returnWindow()])
  res.json({ order: orderDetail(order, days) })
})

// POST /api/account/orders/:orderNumber/returns { type, reason, details, items: [{ orderItemId, quantity }] }
router.post(
  '/orders/:orderNumber/returns',
  param('orderNumber').isString(),
  body('type').isIn(['return', 'exchange']).withMessage('Choose return or exchange'),
  body('reason').isIn(['Too small', 'Too big', 'Faulty or damaged', 'Wrong item sent', 'Not as described', 'Changed my mind', 'Other']).withMessage('Choose a reason'),
  body('details').optional(nullable).trim().isLength({ max: 1000 }),
  body('items').isArray({ min: 1, max: 30 }).withMessage('Choose at least one item'),
  body('items.*.orderItemId').isString(),
  body('items.*.quantity').isInt({ min: 1, max: 100 }).toInt(),
  validate,
  async (req, res) => {
    const [order, RETURN_DAYS] = await Promise.all([ownOrder(req), returnWindow()])
    const allowed = new Map(returnableItems(order, RETURN_DAYS).map((i) => [i.orderItemId, i.quantity]))
    if (allowed.size === 0) throw new AppError(400, RETURN_DAYS ? `This order can't be returned online (more than ${RETURN_DAYS} days, or not yet sent). Please contact us.` : "This order can't be returned online yet. Please contact us.")
    // Add up repeats of the same item, so listing it twice can't get past the limit.
    const wanted = new Map()
    for (const i of req.body.items) wanted.set(i.orderItemId, (wanted.get(i.orderItemId) ?? 0) + i.quantity)
    for (const [orderItemId, quantity] of wanted) {
      if (!allowed.has(orderItemId)) throw new AppError(400, 'One of the items can no longer be returned')
      if (quantity > allowed.get(orderItemId)) throw new AppError(400, `You can return at most ${allowed.get(orderItemId)} of one of the items`)
    }
    const items = [...wanted].map(([orderItemId, quantity]) => ({ orderItemId, quantity }))
    const ret = await withReference('RT', (reference) =>
      prisma.returnRequest.create({
        data: { reference, orderId: order.id, userId: req.user.id, type: req.body.type, reason: req.body.reason, details: req.body.details || null, items },
      }),
    )
    await returnUpdated(ret, order.email ?? req.user.email)
    res.status(201).json({ return: { reference: ret.reference, status: ret.status } })
  },
)

router.get('/returns', async (req, res) => {
  const rows = await prisma.returnRequest.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: 'desc' },
    include: { order: { select: { orderNumber: true } } },
  })
  res.json({ returns: rows.map((r) => ({ reference: r.reference, orderNumber: r.order.orderNumber, status: r.status, type: r.type, reason: r.reason, decisionNote: r.decisionNote, createdAt: r.createdAt })) })
})

export default router
