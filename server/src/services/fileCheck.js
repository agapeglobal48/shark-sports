import net from 'node:net'
import { AppError } from '../utils/AppError.js'

// Upload safety: every uploaded file's contents must match its declared type (a renamed .exe
// is refused even if the browser calls it image/png), and, when a ClamAV server is configured
// (CLAMAV_HOST, optional CLAMAV_PORT, default 3310), it is virus-scanned before it's stored.

const ascii = (b, from, to) => b.toString('ascii', from, to)

/** True if the bytes look like the given MIME type. */
export function contentMatches(buffer, mimetype) {
  const b = buffer
  if (!b || b.length < 12) return false
  const starts = (...bytes) => bytes.every((x, i) => b[i] === x)
  switch (mimetype) {
    case 'image/jpeg':
      return starts(0xff, 0xd8, 0xff)
    case 'image/png':
      return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
    case 'image/gif':
      return ascii(b, 0, 6) === 'GIF87a' || ascii(b, 0, 6) === 'GIF89a'
    case 'image/webp':
      return ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP'
    case 'image/avif':
      return ascii(b, 4, 8) === 'ftyp' && ['avif', 'avis', 'mif1'].includes(ascii(b, 8, 12))
    case 'video/mp4':
      return ascii(b, 4, 8) === 'ftyp'
    case 'video/quicktime':
      return ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip', 'pnot'].includes(ascii(b, 4, 8))
    case 'video/webm':
      return starts(0x1a, 0x45, 0xdf, 0xa3)
    case 'application/pdf':
      return ascii(b, 0, 5) === '%PDF-'
    default:
      return false
  }
}

export const virusScanEnabled = () => Boolean(process.env.CLAMAV_HOST)

/**
 * Streams the file to clamd (INSTREAM). Resolves { clean: true } or { clean: false, signature }.
 * Rejects if the scanner can't be reached, so uploads fail safe when scanning is switched on.
 */
export function scanBuffer(buffer, { timeoutMs = 30_000 } = {}) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: process.env.CLAMAV_HOST, port: Number(process.env.CLAMAV_PORT) || 3310 })
    let reply = ''
    const fail = (err) => {
      socket.destroy()
      reject(err)
    }
    socket.setTimeout(timeoutMs, () => fail(new Error('Virus scanner timed out')))
    socket.on('error', fail)
    socket.on('data', (d) => (reply += d.toString()))
    socket.on('end', () => {
      const text = reply.replace(/\0/g, '').trim()
      if (/:\s*OK$/.test(text)) return resolve({ clean: true })
      const found = text.match(/:\s*(.+)\s+FOUND$/)
      if (found) return resolve({ clean: false, signature: found[1] })
      reject(new Error(`Virus scanner error: ${text || 'no reply'}`))
    })
    socket.on('connect', () => {
      socket.write('zINSTREAM\0')
      const CHUNK = 64 * 1024
      for (let i = 0; i < buffer.length; i += CHUNK) {
        const part = buffer.subarray(i, i + CHUNK)
        const len = Buffer.alloc(4)
        len.writeUInt32BE(part.length)
        socket.write(len)
        socket.write(part)
      }
      socket.end(Buffer.alloc(4)) // zero-length chunk = end of file
    })
  })
}

/** Checks one file; throws a 400 the uploader can act on. */
export async function checkFile(file, { skipTypeCheck = false } = {}) {
  if (!skipTypeCheck && !contentMatches(file.buffer, file.mimetype)) {
    throw new AppError(400, `${file.originalname}: the file's contents don't match its type. Please re-export it as a normal image or video.`)
  }
  if (virusScanEnabled()) {
    let result
    try {
      result = await scanBuffer(file.buffer)
    } catch (err) {
      console.error('Virus scan failed:', err.message)
      throw new AppError(503, 'Uploads are paused because the virus scanner is unavailable. Please try again shortly.')
    }
    if (!result.clean) {
      console.warn(`Upload refused: ${file.originalname} matched ${result.signature}`)
      throw new AppError(400, `${file.originalname} was refused by the virus scanner.`)
    }
  }
}

/** Express middleware to run after multer: checks req.file and req.files. */
export async function checkUploads(req, res, next) {
  const files = [...(req.file ? [req.file] : []), ...(Array.isArray(req.files) ? req.files : Object.values(req.files ?? {}).flat())]
  for (const f of files) await checkFile(f)
  next()
}
