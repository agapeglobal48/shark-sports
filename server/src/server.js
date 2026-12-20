import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import cookieParser from 'cookie-parser'
import authRoutes from './routes/auth.routes.js'
import catalogRoutes from './routes/catalog.routes.js'
import adminRoutes from './routes/admin.routes.js'
import checkoutRoutes, { stripeWebhook } from './routes/checkout.routes.js'
import seoRoutes from './routes/seo.routes.js'
import { publicCms, LOCAL_UPLOADS } from './routes/cms.routes.js'
import accountRoutes from './routes/account.routes.js'
import supportRoutes from './routes/support.routes.js'
import businessRoutes from './routes/business.routes.js'
import kitRoutes from './routes/kit.routes.js'
import { notFound, errorHandler } from './middleware/error.js'
import { startCheckoutSweeper } from './services/orders.js'

const app = express()

// Number of proxies in front of the app, so rate limiting sees real customer IPs.
// Railway's edge = 1; Vercel → Railway = 2 (set TRUST_PROXY=2 on Railway).
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1))

app.use(helmet())
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }))

// Stripe signs the exact raw body, so this route must come before express.json().
app.post('/api/webhooks/stripe', express.raw({ type: 'application/json' }), stripeWebhook)

app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())

// The database can't store the "null" character (\0), so a request containing one would fail
// with a 500. Turn it away up front with a plain 400.
const hasNul = (v, depth = 0) => {
  if (typeof v === 'string') return v.includes('\0')
  if (!v || typeof v !== 'object' || depth > 20) return false
  return Object.entries(v).some(([k, x]) => k.includes('\0') || hasNul(x, depth + 1))
}
app.use((req, res, next) => {
  if (/%00/.test(req.originalUrl) || hasNul(req.query) || hasNul(req.body)) return res.status(400).json({ message: 'Invalid characters in the request' })
  next()
})

app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'))

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'Mako Sports API' })
})

app.use('/api/auth', authRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/cms', publicCms)
// Videos uploaded on a computer without Cloudinary (local testing only).
if (process.env.NODE_ENV !== 'production') app.use('/api/uploads', express.static(LOCAL_UPLOADS))
app.use('/api/account', accountRoutes)
app.use('/api/business', businessRoutes)
app.use('/api/kit', kitRoutes)
app.use('/api', supportRoutes)
app.use('/api', checkoutRoutes)
app.use('/api', catalogRoutes)
app.use(seoRoutes)

app.use(notFound)
app.use(errorHandler)

const PORT = process.env.PORT || 5000
// Express 5 passes startup errors (e.g. port already in use) to this callback instead of throwing.
app.listen(PORT, (err) => {
  if (err) {
    console.error(
      err.code === 'EADDRINUSE'
        ? `Port ${PORT} is already in use. Is the server already running in another terminal?`
        : `Server failed to start: ${err.message}`,
    )
    process.exit(1)
  }
  console.log(`Server running on http://localhost:${PORT}`)
  // Releases stock held by abandoned checkouts if a Stripe webhook is missed.
  if (process.env.DISABLE_SWEEPER !== '1') startCheckoutSweeper()
})