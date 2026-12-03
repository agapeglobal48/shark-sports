import { prisma } from '../config/db.js'

// Store settings that staff can change in Admin → Settings. Stored as one JSON value
// per group in the Setting table; anything not saved yet falls back to these defaults.
// Secrets (API keys) are never stored here: they stay in environment variables.

export const DEFAULTS = {
  store: {
    name: 'Mako Sports',
    legalName: '',
    email: '',
    phone: '',
    address: '',
    companyNumber: '',
  },
  tax: {
    // Prices on the site already include VAT. When registered, invoices show the VAT part.
    vatRegistered: false,
    vatRate: 20,
    vatNumber: '',
  },
  operations: {
    lowStockThreshold: 5,
    returnWindowDays: Number(process.env.RETURN_WINDOW_DAYS) || 30,
    orderPrefix: 'SS',
    // How long an unpaid checkout holds stock before it's released (Stripe minimum is 30).
    reservationMinutes: 30,
  },
  security: {
    // Staff must set up two-step login before they can use the admin.
    requireStaffMfa: false,
  },
}

export const GROUPS = Object.keys(DEFAULTS)

let cache = null
let cachedAt = 0
const TTL = 30_000

/** All settings, merged over the defaults. Cached for 30 seconds. */
export async function getSettings() {
  if (cache && Date.now() - cachedAt < TTL) return cache
  const rows = await prisma.setting.findMany({ where: { key: { in: GROUPS } } })
  const saved = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  cache = Object.fromEntries(GROUPS.map((g) => [g, { ...DEFAULTS[g], ...(saved[g] ?? {}) }]))
  cachedAt = Date.now()
  return cache
}

export async function getSetting(group) {
  return (await getSettings())[group]
}

/** Saves one group. Unknown keys are dropped; values are coerced to the default's type. */
export async function saveSetting(group, value) {
  if (!GROUPS.includes(group)) throw new Error(`Unknown settings group ${group}`)
  const clean = {}
  for (const [k, def] of Object.entries(DEFAULTS[group])) {
    if (!(k in value)) continue
    const v = value[k]
    if (typeof def === 'boolean') clean[k] = Boolean(v)
    else if (typeof def === 'number') clean[k] = Number.isFinite(Number(v)) ? Number(v) : def
    else clean[k] = String(v ?? '').trim()
  }
  const current = await getSetting(group)
  const merged = { ...current, ...clean }
  await prisma.setting.upsert({ where: { key: group }, create: { key: group, value: merged }, update: { value: merged } })
  cache = null
  return merged
}

/** VAT contained in a VAT-inclusive amount: gross × rate / (100 + rate), rounded to the penny. */
export function vatIncluded(grossPence, ratePercent) {
  if (!ratePercent) return 0
  return Math.round((grossPence * ratePercent) / (100 + ratePercent))
}
