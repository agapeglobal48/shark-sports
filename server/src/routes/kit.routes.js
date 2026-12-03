import { Router } from 'express'
import { body } from 'express-validator'
import rateLimit from 'express-rate-limit'
import { prisma } from '../config/db.js'
import { requireAuth } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError } from '../utils/AppError.js'
import { withReference } from '../utils/refs.js'
import { artworkView, inspectArtwork, storeArtwork, uploadArtwork } from '../services/artwork.js'
import { kitStatusChanged } from '../services/notify.js'
import { acceptQuote, expireQuotes, quoteView } from '../services/quotes.js'
import { quotePdf } from '../services/pdf.js'
import { checkFile } from '../services/fileCheck.js'

// Mounted at /api/kit
const router = Router()
const nullable = { values: 'null' }
const SLUG = /^[a-z0-9-]{1,60}$/
const EDITABLE = ['DRAFT', 'CHANGES_REQUESTED']
const MAX_CONFIG_CHARS = 100_000

// GET /api/kit/options — staff settings for Kit Builder items (switched off, minimums, "from" prices)
router.get('/options', async (req, res) => {
  const options = await prisma.kitOption.findMany({ select: { kind: true, key: true, isActive: true, minQuantity: true, priceFromPence: true, leadTimeNote: true, updatedAt: true } })
  res.json({ options })
})

router.use(requireAuth)

async function inactiveParts({ sport, product, design, colourway }) {
  const off = await prisma.kitOption.findMany({
    where: { isActive: false, OR: [{ kind: 'SPORT', key: sport }, { kind: 'PRODUCT', key: `${sport}/${product}` }, { kind: 'DESIGN', key: design }, { kind: 'COLOURWAY', key: colourway }] },
  })
  return off.map((o) => o.kind.toLowerCase())
}

// The browser sends logo images as uploaded artwork ids (config.logoIds); preview links are added
// when the design is read, so large images never sit inside the design itself.
function cleanConfig(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new AppError(400, 'Invalid design')
  // eslint-disable-next-line no-unused-vars
  const { logos, ...rest } = config
  if (JSON.stringify(rest).length > MAX_CONFIG_CHARS) throw new AppError(400, 'This design is too large to save')
  if (rest.logoIds && (!Array.isArray(rest.logoIds) || rest.logoIds.some((id) => typeof id !== 'string'))) throw new AppError(400, 'Invalid logo list')
  if (Array.isArray(rest.players) && rest.players.length > 200) throw new AppError(400, 'Up to 200 players')
  return rest
}

function withLogos(design, artwork) {
  const byId = new Map(artwork.map((a) => [a.id, a]))
  const logoIds = (design.config.logoIds ?? []).filter((id) => byId.has(id))
  return { ...design.config, logoIds, logos: logoIds.map((id) => byId.get(id).url) }
}

async function ownDesign(req, include = {}) {
  const d = await prisma.kitDesign.findFirst({ where: { id: req.params.id, userId: req.user.id }, include: { artwork: true, ...include } })
  if (!d) throw new AppError(404, 'Design not found')
  return d
}

function designView(d) {
  const artwork = (d.artwork ?? []).map(artworkView)
  return {
    id: d.id,
    reference: d.reference,
    name: d.name,
    sport: d.sport,
    product: d.product,
    design: d.design,
    colourway: d.colourway,
    status: d.status,
    version: d.version,
    config: withLogos(d, artwork),
    artwork,
    contactName: d.contactName,
    contactEmail: d.contactEmail,
    contactPhone: d.contactPhone,
    requestedDate: d.requestedDate,
    notes: d.notes,
    teamId: d.teamId,
    orgId: d.orgId,
    submittedAt: d.submittedAt,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  }
}

const designRules = (isUpdate) => {
  const req = (c) => (isUpdate ? c.optional() : c)
  return [
    req(body('name').trim().isLength({ min: 1, max: 80 }).withMessage('Give your design a name')),
    req(body('sport').matches(SLUG)),
    req(body('product').matches(SLUG)),
    req(body('design').matches(SLUG)),
    req(body('colourway').matches(SLUG)),
    req(body('config').isObject()),
  ]
}

router.get('/designs', async (req, res) => {
  const designs = await prisma.kitDesign.findMany({ where: { userId: req.user.id }, orderBy: { updatedAt: 'desc' }, include: { artwork: true } })
  res.json({ designs: designs.map(designView) })
})

router.post('/designs', rateLimit({ windowMs: 60 * 60 * 1000, limit: 60 }), designRules(false), validate, async (req, res) => {
  const { name, sport, product, design, colourway } = req.body
  const off = await inactiveParts(req.body)
  if (off.length) throw new AppError(400, `That ${off[0]} isn't available in the Kit Builder at the moment`)
  if ((await prisma.kitDesign.count({ where: { userId: req.user.id } })) >= 100) throw new AppError(400, 'You can save up to 100 designs. Delete some old ones first.')
  const member = await prisma.orgMember.findUnique({ where: { userId: req.user.id }, include: { org: true } })
  const d = await withReference('KIT', (reference) =>
    prisma.kitDesign.create({
      data: { reference, userId: req.user.id, orgId: member?.org.status === 'APPROVED' ? member.orgId : null, name, sport, product, design, colourway, config: cleanConfig(req.body.config) },
      include: { artwork: true },
    }),
  )
  res.status(201).json({ design: designView(d) })
})

router.get('/designs/:id', async (req, res) => {
  const d = await ownDesign(req, {
    activity: { where: { internal: false }, orderBy: { createdAt: 'asc' } },
    versions: { orderBy: { version: 'desc' }, select: { version: true, createdAt: true } },
    quotes: { where: { status: { not: 'DRAFT' } }, orderBy: [{ version: 'desc' }], include: { order: { select: { orderNumber: true } } } },
  })
  await expireQuotes({ kitDesignId: d.id })
  res.json({
    design: designView(d),
    activity: d.activity.map((a) => ({ id: a.id, isStaff: a.isStaff, actorName: a.isStaff ? 'Mako Sports' : a.actorName, fromStatus: a.fromStatus, toStatus: a.toStatus, message: a.message, createdAt: a.createdAt })),
    versions: d.versions,
    quotes: d.quotes.map(quoteView),
  })
})

router.patch('/designs/:id', designRules(true), validate, async (req, res) => {
  const d = await ownDesign(req)
  if (!EDITABLE.includes(d.status)) throw new AppError(409, "This design has been sent to us, so it can't be changed now. Send us a message if something needs changing.")
  const data = {}
  for (const k of ['name', 'sport', 'product', 'design', 'colourway']) if (req.body[k] !== undefined) data[k] = req.body[k]
  if (req.body.config) data.config = cleanConfig(req.body.config)
  const off = await inactiveParts({ ...d, ...data })
  if (off.length) throw new AppError(400, `That ${off[0]} isn't available in the Kit Builder at the moment`)
  const updated = await prisma.kitDesign.update({ where: { id: d.id }, data, include: { artwork: true } })
  res.json({ design: designView(updated) })
})

router.delete('/designs/:id', async (req, res) => {
  const d = await ownDesign(req)
  if (d.status !== 'DRAFT') throw new AppError(409, 'Only designs that have not been sent to us can be deleted')
  await prisma.kitDesign.delete({ where: { id: d.id } })
  res.status(204).end()
})

// POST /api/kit/designs/:id/artwork  (multipart, field "file", optional "kind")
router.post('/designs/:id/artwork', rateLimit({ windowMs: 60 * 60 * 1000, limit: 40 }), async (req, res) => {
  const d = await ownDesign(req)
  if (!EDITABLE.includes(d.status)) throw new AppError(409, "This design has been sent to us, so artwork can't be added now")
  if (d.artwork.length >= 10) throw new AppError(400, 'Up to 10 files per design')
  await new Promise((resolve, reject) => uploadArtwork(req, res, (err) => (err ? reject(err.name === 'MulterError' && err.code === 'LIMIT_FILE_SIZE' ? new AppError(400, 'Files must be under 10 MB') : err) : resolve())))
  if (!req.file) throw new AppError(400, 'Choose a file to upload')
  const dims = inspectArtwork(req.file)
  await checkFile(req.file, { skipTypeCheck: true }) // virus scan (type already checked above)
  const stored = await storeArtwork(req.file)
  const kind = ['club-logo', 'sponsor', 'other'].includes(req.body?.kind) ? req.body.kind : 'club-logo'
  const a = await prisma.kitArtwork.create({
    data: { designId: d.id, kind, filename: req.file.originalname.slice(0, 200), mimeType: req.file.mimetype, bytes: req.file.size, width: dims.width ?? null, height: dims.height ?? null, url: stored.url, publicId: stored.publicId },
  })
  res.status(201).json({ artwork: artworkView(a) })
})

router.delete('/designs/:id/artwork/:artworkId', async (req, res) => {
  const d = await ownDesign(req)
  if (!EDITABLE.includes(d.status)) throw new AppError(409, "This design has been sent to us, so artwork can't be removed now")
  await prisma.kitArtwork.deleteMany({ where: { id: req.params.artworkId, designId: d.id } })
  res.status(204).end()
})

/** Everything that must be right before submitting, as one list. */
async function checklist(d, body) {
  const issues = []
  const cfg = d.config ?? {}
  const rows = (cfg.players ?? []).filter((p) => p && (p.name || p.number || p.size))
  const option = await prisma.kitOption.findUnique({ where: { kind_key: { kind: 'PRODUCT', key: `${d.sport}/${d.product}` } } })
  const min = option?.minQuantity ?? 1
  if (rows.length < min) issues.push(`Add at least ${min} item${min === 1 ? '' : 's'} in Team Details (you have ${rows.length})`)
  if (!cfg.noSizes && rows.some((p) => !p.size)) issues.push('Choose a size for every player in Team Details')
  const numbers = rows.map((p) => p.number).filter(Boolean)
  if (new Set(numbers).size !== numbers.length) issues.push('Two players have the same number')
  if (cfg.placedLogo != null && !(cfg.logoIds ?? [])[cfg.placedLogo]) issues.push('Upload the club logo shown on your kit')
  const off = await inactiveParts(d)
  if (off.length) issues.push(`The ${off[0]} you chose is no longer available. Pick another.`)
  if (!body.contactName?.trim()) issues.push('Enter a contact name')
  if (!body.contactEmail?.trim()) issues.push('Enter a contact email')
  return { issues, option }
}

// POST /api/kit/designs/:id/submit { contactName, contactEmail, contactPhone, requestedDate, notes, teamId? }
router.post(
  '/designs/:id/submit',
  body('contactName').optional().trim().isLength({ max: 80 }),
  body('contactEmail').optional({ values: 'falsy' }).trim().isEmail().withMessage('Enter a valid email'),
  body('contactPhone').optional(nullable).trim().isLength({ max: 30 }),
  body('requestedDate').optional({ values: 'falsy' }).isISO8601().toDate(),
  body('notes').optional(nullable).trim().isLength({ max: 2000 }),
  body('teamId').optional(nullable).isString(),
  validate,
  async (req, res) => {
    const d = await ownDesign(req)
    if (!EDITABLE.includes(d.status)) throw new AppError(409, 'This design has already been sent to us')
    if (req.body.requestedDate && req.body.requestedDate < new Date()) throw new AppError(400, 'The requested date must be in the future')
    if (req.body.teamId) {
      const team = await prisma.team.findFirst({ where: { id: req.body.teamId, orgId: d.orgId ?? '-' } })
      if (!team) throw new AppError(400, 'Team not found')
    }
    const { issues, option } = await checklist(d, req.body)
    if (issues.length) throw new AppError(400, 'Please sort out these points before sending your design', { checklist: issues })

    const version = d.version + 1
    const updated = await prisma.$transaction(async (tx) => {
      // The design as sent is frozen; later changes make a new version.
      await tx.kitDesignVersion.create({ data: { designId: d.id, version, config: d.config, options: option ? { minQuantity: option.minQuantity, priceFromPence: option.priceFromPence, leadTimeNote: option.leadTimeNote, settingsUpdatedAt: option.updatedAt } : undefined } })
      await tx.kitActivity.create({ data: { designId: d.id, actorId: req.user.id, actorName: req.user.name, fromStatus: d.status, toStatus: 'SUBMITTED', message: version > 1 ? `Version ${version} sent with changes` : 'Design sent for review' } })
      return tx.kitDesign.update({
        where: { id: d.id },
        data: {
          status: 'SUBMITTED',
          version,
          submittedAt: new Date(),
          contactName: req.body.contactName,
          contactEmail: req.body.contactEmail,
          contactPhone: req.body.contactPhone || null,
          requestedDate: req.body.requestedDate ?? null,
          notes: req.body.notes || null,
          teamId: req.body.teamId || null,
        },
        include: { artwork: true },
      })
    })
    await kitStatusChanged(updated, updated.contactEmail)
    res.json({ design: designView(updated) })
  },
)

router.post('/designs/:id/messages', rateLimit({ windowMs: 60 * 60 * 1000, limit: 30 }), body('message').trim().isLength({ min: 2, max: 2000 }).withMessage('Write a message'), validate, async (req, res) => {
  const d = await ownDesign(req)
  if (d.status === 'DRAFT') throw new AppError(409, 'Send your design to us first')
  const a = await prisma.kitActivity.create({ data: { designId: d.id, actorId: req.user.id, actorName: req.user.name, message: req.body.message } })
  res.status(201).json({ activity: a })
})

router.post('/designs/:id/withdraw', async (req, res) => {
  const d = await ownDesign(req)
  if (['DRAFT', 'CONVERTED', 'WITHDRAWN', 'REJECTED', 'ACCEPTED'].includes(d.status)) throw new AppError(409, "This request can't be withdrawn")
  await prisma.$transaction([
    prisma.kitDesign.update({ where: { id: d.id }, data: { status: 'WITHDRAWN' } }),
    prisma.kitActivity.create({ data: { designId: d.id, actorId: req.user.id, actorName: req.user.name, fromStatus: d.status, toStatus: 'WITHDRAWN', message: 'Request withdrawn' } }),
    prisma.quote.updateMany({ where: { kitDesignId: d.id, status: 'ISSUED' }, data: { status: 'WITHDRAWN' } }),
  ])
  res.json({ status: 'WITHDRAWN' })
})

// GET /api/kit/quotes/:id/pdf — a quote for the customer's own kit request
router.get('/quotes/:id/pdf', async (req, res) => {
  const q = await prisma.quote.findFirst({ where: { id: req.params.id, userId: req.user.id, orgId: null, status: { not: 'DRAFT' } } })
  if (!q) throw new AppError(404, 'Quote not found')
  await quotePdf(res, q, { customerName: req.user.name })
})

// POST /api/kit/quotes/:id/respond { action: accept|reject|revise, note } — quotes for an individual's kit
router.post(
  '/quotes/:id/respond',
  body('action').isIn(['accept', 'reject', 'revise']),
  body('note').optional(nullable).trim().isLength({ max: 1000 }),
  body().custom((b) => b.action !== 'revise' || (b.note && b.note.trim().length >= 3)).withMessage('Tell us what you would like changed'),
  validate,
  async (req, res) => {
    const q = await prisma.quote.findFirst({ where: { id: req.params.id, userId: req.user.id, orgId: null } })
    if (!q) throw new AppError(404, 'Quote not found')
    if (req.body.action === 'accept') {
      const { order } = await acceptQuote(q.id, { userId: req.user.id, note: req.body.note })
      return res.json({ status: 'CONVERTED', orderNumber: order.orderNumber })
    }
    if (q.status !== 'ISSUED' || (q.expiresAt && q.expiresAt < new Date())) throw new AppError(409, "This quote can't be answered any more")
    const status = req.body.action === 'reject' ? 'REJECTED' : 'REVISION_REQUESTED'
    await prisma.$transaction(async (tx) => {
      await tx.quote.update({ where: { id: q.id }, data: { status, respondedAt: new Date(), respondedById: req.user.id, responseNote: req.body.note ?? null } })
      if (q.kitDesignId) await tx.kitActivity.create({ data: { designId: q.kitDesignId, actorId: req.user.id, actorName: req.user.name, message: `${status === 'REJECTED' ? 'Declined' : 'Asked for changes to'} quote ${q.number}${req.body.note ? `: ${req.body.note}` : ''}` } })
    })
    res.json({ status })
  },
)

export default router
