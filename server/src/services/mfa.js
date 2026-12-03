import crypto from 'node:crypto'
import jwt from 'jsonwebtoken'

// Two-step login with an authenticator app (TOTP, RFC 6238: 6 digits, 30-second steps, SHA-1),
// which works with Google Authenticator, Microsoft Authenticator, 1Password, Authy and others.

const ISSUER = 'Mako Sports'
const STEP = 30
const DIGITS = 6

// ── Base32 (authenticator apps expect the secret in this form) ──
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
function base32Encode(buf) {
  let bits = 0
  let value = 0
  let out = ''
  for (const byte of buf) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31]
  return out
}
function base32Decode(str) {
  const clean = str.replace(/=+$/, '').replace(/\s/g, '').toUpperCase()
  let bits = 0
  let value = 0
  const out = []
  for (const ch of clean) {
    const idx = B32.indexOf(ch)
    if (idx === -1) throw new Error('Invalid base32')
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

// ── Secrets are stored encrypted (AES-256-GCM) with a key derived from JWT_SECRET ──
const key = () => crypto.createHash('sha256').update(`mfa:${process.env.JWT_SECRET}`).digest()
export function encryptSecret(secret) {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv)
  const enc = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), enc].map((b) => b.toString('base64url')).join('.')
}
export function decryptSecret(stored) {
  const [iv, tag, enc] = stored.split('.').map((s) => Buffer.from(s, 'base64url'))
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8')
}

export const newSecret = () => base32Encode(crypto.randomBytes(20))

function hotp(secret, counter) {
  const buf = Buffer.alloc(8)
  buf.writeBigUInt64BE(BigInt(counter))
  const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(buf).digest()
  const offset = hmac[hmac.length - 1] & 0xf
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS
  return String(code).padStart(DIGITS, '0')
}

// Last time step accepted per user, so a code can't be used twice (in memory: one server).
const lastStep = new Map()

/** Checks a 6-digit code, allowing one step either side for clock drift. */
export function verifyTotp(secret, code, userId) {
  const clean = String(code ?? '').replace(/\s/g, '')
  if (!/^\d{6}$/.test(clean)) return false
  const now = Math.floor(Date.now() / 1000 / STEP)
  for (const step of [now - 1, now, now + 1]) {
    const expected = hotp(secret, step)
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(clean))) {
      if (userId && (lastStep.get(userId) ?? -1) >= step) return false
      if (userId) lastStep.set(userId, step)
      return true
    }
  }
  return false
}

export const otpauthUrl = (secret, email) =>
  `otpauth://totp/${encodeURIComponent(`${ISSUER}:${email}`)}?secret=${secret}&issuer=${encodeURIComponent(ISSUER)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP}`

// ── Recovery codes: shown once, stored hashed ──
const hashCode = (c) => crypto.createHash('sha256').update(c.replace(/[\s-]/g, '').toUpperCase()).digest('hex')
export function newRecoveryCodes(n = 8) {
  const codes = Array.from({ length: n }, () => {
    const raw = base32Encode(crypto.randomBytes(5)).slice(0, 8)
    return `${raw.slice(0, 4)}-${raw.slice(4)}`
  })
  return { codes, hashes: codes.map(hashCode) }
}
/** Returns the remaining hashes if the code matched one, otherwise null. */
export function useRecoveryCode(hashes, code) {
  const h = hashCode(String(code ?? ''))
  return hashes.includes(h) ? hashes.filter((x) => x !== h) : null
}

// ── Short-lived ticket between "password OK" and "code OK" ──
export const signMfaTicket = (user) => jwt.sign({ sub: user.id, tv: user.tokenVersion ?? 0, purpose: 'mfa' }, process.env.JWT_SECRET, { expiresIn: '5m' })
export function verifyMfaTicket(ticket) {
  try {
    const p = jwt.verify(String(ticket ?? ''), process.env.JWT_SECRET)
    return p.purpose === 'mfa' ? p : null
  } catch {
    return null
  }
}
