import { Router } from 'express'
import { body } from 'express-validator'
import { prisma } from '../config/db.js'
import { requirePermission } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError } from '../utils/AppError.js'
import { audit } from '../utils/audit.js'
import { artworkView } from '../services/artwork.js'
import { kitStatusChanged } from '../services/notify.js'

// Mounted at /api/admin/kit
const router = Router()
const nullable = { values: 'null' }
const review = requirePermission('kit.review')

// ─── Kit Builder settings ───
router.get('/options', requirePermission('kit.templates', 'kit.review'), async (req, res) => {
  res.json({ options: await prisma.kitOption.findMany({ orderBy: [{ kind: 'asc' }, { key: 'asc' }] }) })
})

// PUT /api/admin/kit/options { kind, key, isActive, minQuantity, priceFromPence, leadTimeNote }
// Submitted designs keep a copy of these settings, so changing them never alters past requests.
router.put(
  '/options',
  requirePermission('kit.templates'),
  body('kind').isIn(['SPORT', 'PRODUCT', 'DESIGN', 'COLOURWAY']),
  body('key').matches(/^[a-z0-9-]{1,60}(\/[a-z0-9-]{1,60})?$/),
  body('isActive').optional().isBoolean().toBoolean(),
  body('minQuantity').optional(nullable).isInt({ min: 1, max: 10000 }).toInt(),
  body('priceFromPence').optional(nullable).isInt({ min: 0, max: 10_000_000 }).toInt(),
  body('leadTimeNote').optional(nullable).trim().isLength({ max: 120 }),
  validate,
  async (req, res) => {
    const { kind, key } = req.body
    const data = {}
    for (const k of ['isActive', 'minQuantity', 'priceFromPence', 'leadTimeNote']) if (req.body[k] !== undefined) data[k] = req.body[k] === '' ? null : req.body[k]
    const option = await prisma.kitOption.upsert({ where: { kind_key: { kind, key } }, update: data, create: { kind, key, ...data } })
    await audit(req, { action: 'kit-option.update', entityType: 'KitOption', entityId: option.id, summary: `Kit Builder ${kind.toLowerCase()} "${key}": ${option.isActive ? 'on' : 'off'}${option.minQuantity ? `, min ${option.minQuantity}` : ''}${option.priceFromPence != null ? `, from £${(option.priceFromPence / 100).toFixed(2)}` : ''}`, after: data })
    res.json({ option })
  },
)

// ─── Requests ───
router.get('/requests', review, async (req, res) => {
  const where = req.query.status ? { status: String(req.query.status) } : { status: { not: 'DRAFT' } }
  const rows = await prisma.kitDesign.findMany({
    where,
    orderBy: [{ submittedAt: 'desc' }],
    take: 200,
    select: { id: true, reference: true, name: true, sport: true, product: true, status: true, version: true, submittedAt: true, requestedDate: true, contactName: true, org: { select: { id: true, name: true } }, user: { select: { email: true } }, _count: { select: { artwork: true } } },
  })
  res.json({ requests: rows })
})

router.get('/requests/:id', review, async (req, res) => {
  const d = await prisma.kitDesign.findUnique({
    where: { id: req.params.id },
    include: {
      user: { select: { id: true, name: true, email: true } },
      org: { select: { id: true, name: true } },
      team: { select: { id: true, name: true } },
      artwork: true,
      activity: { orderBy: { createdAt: 'asc' } },
      versions: { orderBy: { version: 'desc' } },
      quotes: { orderBy: [{ version: 'desc' }], select: { id: true, number: true, version: true, status: true, totalPence: true } },
    },
  })
  if (!d || d.status === 'DRAFT') throw new AppError(404, 'Request not found')
  const artwork = d.artwork.map(artworkView)
  const byId = new Map(artwork.map((a) => [a.id, a.url]))
  const resolve = (cfg) => ({ ...cfg, logos: (cfg.logoIds ?? []).map((id) => byId.get(id)).filter(Boolean) })
  res.json({ request: { ...d, artwork, config: resolve(d.config), versions: d.versions.map((v) => ({ ...v, config: resolve(v.config) })) } })
})

// Allowed next steps for staff. QUOTED is set by issuing a quote; CONVERTED by the customer accepting it.
const FLOW = {
  SUBMITTED: ['UNDER_REVIEW', 'CHANGES_REQUESTED', 'REJECTED'],
  UNDER_REVIEW: ['CHANGES_REQUESTED', 'ARTWORK_APPROVED', 'REJECTED'],
  ARTWORK_APPROVED: ['CHANGES_REQUESTED', 'REJECTED'],
  QUOTED: ['CHANGES_REQUESTED', 'REJECTED'],
  CHANGES_REQUESTED: ['REJECTED'],
}

// POST /api/admin/kit/requests/:id/status { status, message }
router.post(
  '/requests/:id/status',
  review,
  body('status').isIn(['UNDER_REVIEW', 'CHANGES_REQUESTED', 'ARTWORK_APPROVED', 'REJECTED']),
  body('message').optional(nullable).trim().isLength({ max: 2000 }),
  body().custom((b) => !['CHANGES_REQUESTED', 'REJECTED'].includes(b.status) || (b.message && b.message.trim().length >= 3)).withMessage('Tell the customer what is needed or why'),
  validate,
  async (req, res) => {
    const d = await prisma.kitDesign.findUnique({ where: { id: req.params.id }, include: { artwork: true, user: { select: { email: true } } } })
    if (!d) throw new AppError(404, 'Request not found')
    if (!(FLOW[d.status] ?? []).includes(req.body.status)) throw new AppError(409, `A ${d.status.toLowerCase().replace('_', ' ')} request can't move to ${req.body.status.toLowerCase().replace('_', ' ')}`)
    if (req.body.status === 'ARTWORK_APPROVED' && d.artwork.some((a) => a.status !== 'APPROVED')) throw new AppError(409, 'Approve or reject each artwork file first (rejected files must be replaced by the customer)')
    const updated = await prisma.$transaction(async (tx) => {
      await tx.kitActivity.create({ data: { designId: d.id, actorId: req.user.id, actorName: req.user.name, isStaff: true, fromStatus: d.status, toStatus: req.body.status, message: req.body.message || null } })
      if (req.body.status === 'CHANGES_REQUESTED' || req.body.status === 'REJECTED') await tx.quote.updateMany({ where: { kitDesignId: d.id, status: 'ISSUED' }, data: { status: 'WITHDRAWN' } })
      return tx.kitDesign.update({ where: { id: d.id }, data: { status: req.body.status } })
    })
    await audit(req, { action: 'kit.status', entityType: 'KitDesign', entityId: d.id, summary: `Kit request ${d.reference} v${d.version}: ${d.status} → ${req.body.status}`, after: { message: req.body.message } })
    await kitStatusChanged(updated, d.contactEmail ?? d.user.email, req.body.message)
    res.json({ status: updated.status })
  },
)

// PATCH /api/admin/kit/requests/:id/artwork/:artworkId { status, reviewNote }
router.patch(
  '/requests/:id/artwork/:artworkId',
  review,
  body('status').isIn(['APPROVED', 'REJECTED', 'PENDING']),
  body('reviewNote').optional(nullable).trim().isLength({ max: 500 }),
  body().custom((b) => b.status !== 'REJECTED' || (b.reviewNote && b.reviewNote.trim().length >= 3)).withMessage('Say why the artwork was rejected'),
  validate,
  async (req, res) => {
    const a = await prisma.kitArtwork.findFirst({ where: { id: req.params.artworkId, designId: req.params.id } })
    if (!a) throw new AppError(404, 'Artwork not found')
    const updated = await prisma.kitArtwork.update({ where: { id: a.id }, data: { status: req.body.status, reviewNote: req.body.reviewNote ?? null } })
    await prisma.kitActivity.create({ data: { designId: a.designId, actorId: req.user.id, actorName: req.user.name, isStaff: true, message: `Artwork "${a.filename}" ${req.body.status.toLowerCase()}${req.body.reviewNote ? `: ${req.body.reviewNote}` : ''}` } })
    await audit(req, { action: `artwork.${req.body.status.toLowerCase()}`, entityType: 'KitArtwork', entityId: a.id, summary: `Artwork "${a.filename}" ${req.body.status.toLowerCase()}`, after: req.body })
    res.json({ artwork: artworkView(updated) })
  },
)

// POST /api/admin/kit/requests/:id/messages { message, internal }
router.post('/requests/:id/messages', review, body('message').trim().isLength({ min: 2, max: 2000 }), body('internal').optional().isBoolean().toBoolean(), validate, async (req, res) => {
  const d = await prisma.kitDesign.findUnique({ where: { id: req.params.id } })
  if (!d) throw new AppError(404, 'Request not found')
  const a = await prisma.kitActivity.create({ data: { designId: d.id, actorId: req.user.id, actorName: req.user.name, isStaff: true, internal: Boolean(req.body.internal), message: req.body.message } })
  res.status(201).json({ activity: a })
})

export default router
