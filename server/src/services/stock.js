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
