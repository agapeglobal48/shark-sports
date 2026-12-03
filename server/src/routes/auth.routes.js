import { Router } from 'express'
import { body } from 'express-validator'
import rateLimit from 'express-rate-limit'
import * as auth from '../controllers/auth.controller.js'
import { optionalAuth, requireAuth } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'

const router = Router()

const limiter = (limit, minutes) =>
  rateLimit({
    windowMs: minutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: `Too many attempts, please try again in ${minutes} minutes` },
  })

// 10 attempts per 15 minutes per IP on login/register, to slow down password guessing.
const authLimiter = limiter(10, 15)
// Emails cost money and can be abused, so links are limited more tightly.
const emailLimiter = limiter(5, 15)

const emailRule = () =>
  body('email').trim().isEmail().withMessage('Enter a valid email').normalizeEmail({ gmail_remove_dots: false })

const passwordRule = () =>
  body('password')
    .isString()
    .isLength({ min: 8, max: 72 }).withMessage('Password must be 8–72 characters')
    .matches(/[A-Za-z]/).withMessage('Password must contain a letter')
    .matches(/\d/).withMessage('Password must contain a number')

router.post(
  '/register',
  authLimiter,
  body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Name must be 2–80 characters'),
  emailRule(),
  passwordRule(),
  body('acceptTerms').custom((v) => v === true).withMessage('Please accept the terms and privacy policy'),
  body('marketingConsent').optional().isBoolean().toBoolean(),
  validate,
  auth.register,
)

router.post('/login', authLimiter, emailRule(), body('password').isString().notEmpty().withMessage('Enter your password'), validate, auth.login)
router.post('/mfa', authLimiter, body('ticket').isString().notEmpty(), body('code').isString().trim().isLength({ min: 6, max: 12 }).withMessage('Enter the 6-digit code'), validate, auth.loginMfa)
router.post('/mfa/setup', requireAuth, auth.mfaSetup)
router.post('/mfa/enable', authLimiter, requireAuth, body('code').isString().trim().notEmpty().withMessage('Enter the 6-digit code'), validate, auth.mfaEnable)
router.post('/mfa/disable', authLimiter, requireAuth, body('password').isString().notEmpty().withMessage('Enter your password'), body('code').isString().trim().notEmpty().withMessage('Enter a code'), validate, auth.mfaDisable)
router.post('/logout', auth.logout)
// Guests get { user: null } (not a 401) so the storefront can check login state quietly.
router.get('/me', optionalAuth, auth.me)

router.post('/forgot-password', emailLimiter, emailRule(), validate, auth.forgotPassword)
router.post('/reset-password', authLimiter, body('token').isString().notEmpty(), passwordRule(), validate, auth.resetPassword)
router.post('/verify-email', authLimiter, body('token').isString().notEmpty(), validate, auth.verifyEmail)
router.post('/resend-verification', emailLimiter, requireAuth, auth.resendVerification)
router.patch('/preferences', requireAuth, body('marketingConsent').isBoolean().toBoolean(), validate, auth.updatePreferences)

export default router
