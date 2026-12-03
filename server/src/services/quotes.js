import { prisma } from '../config/db.js'
import { AppError } from '../utils/AppError.js'
import { newOrderNumber } from './orders.js'
import { getSetting, vatIncluded } from './settings.js'

/** Totals are always worked out here from the lines, never taken from the browser. */
export function quoteTotals(lines, shippingPence = 0, discountPence = 0) {
  const subtotalPence = lines.reduce((n, l) => n + l.quantity * l.unitPricePence, 0)
  if (discountPence > subtotalPence) throw new AppError(400, 'The discount is bigger than the items total')
  return { subtotalPence, totalPence: subtotalPence - discountPence + shippingPence }
}

/** Issued quotes past their expiry date become EXPIRED (checked whenever a quote is read). */
export async function expireQuotes(where = {}) {
  await prisma.quote.updateMany({ where: { ...where, status: 'ISSUED', expiresAt: { lt: new Date() } }, data: { status: 'EXPIRED' } })
}

/** Unpaid (invoiced) order value an organisation currently owes. */
export async function outstandingPence(orgId, db = prisma) {
  const agg = await db.order.aggregate({
    where: { orgId, paymentProvider: 'manual', paymentStatus: 'UNPAID', status: { not: 'CANCELLED' } },
    _sum: { totalPence: true },
  })
  return agg._sum.totalPence ?? 0
}

/**
 * Accepts an issued quote and creates its order (unpaid: the organisation pays by the agreed terms,
 * and staff record the payment). Runs in one transaction so a quote can't be accepted twice.
 */
export async function acceptQuote(quoteId, { userId, note, delivery }) {
  const tax = await getSetting('tax')
  const numbers = await Promise.all([newOrderNumber(), newOrderNumber(), newOrderNumber(), newOrderNumber()])
  return prisma.$transaction(async (tx) => {
    const quote = await tx.quote.findUnique({ where: { id: quoteId }, include: { org: true, kitDesign: true } })
    if (!quote) throw new AppError(404, 'Quote not found')
    if (quote.status === 'ISSUED' && quote.expiresAt && quote.expiresAt < new Date()) {
      await tx.quote.update({ where: { id: quote.id }, data: { status: 'EXPIRED' } })
      throw new AppError(409, 'This quote has expired. Please ask us for an updated quote.')
    }
    if (quote.status !== 'ISSUED') throw new AppError(409, `This quote is ${quote.status.toLowerCase().replace('_', ' ')} and can't be accepted`)
    // Invoiced orders can't take an organisation over its agreed credit limit.
    if (quote.org?.creditLimitPence != null) {
      const owed = await outstandingPence(quote.orgId, tx)
      if (owed + quote.totalPence > quote.org.creditLimitPence) {
        throw new AppError(
          409,
          `Accepting this quote would take your account over its credit limit of £${(quote.org.creditLimitPence / 100).toFixed(2)} (£${(owed / 100).toFixed(2)} currently unpaid). Please settle open invoices or contact us.`,
        )
      }
    }
    const { count } = await tx.quote.updateMany({ where: { id: quote.id, status: 'ISSUED' }, data: { status: 'CONVERTED', respondedAt: new Date(), respondedById: userId, responseNote: note ?? null } })
    if (count !== 1) throw new AppError(409, 'This quote has already been answered')

    const user = await tx.user.findUnique({ where: { id: userId }, select: { email: true, name: true } })
    let order
    for (let attempt = 0; !order; attempt++) {
      try {
        order = await tx.order.create({
          data: {
            orderNumber: numbers[attempt],
            channel: quote.orgId ? 'B2B' : 'B2C',
            orgId: quote.orgId,
            userId,
            quoteId: quote.id,
            email: quote.org?.contactEmail ?? user.email,
            status: 'PROCESSING',
            paymentStatus: 'UNPAID',
            paymentProvider: 'manual',
            subtotalPence: quote.subtotalPence,
            shippingPence: quote.shippingPence,
            discountPence: quote.discountPence,
            totalPence: quote.totalPence,
            taxPence: tax.vatRegistered ? vatIncluded(quote.totalPence, Number(tax.vatRate) || 0) : 0,
            taxRate: tax.vatRegistered ? Number(tax.vatRate) || 0 : null,
            customerNote: note ?? null,
            shipFullName: delivery?.name ?? quote.org?.contactName ?? user.name,
            shipLine1: delivery?.address ?? quote.org?.address ?? null,
            items: {
              create: quote.lines.map((l, i) => ({
                productName: l.description,
                colorName: l.colour ?? '',
                size: l.size ?? '',
                sku: `${quote.number}-${i + 1}`,
                unitPricePence: l.unitPricePence,
                quantity: l.quantity,
              })),
            },
          },
        })
      } catch (err) {
        if (err.code !== 'P2002' || attempt >= 3) throw err
      }
    }
    if (quote.bulkRequestId) await tx.bulkRequest.update({ where: { id: quote.bulkRequestId }, data: { status: 'CLOSED' } })
    if (quote.kitDesignId) {
      await tx.kitDesign.update({ where: { id: quote.kitDesignId }, data: { status: 'CONVERTED' } })
      await tx.kitActivity.create({ data: { designId: quote.kitDesignId, actorId: userId, actorName: user.name, fromStatus: quote.kitDesign.status, toStatus: 'CONVERTED', message: `Quote ${quote.number} accepted – order ${order.orderNumber} created` } })
    }
    return { quote: { ...quote, status: 'CONVERTED' }, order }
  })
}

/** Public view of a quote for the customer or organisation. */
export function quoteView(q) {
  return {
    id: q.id,
    number: q.number,
    version: q.version,
    status: q.status,
    lines: q.lines,
    subtotalPence: q.subtotalPence,
    shippingPence: q.shippingPence,
    discountPence: q.discountPence,
    totalPence: q.totalPence,
    notes: q.notes,
    terms: q.terms,
    issuedAt: q.issuedAt,
    expiresAt: q.expiresAt,
    respondedAt: q.respondedAt,
    responseNote: q.responseNote,
    kitDesignId: q.kitDesignId,
    bulkRequestId: q.bulkRequestId,
    orderNumber: q.order?.orderNumber ?? null,
  }
}
