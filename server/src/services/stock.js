import { AppError } from '../utils/AppError.js'

// Reasons a person chooses when changing stock by hand. SALE, RETURN and CANCELLATION are set by the system.
export const MANUAL_REASONS = ['RECEIVED', 'ADJUSTMENT', 'COUNT', 'DAMAGED']

/**
 * Changes one size's stock and records why. Call inside a transaction (pass `tx`).
 * Manual reductions can't take stock below zero (an error is thrown). A sale larger than
 * the stock left (two shoppers paying for the last item) takes it to 0 instead.
 * Returns the new stock level.
 */
export async function moveStock(tx, { variantId, change, reason, note = null, orderId = null, actorId = null }) {
  if (!Number.isInteger(change) || change === 0) return null
  // Lock the row so two changes at once can't both read the same starting stock.
  const [row] = await tx.$queryRaw`SELECT stock FROM "Variant" WHERE id = ${variantId} FOR UPDATE`
  if (!row) throw new AppError(404, 'Size not found')
  let stockAfter = row.stock + change
  if (stockAfter < 0) {
    if (reason !== 'SALE') throw new AppError(400, `Only ${row.stock} in stock, so you can't remove ${-change}`)
    stockAfter = 0
  }
  await tx.variant.update({ where: { id: variantId }, data: { stock: stockAfter } })
  await tx.stockMovement.create({ data: { variantId, change: stockAfter - row.stock, stockAfter, reason, note, orderId, actorId } })
  return stockAfter
}

/** Puts every item of an order back in stock (cancellations). */
export async function restockOrder(tx, order, { reason = 'CANCELLATION', actorId = null, note = null } = {}) {
  for (const item of order.items) {
    if (item.variantId) await moveStock(tx, { variantId: item.variantId, change: item.quantity, reason, orderId: order.id, actorId, note })
  }
}

/**
 * Holds stock for an unpaid checkout so two shoppers can't buy the same last item.
 * Locks the sizes (in id order, so two checkouts can't deadlock) and checks stock − reserved.
 * Throws 409 with the same item list as priceBag when something has run out.
 */
export async function reserveStock(tx, orderId, lines) {
  const sorted = [...lines].sort((a, b) => (a.variantId < b.variantId ? -1 : 1))
  const problems = []
  for (const l of sorted) {
    const [row] = await tx.$queryRaw`SELECT stock, reserved FROM "Variant" WHERE id = ${l.variantId} FOR UPDATE`
    const available = row ? Math.max(0, row.stock - row.reserved) : 0
    if (available < l.quantity) {
      problems.push({
        variantId: l.variantId,
        available,
        message: available === 0 ? `${l.productName} (${l.size}) has sold out` : `Only ${available} left of ${l.productName} (${l.size})`,
      })
    }
  }
  if (problems.length) throw new AppError(409, 'Some items in your bag have changed. Please check your bag.', { items: problems })
  for (const l of sorted) {
    await tx.$executeRaw`UPDATE "Variant" SET reserved = reserved + ${l.quantity} WHERE id = ${l.variantId}`
  }
  await tx.order.update({ where: { id: orderId }, data: { stockReserved: true } })
}

/**
 * Gives back the stock an unpaid order was holding. Safe to call more than once.
 * Returns true if this call released it.
 */
export async function releaseReservation(tx, orderId) {
  const { count } = await tx.order.updateMany({ where: { id: orderId, stockReserved: true }, data: { stockReserved: false } })
  if (!count) return false
  const items = await tx.orderItem.findMany({ where: { orderId, variantId: { not: null } }, select: { variantId: true, quantity: true }, orderBy: { variantId: 'asc' } })
  for (const i of items) {
    await tx.$executeRaw`UPDATE "Variant" SET reserved = GREATEST(0, reserved - ${i.quantity}) WHERE id = ${i.variantId}`
  }
  return true
}

/** Stock a shopper can buy right now. */
export const availableStock = (v) => Math.max(0, v.stock - (v.reserved ?? 0))
