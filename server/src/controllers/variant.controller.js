import { moveStock } from '../services/stock.js'
// Colours and sizes (variants) of a product. All admin-only.
import { prisma } from '../config/db.js'
import { destroyMedia } from '../config/cloudinary.js'
import { AppError } from '../utils/AppError.js'
import { makeSku } from '../utils/slug.js'
import { pick } from '../utils/query.js'
import { buildColorsCreate } from './product.controller.js'

const colorInclude = {
  variants: { orderBy: { sortOrder: 'asc' } },
  media: { orderBy: { sortOrder: 'asc' } },
}

// POST /api/products/:id/colors   { name, hexCode, variants: [{ size, stock, sku?, pricePence? }] }
export async function addColor(req, res) {
  const product = await prisma.product.findUnique({
    where: { id: req.params.id },
    select: { slug: true, _count: { select: { colors: true } } },
  })
  if (!product) throw new AppError(404, 'Product not found')

  const [data] = await buildColorsCreate(product.slug, [req.body], product._count.colors)
  const color = await prisma.productColor.create({
    data: { ...data, productId: req.params.id },
    include: colorInclude,
  })
  res.status(201).json({ color })
}

// PATCH /api/colors/:id   { name?, hexCode?, sortOrder? }
export async function updateColor(req, res) {
  const color = await prisma.productColor.update({
    where: { id: req.params.id },
    data: pick(req.body, ['name', 'hexCode', 'sortOrder']),
    include: colorInclude,
  })
  res.json({ color })
}

// DELETE /api/colors/:id   — also removes its sizes and photos
export async function deleteColor(req, res) {
  const { id } = req.params
  const media = await prisma.productMedia.findMany({ where: { colorId: id }, select: { publicId: true, type: true } })
  await prisma.productColor.delete({ where: { id } })
  await destroyMedia(media)
  res.status(204).end()
}

// POST /api/colors/:id/variants   { size, stock, sku?, pricePence? }
export async function addVariant(req, res) {
  const color = await prisma.productColor.findUnique({
    where: { id: req.params.id },
    select: { name: true, product: { select: { slug: true } }, _count: { select: { variants: true } } },
  })
  if (!color) throw new AppError(404, 'Colour not found')

  const { size, stock = 0, pricePence = null } = req.body
  const sku = req.body.sku || (await makeSku(color.product.slug, color.name, size))
  const variant = await prisma.$transaction(async (tx) => {
    const v = await tx.variant.create({ data: { colorId: req.params.id, size, stock: 0, pricePence, sku, sortOrder: color._count.variants } })
    if (stock > 0) await moveStock(tx, { variantId: v.id, change: stock, reason: 'RECEIVED', note: 'Opening stock', actorId: req.user?.id })
    return tx.variant.findUnique({ where: { id: v.id } })
  })
  res.status(201).json({ variant })
}

// PATCH /api/variants/:id   { size?, stock?, sku?, pricePence?, sortOrder? }
// Send { "stockChange": -2 } to adjust stock relative to the current amount instead.
// Every stock change is recorded in the stock history (see services/stock.js).
export async function updateVariant(req, res) {
  const data = pick(req.body, ['size', 'sku', 'pricePence', 'sortOrder'])
  if (req.body.stockChange != null && req.body.stock != null) throw new AppError(400, 'Send either stock or stockChange, not both')
  const variant = await prisma.$transaction(async (tx) => {
    const current = await tx.variant.findUnique({ where: { id: req.params.id }, select: { stock: true } })
    if (!current) throw new AppError(404, 'Size not found')
    const change = req.body.stockChange ?? (req.body.stock != null ? req.body.stock - current.stock : 0)
    if (change) await moveStock(tx, { variantId: req.params.id, change, reason: req.body.stockReason ?? 'ADJUSTMENT', note: req.body.stockNote ?? 'Changed in the product editor', actorId: req.user?.id })
    return Object.keys(data).length ? tx.variant.update({ where: { id: req.params.id }, data }) : tx.variant.findUnique({ where: { id: req.params.id } })
  })
  res.json({ variant })
}

// DELETE /api/variants/:id
export async function deleteVariant(req, res) {
  await prisma.variant.delete({ where: { id: req.params.id } })
  res.status(204).end()
}
