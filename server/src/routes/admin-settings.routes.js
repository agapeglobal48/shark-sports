import { Router } from 'express'
import { body, param } from 'express-validator'
import { prisma } from '../config/db.js'
import { stripe, isStripeConfigured } from '../config/stripe.js'
import { assertCloudinaryConfigured, isCloudinaryConfigured } from '../config/cloudinary.js'
import { requirePermission } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError } from '../utils/AppError.js'
import { audit } from '../utils/audit.js'
import { GROUPS, getSettings, saveSetting } from '../services/settings.js'
import { EMAIL_TEMPLATES, clearTemplateCache } from '../services/notify.js'
import { emailEnabled, sendEmail } from '../services/mailer.js'
import { virusScanEnabled } from '../services/fileCheck.js'

// Mounted at /api/admin. Store settings, email wording and integration health.
// API keys are never shown or edited here: they live in the server's environment variables.
const router = Router()
const manage = requirePermission('settings.manage')

const timed = async (fn) => {
  const t = Date.now()
  try {
    const detail = await fn()
    return { ok: true, ms: Date.now() - t, ...(detail && { detail }) }
  } catch (err) {
    return { ok: false, ms: Date.now() - t, error: err.message?.slice(0, 200) }
  }
}

// GET /api/admin/settings
router.get('/settings', manage, async (req, res) => {
  res.json({ settings: await getSettings() })
})

// PUT /api/admin/settings/:group { ...values }
router.put(
  '/settings/:group',
  manage,
  param('group').isIn(GROUPS),
  body('vatRate').optional().isFloat({ min: 0, max: 50 }).withMessage('VAT rate of 0–50%'),
  body('vatNumber').optional().trim().isLength({ max: 20 }),
  body('lowStockThreshold').optional().isInt({ min: 0, max: 1000 }).withMessage('0–1000'),
  body('returnWindowDays').optional().isInt({ min: 0, max: 365 }).withMessage('0–365 days (0 = no online limit)'),
  body('reservationMinutes').optional().isInt({ min: 30, max: 1440 }).withMessage('30–1440 minutes (Stripe needs at least 30)'),
  body('orderPrefix').optional().trim().matches(/^[A-Za-z0-9]{1,6}$/).withMessage('1–6 letters or numbers'),
  body('email').optional({ values: 'falsy' }).trim().isEmail().withMessage('Enter a valid email'),
  validate,
  async (req, res) => {
    const before = (await getSettings())[req.params.group]
    if (req.params.group === 'security' && req.body.requireStaffMfa && !req.user.mfaEnabled) {
      throw new AppError(400, 'Turn on two-step login for your own account first, so you are not locked out.', { requireStaffMfa: 'Set up your own two-step login first' })
    }
    const after = await saveSetting(req.params.group, req.body)
    await audit(req, { action: 'settings.update', entityType: 'Setting', entityId: req.params.group, summary: `Changed ${req.params.group} settings`, before, after })
    res.json({ settings: await getSettings() })
  },
)

// GET /api/admin/integrations — is each outside service set up and reachable?
router.get('/integrations', manage, async (req, res) => {
  const stripeKey = process.env.STRIPE_SECRET_KEY ?? ''
  const [database, stripeCheck, cloudinary] = await Promise.all([
    timed(async () => {
      await prisma.$queryRaw`SELECT 1`
    }),
    isStripeConfigured()
      ? timed(async () => {
          const acct = await stripe().accounts.retrieve()
          return acct.charges_enabled ? 'Payments enabled' : 'Account not yet able to take payments'
        })
      : null,
    isCloudinaryConfigured()
      ? timed(async () => {
          assertCloudinaryConfigured() // applies the keys to the Cloudinary library
          await (await import('cloudinary')).v2.api.ping()
          return 'Reachable'
        })
      : null,
  ])
  res.json({
    integrations: [
      { key: 'database', name: 'Database (Supabase)', configured: true, ...database },
      {
        key: 'stripe',
        name: 'Payments (Stripe)',
        configured: isStripeConfigured(),
        mode: stripeKey.startsWith('sk_live') || stripeKey.startsWith('rk_live') ? 'live' : stripeKey ? 'test' : null,
        ...(stripeCheck ?? {}),
        env: ['STRIPE_SECRET_KEY'],
      },
      { key: 'stripe-webhook', name: 'Stripe webhook', configured: Boolean(process.env.STRIPE_WEBHOOK_SECRET), env: ['STRIPE_WEBHOOK_SECRET'], note: 'Point Stripe to /api/webhooks/stripe' },
      { key: 'cloudinary', name: 'Images and video (Cloudinary)', configured: isCloudinaryConfigured(), ...(cloudinary ?? {}), env: ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'] },
      { key: 'email', name: 'Email (Resend)', configured: emailEnabled(), env: ['RESEND_API_KEY', 'EMAIL_FROM'] },
      { key: 'virus-scan', name: 'Upload virus scanning (ClamAV)', configured: virusScanEnabled(), env: ['CLAMAV_HOST', 'CLAMAV_PORT'], optional: true },
    ],
    site: { clientUrl: process.env.CLIENT_URL ?? null, nodeEnv: process.env.NODE_ENV ?? 'development' },
  })
})

// GET /api/admin/email-templates
router.get('/email-templates', manage, async (req, res) => {
  const saved = new Map((await prisma.emailTemplate.findMany()).map((t) => [t.key, t]))
  res.json({
    emailEnabled: emailEnabled(),
    templates: Object.entries(EMAIL_TEMPLATES).map(([key, t]) => ({ key, ...t, enabled: saved.get(key)?.enabled ?? true, subject: saved.get(key)?.subject ?? '', heading: saved.get(key)?.heading ?? '', intro: saved.get(key)?.intro ?? '' })),
  })
})

// PUT /api/admin/email-templates/:key { enabled, subject, heading, intro }
router.put(
  '/email-templates/:key',
  manage,
  param('key').isIn(Object.keys(EMAIL_TEMPLATES)),
  body('enabled').isBoolean().toBoolean(),
  body('subject').optional({ values: 'null' }).trim().isLength({ max: 150 }),
  body('heading').optional({ values: 'null' }).trim().isLength({ max: 150 }),
  body('intro').optional({ values: 'null' }).trim().isLength({ max: 1000 }),
  validate,
  async (req, res) => {
    const data = { enabled: req.body.enabled, subject: req.body.subject || null, heading: req.body.heading || null, intro: req.body.intro || null }
    const t = await prisma.emailTemplate.upsert({ where: { key: req.params.key }, create: { key: req.params.key, ...data }, update: data })
    clearTemplateCache()
    await audit(req, { action: 'email_template.update', entityType: 'EmailTemplate', entityId: t.key, summary: `Email "${EMAIL_TEMPLATES[t.key].label}": ${t.enabled ? 'on' : 'off'}`, after: data })
    res.json({ template: t })
  },
)

// POST /api/admin/settings/test-email — sends a test email to the signed-in staff member
router.post('/settings/test-email', manage, async (req, res) => {
  if (!emailEnabled()) throw new AppError(400, 'Email is not set up: add RESEND_API_KEY and EMAIL_FROM to the server environment.')
  const result = await sendEmail({ to: req.user.email, subject: 'Test email – Mako Sports', heading: 'Email is working', paragraphs: ['This is a test from Admin → Settings.'] })
  res.json({ sent: Boolean(result), to: req.user.email })
})

export default router
