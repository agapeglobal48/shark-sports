// Customer emails for order, delivery, return, enquiry, quote and kit events.
// Sending never throws (see mailer.js), so an email problem can't undo the action.
import { sendEmail } from './mailer.js'
import { appUrl } from './authTokens.js'

const money = (p) => `£${(p / 100).toFixed(2)}`
const first = (name) => (name ? String(name).split(' ')[0] : 'there')

export function orderConfirmed(order) {
  if (!order.email) return
  return sendEmail({
    to: order.email,
    subject: `Order ${order.orderNumber} confirmed – Mako Sports`,
    heading: `Thanks${order.shipFullName ? `, ${first(order.shipFullName)}` : ''} – we've got your order`,
    paragraphs: [
      `Order ${order.orderNumber}: ${order.items.map((i) => `${i.quantity} × ${i.productName} (${i.colorName}, ${i.size})`).join('; ')}.`,
      `Total paid: ${money(order.totalPence)}. We'll email you again when it's on its way.`,
    ],
    button: order.userId ? { label: 'View your order', url: appUrl(`/account/orders/${order.orderNumber}`) } : undefined,
  })
}

export function orderShipped(order, shipment) {
  if (!order.email) return
  return sendEmail({
    to: order.email,
    subject: `Your order ${order.orderNumber} is on its way`,
    heading: 'Your order is on its way',
    paragraphs: [
      `We've sent your order ${order.orderNumber} with ${shipment.carrier}.`,
      shipment.trackingNumber ? `Tracking number: ${shipment.trackingNumber}.` : 'This delivery service does not provide tracking.',
    ],
    button: shipment.trackingUrl ? { label: 'Track your parcel', url: shipment.trackingUrl } : order.userId ? { label: 'View your order', url: appUrl(`/account/orders/${order.orderNumber}`) } : undefined,
  })
}

const RETURN_TEXT = {
  REQUESTED: "We've received your return request and will review it shortly.",
  APPROVED: 'Your return has been approved. Please send the items back to the address on our returns page, with your reference.',
  REJECTED: "We're sorry, but we can't accept this return.",
  RECEIVED: "We've received the items you sent back.",
  REFUNDED: "Your refund has been issued. It can take a few working days to show on your statement.",
  CLOSED: 'Your return request is now closed.',
}

export function returnUpdated(ret, email) {
  if (!email) return
  return sendEmail({
    to: email,
    subject: `Return ${ret.reference}: ${ret.status.toLowerCase()}`,
    heading: `Return ${ret.reference}`,
    paragraphs: [RETURN_TEXT[ret.status] ?? 'Your return has been updated.', ...(ret.decisionNote ? [`Note from us: ${ret.decisionNote}`] : [])],
    button: { label: 'See your return', url: appUrl('/account') },
  })
}

export function enquiryReceived(enquiry) {
  return sendEmail({
    to: enquiry.email,
    subject: `We've got your message (${enquiry.reference})`,
    heading: `Thanks, ${first(enquiry.name)}`,
    paragraphs: [`We've received your message about "${enquiry.topic}" and will reply as soon as we can.`, `Your reference is ${enquiry.reference}.`],
  })
}

export function quoteIssued(quote, email) {
  if (!email) return
  return sendEmail({
    to: email,
    subject: `Quote ${quote.number} from Mako Sports`,
    heading: `Your quote ${quote.number}`,
    paragraphs: [`Total: ${money(quote.totalPence)}.`, quote.expiresAt ? `This quote is valid until ${new Date(quote.expiresAt).toLocaleDateString('en-GB')}.` : ''].filter(Boolean),
    button: { label: 'View and respond', url: appUrl(quote.orgId ? '/business/quotes' : '/account/kit') },
  })
}

const KIT_TEXT = {
  SUBMITTED: "We've received your kit design and will review it soon.",
  UNDER_REVIEW: 'Our team is reviewing your kit design.',
  CHANGES_REQUESTED: "We need a few changes or details before we can go ahead. Please see our message on your kit request.",
  ARTWORK_APPROVED: 'Your artwork has been approved.',
  QUOTED: "We've sent you a quote for your kit.",
  REJECTED: "We're sorry, but we can't go ahead with this kit request.",
  CONVERTED: 'Your kit order has been created.',
}

export function kitStatusChanged(design, email, message) {
  if (!email || !KIT_TEXT[design.status]) return
  return sendEmail({
    to: email,
    subject: `Kit request ${design.reference}: update`,
    heading: `Your kit request ${design.reference}`,
    paragraphs: [KIT_TEXT[design.status], ...(message ? [`Message from us: ${message}`] : [])],
    button: { label: 'See your kit request', url: appUrl(`/account/kit/${design.id}`) },
  })
}

export function orgApplicationUpdated(org) {
  const text = {
    PENDING: "Thanks for applying for a Mako Sports club account. We'll review your application and get back to you.",
    APPROVED: 'Your club account has been approved. You can now use the business portal.',
    REJECTED: "We're sorry, but we can't approve your club account at the moment.",
    SUSPENDED: 'Your club account has been suspended. Please contact us.',
  }[org.status]
  return sendEmail({
    to: org.contactEmail,
    subject: `Your Mako Sports club account: ${org.status.toLowerCase()}`,
    heading: org.name,
    paragraphs: [text, ...(org.reviewNote && org.status !== 'PENDING' ? [`Note from us: ${org.reviewNote}`] : [])],
    button: { label: 'Open the business portal', url: appUrl('/business') },
  })
}
