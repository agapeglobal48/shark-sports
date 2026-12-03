import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import { prisma } from '../config/db.js'
import { AppError } from '../utils/AppError.js'
import { setAuthCookie, clearAuthCookie, publicUser } from '../utils/token.js'
import { appUrl, consumeAuthToken, createAuthToken } from '../services/authTokens.js'
import { sendEmail } from '../services/mailer.js'
import QRCode from 'qrcode'
import { getSetting } from '../services/settings.js'
import {
  decryptSecret,
  encryptSecret,
  newRecoveryCodes,
  newSecret,
  otpauthUrl,
  signMfaTicket,
  useRecoveryCode,
  verifyMfaTicket,
  verifyTotp,
} from '../services/mfa.js'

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

  // Two-step login: the password was right, now ask for the authenticator code.
  if (user.mfaEnabledAt && user.mfaSecret) return res.json({ mfaRequired: true, mfaTicket: signMfaTicket(user) })

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
  setAuthCookie(res, user)
  res.json({ user: publicUser(user) })
}

// POST /api/auth/mfa { ticket, code } — second step of login (code from the app, or a recovery code)
export async function loginMfa(req, res) {
  const t = verifyMfaTicket(req.body.ticket)
  if (!t) throw new AppError(401, 'Your login timed out. Please enter your email and password again.')
  const user = await prisma.user.findUnique({ where: { id: t.sub } })
  if (!user || !user.isActive || user.tokenVersion !== t.tv || !user.mfaSecret || !user.mfaEnabledAt) throw new AppError(401, 'Please log in again')

  const code = String(req.body.code ?? '').trim()
  let recoveryLeft = null
  if (!verifyTotp(decryptSecret(user.mfaSecret), code, user.id)) {
    recoveryLeft = useRecoveryCode(user.mfaRecoveryCodes, code)
    if (!recoveryLeft) throw new AppError(401, "That code didn't work. Check your app and try again.", { code: 'Incorrect code' })
  }
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), ...(recoveryLeft && { mfaRecoveryCodes: recoveryLeft }) } })
  setAuthCookie(res, user)
  res.json({ user: publicUser(user), ...(recoveryLeft && { recoveryCodesLeft: recoveryLeft.length }) })
}

// POST /api/auth/mfa/setup — starts set-up: a new secret and QR code (not active until confirmed)
export async function mfaSetup(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } })
  if (user.mfaEnabledAt) throw new AppError(409, 'Two-step login is already on. Turn it off first to set up a new device.')
  const secret = newSecret()
  await prisma.user.update({ where: { id: user.id }, data: { mfaSecret: encryptSecret(secret) } })
  const url = otpauthUrl(secret, user.email)
  res.json({ secret, otpauthUrl: url, qrDataUrl: await QRCode.toDataURL(url, { margin: 1, width: 220 }) })
}

// POST /api/auth/mfa/enable { code } — confirms the app works and turns two-step login on
export async function mfaEnable(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } })
  if (user.mfaEnabledAt) throw new AppError(409, 'Two-step login is already on')
  if (!user.mfaSecret) throw new AppError(400, 'Start set-up first')
  if (!verifyTotp(decryptSecret(user.mfaSecret), req.body.code, user.id)) throw new AppError(400, "That code didn't work. Check the time on your phone and try again.", { code: 'Incorrect code' })
  const { codes, hashes } = newRecoveryCodes()
  await prisma.user.update({ where: { id: user.id }, data: { mfaEnabledAt: new Date(), mfaRecoveryCodes: hashes } })
  res.json({ enabled: true, recoveryCodes: codes })
}

// POST /api/auth/mfa/disable { password, code } — needs the password and a current code
export async function mfaDisable(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } })
  if (!user.mfaEnabledAt) return res.json({ enabled: false })
  if (!(await bcrypt.compare(String(req.body.password ?? ''), user.passwordHash))) throw new AppError(400, 'Incorrect password', { password: 'Incorrect password' })
  const code = String(req.body.code ?? '')
  if (!verifyTotp(decryptSecret(user.mfaSecret), code, user.id) && !useRecoveryCode(user.mfaRecoveryCodes, code)) {
    throw new AppError(400, "That code didn't work", { code: 'Incorrect code' })
  }
  await prisma.user.update({ where: { id: user.id }, data: { mfaEnabledAt: null, mfaSecret: null, mfaRecoveryCodes: [] } })
  res.json({ enabled: false })
}

// POST /api/auth/logout
export function logout(req, res) {
  clearAuthCookie(res)
  res.json({ message: 'Logged out' })
}

// GET /api/auth/me — the logged-in user (with staff permissions), or null for guests
export async function me(req, res) {
  const u = req.user
  // Staff who must set up two-step login before using the admin (Admin → Settings → Security).
  const mfaSetupRequired = Boolean(u && u.role === 'ADMIN' && u.permissions?.length && !u.mfaEnabled && (await getSetting('security')).requireStaffMfa)
  res.json({ user: u ? { ...u, ...(mfaSetupRequired && { mfaSetupRequired }) } : null })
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
  // With two-step login on, an emailed link alone isn't enough to sign in: ask for the code.
  if (user.mfaEnabledAt && user.mfaSecret) return res.json({ mfaRequired: true, mfaTicket: signMfaTicket(user), message: 'Your password has been changed.' })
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
