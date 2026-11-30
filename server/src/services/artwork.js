import multer from 'multer'
import { AppError } from '../utils/AppError.js'
import { isCloudinaryConfigured, signedUrl, uploadBuffer } from '../config/cloudinary.js'

export const MAX_ARTWORK_BYTES = 10 * 1024 * 1024
const RASTER = { 'image/png': 'image', 'image/jpeg': 'image', 'image/webp': 'image' }
const DOCUMENT = { 'application/pdf': 'raw', 'image/svg+xml': 'raw' }
export const ARTWORK_TYPES = { ...RASTER, ...DOCUMENT }

// One file in a field named "file", kept in memory and checked before it is stored.
export const uploadArtwork = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_ARTWORK_BYTES, files: 1 },
  fileFilter(req, file, cb) {
    if (ARTWORK_TYPES[file.mimetype]) return cb(null, true)
    cb(new AppError(400, 'Upload a PNG, JPG, WebP, SVG or PDF file'))
  },
}).single('file')

/** Checks that a file really is what its type says (not just its name). Returns { width, height }. */
export function inspectArtwork(file) {
  const b = file.buffer
  const starts = (...bytes) => bytes.every((x, i) => b[i] === x)
  switch (file.mimetype) {
    case 'image/png':
      if (!starts(0x89, 0x50, 0x4e, 0x47)) break
      return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
    case 'image/jpeg':
      if (!starts(0xff, 0xd8, 0xff)) break
      return {}
    case 'image/webp':
      if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') break
      return {}
    case 'application/pdf':
      if (b.toString('ascii', 0, 5) !== '%PDF-') break
      return {}
    case 'image/svg+xml': {
      const text = b.toString('utf8')
      if (!/<svg[\s>]/i.test(text)) break
      // SVGs can carry scripts. Refuse anything active rather than trying to clean it.
      if (/<script|javascript:|\son[a-z]+\s*=|<foreignObject|<iframe|<embed|<object/i.test(text)) throw new AppError(400, 'This SVG contains scripts or embedded content. Please export a plain SVG, PDF or PNG.')
      return {}
    }
  }
  throw new AppError(400, "This file isn't a valid image or PDF, or its type doesn't match its contents")
}

/**
 * Stores the original file. With Cloudinary set up it is uploaded as a private file and only
 * reachable through signed links. Without Cloudinary (local development only) it is kept in the
 * database as a data link.
 */
export async function storeArtwork(file) {
  const resourceType = ARTWORK_TYPES[file.mimetype]
  if (isCloudinaryConfigured()) {
    const result = await uploadBuffer(file.buffer, { folder: 'mako/kit-artwork', resourceType, type: 'authenticated' })
    return { url: result.secure_url, publicId: result.public_id, resourceType }
  }
  if (process.env.NODE_ENV === 'production') throw new AppError(503, 'Artwork uploads are not set up yet (Cloudinary keys missing)')
  if (file.size > 2 * 1024 * 1024) throw new AppError(400, 'Without Cloudinary, test uploads are limited to 2 MB')
  return { url: `data:${file.mimetype};base64,${file.buffer.toString('base64')}`, publicId: null, resourceType }
}

/** A link the owner or staff can open. Private Cloudinary files get a signed link. */
export function artworkLink(a) {
  if (!a.publicId) return a.url
  return signedUrl(a.publicId, ARTWORK_TYPES[a.mimeType] ?? 'image')
}

export const artworkView = (a) => ({
  id: a.id,
  kind: a.kind,
  filename: a.filename,
  mimeType: a.mimeType,
  bytes: a.bytes,
  width: a.width,
  height: a.height,
  status: a.status,
  reviewNote: a.reviewNote,
  createdAt: a.createdAt,
  url: artworkLink(a),
  // Only images can be drawn on the kit preview; PDFs and SVGs are kept for production.
  previewable: Boolean(RASTER[a.mimeType]),
})
