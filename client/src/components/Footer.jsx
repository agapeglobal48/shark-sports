import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { LOGO } from '../config.js'
import { INFO_LINKS } from '../content/links.js'
import { useSite } from '../context/SiteContext.jsx'
import { NewsletterForm } from './SupportForms.jsx'

const LEGAL = ['/terms', '/privacy', '/cookies']

const INFORMATION = [
  { to: '/shop', label: 'Shop all products' },
  { to: '/kit-builder', label: 'Kit Builder' },
  { to: '/kit-builder/locker-room', label: 'Locker Room' },
  { to: '/club-shop', label: 'Club Shop' },
  { to: '/size-guide', label: 'Size Guide' },
  { to: '/care', label: 'Washing instructions' },
]

const ACCOUNT = [
  { to: '/login', label: 'Log in' },
  { to: '/register', label: 'Create account' },
  { to: '/account', label: 'My account' },
  { to: '/business', label: 'Club & trade account' },
]

export default function Footer() {
  const { menus } = useSite()
  // Links set in Admin → Content → Menus replace the defaults for that column.
  const pick = (menu, fallback) => (menus[menu]?.length ? menus[menu].map((l) => ({ to: l.url, label: l.label })) : fallback)
  const information = pick('footer-information', INFORMATION)
  const services = pick('footer-services', INFO_LINKS.filter((l) => !LEGAL.includes(l.to)))
  const legal = pick('footer-legal', INFO_LINKS.filter((l) => LEGAL.includes(l.to)))
  return (
    <footer className="mt-24 border-t border-line bg-ink">
      <div className="container-x py-12 md:py-14">
        <img src={LOGO} alt="Mako Sports" className="h-11 w-auto" />

        <div className="mt-8 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <FooterCol title="Information" links={information} />
          <FooterCol title="Customer Services" links={services} />
          <FooterCol title="Account" links={ACCOUNT} />
          <div>
            <h3 className="mb-4 font-bold">Design your kit</h3>
            <p className="max-w-xs text-mute">Choose a sport, pick a design and add your club logo, names and numbers.</p>
            <Link to="/kit-builder" className="btn btn-primary mt-5">
              <span>Start designing</span>
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-4 border-t border-line pt-8 md:flex-row md:items-start md:justify-between">
          <div>
            <h3 className="font-bold">Join our mailing list</h3>
            <p className="mt-1 text-sm text-mute">New kit, offers and club news.</p>
          </div>
          <NewsletterForm />
        </div>

        <nav aria-label="Legal" className="mt-12 flex flex-wrap justify-center gap-x-8 gap-y-2 text-sm text-mute">
          {legal.map((l) => (
            <Link key={l.to} to={l.to} className="transition-colors hover:text-bone">
              {l.label}
            </Link>
          ))}
          <span>Prices in GBP (£)</span>
        </nav>
      </div>

      <div className="bg-black text-white">
        <div className="container-x flex flex-col justify-between gap-1 py-4 text-sm sm:flex-row">
          <span>© {new Date().getFullYear()} Mako Sports. All rights reserved.</span>
          <span className="text-white/70">Team kit, training wear and club shops</span>
        </div>
      </div>
    </footer>
  )
}

function FooterCol({ title, links }) {
  return (
    <div>
      <h3 className="mb-4 font-bold">{title}</h3>
      <ul className="space-y-2.5">
        {links.map((l) => (
          <li key={l.to}>
            <Link to={l.to} className="text-mute transition-colors hover:text-bone">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
