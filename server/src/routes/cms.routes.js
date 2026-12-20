import { Router } from 'express'
import { body, param } from 'express-validator'
import { prisma } from '../config/db.js'
import { requirePermission } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError } from '../utils/AppError.js'
import { cached, invalidate } from '../utils/cache.js'
import { auditRequests } from '../utils/audit.js'
import { uniqueSlug } from '../utils/slug.js'
import { pick } from '../utils/query.js'
import { liveBannerWhere } from '../utils/visibility.js'
import { uploadSiteVideo } from '../middleware/upload.js'
import { checkUploads } from '../services/fileCheck.js'
import { isCloudinaryConfigured, uploadBuffer } from '../config/cloudinary.js'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

export const MENUS = ['header', 'footer-information', 'footer-services', 'footer-legal']
export const PLACEMENTS = ['home-hero', 'announcement']
// The homepage video is stored as a banner with this placement (set from Admin → Content).
const HOME_VIDEO = 'home-video'
// Used on this computer when Cloudinary isn't set up (never in production).
export const LOCAL_UPLOADS = join(process.cwd(), 'uploads')
const nullable = { values: 'null' }

// A link must be a site path ("/kit-builder") or a full https:// address, so nothing like
// "javascript:" can be published.
const linkRule = (field) =>
  body(field)
    .trim()
    .custom((v) => /^\/(?!\/)[\w\-./?=&#%]*$/.test(v) || /^https:\/\/[^\s]+$/.test(v))
    .withMessage('Links must start with / (a page on this site) or https://')

// ─── Public: /api/cms ─────────────────────────────────────
export const publicCms = Router()

// GET /api/cms/site — live banners, the announcement and every menu, in one request
publicCms.get('/site', async (req, res) => {
  const site = await cached('cms:site', 60_000, async () => {
    const [banners, links] = await Promise.all([
      prisma.banner.findMany({ where: liveBannerWhere(), orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
      prisma.navLink.findMany({ where: { isVisible: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
    ])
    const strip = ({ id, eyebrow, title, text, ctaLabel, ctaUrl, imageUrl, videoUrl }) => ({ id, eyebrow, title, text, ctaLabel, ctaUrl, imageUrl, videoUrl })
    return {
      slides: banners.filter((b) => b.placement === 'home-hero').map(strip),
      announcement: banners.filter((b) => b.placement === 'announcement').map(strip)[0] ?? null,
      homeVideo: banners.filter((b) => b.placement === HOME_VIDEO).map(({ videoUrl, imageUrl }) => ({ src: videoUrl, poster: imageUrl }))[0] ?? null,
      menus: Object.fromEntries(MENUS.map((m) => [m, links.filter((l) => l.menu === m).map(({ id, label, url }) => ({ id, label, url }))])),
    }
  })
  res.json(site)
})

// GET /api/cms/pages/:slug — a published page
publicCms.get('/pages/:slug', async (req, res) => {
  const page = await prisma.page.findFirst({
    where: { slug: req.params.slug, status: 'PUBLISHED' },
    select: { slug: true, title: true, body: true, metaTitle: true, metaDescription: true, updatedAt: true },
  })
  if (!page) throw new AppError(404, 'Page not found')
  res.json({ page })
})

// ─── Admin: /api/admin/content ────────────────────────────
export const adminCms = Router()
adminCms.use(requirePermission('content.edit'))
adminCms.use((req, res, next) => {
  if (req.method !== 'GET') res.on('finish', () => res.statusCode < 400 && invalidate('cms:site'))
  next()
})
adminCms.use(auditRequests())

const bannerRules = (isUpdate) => [
  (isUpdate ? body('title').optional() : body('title')).trim().isLength({ min: 1, max: 120 }).withMessage('Title is required (max 120 characters)'),
  body('placement').optional().isIn(PLACEMENTS).withMessage('Unknown placement'),
  body('eyebrow').optional(nullable).trim().isLength({ max: 60 }),
  body('text').optional(nullable).trim().isLength({ max: 400 }),
  body('ctaLabel').optional(nullable).trim().isLength({ max: 40 }),
  linkRule('ctaUrl').optional({ values: 'falsy' }),
  body('imageUrl').optional({ values: 'falsy' }).isURL({ protocols: ['https'] }).withMessage('Image must be an https:// address'),
  body('videoUrl').optional({ values: 'falsy' }).custom((v) => /^\//.test(v) || /^https:\/\//.test(v)).withMessage('Video must be a site path or https:// address'),
  body('sortOrder').optional().isInt({ min: 0 }).toInt(),
  body('status').optional().isIn(['DRAFT', 'PUBLISHED']),
  body('startsAt').optional(nullable).isISO8601().toDate(),
  body('endsAt').optional(nullable).isISO8601().toDate(),
  body().custom((b) => !(b.startsAt && b.endsAt && new Date(b.endsAt) <= new Date(b.startsAt))).withMessage('The end date must be after the start date'),
]
const BANNER_FIELDS = ['placement', 'eyebrow', 'title', 'text', 'ctaLabel', 'ctaUrl', 'imageUrl', 'videoUrl', 'sortOrder', 'status', 'startsAt', 'endsAt']
const emptyToNull = (data) => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v === '' ? null : v]))

adminCms.get('/banners', async (req, res) => {
  res.json({ banners: await prisma.banner.findMany({ orderBy: [{ placement: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }] }) })
})
adminCms.post('/banners', bannerRules(false), validate, async (req, res) => {
  const banner = await prisma.banner.create({ data: emptyToNull(pick(req.body, BANNER_FIELDS)) })
  res.locals.createdId = banner.id
  res.status(201).json({ banner })
})
adminCms.patch('/banners/:id', bannerRules(true), validate, async (req, res) => {
  res.json({ banner: await prisma.banner.update({ where: { id: req.params.id }, data: emptyToNull(pick(req.body, BANNER_FIELDS)) }) })
})
adminCms.delete('/banners/:id', async (req, res) => {
  await prisma.banner.delete({ where: { id: req.params.id } })
  res.status(204).end()
})

// ─── Homepage video ──────────────────────────────────────

adminCms.get('/home-video', async (req, res) => {
  res.json({ video: await prisma.banner.findFirst({ where: { placement: HOME_VIDEO } }) })
})

// POST /api/admin/content/home-video  (multipart, field "file") — replaces the homepage video
adminCms.post('/home-video', uploadSiteVideo, checkUploads, async (req, res) => {
  if (!req.file) throw new AppError(400, 'Please choose a video file')
  let videoUrl
  let imageUrl = null
  if (isCloudinaryConfigured()) {
    const up = await uploadBuffer(req.file.buffer, { folder: 'shark-sports/site', resourceType: 'video' })
    const base = `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/video/upload`
    // Compressed for the web; the poster is the last frame, where the video stops.
    videoUrl = `${base}/ac_none,q_auto,vc_auto,w_1600,c_limit/v${up.version}/${up.public_id}.mp4`
    const end = Math.max(0, (Number(up.duration) || 0) - 0.1).toFixed(1)
    imageUrl = `${base}/so_${end},q_auto,f_auto,w_1600,c_limit/v${up.version}/${up.public_id}.jpg`
  } else if (process.env.NODE_ENV !== 'production') {
    const ext = { 'video/webm': 'webm', 'video/quicktime': 'mov' }[req.file.mimetype] ?? 'mp4'
    const name = `home-video-${randomUUID()}.${ext}`
    await mkdir(LOCAL_UPLOADS, { recursive: true })
    await writeFile(join(LOCAL_UPLOADS, name), req.file.buffer)
    videoUrl = `/api/uploads/${name}`
  } else {
    throw new AppError(503, 'Video uploads are not set up yet (Cloudinary keys missing)')
  }
  const data = { placement: HOME_VIDEO, title: 'Homepage video', videoUrl, imageUrl, status: 'PUBLISHED', startsAt: null, endsAt: null }
  const current = await prisma.banner.findFirst({ where: { placement: HOME_VIDEO } })
  const video = current ? await prisma.banner.update({ where: { id: current.id }, data }) : await prisma.banner.create({ data })
  res.locals.createdId = video.id
  res.status(201).json({ video })
})

// DELETE /api/admin/content/home-video — back to the original video
adminCms.delete('/home-video', async (req, res) => {
  await prisma.banner.deleteMany({ where: { placement: HOME_VIDEO } })
  res.status(204).end()
})

const pageRules = (isUpdate) => [
  (isUpdate ? body('title').optional() : body('title')).trim().isLength({ min: 1, max: 120 }).withMessage('Title is required (max 120 characters)'),
  body('slug').optional().trim().matches(/^[a-z0-9-]{1,80}$/).withMessage('Address may only use a–z, 0–9 and dashes'),
  body('body').optional().isString().isLength({ max: 50_000 }),
  body('metaTitle').optional(nullable).trim().isLength({ max: 70 }),
  body('metaDescription').optional(nullable).trim().isLength({ max: 160 }),
  body('status').optional().isIn(['DRAFT', 'PUBLISHED']),
]
const PAGE_FIELDS = ['title', 'body', 'metaTitle', 'metaDescription', 'status']

adminCms.get('/pages', async (req, res) => {
  res.json({ pages: await prisma.page.findMany({ orderBy: { updatedAt: 'desc' } }) })
})
adminCms.get('/pages/:id', param('id').isString(), validate, async (req, res) => {
  const page = await prisma.page.findUnique({ where: { id: req.params.id } })
  if (!page) throw new AppError(404, 'Page not found')
  res.json({ page })
})
// A page address the admin typed themselves must be free; one made from the title is numbered.
async function assertSlugFree(slug, excludeId) {
  const found = await prisma.page.findUnique({ where: { slug }, select: { id: true } })
  if (found && found.id !== excludeId) throw new AppError(409, `Another page already uses the address /p/${slug}. Choose a different one.`)
  return slug
}
adminCms.post('/pages', pageRules(false), validate, async (req, res) => {
  const data = pick(req.body, PAGE_FIELDS)
  data.slug = req.body.slug ? await assertSlugFree(req.body.slug) : await uniqueSlug('page', data.title)
  if (data.status === 'PUBLISHED') data.publishedAt = new Date()
  const page = await prisma.page.create({ data })
  res.locals.createdId = page.id
  res.status(201).json({ page })
})
adminCms.patch('/pages/:id', pageRules(true), validate, async (req, res) => {
  const data = pick(req.body, PAGE_FIELDS)
  if (req.body.slug) data.slug = await assertSlugFree(req.body.slug, req.params.id)
  if (data.status === 'PUBLISHED') {
    const current = await prisma.page.findUnique({ where: { id: req.params.id }, select: { publishedAt: true } })
    data.publishedAt = current?.publishedAt ?? new Date()
  }
  res.json({ page: await prisma.page.update({ where: { id: req.params.id }, data }) })
})
adminCms.delete('/pages/:id', async (req, res) => {
  await prisma.page.delete({ where: { id: req.params.id } })
  res.status(204).end()
})

const linkRules = (isUpdate) => [
  (isUpdate ? body('label').optional() : body('label')).trim().isLength({ min: 1, max: 40 }).withMessage('Label is required (max 40 characters)'),
  (isUpdate ? body('menu').optional() : body('menu')).isIn(MENUS).withMessage('Unknown menu'),
  (isUpdate ? linkRule('url').optional() : linkRule('url')),
  body('sortOrder').optional().isInt({ min: 0 }).toInt(),
  body('isVisible').optional().isBoolean().toBoolean(),
]
const LINK_FIELDS = ['menu', 'label', 'url', 'sortOrder', 'isVisible']

adminCms.get('/links', async (req, res) => {
  res.json({ links: await prisma.navLink.findMany({ orderBy: [{ menu: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }] }), menus: MENUS })
})
adminCms.post('/links', linkRules(false), validate, async (req, res) => {
  const link = await prisma.navLink.create({ data: pick(req.body, LINK_FIELDS) })
  res.locals.createdId = link.id
  res.status(201).json({ link })
})
adminCms.patch('/links/:id', linkRules(true), validate, async (req, res) => {
  res.json({ link: await prisma.navLink.update({ where: { id: req.params.id }, data: pick(req.body, LINK_FIELDS) }) })
})
adminCms.delete('/links/:id', async (req, res) => {
  await prisma.navLink.delete({ where: { id: req.params.id } })
  res.status(204).end()
})
