import crypto from 'node:crypto'
import { Router } from 'express'
import { body, query } from 'express-validator'
import bcrypt from 'bcryptjs'
import { prisma } from '../config/db.js'
import { requirePermission } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError } from '../utils/AppError.js'
import { audit } from '../utils/audit.js'
import { toInt } from '../utils/query.js'
import { ALL, PERMISSIONS, canGrant } from '../config/permissions.js'
import { appUrl, createAuthToken } from '../services/authTokens.js'
import { emailEnabled, sendEmail } from '../services/mailer.js'

const SUPER = 'role_super_admin'
const staffSelect = {
  id: true,
  name: true,
  email: true,
  isActive: true,
  lastLoginAt: true,
  mfaEnabledAt: true,
  createdAt: true,
  passwordHash: false,
  staffRoles: { select: { id: true, name: true } },
}
const VALID_PERMS = [ALL, ...Object.keys(PERMISSIONS)]

// ─── Staff and roles: /api/admin/staff, /api/admin/roles ───
export const staffRouter = Router()
staffRouter.use(requirePermission('staff.manage'))

async function rolesById(ids) {
  const roles = await prisma.staffRole.findMany({ where: { id: { in: ids } } })
  if (roles.length !== new Set(ids).size) throw new AppError(400, 'One of the chosen roles no longer exists')
  return roles
}

function assertCanGrant(actor, roles) {
  const perms = roles.flatMap((r) => r.permissions)
  if (!canGrant(actor, perms)) throw new AppError(403, "You can't give someone permissions you don't have yourself")
}

// At least one active Super admin must always remain.
async function assertSuperAdminRemains(excludeUserId) {
  const count = await prisma.user.count({
    where: { role: 'ADMIN', isActive: true, id: { not: excludeUserId }, staffRoles: { some: { id: SUPER } } },
  })
  if (count === 0) throw new AppError(409, 'There must always be at least one active Super admin')
}

async function sendInvite(user, inviter) {
  const token = await createAuthToken(user.id, 'STAFF_INVITE')
  const url = appUrl(`/reset-password?token=${token}&invite=1`)
  const { sent } = await sendEmail({
    to: user.email,
    subject: 'You have been invited to Mako Sports admin',
    heading: `Hi ${user.name.split(' ')[0]}, you've been invited`,
    paragraphs: [`${inviter.name} has given you access to the Mako Sports admin. Choose a password to get started.`, 'This link works for 7 days.'],
    button: { label: 'Set your password', url },
  })
  // Without email set up, the inviter gets the link to pass on themselves.
  return { emailSent: sent, inviteUrl: sent ? null : url }
}

staffRouter.get('/staff', async (req, res) => {
  const staff = await prisma.user.findMany({ where: { role: 'ADMIN' }, orderBy: { createdAt: 'asc' }, select: staffSelect })
  res.json({ staff, emailEnabled: emailEnabled() })
})

staffRouter.post(
  '/staff/invite',
  body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Name must be 2–80 characters'),
  body('email').trim().isEmail().withMessage('Enter a valid email').normalizeEmail({ gmail_remove_dots: false }),
  body('roleIds').isArray({ min: 1, max: 10 }).withMessage('Choose at least one role'),
  body('roleIds.*').isString(),
  validate,
  async (req, res) => {
    const { name, email, roleIds } = req.body
    const roles = await rolesById(roleIds)
    assertCanGrant(req.user, roles)
    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) {
      throw new AppError(409, existing.role === 'ADMIN' ? 'This person is already on the staff list' : 'This email belongs to a customer account. Staff need their own email address.')
    }
    // A random password nobody knows; the invite link lets them choose their own.
    const user = await prisma.user.create({
      data: {
        name,
        email,
        role: 'ADMIN',
        passwordHash: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12),
        staffRoles: { connect: roleIds.map((id) => ({ id })) },
      },
      select: staffSelect,
    })
    const invite = await sendInvite(user, req.user)
    await audit(req, { action: 'staff.invite', entityType: 'User', entityId: user.id, summary: `Invited ${email} as ${roles.map((r) => r.name).join(', ')}`, after: { email, roles: roles.map((r) => r.name) } })
    res.status(201).json({ staff: user, ...invite })
  },
)

staffRouter.post('/staff/:id/resend-invite', async (req, res) => {
  const user = await prisma.user.findFirst({ where: { id: req.params.id, role: 'ADMIN' }, select: staffSelect })
  if (!user) throw new AppError(404, 'Staff member not found')
  if (user.lastLoginAt) throw new AppError(409, 'This person has already set their password. They can use "Forgot password" if needed.')
  const invite = await sendInvite(user, req.user)
  await audit(req, { action: 'staff.reinvite', entityType: 'User', entityId: user.id, summary: `Re-sent invitation to ${user.email}` })
  res.json(invite)
})

// POST /api/admin/staff/:id/reset-mfa — for someone who lost their phone. They sign in with
// just their password next time and can set two-step login up again.
staffRouter.post('/staff/:id/reset-mfa', async (req, res) => {
  const user = await prisma.user.findFirst({ where: { id: req.params.id, role: 'ADMIN' }, select: { id: true, email: true, mfaEnabledAt: true } })
  if (!user) throw new AppError(404, 'Staff member not found')
  if (user.id === req.user.id) throw new AppError(400, 'Turn off your own two-step login from your account page')
  await prisma.user.update({ where: { id: user.id }, data: { mfaEnabledAt: null, mfaSecret: null, mfaRecoveryCodes: [], tokenVersion: { increment: 1 } } })
  await audit(req, { action: 'staff.mfa_reset', entityType: 'User', entityId: user.id, summary: `Reset two-step login for ${user.email}` })
  res.json({ ok: true })
})

// PATCH /api/admin/staff/:id { roleIds?, isActive? }
staffRouter.patch(
  '/staff/:id',
  body('roleIds').optional().isArray({ min: 1, max: 10 }).withMessage('Keep at least one role (or suspend the account instead)'),
  body('roleIds.*').isString(),
  body('isActive').optional().isBoolean().toBoolean(),
  validate,
  async (req, res) => {
    const target = await prisma.user.findFirst({ where: { id: req.params.id, role: 'ADMIN' }, include: { staffRoles: true } })
    if (!target) throw new AppError(404, 'Staff member not found')
    const { roleIds, isActive } = req.body

    // You can't take away rights you couldn't give, so managers can't demote a Super admin.
    assertCanGrant(req.user, target.staffRoles)
    let newRoles = target.staffRoles
    if (roleIds) {
      newRoles = await rolesById(roleIds)
      assertCanGrant(req.user, newRoles)
    }
    if (isActive === false && target.id === req.user.id) throw new AppError(409, "You can't suspend your own account")
    const losesSuper = target.staffRoles.some((r) => r.id === SUPER) && (isActive === false || !newRoles.some((r) => r.id === SUPER))
    if (losesSuper) await assertSuperAdminRemains(target.id)

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        ...(roleIds && { staffRoles: { set: roleIds.map((id) => ({ id })) } }),
        ...(isActive !== undefined && { isActive }),
        // Signs them out everywhere so the change applies straight away.
        tokenVersion: { increment: 1 },
      },
      select: staffSelect,
    })
    await audit(req, {
      action: isActive === false ? 'staff.suspend' : isActive === true ? 'staff.reactivate' : 'staff.roles',
      entityType: 'User',
      entityId: target.id,
      summary: `${target.email}: ${[roleIds && `roles → ${newRoles.map((r) => r.name).join(', ')}`, isActive !== undefined && (isActive ? 'reactivated' : 'suspended')].filter(Boolean).join('; ')}`,
      before: { roles: target.staffRoles.map((r) => r.name), isActive: target.isActive },
      after: { roles: newRoles.map((r) => r.name), isActive: updated.isActive },
    })
    res.json({ staff: updated })
  },
)

// Roles
staffRouter.get('/roles', async (req, res) => {
  const roles = await prisma.staffRole.findMany({ orderBy: [{ isSystem: 'desc' }, { name: 'asc' }], include: { _count: { select: { users: true } } } })
  res.json({ roles: roles.map(({ _count, ...r }) => ({ ...r, userCount: _count.users })), permissions: PERMISSIONS })
})

const roleRules = (isUpdate) => [
  (isUpdate ? body('name').optional() : body('name')).trim().isLength({ min: 2, max: 40 }).withMessage('Role name must be 2–40 characters'),
  body('description').optional({ values: 'null' }).trim().isLength({ max: 200 }),
  (isUpdate ? body('permissions').optional() : body('permissions')).isArray({ min: 1 }).withMessage('Choose at least one permission'),
  body('permissions.*').isIn(VALID_PERMS).withMessage('Unknown permission'),
]

staffRouter.post('/roles', roleRules(false), validate, async (req, res) => {
  const { name, description, permissions } = req.body
  if (permissions.includes(ALL)) throw new AppError(400, 'Only the built-in Super admin role has full access')
  if (!canGrant(req.user, permissions)) throw new AppError(403, "You can't create a role with permissions you don't have yourself")
  if (await prisma.staffRole.findUnique({ where: { name } })) throw new AppError(409, 'A role with this name already exists')
  const role = await prisma.staffRole.create({ data: { name, description, permissions } })
  await audit(req, { action: 'role.create', entityType: 'StaffRole', entityId: role.id, summary: `Created role "${name}"`, after: role })
  res.status(201).json({ role })
})

staffRouter.patch('/roles/:id', roleRules(true), validate, async (req, res) => {
  const role = await prisma.staffRole.findUnique({ where: { id: req.params.id } })
  if (!role) throw new AppError(404, 'Role not found')
  if (role.isSystem) throw new AppError(409, 'The built-in Super admin role cannot be changed')
  const { name, description, permissions } = req.body
  if (permissions?.includes(ALL)) throw new AppError(400, 'Only the built-in Super admin role has full access')
  if (!canGrant(req.user, [...role.permissions, ...(permissions ?? [])])) throw new AppError(403, "You can't edit a role with permissions you don't have yourself")
  const updated = await prisma.staffRole.update({ where: { id: role.id }, data: { name, description, permissions } })
  // Everyone holding the role picks up the change at their next request; sign them out so it's clear.
  await prisma.user.updateMany({ where: { staffRoles: { some: { id: role.id } } }, data: { tokenVersion: { increment: 1 } } })
  await audit(req, { action: 'role.update', entityType: 'StaffRole', entityId: role.id, summary: `Updated role "${updated.name}"`, before: role, after: updated })
  res.json({ role: updated })
})

staffRouter.delete('/roles/:id', async (req, res) => {
  const role = await prisma.staffRole.findUnique({ where: { id: req.params.id }, include: { _count: { select: { users: true } } } })
  if (!role) throw new AppError(404, 'Role not found')
  if (role.isSystem) throw new AppError(409, 'The built-in Super admin role cannot be deleted')
  if (role._count.users) throw new AppError(409, `${role._count.users} staff member(s) still have this role. Change their roles first.`)
  if (!canGrant(req.user, role.permissions)) throw new AppError(403, "You can't delete a role with permissions you don't have yourself")
  await prisma.staffRole.delete({ where: { id: role.id } })
  await audit(req, { action: 'role.delete', entityType: 'StaffRole', entityId: role.id, summary: `Deleted role "${role.name}"`, before: role })
  res.status(204).end()
})

// ─── Audit log: /api/admin/audit ───
export const auditRouter = Router()
auditRouter.use(requirePermission('audit.view'))

// GET /api/admin/audit?search=&entityType=&actor=&from=2026-11-01&to=2026-11-30&page=1
auditRouter.get(
  '/',
  query('from').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid start date'),
  query('to').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid end date'),
  validate,
  async (req, res) => {
    const { search, entityType, actor, from, to } = req.query
    if (from && to && new Date(from) > new Date(to)) throw new AppError(400, 'The start date must be before the end date')
    const AND = []
    if (entityType) AND.push({ entityType: String(entityType) })
    if (actor) AND.push({ actorEmail: { contains: String(actor), mode: 'insensitive' } })
    if (search) AND.push({ OR: [{ summary: { contains: String(search), mode: 'insensitive' } }, { entityId: String(search) }, { action: { contains: String(search), mode: 'insensitive' } }] })
    if (from) AND.push({ createdAt: { gte: new Date(from) } })
    // "to" is a day: include all of it.
    if (to) AND.push({ createdAt: { lt: new Date(new Date(to).getTime() + 24 * 60 * 60 * 1000) } })
    const where = { AND }
    const page = toInt(req.query.page, 1, { min: 1 })
    const limit = 50
    const [total, events, types] = await Promise.all([
      prisma.auditEvent.count({ where }),
      prisma.auditEvent.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      prisma.auditEvent.findMany({ distinct: ['entityType'], select: { entityType: true }, orderBy: { entityType: 'asc' } }),
    ])
    res.json({ events, entityTypes: types.map((t) => t.entityType), pagination: { page, limit, total, pages: Math.ceil(total / limit) } })
  },
)
