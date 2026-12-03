import { Router } from 'express'
import { requirePermission, optionalAuth } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { uploadMedia } from '../middleware/upload.js'
import { checkUploads } from '../services/fileCheck.js'
import { invalidateCatalog } from '../utils/cache.js'
import { auditRequests } from '../utils/audit.js'
import * as categories from '../controllers/category.controller.js'
import * as brands from '../controllers/brand.controller.js'
import * as products from '../controllers/product.controller.js'
import * as variants from '../controllers/variant.controller.js'
import * as media from '../controllers/media.controller.js'
import { sports, ranges, collections } from '../controllers/taxonomy.controller.js'
import {
  categoryRules,
  brandRules,
  productRules,
  colorRules,
  variantRules,
  mediaRules,
  taxonomyRules,
} from './catalog.validators.js'

// Mounted at /api
const router = Router()

// After any successful admin change, clear cached category/brand lists (their product counts may change).
router.use((req, res, next) => {
  if (req.method !== 'GET') res.on('finish', () => res.statusCode < 400 && invalidateCatalog())
  next()
})
// Every successful change is written to the audit log.
router.use(auditRequests())

const catalogEdit = requirePermission('catalog.edit')
const productEdit = requirePermission('products.edit')
// Stock changes need inventory permission; other size edits need product permission.
const variantEdit = (req, res, next) =>
  requirePermission(...('stock' in req.body || 'stockChange' in req.body ? ['inventory.edit'] : ['products.edit']))(req, res, next)

// ─── Categories & brands ───
router.get('/categories', categories.listCategories)
router.post('/categories', catalogEdit, categoryRules(), validate, categories.createCategory)
router.patch('/categories/:id', catalogEdit, categoryRules(true), validate, categories.updateCategory)
router.delete('/categories/:id', catalogEdit, categories.deleteCategory)

router.get('/brands', brands.listBrands)
router.post('/brands', catalogEdit, brandRules(), validate, brands.createBrand)
router.patch('/brands/:id', catalogEdit, brandRules(true), validate, brands.updateBrand)
router.delete('/brands/:id', catalogEdit, brands.deleteBrand)

// ─── Sports, ranges, collections ───
for (const [path, ctrl, opts] of [
  ['sports', sports, {}],
  ['ranges', ranges, {}],
  ['collections', collections, { withStatus: true, withActive: false }],
]) {
  router.get(`/${path}`, optionalAuth, ctrl.list)
  router.post(`/${path}`, catalogEdit, taxonomyRules(false, opts), validate, ctrl.create)
  router.patch(`/${path}/:id`, catalogEdit, taxonomyRules(true, opts), validate, ctrl.update)
  router.delete(`/${path}/:id`, catalogEdit, ctrl.remove)
}

// ─── Products ───
// optionalAuth: staff also see draft, scheduled and archived products
router.get('/products', optionalAuth, products.listProducts)
router.get('/products/:slug', optionalAuth, products.getProduct)
router.get('/products/:slug/related', products.relatedProducts)
router.post('/products', productEdit, productRules(), validate, products.createProduct)
router.patch('/products/:id', productEdit, productRules(true), validate, products.updateProduct)
router.delete('/products/:id', productEdit, products.deleteProduct)

// ─── Colours & sizes ───
router.post('/products/:id/colors', productEdit, colorRules(), validate, variants.addColor)
router.patch('/colors/:id', productEdit, colorRules(true), validate, variants.updateColor)
router.delete('/colors/:id', productEdit, variants.deleteColor)
router.post('/colors/:id/variants', productEdit, variantRules(), validate, variants.addVariant)
router.patch('/variants/:id', variantEdit, variantRules(true), validate, variants.updateVariant)
router.delete('/variants/:id', productEdit, variants.deleteVariant)

// ─── Images & videos ───
// The permission check runs before multer so others can't push files into memory.
router.post('/products/:id/media', productEdit, uploadMedia, checkUploads, mediaRules, validate, media.uploadProductMedia)
router.patch('/media/:id', productEdit, mediaRules, validate, media.updateMedia)
router.delete('/media/:id', productEdit, media.deleteMedia)

export default router
