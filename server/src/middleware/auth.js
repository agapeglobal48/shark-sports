import { prisma } from '../config/db.js'
import { AppError } from '../utils/AppError.js'
import { COOKIE_NAME, verifyToken } from '../utils/token.js'
import { can, permissionsOf } from '../config/permissions.js'
import { getSetting } from '../services/settings.js'

const userSelect = {
  id: true,
  email: true,
  name: true,
  phone: true,
  role: true,
  isActive: true,
  tokenVersion: true,
  emailVerifiedAt: true,
  mfaEnabledAt: true,
  marketingConsent: true,
  createdAt: true,
  staffRoles: { select: { id: true, name: true, permissions: true } },
}

async function userFromRequest(req) {
  const token = req.cookies?.[COOKIE_NAME]
  if (!token) return null
  let payload
  try {
    payload = verifyToken(token)
  } catch {
    return null // expired or tampered token
  }
  // Look the user up each time so a deleted, suspended or demoted user loses access immediately.
  const user = await prisma.user.findUnique({ where: { id: payload.sub }, select: userSelect })
  // tokenVersion changes on password reset, suspension and role changes, ending older sessions.
  if (!user || !user.isActive || (payload.tv ?? 0) !== user.tokenVersion) return null
  // eslint-disable-next-line no-unused-vars
  const { tokenVersion, ...rest } = user
  return { ...rest, mfaEnabled: Boolean(user.mfaEnabledAt), permissions: permissionsOf(user) }
}

// Requires a logged-in user. Sets req.user.
export async function requireAuth(req, res, next) {
  const user = await userFromRequest(req)
  if (!user) throw new AppError(401, 'Please log in to continue')
  req.user = user
  next()
}

// Requires a logged-in staff member (an ADMIN account with at least one permission).
export async function requireAdmin(req, res, next) {
  if (!req.user) req.user = await userFromRequest(req)
  if (!req.user) throw new AppError(401, 'Please log in to continue')
  if (req.user.role !== 'ADMIN' || req.user.permissions.length === 0) throw new AppError(403, 'Staff access only')
  // Optional rule (Admin → Settings → Security): staff must turn on two-step login first.
  if (!req.user.mfaEnabled && (await getSetting('security')).requireStaffMfa) {
    throw new AppError(403, 'Set up two-step login on your account before using the admin.', { code: 'MFA_SETUP_REQUIRED' })
  }
  next()
}

// Requires staff with any one of the given permissions.
export function requirePermission(...permissions) {
  return async (req, res, next) => {
    await requireAdmin(req, res, () => {})
    if (!permissions.some((p) => can(req.user, p))) throw new AppError(403, "You don't have permission to do that")
    next()
  }
}

// Sets req.user if logged in, but lets guests through (e.g. guest checkout).
export async function optionalAuth(req, res, next) {
  req.user = await userFromRequest(req)
  next()
}
