import { prisma } from '../config/db.js'

const SECRET_KEYS = /password|token|secret|hash/i
const MAX_JSON = 20_000

// Removes secrets and trims very large values (e.g. long descriptions) before storing.
export function redact(value) {
  if (value == null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.slice(0, 50).map(redact)
  const out = {}
  for (const [k, v] of Object.entries(value)) out[k] = SECRET_KEYS.test(k) ? '[hidden]' : redact(v)
  const json = JSON.stringify(out)
  return json.length > MAX_JSON ? { note: 'Too large to store', keys: Object.keys(out) } : out
}

/**
 * Records an admin action. Never throws: a logging failure must not undo the change.
 * audit(req, { action: 'product.update', entityType: 'Product', entityId, summary, before, after })
 */
export async function audit(req, { action, entityType, entityId = null, summary, before, after }) {
  try {
    await prisma.auditEvent.create({
      data: {
        actorId: req.user?.id ?? null,
        actorEmail: req.user?.email ?? null,
        action,
        entityType,
        entityId,
        summary: String(summary).slice(0, 300),
        before: before === undefined ? undefined : redact(before),
        after: after === undefined ? undefined : redact(after),
        ip: req.ip ?? null,
      },
    })
  } catch (err) {
    console.error('Audit log write failed:', err.message)
  }
}

const VERBS = { POST: 'create', PATCH: 'update', PUT: 'update', DELETE: 'delete' }

/**
 * Logs every successful create/update/delete on a router.
 * entityType comes from the first path part, e.g. /products/abc → Product.
 */
export function auditRequests(defaultEntity) {
  return (req, res, next) => {
    const verb = VERBS[req.method]
    if (!verb) return next()
    res.on('finish', () => {
      if (res.statusCode >= 400 || !req.user) return
      const parts = req.path.split('/').filter(Boolean)
      const resource = parts[0] ?? defaultEntity
      const entityType = defaultEntity ?? resource.replace(/s$/, '').replace(/^./, (c) => c.toUpperCase())
      const entityId = req.params?.id ?? parts[1] ?? res.locals.createdId ?? null
      const label = req.body?.name ?? req.body?.title ?? req.body?.label ?? ''
      audit(req, {
        action: `${entityType.toLowerCase()}.${verb}`,
        entityType,
        entityId,
        summary: `${verb[0].toUpperCase()}${verb.slice(1)}d ${entityType.toLowerCase()}${label ? ` "${label}"` : ''} (${req.method} ${req.baseUrl}${req.path})`,
        after: verb === 'delete' ? undefined : req.body,
      })
    })
    next()
  }
}
