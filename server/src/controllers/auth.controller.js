import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import { prisma } from '../config/db.js'
import { AppError } from '../utils/AppError.js'
import { setAuthCookie, clearAuthCookie, publicUser } from '../utils/token.js'
import { appUrl, consumeAuthToken, createAuthToken } from '../services/authTokens.js'
import { sendEmail } from '../services/mailer.js'

const SALT_ROUNDS = 12
// Compared against when the email doesn't exist, so login takes the same time
// either way and attackers can't tell which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', SALT_ROUNDS)
// Version of the terms and privacy policy a customer agrees to. Update with the legal pages.
export const TERMS_VERSION = process.env.TERMS_VERSION || '2026-11-17'

async function sendVerification(user) {
  const token = await createAuthToken(user.id, 'EMAIL_VERIFY')
  return sendEmail({
    to: user.email,
    subject: 'Confirm your email – Mako Sports',
    heading: `Hi ${user.name.split(' ')[0]}, please confirm your email`,
    paragraphs: ['Thanks for creating a Mako Sports account. Confirm your email address so we can reach you about your orders.', 'This link works for 3 days.'],
    button: { label: 'Confirm email', url: appUrl(`/verify-email?token=${token}`) },
  })
}

// POST /api/auth/register
export async function register(req, res) {
  const { name, email, password, marketingConsent } = req.body

  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) throw new AppError(409, 'An account with this email already exists. Log in or reset your password.')

  const now = new Date()
  const user = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash: await bcrypt.hash(password, SALT_ROUNDS),
      termsAcceptedAt: now,
      termsVersion: TERMS_VERSION,
      marketingConsent: Boolean(marketingConsent),
      marketingConsentAt: marketingConsent ? now : null,
      lastLoginAt: now,
    },
  })
  await sendVerification(user)

  setAuthCookie(res, user)
  res.status(201).json({ user: publicUser(user) })
}

// POST /api/auth/login
export async function login(req, res) {
  const { email, password } = req.body

  const user = await prisma.user.findUnique({ where: { email } })
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH)
  if (!user || !ok) throw new AppError(401, 'Incorrect email or password')
  if (!user.isActive) throw new AppError(403, 'This account is suspended. Please contact us.')

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
  setAuthCookie(res, user)
  res.json({ user: publicUser(user) })
}

// POST /api/auth/logout
export function logout(req, res) {
  clearAuthCookie(res)
  res.json({ message: 'Logged out' })
}

// GET /api/auth/me — the logged-in user (with staff permissions), or null for guests
export function me(req, res) {
  res.json({ user: req.user ?? null })
}

// Same reply whether or not the email has an account, so emails can't be discovered.
const RESET_REPLY = { message: "If there's an account with that email, we've sent a link to reset the password." }

// POST /api/auth/forgot-password { email }
export async function forgotPassword(req, res) {
  const user = await prisma.user.findUnique({ where: { email: req.body.email } })
  if (user?.isActive) {
    const token = await createAuthToken(user.id, 'PASSWORD_RESET')
    await sendEmail({
      to: user.email,
      subject: 'Reset your password – Mako Sports',
      heading: 'Reset your password',
      paragraphs: ['We received a request to reset the password for your Mako Sports account.', "This link works for 1 hour and can be used once. If you didn't ask for this, you can ignore this email."],
      button: { label: 'Choose a new password', url: appUrl(`/reset-password?token=${token}`) },
    })
  }
  res.json(RESET_REPLY)
}

// POST /api/auth/reset-password { token, password }
// Also used by new staff to set their first password from an invitation link.
export async function resetPassword(req, res) {
  const token = await consumeAuthToken(req.body.token, ['PASSWORD_RESET', 'STAFF_INVITE'])
  if (!token) throw new AppError(400, 'This link has expired or has already been used. Please request a new one.')

  const current = await prisma.user.findUnique({ where: { id: token.userId }, select: { emailVerifiedAt: true } })
  const user = await prisma.user.update({
    where: { id: token.userId },
    data: {
      passwordHash: await bcrypt.hash(req.body.password, SALT_ROUNDS),
      // Ends every other session for this account.
      tokenVersion: { increment: 1 },
      // The link reached their inbox, so the email address is confirmed too.
      emailVerifiedAt: current?.emailVerifiedAt ?? new Date(),
      lastLoginAt: new Date(),
    },
  })
  if (!user.isActive) throw new AppError(403, 'This account is suspended. Please contact us.')
  setAuthCookie(res, user)
  res.json({ user: publicUser(user), message: 'Your password has been changed.' })
}

// POST /api/auth/verify-email { token }
export async function verifyEmail(req, res) {
  const token = await consumeAuthToken(req.body.token, 'EMAIL_VERIFY')
  if (!token) throw new AppError(400, 'This link has expired or has already been used. Log in and ask for a new one.')
  await prisma.user.update({ where: { id: token.userId }, data: { emailVerifiedAt: new Date() } })
  res.json({ message: 'Thanks, your email is confirmed.' })
}

// POST /api/auth/resend-verification  (logged in)
export async function resendVerification(req, res) {
  if (req.user.emailVerifiedAt) return res.json({ message: 'Your email is already confirmed.' })
  const user = await prisma.user.findUnique({ where: { id: req.user.id } })
  const { sent } = await sendVerification(user)
  res.json({ message: sent ? `We've sent a new link to ${user.email}.` : "We couldn't send the email right now. Please try again later." })
}

// PATCH /api/auth/preferences { marketingConsent }  (logged in)
export async function updatePreferences(req, res) {
  const marketingConsent = Boolean(req.body.marketingConsent)
  await prisma.user.update({
    where: { id: req.user.id },
    data: { marketingConsent, marketingConsentAt: new Date() },
  })
  // Keep the newsletter list in step with the account setting.
  const email = req.user.email
  const existing = await prisma.newsletterSubscriber.findUnique({ where: { email } })
  if (marketingConsent) {
    const data = { subscribed: true, consentText: 'Switched on in My account', consentAt: new Date(), unsubscribedAt: null, source: 'account' }
    if (existing) await prisma.newsletterSubscriber.update({ where: { email }, data })
    else await prisma.newsletterSubscriber.create({ data: { ...data, email, token: crypto.randomBytes(24).toString('base64url') } })
  } else if (existing?.subscribed) {
    await prisma.newsletterSubscriber.update({ where: { email }, data: { subscribed: false, unsubscribedAt: new Date() } })
  }
  res.json({ marketingConsent })
}
