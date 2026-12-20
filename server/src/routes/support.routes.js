import crypto from 'node:crypto'
import { Router } from 'express'
import { body, query } from 'express-validator'
import rateLimit from 'express-rate-limit'
import { prisma } from '../config/db.js'
import { optionalAuth } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { withReference } from '../utils/refs.js'
import { enquiryReceived } from '../services/notify.js'

// Mounted at /api
const router = Router()

const limit = (n) => rateLimit({ windowMs: 15 * 60 * 1000, limit: n, standardHeaders: 'draft-8', legacyHeaders: false, message: { message: 'Too many messages, please try again later' } })
const emailRule = () => body('email').trim().isEmail().withMessage('Enter a valid email').normalizeEmail({ gmail_remove_dots: false })

export const ENQUIRY_TOPICS = ['An order', 'Sizing', 'Returns or refunds', 'Custom kit or club shop', 'Something else']

// POST /api/enquiries — the contact form
router.post(
  '/enquiries',
  limit(5),
  optionalAuth,
  body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Enter your name'),
  emailRule(),
  body('topic').isIn(ENQUIRY_TOPICS).withMessage('Choose a topic'),
  body('orderNumber').optional({ values: 'falsy' }).trim().isLength({ max: 20 }),
  body('message').trim().isLength({ min: 10, max: 3000 }).withMessage('Please write at least a sentence (10–3000 characters)'),
  body('consent').custom((v) => v === true).withMessage('Please agree to us using your details to reply'),
  // Spam trap: a hidden field people never fill in.
  body('website').optional().isEmpty(),
  validate,
  async (req, res) => {
    const { name, email, topic, orderNumber, message } = req.body
    const enquiry = await withReference('EN', (reference) =>
      prisma.enquiry.create({ data: { reference, name, email, topic, orderNumber: orderNumber || null, message, userId: req.user?.id ?? null } }),
    )
    await enquiryReceived(enquiry)
    res.status(201).json({ reference: enquiry.reference, message: `Thanks, we've got your message. Your reference is ${enquiry.reference}.` })
  },
)

export const NEWSLETTER_CONSENT = 'I agree to receive emails from Mako Sports about new kit and offers. I can unsubscribe at any time.'

// POST /api/newsletter { email, consent }
router.post(
  '/newsletter',
  limit(10),
  optionalAuth,
  emailRule(),
  body('consent').custom((v) => v === true).withMessage('Please tick the box to agree to emails'),
  body('website').optional().isEmpty(),
  validate,
  async (req, res) => {
    const { email } = req.body
    const existing = await prisma.newsletterSubscriber.findUnique({ where: { email } })
    if (existing?.subscribed) return res.json({ message: "You're already subscribed. Thanks!" })
    const data = { subscribed: true, consentText: NEWSLETTER_CONSENT, consentAt: new Date(), unsubscribedAt: null, source: 'footer' }
    if (existing) await prisma.newsletterSubscriber.update({ where: { email }, data })
    else await prisma.newsletterSubscriber.create({ data: { ...data, email, token: crypto.randomBytes(24).toString('base64url') } })
    // Keep the account's preference in step with the list, but only when the signed-in person
    // signed up with their own email: anyone can type any address into this form.
    if (req.user && req.user.email === email) {
      await prisma.user.update({ where: { id: req.user.id }, data: { marketingConsent: true, marketingConsentAt: new Date() } })
    }
    res.status(201).json({ message: "You're subscribed. Thanks!" })
  },
)

// POST /api/newsletter/unsubscribe?token=… — the link in every newsletter
router.post('/newsletter/unsubscribe', limit(20), query('token').isString().isLength({ min: 20 }), validate, async (req, res) => {
  const sub = await prisma.newsletterSubscriber.findUnique({ where: { token: String(req.query.token) } })
  if (sub?.subscribed) {
    await prisma.newsletterSubscriber.update({ where: { id: sub.id }, data: { subscribed: false, unsubscribedAt: new Date() } })
    await prisma.user.updateMany({ where: { email: sub.email }, data: { marketingConsent: false, marketingConsentAt: new Date() } })
  }
  // Same reply either way, so links can't be used to check who's subscribed.
  res.json({ message: "You've been unsubscribed. You won't get any more newsletters from us." })
})

export default router
