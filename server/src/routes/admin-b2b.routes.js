import { Router } from 'express'
import { body } from 'express-validator'
import { prisma } from '../config/db.js'
import { requirePermission } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError } from '../utils/AppError.js'
import { audit } from '../utils/audit.js'
import { newReference } from '../utils/refs.js'
import { pick, toInt } from '../utils/query.js'
import { orgApplicationUpdated, quoteIssued, kitStatusChanged } from '../services/notify.js'
import { expireQuotes, quoteTotals } from '../services/quotes.js'

// Mounted at /api/admin
const router = Router()
const nullable = { values: 'null' }
const b2b = requirePermission('b2b.manage')
const quotes = requirePermission('quotes.manage')

// ─── Organisations ───
router.get('/organisations', b2b, async (req, res) => {
  const where = req.query.status ? { status: String(req.query.status) } : {}
  const orgs = await prisma.organization.findMany({ where, orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], include: { _count: { select: { members: true, teams: true, orders: true } } } })
  res.json({ organisations: orgs.map(({ _count, ...o }) => ({ ...o, memberCount: _count.members, teamCount: _count.teams, orderCount: _count.orders })) })
})

router.get('/organisations/:id', b2b, async (req, res) => {
  const org = await prisma.organization.findUnique({
    where: { id: req.params.id },
    include: {
      members: { include: { user: { select: { id: true, name: true, email: true } } } },
      teams: { include: { _count: { select: { members: true } } } },
      bulkRequests: { orderBy: { createdAt: 'desc' }, take: 20 },
      quotes: { orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, number: true, version: true, status: true, totalPence: true, createdAt: true } },
      orders: { orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, orderNumber: true, status: true, paymentStatus: true, totalPence: true, createdAt: true } },
    },
  })
  if (!org) throw new AppError(404, 'Organisation not found')
  res.json({ organisation: org })
})

// PATCH /api/admin/organisations/:id { status, reviewNote }
router.patch(
  '/organisations/:id',
  b2b,
  body('status').isIn(['APPROVED', 'REJECTED', 'SUSPENDED', 'PENDING']),
  body('reviewNote').optional(nullable).trim().isLength({ max: 1000 }),
  body().custom((b) => !['REJECTED', 'SUSPENDED'].includes(b.status) || (b.reviewNote && b.reviewNote.trim().length >= 3)).withMessage('Give a reason'),
  validate,
  async (req, res) => {
    const before = await prisma.organization.findUnique({ where: { id: req.params.id } })
    if (!before) throw new AppError(404, 'Organisation not found')
    const org = await prisma.organization.update({ where: { id: before.id }, data: { status: req.body.status, reviewNote: req.body.reviewNote ?? before.reviewNote, reviewedById: req.user.id, reviewedAt: new Date() } })
    await audit(req, { action: `organisation.${req.body.status.toLowerCase()}`, entityType: 'Organization', entityId: org.id, summary: `${org.name}: ${before.status} → ${org.status}${req.body.reviewNote ? ` (${req.body.reviewNote})` : ''}`, before: { status: before.status }, after: { status: org.status, reviewNote: org.reviewNote } })
    if (before.status !== org.status) await orgApplicationUpdated(org)
    res.json({ organisation: org })
  },
)

// ─── Bulk requests ───
router.get('/bulk-requests', b2b, async (req, res) => {
  const where = req.query.status ? { status: String(req.query.status) } : { status: { not: 'DRAFT' } }
  res.json({ requests: await prisma.bulkRequest.findMany({ where, orderBy: { submittedAt: 'desc' }, include: { org: { select: { id: true, name: true } }, team: { select: { name: true } }, quotes: { select: { id: true, number: true, version: true, status: true } } } }) })
})
router.get('/bulk-requests/:id', b2b, async (req, res) => {
  const r = await prisma.bulkRequest.findUnique({ where: { id: req.params.id }, include: { org: true, team: { include: { members: true } }, quotes: true } })
  if (!r || r.status === 'DRAFT') throw new AppError(404, 'Request not found')
  res.json({ request: r })
})
router.patch('/bulk-requests/:id', b2b, body('status').isIn(['SUBMITTED', 'CLOSED']), validate, async (req, res) => {
  const r = await prisma.bulkRequest.update({ where: { id: req.params.id }, data: { status: req.body.status } })
  await audit(req, { action: 'bulk-request.status', entityType: 'BulkRequest', entityId: r.id, summary: `Request ${r.reference}: ${r.status.toLowerCase()}` })
  res.json({ request: r })
})

// ─── Quotes ───
const quoteRules = (isUpdate) => [
  (isUpdate ? body('lines').optional() : body('lines')).isArray({ min: 1, max: 200 }).withMessage('Add at least one line'),
  body('lines.*.description').trim().isLength({ min: 2, max: 160 }).withMessage('Each line needs a description'),
  body('lines.*.size').optional(nullable).trim().isLength({ max: 40 }),
  body('lines.*.colour').optional(nullable).trim().isLength({ max: 40 }),
  body('lines.*.quantity').isInt({ min: 1, max: 100000 }).withMessage('Quantities must be 1 or more').toInt(),
  body('lines.*.unitPricePence').isInt({ min: 0, max: 10_000_000 }).withMessage('Prices must be 0 or more (in pence)').toInt(),
  body('shippingPence').optional().isInt({ min: 0 }).toInt(),
  body('discountPence').optional().isInt({ min: 0 }).toInt(),
  body('notes').optional(nullable).trim().isLength({ max: 2000 }),
  body('terms').optional(nullable).trim().isLength({ max: 4000 }),
]
const cleanLines = (lines) => lines.map((l) => ({ description: l.description, size: l.size || null, colour: l.colour || null, quantity: l.quantity, unitPricePence: l.unitPricePence }))

router.get('/quotes', quotes, async (req, res) => {
  await expireQuotes()
  const where = req.query.status ? { status: String(req.query.status) } : {}
  const rows = await prisma.quote.findMany({ where, orderBy: { createdAt: 'desc' }, take: 200, include: { org: { select: { id: true, name: true } }, order: { select: { id: true, orderNumber: true } } } })
  res.json({ quotes: rows })
})

router.get('/quotes/:id', quotes, async (req, res) => {
  await expireQuotes()
  const q = await prisma.quote.findUnique({ where: { id: req.params.id }, include: { org: true, bulkRequest: true, kitDesign: { select: { id: true, reference: true, name: true } }, order: { select: { id: true, orderNumber: true } } } })
  if (!q) throw new AppError(404, 'Quote not found')
  const versions = await prisma.quote.findMany({ where: { number: q.number }, orderBy: { version: 'asc' }, select: { id: true, version: true, status: true, totalPence: true } })
  res.json({ quote: q, versions })
})

// POST /api/admin/quotes { orgId? | userId?, bulkRequestId?, kitDesignId?, lines, shippingPence, discountPence, notes, terms }
router.post(
  '/quotes',
  quotes,
  body('orgId').optional(nullable).isString(),
  body('userId').optional(nullable).isString(),
  body('bulkRequestId').optional(nullable).isString(),
  body('kitDesignId').optional(nullable).isString(),
  ...quoteRules(false),
  validate,
  async (req, res) => {
    let { orgId = null, userId = null } = req.body
    if (req.body.bulkRequestId) {
      const r = await prisma.bulkRequest.findUnique({ where: { id: req.body.bulkRequestId } })
      if (!r || r.status === 'DRAFT') throw new AppError(400, 'Request not found')
      orgId = r.orgId
    }
    if (req.body.kitDesignId) {
      const d = await prisma.kitDesign.findUnique({ where: { id: req.body.kitDesignId } })
      if (!d || d.status === 'DRAFT') throw new AppError(400, 'Kit request not found')
      orgId = d.orgId
      userId = d.userId
    }
    if (!orgId && !userId) throw new AppError(400, 'Choose who the quote is for')
    const lines = cleanLines(req.body.lines)
    const shippingPence = req.body.shippingPence ?? 0
    const discountPence = req.body.discountPence ?? 0
    const quote = await prisma.quote.create({
      data: {
        number: newReference('Q'),
        orgId,
        userId,
        bulkRequestId: req.body.bulkRequestId || null,
        kitDesignId: req.body.kitDesignId || null,
        lines,
        shippingPence,
        discountPence,
        ...quoteTotals(lines, shippingPence, discountPence),
        notes: req.body.notes || null,
        terms: req.body.terms || null,
        createdById: req.user.id,
      },
    })
    await audit(req, { action: 'quote.create', entityType: 'Quote', entityId: quote.id, summary: `Quote ${quote.number} drafted (£${(quote.totalPence / 100).toFixed(2)})`, after: { lines, shippingPence, discountPence } })
    res.status(201).json({ quote })
  },
)

async function draftQuote(id) {
  const q = await prisma.quote.findUnique({ where: { id } })
  if (!q) throw new AppError(404, 'Quote not found')
  if (q.status !== 'DRAFT') throw new AppError(409, 'Only draft quotes can be edited. Revise the quote to make a new version.')
  return q
}

router.patch('/quotes/:id', quotes, ...quoteRules(true), validate, async (req, res) => {
  const q = await draftQuote(req.params.id)
  const lines = req.body.lines ? cleanLines(req.body.lines) : q.lines
  const shippingPence = req.body.shippingPence ?? q.shippingPence
  const discountPence = req.body.discountPence ?? q.discountPence
  const quote = await prisma.quote.update({ where: { id: q.id }, data: { lines, shippingPence, discountPence, ...quoteTotals(lines, shippingPence, discountPence), ...pick(req.body, ['notes', 'terms']) } })
  res.json({ quote })
})

// POST /api/admin/quotes/:id/issue { validDays }
router.post('/quotes/:id/issue', quotes, body('validDays').isInt({ min: 1, max: 365 }).withMessage('Valid for 1–365 days').toInt(), validate, async (req, res) => {
  const q = await draftQuote(req.params.id)
  const issuedAt = new Date()
  const expiresAt = new Date(issuedAt.getTime() + req.body.validDays * 24 * 60 * 60 * 1000)
  const quote = await prisma.$transaction(async (tx) => {
    const issued = await tx.quote.update({ where: { id: q.id }, data: { status: 'ISSUED', issuedAt, expiresAt } })
    if (q.bulkRequestId) await tx.bulkRequest.update({ where: { id: q.bulkRequestId }, data: { status: 'QUOTED' } })
    if (q.kitDesignId) {
      const d = await tx.kitDesign.findUnique({ where: { id: q.kitDesignId } })
      await tx.kitDesign.update({ where: { id: d.id }, data: { status: 'QUOTED' } })
      await tx.kitActivity.create({ data: { designId: d.id, actorId: req.user.id, actorName: req.user.name, isStaff: true, fromStatus: d.status, toStatus: 'QUOTED', message: `Quote ${q.number} sent (£${(q.totalPence / 100).toFixed(2)})` } })
    }
    return issued
  })
  await audit(req, { action: 'quote.issue', entityType: 'Quote', entityId: q.id, summary: `Quote ${q.number} v${q.version} issued, valid until ${expiresAt.toLocaleDateString('en-GB')}` })
  const recipient = q.orgId ? (await prisma.organization.findUnique({ where: { id: q.orgId } }))?.contactEmail : (await prisma.user.findUnique({ where: { id: q.userId } }))?.email
  await quoteIssued(quote, recipient)
  if (q.kitDesignId) {
    const d = await prisma.kitDesign.findUnique({ where: { id: q.kitDesignId }, include: { user: { select: { email: true } } } })
    await kitStatusChanged(d, d.contactEmail ?? d.user.email)
  }
  res.json({ quote })
})

// POST /api/admin/quotes/:id/revise — copies an issued/answered quote into a new draft version.
router.post('/quotes/:id/revise', quotes, async (req, res) => {
  const q = await prisma.quote.findUnique({ where: { id: req.params.id } })
  if (!q) throw new AppError(404, 'Quote not found')
  if (['DRAFT', 'CONVERTED', 'ACCEPTED'].includes(q.status)) throw new AppError(409, q.status === 'DRAFT' ? 'This is still a draft: edit it directly' : 'Accepted quotes are final')
  const latest = await prisma.quote.findFirst({ where: { number: q.number }, orderBy: { version: 'desc' } })
  if (latest.id !== q.id) throw new AppError(409, `Version ${latest.version} is the latest. Revise that one instead.`)
  const copy = await prisma.$transaction(async (tx) => {
    if (q.status === 'ISSUED' || q.status === 'REVISION_REQUESTED') await tx.quote.update({ where: { id: q.id }, data: { status: 'SUPERSEDED' } })
    return tx.quote.create({
      data: { number: q.number, version: q.version + 1, orgId: q.orgId, userId: q.userId, bulkRequestId: q.bulkRequestId, kitDesignId: q.kitDesignId, lines: q.lines, shippingPence: q.shippingPence, discountPence: q.discountPence, subtotalPence: q.subtotalPence, totalPence: q.totalPence, notes: q.notes, terms: q.terms, createdById: req.user.id },
    })
  })
  await audit(req, { action: 'quote.revise', entityType: 'Quote', entityId: copy.id, summary: `Quote ${q.number}: version ${copy.version} drafted` })
  res.status(201).json({ quote: copy })
})

router.post('/quotes/:id/withdraw', quotes, async (req, res) => {
  const q = await prisma.quote.findUnique({ where: { id: req.params.id } })
  if (!q) throw new AppError(404, 'Quote not found')
  if (!['DRAFT', 'ISSUED', 'REVISION_REQUESTED'].includes(q.status)) throw new AppError(409, "This quote can't be withdrawn")
  const quote = await prisma.quote.update({ where: { id: q.id }, data: { status: 'WITHDRAWN' } })
  await audit(req, { action: 'quote.withdraw', entityType: 'Quote', entityId: q.id, summary: `Quote ${q.number} v${q.version} withdrawn` })
  res.json({ quote })
})

// Lookups for the quote builder.
router.get('/quote-targets', quotes, async (req, res) => {
  const s = String(req.query.search ?? '').trim()
  const [orgs, users] = await Promise.all([
    prisma.organization.findMany({ where: { status: 'APPROVED', ...(s && { name: { contains: s, mode: 'insensitive' } }) }, take: 10, select: { id: true, name: true } }),
    s ? prisma.user.findMany({ where: { role: 'CUSTOMER', email: { contains: s, mode: 'insensitive' } }, take: 10, select: { id: true, name: true, email: true } }) : [],
  ])
  res.json({ organisations: orgs, customers: users, page: toInt(req.query.page, 1) })
})

export default router
