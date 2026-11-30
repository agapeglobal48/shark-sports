import crypto from 'node:crypto'
import { prisma } from '../config/db.js'

const hash = (raw) => crypto.createHash('sha256').update(raw).digest('hex')

export const TOKEN_TTL = {
  PASSWORD_RESET: 60 * 60 * 1000, // 1 hour
  EMAIL_VERIFY: 3 * 24 * 60 * 60 * 1000, // 3 days
  STAFF_INVITE: 7 * 24 * 60 * 60 * 1000, // 7 days
}

/** Creates a single-use link token and returns the raw value (only its hash is stored). */
export async function createAuthToken(userId, type) {
  const raw = crypto.randomBytes(32).toString('base64url')
  // Older unused links of the same kind stop working.
  await prisma.authToken.updateMany({ where: { userId, type, usedAt: null }, data: { usedAt: new Date() } })
  await prisma.authToken.create({ data: { userId, type, tokenHash: hash(raw), expiresAt: new Date(Date.now() + TOKEN_TTL[type]) } })
  return raw
}

/** Marks a token used and returns it with its user, or null if it's unknown, used or expired. */
export async function consumeAuthToken(raw, types) {
  if (typeof raw !== 'string' || raw.length < 20) return null
  const allowed = Array.isArray(types) ? types : [types]
  const token = await prisma.authToken.findUnique({ where: { tokenHash: hash(raw) } })
  if (!token || !allowed.includes(token.type) || token.usedAt || token.expiresAt < new Date()) return null
  // Only one request can use it: the update matches only while usedAt is still null.
  const { count } = await prisma.authToken.updateMany({ where: { id: token.id, usedAt: null }, data: { usedAt: new Date() } })
  return count === 1 ? token : null
}

export const appUrl = (path) => `${(process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].replace(/\/$/, '')}${path}`
