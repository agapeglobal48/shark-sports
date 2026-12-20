import { useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { BadgePercent, BarChart3, Boxes, Building2, ClipboardList, ExternalLink, FileText, History, LayoutDashboard, LogOut, Mail, Menu, Package, Percent, Settings2, Shirt, SlidersHorizontal, ShoppingCart, Tags, Truck, Undo2, UserRound, Users, X } from 'lucide-react'
import { LOGO } from '../config.js'
import { useAuth } from '../context/AuthContext.jsx'
import { cx } from '../lib/format.js'
import { ConfirmProvider, Spinner, ToastProvider } from './ui.jsx'
import TwoStepSetup from '../components/TwoStepSetup.jsx'

// Each section shows only to staff with one of its permissions.
const NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true, perms: ['dashboard.view'] },
  { group: 'Shop' },
  { to: '/admin/orders', label: 'Orders', icon: ShoppingCart, perms: ['orders.view', 'orders.manage'] },
  { to: '/admin/returns', label: 'Returns', icon: Undo2, perms: ['returns.manage'] },
  { to: '/admin/products', label: 'Products', icon: Package, perms: ['products.view', 'products.edit', 'inventory.edit'] },
  { to: '/admin/inventory', label: 'Inventory', icon: Boxes, perms: ['inventory.edit', 'products.view'] },
  { to: '/admin/categories', label: 'Catalogue groups', icon: Tags, perms: ['catalog.edit'] },
  { to: '/admin/discounts', label: 'Discount codes', icon: Percent, perms: ['promotions.edit'] },
  { to: '/admin/delivery', label: 'Delivery', icon: Truck, perms: ['shipping.edit'] },
  { group: 'Customers' },
  { to: '/admin/customers', label: 'Customers', icon: UserRound, perms: ['customers.view'] },
  { to: '/admin/messages', label: 'Messages', icon: Mail, perms: ['support.manage'] },
  { group: 'Clubs & custom kit' },
  { to: '/admin/clubs', label: 'Clubs', icon: Building2, perms: ['b2b.manage'] },
  { to: '/admin/price-groups', label: 'Trade pricing', icon: BadgePercent, perms: ['b2b.manage'] },
  { to: '/admin/bulk-requests', label: 'Bulk requests', icon: ClipboardList, perms: ['b2b.manage'] },
  { to: '/admin/kit-requests', label: 'Kit requests', icon: Shirt, perms: ['kit.review'] },
  { to: '/admin/quotes', label: 'Quotes', icon: FileText, perms: ['quotes.manage'] },
  { to: '/admin/kit-settings', label: 'Kit Builder settings', icon: Settings2, perms: ['kit.templates'] },
  { group: 'Site' },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3, perms: ['reports.view'] },
  { to: '/admin/content', label: 'Content', icon: FileText, perms: ['content.edit'] },
  { to: '/admin/staff', label: 'Staff & roles', icon: Users, perms: ['staff.manage'] },
  { to: '/admin/audit', label: 'Audit log', icon: History, perms: ['audit.view'] },
  { to: '/admin/settings', label: 'Settings', icon: SlidersHorizontal, perms: ['settings.manage'] },
]

// Menu items this person can use, with a heading only above groups that have any.
function visibleNav(can) {
  const out = []
  let heading = null
  for (const n of NAV) {
    if (n.group) heading = n
    else if (n.perms.some(can)) {
      if (heading) out.push(heading)
      heading = null
      out.push(n)
    }
  }
  return out
}

// The menu section an admin address belongs to (e.g. /admin/orders/123 → Orders).
const sectionFor = (pathname) => NAV.find((n) => n.to && n.to !== '/admin' && (pathname === n.to || pathname.startsWith(`${n.to}/`)))

function NoAccess({ label, firstPage }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center">
      <h1 className="font-display text-3xl uppercase tracking-wide text-bone">No access</h1>
      <p className="mx-auto mt-3 max-w-md text-sm text-mute">
        Your staff role doesn't include {label}. Ask an admin with staff access to add it to your role if you need it.
      </p>
      <Link to={firstPage} className="mt-6 inline-block rounded-full bg-bone px-5 py-2 text-sm font-semibold text-ink hover:opacity-90">
        Back to the admin
      </Link>
    </div>
  )
}

export default function AdminLayout() {
  const { user, ready, isAdmin, can, logout } = useAuth()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const section = sectionFor(pathname)
  const firstPage = NAV.find((n) => n.perms?.some(can))?.to ?? '/'

  useEffect(() => {
    document.title = 'Admin | Mako Sports'
  }, [])

  const [lastPath, setLastPath] = useState(pathname)
  if (lastPath !== pathname) {
    setLastPath(pathname)
    setOpen(false)
  }

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center bg-ink">
        <Spinner />
      </div>
    )
  }
  if (!user) return <Navigate to="/login" state={{ from: pathname }} replace />
  if (!isAdmin) {
    return (
      <div className="grid min-h-screen place-items-center bg-ink px-4 text-center text-bone">
        <div>
          <p className="font-display text-5xl uppercase">Staff only</p>
          <p className="mt-2 text-mute">Your account doesn't have access to the admin panel.</p>
          <Link to="/" className="btn btn-primary mt-6">
            <span>Back to the store</span>
          </Link>
        </div>
      </div>
    )
  }

  // Admin → Settings → Security can require staff to use two-step login.
  if (user.mfaSetupRequired) {
    return (
      <div className="grid min-h-screen place-items-center bg-ink px-4 py-16 text-bone">
        <div className="w-full max-w-md rounded-2xl border border-line bg-coal p-8">
          <p className="font-display text-4xl uppercase">Two-step login required</p>
          <p className="mb-6 mt-2 text-sm text-mute">Staff accounts must use an authenticator app. Set it up now to continue to the admin.</p>
          <TwoStepSetup />
          <button onClick={logout} className="mt-6 text-sm text-mute hover:text-bone">
            Log out
          </button>
        </div>
      </div>
    )
  }

  const nav = (
    <nav className="flex flex-col gap-1" aria-label="Admin">
      {visibleNav(can).map(({ group, to, label, icon: Icon, end }) =>
        group ? (
          <p key={group} className="px-3 pb-1 pt-4 text-[10px] font-extrabold uppercase tracking-[0.25em] text-mute">
            {group}
          </p>
        ) : (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            cx(
              'relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold transition-colors',
              isActive ? 'text-ink' : 'text-bone/70 hover:bg-bone/5 hover:text-bone',
            )
          }
        >
          {({ isActive }) => (
            <>
              {isActive && <motion.span layoutId="admin-nav" className="absolute inset-0 rounded-xl bg-blaze" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <Icon size={18} className="relative" />
              <span className="relative">{label}</span>
            </>
          )}
        </NavLink>
      ),
      )}
    </nav>
  )

  const footer = (
    <div className="space-y-1 border-t border-line pt-4">
      <Link to="/" target="_blank" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold text-bone/70 hover:bg-bone/5 hover:text-bone">
        <ExternalLink size={18} /> View store
      </Link>
      <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold text-bone/70 hover:bg-bone/5 hover:text-bone">
        <LogOut size={18} /> Log out
      </button>
      <p className="truncate px-3 pt-2 text-xs text-mute">{user.email}</p>
    </div>
  )

  return (
    <ToastProvider>
      <ConfirmProvider>
        <div className="min-h-screen bg-ink text-bone">
          {/* Desktop sidebar */}
          <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-coal p-5 lg:flex">
            <Link to="/admin" className="mb-8 flex items-center gap-3 px-1">
              <img src={LOGO} alt="Mako Sports" className="h-8" />
              <span className="rounded-md bg-blaze/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-blaze">Admin</span>
            </Link>
            <div className="-mx-2 flex-1 overflow-y-auto px-2">{nav}</div>
            {footer}
          </aside>

          {/* Mobile top bar */}
          <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-coal/95 px-4 backdrop-blur lg:hidden">
            <Link to="/admin" className="flex items-center gap-2">
              <img src={LOGO} alt="Mako Sports" className="h-7" />
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-blaze">Admin</span>
            </Link>
            <button onClick={() => setOpen((o) => !o)} className="rounded-lg p-2 hover:bg-bone/10" aria-label={open ? 'Close menu' : 'Open menu'}>
              {open ? <X size={22} /> : <Menu size={22} />}
            </button>
          </header>
          <AnimatePresence>
            {open && (
              <motion.div
                className="fixed inset-x-0 top-14 z-30 border-b border-line bg-coal p-4 lg:hidden"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
              >
                {nav}
                <div className="mt-4">{footer}</div>
              </motion.div>
            )}
          </AnimatePresence>

          <main className="px-4 py-8 sm:px-6 lg:ml-64 lg:px-10 lg:py-10">
            <div className="mx-auto max-w-6xl">
              {/* Staff land on the first section they can use if they can't see the dashboard. */}
              {pathname === '/admin' && !can('dashboard.view') ? (
                <Navigate to={firstPage} replace />
              ) : section && !section.perms.some(can) ? (
                <NoAccess label={section.label} firstPage={firstPage} />
              ) : (
                <Outlet />
              )}
            </div>
          </main>
        </div>
      </ConfirmProvider>
    </ToastProvider>
  )
}
