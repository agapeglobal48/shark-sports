import crypto from 'node:crypto'

// Readable references without look-alike characters, e.g. "RT-7K2M9Q".
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function newReference(prefix, length = 6) {
  const bytes = crypto.randomBytes(length)
  let code = ''
  for (const b of bytes) code += ALPHABET[b % ALPHABET.length]
  return `${prefix}-${code}`
}

/** Creates a row with a unique reference, retrying on the (very rare) clash. */
export async function withReference(prefix, create) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await create(newReference(prefix))
    } catch (err) {
      if (err.code !== 'P2002' || attempt >= 4) throw err
    }
  }
}
