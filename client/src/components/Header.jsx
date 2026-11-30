import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, ChevronDown, Menu, Search, ShoppingBag, User, X } from 'lucide-react'
import { LOGO } from '../config.js'
import { useCart } from '../context/CartContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useCatalog } from '../context/CatalogContext.jsx'
import { cx } from '../lib/format.js'
import SearchOverlay from './SearchOverlay.jsx'
import { useSite } from '../context/SiteContext.jsx'
import { KIT_MENU, findSport, kitPath } from '../kitbuilder/data.js'

const EASE = [0.16, 1, 0.3, 1]
const NAV_LINK = 'whitespace-nowrap py-2 text-[15px] text-bone transition-colors hover:text-blaze aria-[current=page]:font-semibold'
const ICON_BUTTON = 'relative grid h-10 w-10 place-items-center rounded-full text-bone transition-colors hover:bg-coal'
// Used until menu links are set in Admin → Content → Menus.
const MENU_LINKS = [
  { to: '/club-shop', label: 'Club Shop' },
  { to: '/size-guide', label: 'Size Guide' },
  { to: '/care', label: 'Care' },
  { to: '/help', label: 'Help' },
]

/** Header links: the ones set in the admin, or the defaults. */
function useMenuLinks() {
  const { menus } = useSite()
  return menus.header?.length ? menus.header.map((l) => ({ to: l.url, label: l.label })) : MENU_LINKS
}

export default function Header() {
  const { pathname } = useLocation()
  const menuLinks = useMenuLinks()
  const { announcement } = useSite()
  const { categories } = useCatalog()
  const { user, isAdmin } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [shopOpen, setShopOpen] = useState(false)
  const [kitOpen, setKitOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)

  // Close the menus when the page changes.
  const [lastPath, setLastPath] = useState(pathname)
  if (lastPath !== pathname) {
    setLastPath(pathname)
    setMenuOpen(false)
    setShopOpen(false)
    setKitOpen(false)
  }

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : ''
  }, [menuOpen])

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-line bg-ink">
        <div className="container-x grid h-16 grid-cols-[auto_1fr_auto] items-center gap-4 md:h-[72px]">
          <Link to="/" className="flex shrink-0 items-center" aria-label="Mako Sports home">
            <img src={LOGO} alt="Mako Sports" className="h-9 w-auto md:h-11" />
          </Link>

          <nav className="hidden h-full items-center justify-center self-stretch gap-7 lg:flex xl:gap-10" aria-label="Main">
            <ShopDropdown categories={categories} open={shopOpen} setOpen={setShopOpen} />
            <KitMenu categories={categories} open={kitOpen} setOpen={setKitOpen} />
            {menuLinks.map((l) => (
              <NavLink key={l.to} to={l.to} className={NAV_LINK}>
                {l.label}
              </NavLink>
            ))}
          </nav>

          <div className="col-start-3 flex items-center gap-1">
            {isAdmin && (
              <Link to="/admin" className="mr-2 hidden text-sm font-bold text-blaze hover:underline sm:block">
                Admin
              </Link>
            )}
            <button type="button" onClick={() => setSearchOpen(true)} className={ICON_BUTTON} aria-label="Search">
              <Search size={21} />
            </button>
            <Link to={user ? '/account' : '/login'} className={cx(ICON_BUTTON, 'hidden sm:grid')} aria-label={user ? 'My account' : 'Log in'}>
              <User size={21} />
            </Link>
            <CartButton />
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className={cx(ICON_BUTTON, 'lg:hidden')}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </header>

      {/* Offer bar under the header */}
      <div className="border-b border-line bg-ink text-[13px]">
        {/* Set in Admin → Content → Banners (placement: announcement); this is the default. */}
        <Link to={announcement?.ctaUrl || '/kit-builder'} className="container-x group flex h-10 items-center justify-center gap-2 text-center text-bone/85 hover:text-bone">
          {announcement ? (
            <span className="truncate">{announcement.title}</span>
          ) : (
            <span>
              Design your team kit online with our free <strong className="font-semibold">Kit Builder</strong>
            </span>
          )}
          <ArrowRight size={14} className="shrink-0 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>

      <MobileMenu open={menuOpen} categories={categories} user={user} />
      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  )
}

function CartButton() {
  const { count, setOpen, lastAdded } = useCart()
  return (
    <button type="button" onClick={() => setOpen(true)} className={ICON_BUTTON} aria-label={`Basket, ${count} items`}>
      <motion.span
        key={lastAdded}
        animate={lastAdded ? { rotate: [0, -14, 10, -6, 0], scale: [1, 1.2, 1] } : {}}
        transition={{ duration: 0.6 }}
        className="inline-flex"
      >
        <ShoppingBag size={21} />
      </motion.span>
      {count > 0 && (
        <span className="absolute right-0.5 top-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-bone px-1 text-[10px] font-bold text-ink">
          {count}
        </span>
      )}
    </button>
  )
}

function ShopDropdown({ categories, open, setOpen }) {
  return (
    <div
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      <button type="button" onClick={() => setOpen((o) => !o)} className={cx(NAV_LINK, 'flex items-center gap-1')} aria-expanded={open} aria-haspopup="true">
        Products
        <ChevronDown size={15} className={cx('transition-transform duration-300', open && 'rotate-180')} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="absolute left-1/2 top-full w-60 -translate-x-1/2 pt-3"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2 }}
          >
            <div className="overflow-hidden rounded-2xl border border-line bg-ink py-2 shadow-xl">
              <Link to="/shop" className="block px-5 py-2.5 text-sm font-bold hover:bg-coal">
                Shop all
              </Link>
              {categories.map((c) => (
                <Link key={c.slug} to={`/shop/${c.slug}`} className="block px-5 py-2.5 text-sm text-bone/85 hover:bg-coal hover:text-bone">
                  {c.name}
                </Link>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function MobileMenu({ open, categories, user }) {
  const menuLinks = useMenuLinks()
  const links = [{ to: '/shop', label: 'Products' }, { to: '/kit-builder', label: 'Kit Builder' }, ...menuLinks]
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-x-0 bottom-0 top-16 z-40 flex flex-col overflow-y-auto bg-ink lg:hidden"
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.35, ease: EASE }}
        >
          <nav className="container-x flex flex-1 flex-col py-4" aria-label="Mobile">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.to === '/shop'} className="flex items-center justify-between border-b border-line py-4 text-lg font-semibold aria-[current=page]:text-blaze">
                {l.label}
                <ArrowRight size={18} className="text-mute" />
              </NavLink>
            ))}
            {KIT_MENU.map((group) => (
              <div key={group.title} className="mt-6">
                <p className="mb-2 text-xs font-bold uppercase tracking-widest text-mute">Kit Builder · {group.title}</p>
                <div className="flex flex-wrap gap-2">
                  {group.slugs.map((slug) => (
                    <Link key={slug} to={kitPath(slug)} className="rounded-full border border-line px-4 py-2 text-sm font-semibold hover:border-bone">
                      {findSport(slug).name}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
            <p className="mb-2 mt-6 text-xs font-bold uppercase tracking-widest text-mute">Shop</p>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <Link key={c.slug} to={`/shop/${c.slug}`} className="rounded-full border border-line px-4 py-2 text-sm font-semibold hover:border-bone">
                  {c.name}
                </Link>
              ))}
            </div>
          </nav>
          <div className="container-x flex items-center justify-between border-t border-line py-5 text-sm font-semibold">
            <Link to={user ? '/account' : '/login'}>{user ? `Hi, ${user.name.split(' ')[0]}` : 'Log in / Register'}</Link>
            <span className="text-mute">Mako Sports</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Full-width Kit Builder menu: sports, training wear, accessories and ready-made kit.
function KitMenu({ categories, open, setOpen }) {
  const { pathname } = useLocation()
  const active = pathname.startsWith('/kit-builder')
  const columns = [
    ...KIT_MENU.map((g) => ({ title: g.title, links: g.slugs.map((slug) => ({ to: kitPath(slug), label: findSport(slug).name })) })),
    { title: 'Ready-made Kit', links: [{ to: '/shop', label: 'Shop all' }, ...categories.map((c) => ({ to: `/shop/${c.slug}`, label: c.name }))] },
  ]
  return (
    <div
      className="flex h-full items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      <span className="relative flex h-full items-center gap-0.5">
        <Link to="/kit-builder" className={cx(NAV_LINK, active && 'font-semibold')} aria-current={active ? 'page' : undefined}>
          Kit Builder
        </Link>
        <button type="button" onClick={() => setOpen((o) => !o)} className="grid h-8 w-6 place-items-center text-bone" aria-expanded={open} aria-haspopup="true" aria-label="Show the Kit Builder menu">
          <ChevronDown size={15} className={cx('transition-transform duration-300', open && 'rotate-180')} />
        </button>
        {/* Bar under the menu name while the menu is open */}
        <span className={cx('absolute inset-x-0 bottom-0 h-1 bg-bone transition-opacity', open ? 'opacity-100' : 'opacity-0')} aria-hidden />
      </span>

      <AnimatePresence>
        {open && (
          <motion.div
            className="absolute inset-x-0 top-full border-t border-line bg-ink shadow-[0_18px_30px_rgba(0,0,0,0.08)]"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
          >
            <div className="mx-auto grid max-w-6xl grid-cols-4 gap-8 px-10 py-10">
              {columns.map((col) => (
                <div key={col.title}>
                  <p className="mb-5 font-bold">{col.title}</p>
                  <ul className="space-y-2.5">
                    {col.links.map((l) => (
                      <li key={l.to}>
                        <Link to={l.to} className="text-[15px] text-bone/85 hover:text-blaze hover:underline">
                          {l.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
