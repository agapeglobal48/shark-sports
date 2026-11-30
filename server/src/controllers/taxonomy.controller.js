import { prisma } from '../config/db.js'
import { AppError } from '../utils/AppError.js'
import { uniqueSlug } from '../utils/slug.js'
import { pick } from '../utils/query.js'
import { cached, invalidate } from '../utils/cache.js'
import { liveProductWhere } from '../utils/visibility.js'
import { can } from '../config/permissions.js'

/**
 * Create/list/update/delete handlers for a simple product grouping:
 * sports, ranges and collections.
 *   model     Prisma model name ('sport' | 'range' | 'collection')
 *   key       JSON key for responses ('sport' → { sport }, list → { sports })
 *   visible   where-clause for what shoppers may see
 */
export function taxonomyController({ model, key, plural, label, visible, fields }) {
  const db = prisma[model]
  const cacheKey = `${plural}:public`

  return {
    // GET /api/<plural>   shoppers see visible ones with live product counts; ?all=1 for staff
    async list(req, res) {
      const staff = req.query.all === '1' && can(req.user, 'products.view')
      const load = async () => {
        const rows = await db.findMany({
          where: staff ? {} : visible,
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          include: { _count: { select: { products: { where: liveProductWhere() } } } },
        })
        return rows.map(({ _count, ...row }) => ({ ...row, productCount: _count.products }))
      }
      const rows = staff ? await load() : await cached(cacheKey, 5 * 60_000, load)
      res.json({ [plural]: rows })
    },

    async create(req, res) {
      const data = pick(req.body, fields)
      data.slug = await uniqueSlug(model, req.body.slug || data.name)
      const row = await db.create({ data })
      invalidate(cacheKey)
      res.locals.createdId = row.id
      res.status(201).json({ [key]: row })
    },

    async update(req, res) {
      const { id } = req.params
      const data = pick(req.body, fields)
      if (req.body.slug) data.slug = await uniqueSlug(model, req.body.slug, id)
      const row = await db.update({ where: { id }, data })
      invalidate(cacheKey)
      res.json({ [key]: row })
    },

    // Refused while products still use it, so nothing disappears from products by accident.
    async remove(req, res) {
      const { id } = req.params
      const row = await db.findUnique({ where: { id }, include: { _count: { select: { products: true } } } })
      if (!row) throw new AppError(404, `${label} not found`)
      if (row._count.products) throw new AppError(409, `${row._count.products} product(s) still use this ${label.toLowerCase()}. Remove it from them first.`)
      await db.delete({ where: { id } })
      invalidate(cacheKey)
      res.status(204).end()
    },
  }
}

const BASE = ['name', 'description', 'imageUrl', 'sortOrder']

export const sports = taxonomyController({ model: 'sport', key: 'sport', plural: 'sports', label: 'Sport', visible: { isActive: true }, fields: [...BASE, 'isActive'] })
export const ranges = taxonomyController({ model: 'range', key: 'range', plural: 'ranges', label: 'Range', visible: { isActive: true }, fields: [...BASE, 'isActive'] })
export const collections = taxonomyController({ model: 'collection', key: 'collection', plural: 'collections', label: 'Collection', visible: { status: 'PUBLISHED' }, fields: [...BASE, 'status'] })
