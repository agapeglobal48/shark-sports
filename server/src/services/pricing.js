import { prisma } from '../config/db.js'
import { SHIPPING } from '../config/shop.js'
import { priceBag } from './orders.js'
import { getSetting, vatIncluded } from './settings.js'

const LIVE_PAYMENT = ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED']

/** Delivery methods offered at checkout. Falls back to the old fixed rate if none are set up. */
export async function shippingMethods() {
  const methods = await prisma.shippingMethod.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { pricePence: 'asc' }] })
  if (methods.length) return methods
  return [{ id: 'standard', name: 'Standard UK delivery', description: null, pricePence: SHIPPING.standardPence, freeOverPence: SHIPPING.freeOverPence, minDays: null, maxDays: null }]
}

/**
 * Checks a discount code for this bag. Returns { promotion, discountPence, freeShipping }
 * or { error } with a reason the shopper can act on (internal rules aren't revealed).
 */
export async function checkPromotion(code, { subtotalPence, userId, email }) {
  const clean = String(code ?? '').trim().toUpperCase()
  if (!clean) return { error: 'Enter a code' }
  const promotion = await prisma.promotion.findUnique({ where: { code: clean } })
  const now = new Date()
  if (!promotion || !promotion.isActive || (promotion.startsAt && promotion.startsAt > now)) return { error: "That code isn't valid" }
  if (promotion.endsAt && promotion.endsAt <= now) return { error: 'That code has expired' }
  if (promotion.maxUses != null && promotion.usedCount >= promotion.maxUses) return { error: 'That code has been fully used' }
  if (promotion.minSpendPence && subtotalPence < promotion.minSpendPence) {
    return { error: `Spend £${(promotion.minSpendPence / 100).toFixed(2)} or more to use this code` }
  }
  if (promotion.perCustomerLimit && (userId || email)) {
    const used = await prisma.order.count({
      where: { promotionId: promotion.id, paymentStatus: { in: LIVE_PAYMENT }, OR: [...(userId ? [{ userId }] : []), ...(email ? [{ email }] : [])] },
    })
    if (used >= promotion.perCustomerLimit) return { error: "You've already used this code" }
  }

  let discountPence = 0
  if (promotion.type === 'PERCENT') discountPence = Math.floor((subtotalPence * promotion.value) / 100)
  if (promotion.type === 'FIXED') discountPence = promotion.value
  if (promotion.maxDiscountPence != null) discountPence = Math.min(discountPence, promotion.maxDiscountPence)
  // A discount can never make the bag cost less than nothing.
  discountPence = Math.max(0, Math.min(discountPence, subtotalPence))
  return { promotion, discountPence, freeShipping: promotion.type === 'FREE_SHIPPING' }
}

/**
 * The organisation (and its trade price group) a logged-in shopper buys for, if it's approved.
 * Returns { org, priceGroup } or null.
 */
export async function buyerOrg(user) {
  if (!user?.id) return null
  const member = await prisma.orgMember.findUnique({
    where: { userId: user.id },
    select: { org: { select: { id: true, name: true, status: true, priceGroup: { select: { id: true, name: true, discountPercent: true } } } } },
  })
  if (!member || member.org.status !== 'APPROVED') return null
  return { org: member.org, priceGroup: member.org.priceGroup }
}

/**
 * The server's own calculation of a bag: never trusts prices from the browser.
 * Returns lines, totals, the delivery options and the code's outcome.
 */
export async function quoteBag(items, { shippingMethodId, promoCode, user } = {}) {
  const [lines, buyer, tax] = await Promise.all([priceBag(items), buyerOrg(user), getSetting('tax')])
  const subtotalPence = lines.reduce((n, l) => n + l.unitPricePence * l.quantity, 0)

  // Trade price group first, then any discount code on what's left.
  const groupPercent = buyer?.priceGroup ? Number(buyer.priceGroup.discountPercent) : 0
  const groupDiscountPence = groupPercent > 0 ? Math.floor((subtotalPence * groupPercent) / 100) : 0
  const afterGroup = subtotalPence - groupDiscountPence

  let promo = null
  if (promoCode) promo = await checkPromotion(promoCode, { subtotalPence: afterGroup, userId: user?.id, email: user?.email })
  const promoDiscountPence = promo && !promo.error ? promo.discountPence : 0
  const discountPence = groupDiscountPence + promoDiscountPence
  const freeShipping = Boolean(promo && !promo.error && promo.freeShipping)
  const afterDiscount = subtotalPence - discountPence

  const methods = (await shippingMethods()).map((m) => ({
    id: m.id,
    name: m.name,
    description: m.description,
    minDays: m.minDays,
    maxDays: m.maxDays,
    pricePence: freeShipping || (m.freeOverPence != null && afterDiscount >= m.freeOverPence) ? 0 : m.pricePence,
    freeOverPence: m.freeOverPence,
  }))
  const method = methods.find((m) => m.id === shippingMethodId) ?? methods[0]
  const totalPence = afterDiscount + method.pricePence
  const vatRate = tax.vatRegistered ? Number(tax.vatRate) || 0 : 0

  return {
    lines,
    subtotalPence,
    discountPence,
    groupDiscountPence,
    priceGroup: buyer?.priceGroup && groupPercent > 0 ? { name: buyer.priceGroup.name, discountPercent: groupPercent, orgName: buyer.org.name } : null,
    orgId: buyer?.org.id ?? null,
    shippingPence: method.pricePence,
    totalPence,
    // Prices include VAT; this is the VAT part of the total.
    vat: { registered: Boolean(tax.vatRegistered), ratePercent: vatRate, includedPence: vatIncluded(totalPence, vatRate) },
    shippingMethod: method,
    shippingMethods: methods,
    promotion: promo
      ? promo.error
        ? { code: String(promoCode).trim().toUpperCase(), error: promo.error }
        : { code: promo.promotion.code, id: promo.promotion.id, description: promo.promotion.description, discountPence: promoDiscountPence, freeShipping }
      : null,
  }
}
