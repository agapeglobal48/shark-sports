// Labels, colours and formatting for statuses, dates and money on customer pages.

export const TONES = {
  green: 'bg-emerald-500/15 text-emerald-300',
  blue: 'bg-sky-500/15 text-sky-300',
  amber: 'bg-amber-500/15 text-amber-200',
  red: 'bg-red-500/15 text-red-300',
  grey: 'bg-bone/10 text-mute',
}

// Human labels and colours for the statuses customers see.
export const STATUS_LABELS = {
  // kit requests
  DRAFT: ['Draft', 'grey'],
  SUBMITTED: ['Sent to us', 'blue'],
  UNDER_REVIEW: ['Being reviewed', 'blue'],
  CHANGES_REQUESTED: ['Changes needed', 'amber'],
  ARTWORK_APPROVED: ['Artwork approved', 'green'],
  QUOTED: ['Quote sent', 'blue'],
  ACCEPTED: ['Accepted', 'green'],
  CONVERTED: ['Ordered', 'green'],
  REJECTED: ['Declined', 'red'],
  WITHDRAWN: ['Withdrawn', 'grey'],
  // quotes
  ISSUED: ['Waiting for you', 'blue'],
  REVISION_REQUESTED: ['Changes asked for', 'amber'],
  EXPIRED: ['Expired', 'grey'],
  SUPERSEDED: ['Replaced', 'grey'],
  // returns
  REQUESTED: ['Requested', 'blue'],
  APPROVED: ['Approved', 'green'],
  RECEIVED: ['Received', 'green'],
  REFUNDED: ['Refunded', 'green'],
  CLOSED: ['Closed', 'grey'],
  // organisations and requests
  PENDING: ['Waiting for approval', 'amber'],
  SUSPENDED: ['Suspended', 'red'],
  QUOTED_REQ: ['Quoted', 'blue'],
  // payment and delivery
  UNPAID: ['Awaiting payment', 'amber'],
  PAID: ['Paid', 'green'],
  PARTIALLY_REFUNDED: ['Partly refunded', 'amber'],
  UNFULFILLED: ['Not sent yet', 'grey'],
  PARTIALLY_SHIPPED: ['Partly sent', 'blue'],
  SHIPPED: ['Sent', 'blue'],
  DELIVERED: ['Delivered', 'green'],
}

export const date = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '–')
export const dateTime = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–')
export const pounds = (p) => `£${((p ?? 0) / 100).toFixed(2)}`

/** "From" a <input type="date"> value to an ISO date the server accepts. */
export const isoDate = (v) => (v ? new Date(`${v}T12:00:00`).toISOString() : null)
