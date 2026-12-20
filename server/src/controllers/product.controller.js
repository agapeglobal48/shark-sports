import { prisma } from '../config/db.js'
import { destroyMedia } from '../config/cloudinary.js'
import { AppError } from '../utils/AppError.js'
import { uniqueSlug, makeSkus } from '../utils/slug.js'
import { toInt, toList, toBool, pick } from '../utils/query.js'
import { liveProductWhere } from '../utils/visibility.js'
import { can } from '../config/permissions.js'

const isAdmin = (req) => can(req.user, 'products.view')
const AUDIENCES = ['MEN', 'WOMEN', 'YOUTH', 'UNISEX']
const taxonomySelect = { select: { id: true, name: true, slug: true } }

const SORTS = {
  newest: { createdAt: 'desc' },
  price_asc: { pricePence: 'asc' },
  price_desc: { pricePence: 'desc' },
  name: { name: 'asc' },
}

const listInclude = {
  brand: taxonomySelect,
  category: taxonomySelect,
  range: taxonomySelect,
  sports: taxonomySelect,
  colors: {
    orderBy: { sortOrder: 'asc' },
    select: {
      id: true,
      name: true,
      hexCode: true,
      variants: { orderBy: { sortOrder: 'asc' }, select: { size: true, stock: true, reserved: true } },
      media: {
        where: { type: 'IMAGE' },
        orderBy: { sortOrder: 'asc' },
        take: 2, // main + hover image
        select: { url: true, altText: true },
      },
    },
  },
}

export const detailInclude = {
  brand: true,
  category: taxonomySelect,
  range: taxonomySelect,
  sports: taxonomySelect,
  collections: { select: { id: true, name: true, slug: true, status: true } },
  colors: {
    orderBy: { sortOrder: 'asc' },
    include: {
      variants: { orderBy: { sortOrder: 'asc' } },
      media: { orderBy: { sortOrder: 'asc' } },
    },
  },
  // Media not tied to a colour (e.g. a product video)
  media: { where: { colorId: null }, orderBy: { sortOrder: 'asc' } },
}

// Shape for product cards in a grid.
function toCard(p, admin) {
  const variants = p.colors.flatMap((c) => c.variants)
  const totalStock = variants.reduce((sum, v) => sum + v.stock, 0)
  const canBuy = (v) => v.stock - (v.reserved ?? 0) > 0
  const images = p.colors.find((c) => c.media.length)?.media ?? []
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    pricePence: p.pricePence,
    compareAtPricePence: p.compareAtPricePence,
    isFeatured: p.isFeatured,
    brand: p.brand,
    category: p.category,
    range: p.range,
    sports: p.sports,
    audiences: p.audiences,
    shortDescription: p.shortDescription,
    image: images[0] ?? null,
    hoverImage: images[1] ?? null,
    colors: p.colors.map((c) => ({ id: c.id, name: c.name, hexCode: c.hexCode, image: c.media[0]?.url ?? null })),
    sizes: [...new Set(variants.filter(canBuy).map((v) => v.size))],
    inStock: totalStock > 0,
    ...(admin && { status: p.status, publishAt: p.publishAt, totalStock, createdAt: p.createdAt }),
  }
}

// Adds the price each size actually sells for.
function withEffectivePrices(product) {
  return {
    ...product,
    colors: product.colors.map((c) => ({
      ...c,
      variants: c.variants.map((v) => ({ ...v, effectivePricePence: v.pricePence ?? product.pricePence })),
    })),
  }
}

/**
 * GET /api/products
 * ?category=hoodies          category slug (also matches its sub-categories)
 * ?sport=football,rugby  ?audience=men,youth  ?range=…  ?collection=…   slugs / audience names
 * ?brand=nike,adidas         brand slugs
 * ?search=pro                name / description / brand
 * ?minPrice=1000&maxPrice=5000   in pence
 * ?size=M,L                  only sizes in stock
 * ?color=black               colour names
 * ?inStock=true  ?featured=true
 * ?sort=newest|price_asc|price_desc|name
 * ?page=1&limit=24
 * ?status=live|draft|scheduled|published|archived|all   (admin only; default live)
 */
export async function listProducts(req, res) {
  const q = req.query
  const admin = isAdmin(req)
  const AND = []

  const status = String(q.status ?? 'live').toUpperCase()
  if (!admin || status === 'LIVE' || status === 'ACTIVE') AND.push(liveProductWhere())
  else if (status === 'INACTIVE') AND.push({ NOT: liveProductWhere() })
  else if (['DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED'].includes(status)) AND.push({ status })

  const sports = toList(q.sport)
  if (sports.length) AND.push({ sports: { some: { slug: { in: sports } } } })

  const audiences = toList(q.audience).map((a) => a.toUpperCase()).filter((a) => AUDIENCES.includes(a))
  // Unisex products suit men and women, so they appear under both.
  const withUnisex = audiences.some((a) => a === 'MEN' || a === 'WOMEN') ? [...audiences, 'UNISEX'] : audiences
  if (audiences.length) AND.push({ audiences: { hasSome: withUnisex } })

  const ranges = toList(q.range)
  if (ranges.length) AND.push({ range: { slug: { in: ranges } } })

  const collections = toList(q.collection)
  if (collections.length) AND.push({ collections: { some: { slug: { in: collections }, ...(!admin && { status: 'PUBLISHED' }) } } })

  if (q.category) {
    const slug = String(q.category)
    AND.push({ OR: [{ category: { slug } }, { category: { parent: { slug } } }] })
  }

  const brands = toList(q.brand)
  if (brands.length) AND.push({ brand: { slug: { in: brands } } })

  if (q.search) {
    const s = String(q.search).trim().slice(0, 100)
    AND.push({
      OR: [
        { name: { contains: s, mode: 'insensitive' } },
        { description: { contains: s, mode: 'insensitive' } },
        { brand: { name: { contains: s, mode: 'insensitive' } } },
        // Exact SKU lookup, e.g. "DEMO-HOOD-BLK-M"
        { colors: { some: { variants: { some: { sku: { equals: s, mode: 'insensitive' } } } } } },
      ],
    })
  }

  const minPrice = toInt(q.minPrice, null, { min: 0 })
  const maxPrice = toInt(q.maxPrice, null, { min: 0 })
  if (minPrice != null || maxPrice != null) {
    AND.push({ pricePence: { ...(minPrice != null && { gte: minPrice }), ...(maxPrice != null && { lte: maxPrice }) } })
  }

  const sizes = toList(q.size)
  if (sizes.length) {
    AND.push({ colors: { some: { variants: { some: { size: { in: sizes }, stock: { gt: 0 } } } } } })
  }

  const colors = toList(q.color)
  if (colors.length) {
    AND.push({ colors: { some: { OR: colors.map((name) => ({ name: { equals: name, mode: 'insensitive' } })) } } })
  }

  if (toBool(q.inStock)) AND.push({ colors: { some: { variants: { some: { stock: { gt: 0 } } } } } })
  if (toBool(q.featured)) AND.push({ isFeatured: true })

  const where = { AND }
  const page = toInt(q.page, 1, { min: 1 })
  const limit = toInt(q.limit, 24, { min: 1, max: 60 })
  const orderBy = [SORTS[q.sort] ?? SORTS.newest, { id: 'asc' }]

  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({ where, orderBy, skip: (page - 1) * limit, take: limit, include: listInclude }),
  ])

  res.json({
    products: products.map((p) => toCard(p, admin)),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  })
}

// GET /api/products/:slug   (admins may also pass the product id)
export async function getProduct(req, res) {
  const admin = isAdmin(req)
  const { slug } = req.params
  const product = await prisma.product.findFirst({
    where: admin ? { OR: [{ slug }, { id: slug }] } : { slug, ...liveProductWhere() },
    include: detailInclude,
  })
  if (!product) throw new AppError(404, 'Product not found')
  // Shoppers only see published collections.
  if (!admin) {
    product.collections = product.collections.filter((c) => c.status === 'PUBLISHED')
    // Shoppers see what they can buy: stock held by unpaid checkouts is taken off.
    for (const c of product.colors) {
      for (const v of c.variants) {
        v.stock = Math.max(0, v.stock - v.reserved)
        delete v.reserved
      }
    }
  }
  res.json({ product: withEffectivePrices(product) })
}

// GET /api/products/:slug/related — up to 4 live products sharing a sport, range or category
export async function relatedProducts(req, res) {
  const product = await prisma.product.findFirst({
    where: { slug: req.params.slug, ...liveProductWhere() },
    select: { id: true, categoryId: true, rangeId: true, sports: { select: { id: true } } },
  })
  if (!product) return res.json({ products: [] })
  const OR = [{ categoryId: product.categoryId }]
  if (product.rangeId) OR.push({ rangeId: product.rangeId })
  if (product.sports.length) OR.push({ sports: { some: { id: { in: product.sports.map((s) => s.id) } } } })
  const products = await prisma.product.findMany({
    where: { AND: [liveProductWhere(), { id: { not: product.id } }, { OR }] },
    orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
    take: 4,
    include: listInclude,
  })
  res.json({ products: products.map((p) => toCard(p, false)) })
}

// Builds nested create data for colours and their sizes, generating SKUs where missing.
export async function buildColorsCreate(productSlug, colors = [], startSort = 0) {
  // Generate every missing SKU in one database lookup.
  const taken = new Set(colors.flatMap((c) => (c.variants ?? []).map((v) => v.sku).filter(Boolean)))
  const missing = colors.flatMap((c) => (c.variants ?? []).filter((v) => !v.sku).map((v) => ({ colorName: c.name, size: v.size })))
  const generated = await makeSkus(productSlug, missing, taken)

  return colors.map((c, i) => ({
    name: c.name,
    hexCode: c.hexCode ?? null,
    sortOrder: startSort + i,
    variants: {
      create: (c.variants ?? []).map((v, j) => ({
        size: v.size,
        stock: v.stock ?? 0,
        pricePence: v.pricePence ?? null,
        sku: v.sku || generated.shift(),
        sortOrder: j,
      })),
    },
  }))
}

const PRODUCT_FIELDS = [
  'name',
  'description',
  'shortDescription',
  'careInstructions',
  'sizeGuideSlug',
  'metaTitle',
  'metaDescription',
  'categoryId',
  'brandId',
  'rangeId',
  'audiences',
  'status',
  'publishAt',
  'pricePence',
  'compareAtPricePence',
  'isFeatured',
]

// Many-to-many links sent as id lists: sportIds, collectionIds.
function relationData(body, isUpdate) {
  const out = {}
  const op = isUpdate ? 'set' : 'connect'
  if (Array.isArray(body.sportIds)) out.sports = { [op]: body.sportIds.map((id) => ({ id })) }
  if (Array.isArray(body.collectionIds)) out.collections = { [op]: body.collectionIds.map((id) => ({ id })) }
  return out
}

function checkSchedule(data) {
  if (data.status === 'SCHEDULED' && !data.publishAt) throw new AppError(400, 'Choose when a scheduled product should go live')
  if (data.status && data.status !== 'SCHEDULED') data.publishAt = null
}

/**
 * POST /api/products  (admin)
 * {
 *   name, description, shortDescription, careInstructions, sizeGuideSlug, metaTitle, metaDescription,
 *   categoryId, brandId, rangeId, sportIds, collectionIds, audiences, status, publishAt,
 *   pricePence, compareAtPricePence, isFeatured,
 *   colors: [{ name, hexCode, variants: [{ size, stock, sku?, pricePence? }] }]
 * }
 */
export async function createProduct(req, res) {
  const data = { ...pick(req.body, PRODUCT_FIELDS), ...relationData(req.body, false) }
  checkSchedule(data)
  data.slug = await uniqueSlug('product', req.body.slug || data.name)
  data.colors = { create: await buildColorsCreate(data.slug, req.body.colors) }

  const product = await prisma.product.create({ data, include: detailInclude })
  // Record each size's opening stock in the stock history, as adding a size later does.
  const opening = product.colors.flatMap((c) => c.variants).filter((v) => v.stock > 0)
  if (opening.length) {
    await prisma.stockMovement.createMany({
      data: opening.map((v) => ({ variantId: v.id, change: v.stock, stockAfter: v.stock, reason: 'RECEIVED', note: 'Opening stock', actorId: req.user?.id ?? null })),
    })
  }
  res.locals.createdId = product.id
  res.status(201).json({ product: withEffectivePrices(product) })
}

// PATCH /api/products/:id  (admin) — product-level fields only; colours/sizes have their own routes
export async function updateProduct(req, res) {
  const { id } = req.params
  const data = { ...pick(req.body, PRODUCT_FIELDS), ...relationData(req.body, true) }
  if (data.status === 'SCHEDULED' && data.publishAt === undefined) {
    const current = await prisma.product.findUnique({ where: { id }, select: { publishAt: true } })
    data.publishAt = current?.publishAt ?? null
  }
  checkSchedule(data)
  if (req.body.slug) data.slug = await uniqueSlug('product', req.body.slug, id)

  const product = await prisma.product.update({ where: { id }, data, include: detailInclude })
  res.json({ product: withEffectivePrices(product) })
}

// DELETE /api/products/:id  (admin)
// Past orders keep their copied details. Tip: archive a product instead to keep it out of the store.
export async function deleteProduct(req, res) {
  const { id } = req.params
  const media = await prisma.productMedia.findMany({ where: { productId: id }, select: { publicId: true, type: true } })
  await prisma.product.delete({ where: { id } })
  await destroyMedia(media)
  res.status(204).end()
}
