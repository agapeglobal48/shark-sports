import { Router } from 'express'
import { prisma } from '../config/db.js'
import { requireAdmin, requirePermission } from '../middleware/auth.js'
import { liveProductWhere } from '../utils/visibility.js'
import { getSetting } from '../services/settings.js'
import orderRoutes from './admin-orders.routes.js'
import { staffRouter, auditRouter } from './admin-staff.routes.js'
import { adminCms } from './cms.routes.js'
import opsRoutes from './admin-ops.routes.js'
import b2bRoutes from './admin-b2b.routes.js'
import kitAdminRoutes from './admin-kit.routes.js'
import settingsRoutes from './admin-settings.routes.js'

// Mounted at /api/admin — everything here is admin-only.
const router = Router()
router.use(requireAdmin)
router.use('/orders', orderRoutes)
router.use('/audit', auditRouter)
router.use('/content', adminCms)
router.use('/kit', kitAdminRoutes)
router.use(opsRoutes)
router.use(b2bRoutes)
router.use(settingsRoutes)

const PAID_STATUSES = ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED']

// GET /api/admin/stats — numbers and stock alerts for the dashboard
router.get('/stats', requirePermission('dashboard.view'), async (req, res) => {
  const LOW_STOCK = Number((await getSetting('operations')).lowStockThreshold) || 5
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
  const [products, activeProducts, categories, brands, lowStock, outOfStockProducts, toFulfil, revenue, recentOrders] = await Promise.all([
    prisma.product.count(),
    prisma.product.count({ where: liveProductWhere() }),
    prisma.category.count(),
    prisma.brand.count(),
    // Individual sizes running low (but not zero)
    prisma.variant.findMany({
      where: { stock: { gt: 0, lte: LOW_STOCK } },
      orderBy: { stock: 'asc' },
      take: 12,
      select: {
        id: true,
        size: true,
        stock: true,
        color: { select: { name: true, product: { select: { id: true, name: true } } } },
      },
    }),
    // Products with no stock left in any size
    prisma.product.findMany({
      where: { colors: { none: { variants: { some: { stock: { gt: 0 } } } } } },
      orderBy: { updatedAt: 'desc' },
      take: 12,
      select: { id: true, name: true, status: true },
    }),
    // Paid orders waiting to be packed / shipped
    prisma.order.count({ where: { status: { in: ['PAID', 'PROCESSING'] } } }),
    // Sales in the last 30 days
    prisma.order.aggregate({
      where: { status: { in: PAID_STATUSES }, paidAt: { gte: since } },
      _sum: { totalPence: true },
      _count: true,
    }),
    prisma.order.findMany({
      where: { status: { not: 'PENDING' } },
      orderBy: { createdAt: 'desc' },
      take: 6,
      select: { id: true, orderNumber: true, status: true, shipFullName: true, email: true, totalPence: true, createdAt: true },
    }),
  ])

  const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
  const [returnsOpen, enquiriesOpen, kitWaiting, quotesExpiring, orgsPending, b2bUnpaid] = await Promise.all([
    prisma.returnRequest.count({ where: { status: { in: ['REQUESTED', 'APPROVED'] } } }),
    prisma.enquiry.count({ where: { status: 'OPEN' } }),
    prisma.kitDesign.count({ where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } } }),
    prisma.quote.count({ where: { status: 'ISSUED', expiresAt: { gt: new Date(), lte: soon } } }),
    prisma.organization.count({ where: { status: 'PENDING' } }),
    prisma.order.count({ where: { paymentProvider: 'manual', paymentStatus: 'UNPAID', status: { not: 'CANCELLED' } } }),
  ])

  res.json({
    alerts: { returnsOpen, enquiriesOpen, kitWaiting, quotesExpiring, orgsPending, b2bUnpaid },
    counts: { products, activeProducts, hiddenProducts: products - activeProducts, categories, brands },
    orders: {
      toFulfil,
      last30Days: { count: revenue._count, revenuePence: revenue._sum.totalPence ?? 0 },
      recent: recentOrders,
    },
    lowStock: lowStock.map((v) => ({
      variantId: v.id,
      productId: v.color.product.id,
      productName: v.color.product.name,
      colorName: v.color.name,
      size: v.size,
      stock: v.stock,
    })),
    outOfStock: outOfStockProducts,
    lowStockThreshold: LOW_STOCK,
  })
})


// Staff and roles (/staff, /roles). Mounted last: it requires staff.manage for everything it receives.
router.use(staffRouter)

export default router
