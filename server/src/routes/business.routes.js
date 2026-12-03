import crypto from 'node:crypto'
import { Router } from 'express'
import { body } from 'express-validator'
import rateLimit from 'express-rate-limit'
import { prisma } from '../config/db.js'
import { requireAuth } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError } from '../utils/AppError.js'
import { withReference } from '../utils/refs.js'
import { pick } from '../utils/query.js'
import { appUrl } from '../services/authTokens.js'
import { emailEnabled, sendEmail } from '../services/mailer.js'
import { orgApplicationUpdated } from '../services/notify.js'
import { acceptQuote, expireQuotes, quoteView } from '../services/quotes.js'
import { publicOrder } from './checkout.routes.js'
import { invoicePdf, quotePdf } from '../services/pdf.js'

// Mounted at /api/business — the club/organisation portal.
const router = Router()
router.use(requireAuth)

const nullable = { values: 'null' }
export const ORG_TYPES = ['Club', 'School', 'University', 'Academy', 'League or association', 'Business', 'Other']
const hash = (raw) => crypto.createHash('sha256').update(raw).digest('hex')

// Loads the user's organisation and checks their role. Every query below is scoped to req.org.id,
// so one organisation can never see another's teams, requests, quotes or orders.
function inOrg(roles = null, { approved = true } = {}) {
  return async (req, res, next) => {
    const member = await prisma.orgMember.findUnique({ where: { userId: req.user.id }, include: { org: true } })
    if (!member) throw new AppError(403, "You're not part of a club account")
    if (approved && member.org.status !== 'APPROVED') throw new AppError(403, member.org.status === 'PENDING' ? 'Your club account is waiting for approval' : `Your club account is ${member.org.status.toLowerCase()}`)
    if (roles && !roles.includes(member.role)) throw new AppError(403, "Your role in this club account can't do that")
    req.org = member.org
    req.orgRole = member.role
    next()
  }
}
const ADMIN = ['ORG_ADMIN']
const BUYERS = ['ORG_ADMIN', 'BUYER']
const MANAGERS = ['ORG_ADMIN', 'BUYER', 'TEAM_MANAGER']

const orgFields = (isUpdate) => {
  const req = (c) => (isUpdate ? c.optional() : c)
  return [
    req(body('name').trim().isLength({ min: 2, max: 120 }).withMessage('Enter the organisation name')),
    req(body('type').isIn(ORG_TYPES).withMessage('Choose a type')),
    body('website').optional({ values: 'falsy' }).isURL().withMessage('Enter a valid website'),
    body('regNumber').optional(nullable).trim().isLength({ max: 40 }),
    req(body('address').trim().isLength({ min: 5, max: 300 }).withMessage('Enter the address')),
    body('phone').optional(nullable).trim().isLength({ max: 30 }),
    req(body('contactName').trim().isLength({ min: 2, max: 80 }).withMessage('Enter a contact name')),
    body('contactRole').optional(nullable).trim().isLength({ max: 60 }),
    req(body('contactEmail').trim().isEmail().withMessage('Enter a valid email').normalizeEmail({ gmail_remove_dots: false })),
    body('sports').optional(nullable).trim().isLength({ max: 200 }),
    body('teamCount').optional(nullable).isInt({ min: 0, max: 1000 }).toInt(),
    body('notes').optional(nullable).trim().isLength({ max: 2000 }),
  ]
}
const ORG_FIELDS = ['name', 'type', 'website', 'regNumber', 'address', 'phone', 'contactName', 'contactRole', 'contactEmail', 'sports', 'teamCount', 'notes']

// GET /api/business/me — the user's club account, if any
router.get('/me', async (req, res) => {
  const member = await prisma.orgMember.findUnique({ where: { userId: req.user.id }, include: { org: { include: { priceGroup: { select: { name: true, discountPercent: true } } } } } })
  res.json({ membership: member ? { role: member.role, org: member.org } : null })
})

// POST /api/business/apply — apply for a club account (starts as PENDING)
router.post(
  '/apply',
  rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false }),
  ...orgFields(false),
  body('declaration').custom((v) => v === true).withMessage('Please confirm you can apply for this organisation'),
  validate,
  async (req, res) => {
    if (await prisma.orgMember.findUnique({ where: { userId: req.user.id } })) throw new AppError(409, 'You already belong to a club account')
    const data = pick(req.body, ORG_FIELDS)
    // Possible duplicate: same name and email already applied.
    const dupe = await prisma.organization.findFirst({ where: { name: { equals: data.name, mode: 'insensitive' }, contactEmail: data.contactEmail, status: { in: ['PENDING', 'APPROVED'] } } })
    if (dupe) throw new AppError(409, 'This organisation has already applied. Ask its account admin to invite you.')
    const org = await prisma.organization.create({ data: { ...data, members: { create: { userId: req.user.id, role: 'ORG_ADMIN' } } } })
    await orgApplicationUpdated(org)
    res.status(201).json({ org })
  },
)

// Resubmit after rejection, or update details. Changing the name or registration number of an
// approved account sends it back for review.
router.patch('/org', inOrg(ADMIN, { approved: false }), ...orgFields(true), validate, async (req, res) => {
  const data = pick(req.body, ORG_FIELDS)
  const legalChange = (data.name && data.name !== req.org.name) || (data.regNumber !== undefined && data.regNumber !== req.org.regNumber)
  const resubmit = req.org.status === 'REJECTED' || (req.org.status === 'APPROVED' && legalChange)
  if (req.org.status === 'SUSPENDED') throw new AppError(403, 'Your club account is suspended. Please contact us.')
  const org = await prisma.organization.update({ where: { id: req.org.id }, data: { ...data, ...(resubmit && { status: 'PENDING', reviewNote: null }) } })
  res.json({ org, sentForReview: resubmit })
})

// GET /api/business/summary — dashboard numbers
router.get('/summary', inOrg(), async (req, res) => {
  const orgId = req.org.id
  await expireQuotes({ orgId })
  const [teams, openRequests, quotesWaiting, activeOrders, recentOrders, spend] = await Promise.all([
    prisma.team.count({ where: { orgId, archived: false } }),
    prisma.bulkRequest.count({ where: { orgId, status: { in: ['DRAFT', 'SUBMITTED'] } } }),
    prisma.quote.count({ where: { orgId, status: 'ISSUED' } }),
    prisma.order.count({ where: { orgId, status: { in: ['PROCESSING', 'PAID', 'SHIPPED'] } } }),
    prisma.order.findMany({ where: { orgId }, orderBy: { createdAt: 'desc' }, take: 5, select: { orderNumber: true, status: true, paymentStatus: true, totalPence: true, createdAt: true } }),
    // Spend is shown only to roles that handle money.
    ['ORG_ADMIN', 'FINANCE_VIEWER'].includes(req.orgRole) ? prisma.order.aggregate({ where: { orgId, paymentStatus: 'PAID' }, _sum: { totalPence: true } }) : null,
  ])
  res.json({ org: req.org, role: req.orgRole, teams, openRequests, quotesWaiting, activeOrders, recentOrders, spendPence: spend?._sum.totalPence ?? null })
})

// ─── Users and invitations ───
router.get('/members', inOrg(), async (req, res) => {
  const [members, invitations] = await Promise.all([
    prisma.orgMember.findMany({ where: { orgId: req.org.id }, orderBy: { createdAt: 'asc' }, include: { user: { select: { id: true, name: true, email: true, lastLoginAt: true } } } }),
    req.orgRole === 'ORG_ADMIN' ? prisma.orgInvitation.findMany({ where: { orgId: req.org.id, acceptedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' }, select: { id: true, email: true, role: true, expiresAt: true } }) : [],
  ])
  res.json({ members, invitations, emailEnabled: emailEnabled() })
})

const ROLES = ['ORG_ADMIN', 'BUYER', 'TEAM_MANAGER', 'FINANCE_VIEWER']

router.post(
  '/invitations',
  inOrg(ADMIN),
  body('email').trim().isEmail().withMessage('Enter a valid email').normalizeEmail({ gmail_remove_dots: false }),
  body('role').isIn(ROLES).withMessage('Choose a role'),
  validate,
  async (req, res) => {
    const { email, role } = req.body
    const existing = await prisma.user.findUnique({ where: { email }, include: { orgMember: true } })
    if (existing?.orgMember) throw new AppError(409, existing.orgMember.orgId === req.org.id ? 'This person is already in your club account' : 'This person already belongs to another club account')
    const raw = crypto.randomBytes(32).toString('base64url')
    // A new invitation replaces any earlier one for the same email.
    await prisma.orgInvitation.deleteMany({ where: { orgId: req.org.id, email, acceptedAt: null } })
    await prisma.orgInvitation.create({ data: { orgId: req.org.id, email, role, tokenHash: hash(raw), expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) } })
    const url = appUrl(`/business/join?token=${raw}`)
    const { sent } = await sendEmail({
      to: email,
      subject: `Join ${req.org.name} on Mako Sports`,
      heading: `You've been invited to ${req.org.name}`,
      paragraphs: [`${req.user.name} has invited you to the ${req.org.name} club account on Mako Sports.`, 'Log in or create an account with this email address, then open the link. It works for 7 days.'],
      button: { label: 'Join the club account', url },
    })
    res.status(201).json({ emailSent: sent, inviteUrl: sent ? null : url })
  },
)

router.delete('/invitations/:id', inOrg(ADMIN), async (req, res) => {
  await prisma.orgInvitation.deleteMany({ where: { id: req.params.id, orgId: req.org.id } })
  res.status(204).end()
})

// POST /api/business/join { token } — accept an invitation (the logged-in email must match)
router.post('/join', body('token').isString().isLength({ min: 20 }), validate, async (req, res) => {
  const inv = await prisma.orgInvitation.findUnique({ where: { tokenHash: hash(req.body.token) }, include: { org: true } })
  if (!inv || inv.acceptedAt || inv.expiresAt < new Date()) throw new AppError(400, 'This invitation has expired or been used. Ask for a new one.')
  if (inv.email !== req.user.email) throw new AppError(403, `This invitation is for ${inv.email}. Log in with that email to accept it.`)
  if (await prisma.orgMember.findUnique({ where: { userId: req.user.id } })) throw new AppError(409, 'You already belong to a club account')
  await prisma.$transaction([
    prisma.orgInvitation.update({ where: { id: inv.id }, data: { acceptedAt: new Date() } }),
    prisma.orgMember.create({ data: { orgId: inv.orgId, userId: req.user.id, role: inv.role } }),
  ])
  res.json({ org: { id: inv.org.id, name: inv.org.name } })
})

async function assertAdminRemains(orgId, excludeMemberId) {
  const admins = await prisma.orgMember.count({ where: { orgId, role: 'ORG_ADMIN', id: { not: excludeMemberId } } })
  if (!admins) throw new AppError(409, 'Your club account needs at least one account admin')
}

router.patch('/members/:id', inOrg(ADMIN), body('role').isIn(ROLES), validate, async (req, res) => {
  const m = await prisma.orgMember.findFirst({ where: { id: req.params.id, orgId: req.org.id } })
  if (!m) throw new AppError(404, 'Member not found')
  if (m.role === 'ORG_ADMIN' && req.body.role !== 'ORG_ADMIN') await assertAdminRemains(req.org.id, m.id)
  res.json({ member: await prisma.orgMember.update({ where: { id: m.id }, data: { role: req.body.role } }) })
})

router.delete('/members/:id', inOrg(ADMIN), async (req, res) => {
  const m = await prisma.orgMember.findFirst({ where: { id: req.params.id, orgId: req.org.id } })
  if (!m) throw new AppError(404, 'Member not found')
  if (m.role === 'ORG_ADMIN') await assertAdminRemains(req.org.id, m.id)
  await prisma.orgMember.delete({ where: { id: m.id } })
  res.status(204).end()
})

// ─── Teams and rosters ───
const teamRules = (isUpdate) => [
  (isUpdate ? body('name').optional() : body('name')).trim().isLength({ min: 2, max: 80 }).withMessage('Enter a team name'),
  (isUpdate ? body('sport').optional() : body('sport')).trim().isLength({ min: 2, max: 40 }).withMessage('Enter the sport'),
  body('ageGroup').optional(nullable).trim().isLength({ max: 40 }),
  body('season').optional(nullable).trim().isLength({ max: 40 }),
  body('notes').optional(nullable).trim().isLength({ max: 1000 }),
  body('archived').optional().isBoolean().toBoolean(),
]
const TEAM_FIELDS = ['name', 'sport', 'ageGroup', 'season', 'notes', 'archived']

router.get('/teams', inOrg(), async (req, res) => {
  const teams = await prisma.team.findMany({ where: { orgId: req.org.id }, orderBy: [{ archived: 'asc' }, { name: 'asc' }], include: { _count: { select: { members: true } } } })
  res.json({ teams: teams.map(({ _count, ...t }) => ({ ...t, memberCount: _count.members })) })
})
router.post('/teams', inOrg(MANAGERS), teamRules(false), validate, async (req, res) => {
  res.status(201).json({ team: await prisma.team.create({ data: { ...pick(req.body, TEAM_FIELDS), orgId: req.org.id } }) })
})

async function ownTeam(req) {
  const team = await prisma.team.findFirst({ where: { id: req.params.teamId, orgId: req.org.id } })
  if (!team) throw new AppError(404, 'Team not found')
  return team
}

router.get('/teams/:teamId', inOrg(), async (req, res) => {
  await ownTeam(req)
  res.json({ team: await prisma.team.findUnique({ where: { id: req.params.teamId }, include: { members: { orderBy: [{ number: 'asc' }, { name: 'asc' }] } } }) })
})
router.patch('/teams/:teamId', inOrg(MANAGERS), teamRules(true), validate, async (req, res) => {
  await ownTeam(req)
  res.json({ team: await prisma.team.update({ where: { id: req.params.teamId }, data: pick(req.body, TEAM_FIELDS) }) })
})

// Factories: validator chains are mutable, so create and update each get their own.
const memberRules = (isUpdate) => [
  (isUpdate ? body('name').optional() : body('name')).trim().isLength({ min: 1, max: 60 }).withMessage('Enter a name'),
  body('number').optional({ values: 'falsy' }).trim().matches(/^\d{1,3}$/).withMessage('Numbers are 1–3 digits'),
  body('size').optional(nullable).trim().isLength({ max: 40 }),
]
router.post('/teams/:teamId/members', inOrg(MANAGERS), ...memberRules(false), validate, async (req, res) => {
  const team = await ownTeam(req)
  if (team.archived) throw new AppError(400, 'This team is archived. Reactivate it first.')
  const { name, number, size } = req.body
  const clash = number ? await prisma.teamMember.findFirst({ where: { teamId: team.id, number } }) : null
  const member = await prisma.teamMember.create({ data: { teamId: team.id, name, number: number || null, size: size || null } })
  res.status(201).json({ member, warning: clash ? `Number ${number} is also used by ${clash.name}` : null })
})
router.patch('/teams/:teamId/members/:memberId', inOrg(MANAGERS), ...memberRules(true), validate, async (req, res) => {
  await ownTeam(req)
  const m = await prisma.teamMember.findFirst({ where: { id: req.params.memberId, teamId: req.params.teamId } })
  if (!m) throw new AppError(404, 'Player not found')
  res.json({ member: await prisma.teamMember.update({ where: { id: m.id }, data: pick(req.body, ['name', 'number', 'size']) }) })
})
router.delete('/teams/:teamId/members/:memberId', inOrg(MANAGERS), async (req, res) => {
  await ownTeam(req)
  await prisma.teamMember.deleteMany({ where: { id: req.params.memberId, teamId: req.params.teamId } })
  res.status(204).end()
})

// POST /api/business/teams/:teamId/import { rows: [{ name, number, size }] }
// Each row is checked on its own; nothing is imported if any row has a problem.
router.post('/teams/:teamId/import', inOrg(MANAGERS), body('rows').isArray({ min: 1, max: 200 }).withMessage('The file has no rows (max 200)'), validate, async (req, res) => {
  const team = await ownTeam(req)
  if (team.archived) throw new AppError(400, 'This team is archived. Reactivate it first.')
  const problems = []
  const clean = req.body.rows.map((r, i) => {
    const row = i + 2 // row 1 is the header in the spreadsheet
    const name = String(r.name ?? '').trim()
    const number = String(r.number ?? '').trim()
    const size = String(r.size ?? '').trim()
    if (!name || name.length > 60) problems.push({ row, column: 'Name', message: 'Name is missing or longer than 60 characters' })
    if (number && !/^\d{1,3}$/.test(number)) problems.push({ row, column: 'Number', message: 'Numbers are 1–3 digits' })
    if (size.length > 40) problems.push({ row, column: 'Size', message: 'Size is too long' })
    return { teamId: team.id, name, number: number || null, size: size || null }
  })
  if (problems.length) throw new AppError(400, `${problems.length} problem(s) in the file. Nothing was imported.`, { rows: problems })
  await prisma.teamMember.createMany({ data: clean })
  res.status(201).json({ imported: clean.length })
})

// ─── Bulk order requests ───
const lineRules = (isUpdate) => [
  (isUpdate ? body('lines').optional() : body('lines')).isArray({ max: 200 }).withMessage('Up to 200 lines'),
  body('lines.*.description').trim().isLength({ min: 2, max: 120 }).withMessage('Each line needs a product or description'),
  body('lines.*.colour').optional(nullable).trim().isLength({ max: 40 }),
  body('lines.*.size').optional(nullable).trim().isLength({ max: 40 }),
  body('lines.*.quantity').isInt({ min: 1, max: 10000 }).withMessage('Quantities must be whole numbers of 1 or more').toInt(),
  body('lines.*.playerName').optional(nullable).trim().isLength({ max: 60 }),
  body('lines.*.playerNumber').optional(nullable).trim().isLength({ max: 3 }),
]
const requestRules = (isUpdate) => [
  body('teamId').optional(nullable).isString(),
  body('requestedDate').optional(nullable).isISO8601().toDate(),
  body('notes').optional(nullable).trim().isLength({ max: 2000 }),
  ...lineRules(isUpdate),
]
const cleanLines = (lines) => lines.map((l) => pick(l, ['description', 'colour', 'size', 'quantity', 'playerName', 'playerNumber']))

async function checkTeam(req) {
  if (!req.body.teamId) return
  const team = await prisma.team.findFirst({ where: { id: req.body.teamId, orgId: req.org.id } })
  if (!team) throw new AppError(400, 'Team not found')
  if (team.archived) throw new AppError(400, 'That team is archived')
}

router.get('/requests', inOrg(), async (req, res) => {
  res.json({ requests: await prisma.bulkRequest.findMany({ where: { orgId: req.org.id }, orderBy: { updatedAt: 'desc' }, include: { team: { select: { name: true } }, quotes: { select: { id: true, number: true, version: true, status: true } } } }) })
})
router.get('/requests/:id', inOrg(), async (req, res) => {
  const r = await prisma.bulkRequest.findFirst({ where: { id: req.params.id, orgId: req.org.id }, include: { team: { select: { id: true, name: true } } } })
  if (!r) throw new AppError(404, 'Request not found')
  res.json({ request: r })
})
router.post('/requests', inOrg(MANAGERS), ...requestRules(false), validate, async (req, res) => {
  await checkTeam(req)
  const r = await withReference('BR', (reference) =>
    prisma.bulkRequest.create({
      data: { reference, orgId: req.org.id, createdById: req.user.id, teamId: req.body.teamId || null, requestedDate: req.body.requestedDate ?? null, notes: req.body.notes || null, lines: cleanLines(req.body.lines) },
    }),
  )
  res.status(201).json({ request: r })
})
router.patch('/requests/:id', inOrg(MANAGERS), ...requestRules(true), validate, async (req, res) => {
  const r = await prisma.bulkRequest.findFirst({ where: { id: req.params.id, orgId: req.org.id } })
  if (!r) throw new AppError(404, 'Request not found')
  if (r.status !== 'DRAFT') throw new AppError(409, 'Submitted requests can no longer be edited. Contact us to change it.')
  await checkTeam(req)
  const data = { ...pick(req.body, ['teamId', 'requestedDate', 'notes']), ...(req.body.lines && { lines: cleanLines(req.body.lines) }) }
  res.json({ request: await prisma.bulkRequest.update({ where: { id: r.id }, data }) })
})
router.post('/requests/:id/submit', inOrg(MANAGERS), async (req, res) => {
  const r = await prisma.bulkRequest.findFirst({ where: { id: req.params.id, orgId: req.org.id } })
  if (!r) throw new AppError(404, 'Request not found')
  if (r.status !== 'DRAFT') throw new AppError(409, 'This request has already been submitted')
  if (!r.lines.length) throw new AppError(400, 'Add at least one line before submitting')
  res.json({ request: await prisma.bulkRequest.update({ where: { id: r.id }, data: { status: 'SUBMITTED', submittedAt: new Date() } }) })
})
router.delete('/requests/:id', inOrg(MANAGERS), async (req, res) => {
  const { count } = await prisma.bulkRequest.deleteMany({ where: { id: req.params.id, orgId: req.org.id, status: 'DRAFT' } })
  if (!count) throw new AppError(409, 'Only drafts can be deleted')
  res.status(204).end()
})

// ─── Quotes ───
const VISIBLE = { not: 'DRAFT' } // drafts are staff-only until issued

router.get('/quotes', inOrg(), async (req, res) => {
  await expireQuotes({ orgId: req.org.id })
  const quotes = await prisma.quote.findMany({ where: { orgId: req.org.id, status: VISIBLE }, orderBy: [{ issuedAt: 'desc' }], include: { order: { select: { orderNumber: true } } } })
  res.json({ quotes: quotes.map(quoteView) })
})
router.get('/quotes/:id', inOrg(), async (req, res) => {
  await expireQuotes({ orgId: req.org.id })
  const q = await prisma.quote.findFirst({ where: { id: req.params.id, orgId: req.org.id, status: VISIBLE }, include: { order: { select: { orderNumber: true } } } })
  if (!q) throw new AppError(404, 'Quote not found')
  res.json({ quote: quoteView(q) })
})

// GET /api/business/quotes/:id/pdf
router.get('/quotes/:id/pdf', inOrg(), async (req, res) => {
  const q = await prisma.quote.findFirst({ where: { id: req.params.id, orgId: req.org.id, status: VISIBLE } })
  if (!q) throw new AppError(404, 'Quote not found')
  await quotePdf(res, q, { org: req.org })
})

// GET /api/business/orders/:orderNumber/invoice.pdf
router.get('/orders/:orderNumber/invoice.pdf', inOrg(), async (req, res) => {
  const order = await prisma.order.findFirst({ where: { orderNumber: req.params.orderNumber, orgId: req.org.id, status: { not: 'PENDING' } }, include: { items: true, refunds: true, org: { select: { name: true, paymentTerms: true } } } })
  if (!order) throw new AppError(404, 'Order not found')
  await invoicePdf(res, order)
})

// POST /api/business/quotes/:id/respond { action: accept|reject|revise, note }
router.post(
  '/quotes/:id/respond',
  inOrg(BUYERS),
  body('action').isIn(['accept', 'reject', 'revise']),
  body('note').optional(nullable).trim().isLength({ max: 1000 }),
  body().custom((b) => b.action !== 'revise' || (b.note && b.note.trim().length >= 3)).withMessage('Tell us what you would like changed'),
  validate,
  async (req, res) => {
    const q = await prisma.quote.findFirst({ where: { id: req.params.id, orgId: req.org.id } })
    if (!q) throw new AppError(404, 'Quote not found')
    if (req.body.action === 'accept') {
      const { order } = await acceptQuote(q.id, { userId: req.user.id, note: req.body.note })
      return res.json({ status: 'CONVERTED', orderNumber: order.orderNumber })
    }
    if (q.status !== 'ISSUED' || (q.expiresAt && q.expiresAt < new Date())) throw new AppError(409, "This quote can't be answered any more")
    const status = req.body.action === 'reject' ? 'REJECTED' : 'REVISION_REQUESTED'
    await prisma.quote.update({ where: { id: q.id }, data: { status, respondedAt: new Date(), respondedById: req.user.id, responseNote: req.body.note ?? null } })
    res.json({ status })
  },
)

// ─── Orders ───
router.get('/orders', inOrg(), async (req, res) => {
  const orders = await prisma.order.findMany({ where: { orgId: req.org.id }, orderBy: { createdAt: 'desc' }, include: { items: true, shipments: true, quote: { select: { number: true, version: true } } } })
  res.json({
    orders: orders.map((o) => ({
      ...publicOrder(o),
      quote: o.quote,
      shipments: o.shipments.map((s) => ({ carrier: s.carrier, trackingNumber: s.trackingNumber, trackingUrl: s.trackingUrl, shippedAt: s.shippedAt, deliveredAt: s.deliveredAt })),
    })),
  })
})

export default router
