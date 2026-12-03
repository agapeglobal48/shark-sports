import PDFDocument from 'pdfkit'
import { getSettings } from './settings.js'

// PDF documents: customer invoices, packing slips, quotes and table reports.
// Each function streams the PDF straight to the HTTP response.

const money = (p) => `£${((p ?? 0) / 100).toFixed(2)}`
const date = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const INK = '#111111'
const MUTE = '#666666'
const LINE = '#dddddd'
const ACCENT = '#ff5b1f'

function start(res, filename, { inline = false, layout = 'portrait' } = {}) {
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${filename.replace(/[^\w.-]/g, '_')}"`)
  res.setHeader('Cache-Control', 'private, no-store')
  const doc = new PDFDocument({ size: 'A4', layout, margin: 48, info: { Producer: 'Mako Sports', Creator: 'Mako Sports' } })
  doc.pipe(res)
  return doc
}

/** Store name, address and VAT number at the top right; document title at the left. */
function header(doc, title, store, tax) {
  const top = doc.y
  doc.fillColor(ACCENT).font('Helvetica-Bold').fontSize(22).text(store.name || 'Mako Sports', 48, top)
  doc.fillColor(INK).fontSize(14).text(title, 48, top + 30)
  const right = [store.legalName, store.address, store.email, store.phone, store.companyNumber && `Company no. ${store.companyNumber}`, tax.vatRegistered && tax.vatNumber && `VAT no. ${tax.vatNumber}`]
    .filter(Boolean)
    .join('\n')
  doc.font('Helvetica').fontSize(9).fillColor(MUTE).text(right, 300, top, { width: doc.page.width - 348, align: 'right' })
  doc.moveDown(2)
  doc.y = Math.max(doc.y, top + 70)
  doc.moveTo(48, doc.y).lineTo(doc.page.width - 48, doc.y).strokeColor(LINE).stroke()
  doc.moveDown()
}

function addressBlock(doc, label, lines, x, y, width = 220) {
  doc.font('Helvetica-Bold').fontSize(9).fillColor(MUTE).text(label.toUpperCase(), x, y, { width })
  doc.font('Helvetica').fontSize(10).fillColor(INK).text(lines.filter(Boolean).join('\n') || '–', x, doc.y + 2, { width })
  return doc.y
}

/** Simple table with column widths in points; pages break automatically and repeat the header. */
export function table(doc, columns, rows, { fontSize = 9 } = {}) {
  const x0 = doc.page.margins.left
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right
  const totalW = columns.reduce((n, c) => n + (c.width ?? 1), 0)
  const widths = columns.map((c) => ((c.width ?? 1) / totalW) * width)
  const drawRow = (cells, bold) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(fontSize).fillColor(bold ? MUTE : INK)
    const heights = cells.map((c, i) => doc.heightOfString(String(c ?? ''), { width: widths[i] - 6 }))
    const h = Math.max(...heights) + 8
    if (doc.y + h > doc.page.height - doc.page.margins.bottom) {
      doc.addPage()
      if (!bold) drawRow(columns.map((c) => c.label), true)
    }
    const y = doc.y
    let x = x0
    cells.forEach((c, i) => {
      doc.text(String(c ?? ''), x + 3, y + 4, { width: widths[i] - 6, align: columns[i].align ?? 'left' })
      x += widths[i]
    })
    doc.y = y + h
    doc.moveTo(x0, doc.y).lineTo(x0 + width, doc.y).strokeColor(LINE).lineWidth(0.5).stroke()
  }
  drawRow(columns.map((c) => c.label), true)
  for (const r of rows) drawRow(r, false)
  doc.x = x0
}

function totals(doc, rows) {
  const x = doc.page.width - 48 - 220
  doc.moveDown(0.8)
  for (const [label, value, bold] of rows) {
    if (doc.y > doc.page.height - 90) doc.addPage()
    const y = doc.y
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 11 : 10).fillColor(bold ? INK : MUTE).text(label, x, y, { width: 130 })
    doc.fillColor(INK).text(value, x + 130, y, { width: 90, align: 'right' })
    doc.moveDown(0.3)
  }
  doc.x = 48
}

const addr = (o, p) => [o[`${p}FullName`], o[`${p}Line1`], o[`${p}Line2`], o[`${p}City`], o[`${p}County`], o[`${p}Postcode`], o[`${p}Country`]]

/** Customer invoice / receipt for an order. */
export async function invoicePdf(res, order, { inline = false } = {}) {
  const { store, tax } = await getSettings()
  const doc = start(res, `invoice-${order.orderNumber}.pdf`, { inline })
  header(doc, order.paidAt ? 'Invoice / receipt' : 'Invoice', store, tax)

  const y = doc.y
  doc.font('Helvetica').fontSize(10).fillColor(INK)
  doc.text(`Invoice number: ${order.orderNumber}`, 48, y)
  doc.text(`Order date: ${date(order.createdAt)}`)
  if (order.paidAt) doc.text(`Paid: ${date(order.paidAt)}${order.paymentProvider === 'stripe' ? ' (card)' : ''}`)
  else doc.text(`Payment status: ${String(order.paymentStatus).toLowerCase()}`)
  if (order.org?.name) doc.text(`Account: ${order.org.name}`)
  if (order.org?.paymentTerms) doc.text(`Payment terms: ${order.org.paymentTerms}`)
  if (order.customerNote) doc.text(`Your reference: ${order.customerNote}`)
  const afterMeta = doc.y
  const billing = order.billLine1 ? addr(order, 'bill') : addr(order, 'ship')
  const b1 = addressBlock(doc, 'Billed to', [...billing, order.email], 300, y, 120)
  const b2 = addressBlock(doc, 'Deliver to', addr(order, 'ship'), 430, y, 117)
  doc.y = Math.max(afterMeta, b1, b2) + 18
  doc.x = 48

  table(
    doc,
    [
      { label: 'Item', width: 4 },
      { label: 'SKU', width: 2 },
      { label: 'Qty', width: 0.7, align: 'right' },
      { label: 'Unit price', width: 1.3, align: 'right' },
      { label: 'Amount', width: 1.3, align: 'right' },
    ],
    order.items.map((i) => [`${i.productName}${i.colorName ? ` – ${i.colorName}` : ''}${i.size ? `, ${i.size}` : ''}`, i.sku, i.quantity, money(i.unitPricePence), money(i.unitPricePence * i.quantity)]),
  )

  const refunded = (order.refunds ?? []).filter((r) => r.status === 'SUCCEEDED').reduce((n, r) => n + r.amountPence, 0)
  totals(doc, [
    ['Subtotal', money(order.subtotalPence)],
    ...(order.groupDiscountPence ? [['Trade pricing', `-${money(order.groupDiscountPence)}`]] : []),
    ...(order.discountPence - (order.groupDiscountPence ?? 0) > 0 ? [[`Discount${order.promotionCode ? ` (${order.promotionCode})` : ''}`, `-${money(order.discountPence - (order.groupDiscountPence ?? 0))}`]] : []),
    [`Delivery${order.shippingMethod ? ` (${order.shippingMethod})` : ''}`, order.shippingPence ? money(order.shippingPence) : 'Free'],
    ['Total', money(order.totalPence), true],
    ...(order.taxPence ? [[`Includes VAT at ${Number(order.taxRate)}%`, money(order.taxPence)]] : []),
    ...(refunded ? [['Refunded', `-${money(refunded)}`]] : []),
  ])

  doc.moveDown(2).font('Helvetica').fontSize(8).fillColor(MUTE)
  // Follows what was charged on this order, not today's setting.
  doc.text(order.taxPence ? 'All prices include VAT.' : 'No VAT has been charged on this order.', 48)
  doc.text('Thank you for shopping with us.')
  doc.end()
}

/** Packing slip for the warehouse: no prices. */
export async function packingSlipPdf(res, order) {
  const { store, tax } = await getSettings()
  const doc = start(res, `packing-slip-${order.orderNumber}.pdf`, { inline: true })
  header(doc, 'Packing slip', store, tax)
  const y = doc.y
  doc.font('Helvetica-Bold').fontSize(16).fillColor(INK).text(order.orderNumber, 48, y)
  doc.font('Helvetica').fontSize(10).text(`Ordered ${date(order.createdAt)}`)
  if (order.shippingMethod) doc.text(`Delivery: ${order.shippingMethod}`)
  const a = doc.y
  const b = addressBlock(doc, 'Deliver to', [...addr(order, 'ship'), order.shipPhone], 300, y, 247)
  doc.y = Math.max(a, b) + 18
  doc.x = 48
  table(
    doc,
    [
      { label: 'Done', width: 0.6 },
      { label: 'Item', width: 4 },
      { label: 'Colour', width: 1.5 },
      { label: 'Size', width: 1 },
      { label: 'SKU', width: 2 },
      { label: 'Qty', width: 0.7, align: 'right' },
    ],
    order.items.map((i) => ['[  ]', i.productName, i.colorName, i.size, i.sku, i.quantity]),
    { fontSize: 10 },
  )
  doc.moveDown().font('Helvetica-Bold').fontSize(10).text(`Total items: ${order.items.reduce((n, i) => n + i.quantity, 0)}`, 48)
  if (order.customerNote) doc.moveDown().font('Helvetica').text(`Note: ${order.customerNote}`)
  doc.end()
}

/** A quote for an organisation or customer. */
export async function quotePdf(res, quote, { org, customerName } = {}) {
  const { store, tax } = await getSettings()
  const doc = start(res, `quote-${quote.number}-v${quote.version}.pdf`)
  header(doc, 'Quotation', store, tax)
  const y = doc.y
  doc.font('Helvetica').fontSize(10).fillColor(INK)
  doc.text(`Quote: ${quote.number}${quote.version > 1 ? ` (version ${quote.version})` : ''}`, 48, y)
  doc.text(`Date: ${date(quote.issuedAt ?? quote.createdAt)}`)
  if (quote.expiresAt) doc.text(`Valid until: ${date(quote.expiresAt)}`)
  doc.text(`Status: ${quote.status.toLowerCase().replace(/_/g, ' ')}`)
  if (org?.paymentTerms) doc.text(`Payment terms: ${org.paymentTerms}`)
  const a = doc.y
  const b = addressBlock(doc, 'For', [org?.name ?? customerName, org?.contactName, org?.address, org?.contactEmail], 300, y, 247)
  doc.y = Math.max(a, b) + 18
  doc.x = 48
  const lines = Array.isArray(quote.lines) ? quote.lines : []
  table(
    doc,
    [
      { label: 'Description', width: 4 },
      { label: 'Colour / size', width: 1.8 },
      { label: 'Qty', width: 0.7, align: 'right' },
      { label: 'Unit price', width: 1.3, align: 'right' },
      { label: 'Amount', width: 1.3, align: 'right' },
    ],
    lines.map((l) => [l.description, [l.colour, l.size].filter(Boolean).join(' / '), l.quantity, money(l.unitPricePence), money(l.unitPricePence * l.quantity)]),
  )
  const vatRate = tax.vatRegistered ? Number(tax.vatRate) || 0 : 0
  totals(doc, [
    ['Subtotal', money(quote.subtotalPence)],
    ...(quote.discountPence ? [['Discount', `-${money(quote.discountPence)}`]] : []),
    ['Delivery', quote.shippingPence ? money(quote.shippingPence) : 'Free'],
    ['Total', money(quote.totalPence), true],
    ...(vatRate ? [[`Includes VAT at ${vatRate}%`, money(Math.round((quote.totalPence * vatRate) / (100 + vatRate)))]] : []),
  ])
  if (quote.notes) doc.moveDown(1.5).font('Helvetica-Bold').fontSize(10).fillColor(INK).text('Notes', 48).font('Helvetica').text(quote.notes)
  if (quote.terms) doc.moveDown().font('Helvetica-Bold').text('Terms', 48).font('Helvetica').fontSize(9).fillColor(MUTE).text(quote.terms)
  doc.end()
}

/** A generic report: title, optional subtitle and a table. */
export async function reportPdf(res, { filename, title, subtitle, columns, rows }) {
  const { store, tax } = await getSettings()
  const doc = start(res, filename, { layout: columns.length > 6 ? 'landscape' : 'portrait' })
  header(doc, title, store, tax)
  if (subtitle) doc.font('Helvetica').fontSize(9).fillColor(MUTE).text(subtitle, 48).moveDown()
  table(doc, columns, rows, { fontSize: 8 })
  doc.end()
}
