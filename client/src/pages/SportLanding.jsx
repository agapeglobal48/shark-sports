import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowRight, Check, ChevronRight } from 'lucide-react'
import { api } from '../api/client.js'
import { useApi } from '../hooks/useApi.js'
import { useSeo } from '../hooks/useSeo.js'
import { Reveal } from '../components/motion.jsx'
import ProductCard, { ProductCardSkeleton } from '../components/ProductCard.jsx'
import { KitFace } from '../kitbuilder/KitRender.jsx'
import { findSportPage } from '../content/sportPages.js'
import { cx } from '../lib/format.js'

/** Shop link for a sport: the sport filter once that sport exists in Admin → Catalogue groups, otherwise a name search. */
function useShopLink(slug, name) {
  const { data: sports } = useApi(api.sports, 'sports')
  const known = (sports ?? []).some((s) => s.slug === slug)
  return ({ audience, search } = {}) => {
    const p = new URLSearchParams()
    if (known) p.set('sport', slug)
    if (search) p.set('search', search)
    else if (!known) p.set('search', name.toLowerCase())
    if (audience) p.set('audience', audience)
    return `/shop?${p}`
  }
}

function Breadcrumb({ items }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-mute">
      {items.map(([label, to], i) => (
        <span key={label} className="flex items-center gap-1.5">
          {i > 0 && <ChevronRight size={14} aria-hidden />}
          {to && i < items.length - 1 ? (
            <Link to={to} className="hover:text-bone">
              {label}
            </Link>
          ) : i === items.length - 1 ? (
            <span className="font-semibold text-bone" aria-current="page">
              {label}
            </span>
          ) : (
            <span>{label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}

/** A photo when one is set, otherwise Kit Builder drawings side by side. */
function Art({ image, kits, label }) {
  if (image) return <img src={image} alt="" className="h-full w-full object-cover" />
  return (
    <div className="flex h-full items-center justify-center gap-2 px-6 py-8">
      {kits.map((kit, i) => (
        <KitFace
          key={i}
          kit={kit}
          label={label}
          className={cx('h-full max-h-80 w-auto max-w-[46%] drop-shadow-2xl', kits.length === 3 && i !== 1 && 'max-w-[30%] scale-90 opacity-90', kits.length === 3 && i === 1 && 'z-10 max-w-[36%]')}
        />
      ))}
    </div>
  )
}

// ─── /sports/:sport ──────────────────────────────────────

// Hero buttons, unless a sport sets its own (`buttons` in sportPages.js).
const DEFAULT_BUTTONS = [
  { label: 'Browse stock', to: '/sports/:sport/shop' },
  { label: 'Build your own kit', to: '/kit-builder/:sport' },
]

export function SportLanding() {
  const { sport: slug } = useParams()
  const page = findSportPage(slug)
  useSeo({ title: page ? `${page.name} kit` : 'Sports', description: page?.intro })
  if (!page) return <Navigate to="/shop" replace />

  return (
    <div className="pt-24 md:pt-32">
      {/* Hero: name, one line and the two ways in */}
      <section className="container-x">
        <Breadcrumb items={[['Home', '/'], ['Products', '/shop'], ['Sports'], [page.name]]} />
        <div className="mt-6 grid overflow-hidden rounded-[28px] border border-line bg-linear-to-br from-coal to-ink md:grid-cols-2">
          <div className="flex flex-col justify-center p-8 md:p-14">
            <p className="eyebrow mb-4">Sports</p>
            <h1 className="font-display text-6xl uppercase md:text-8xl">{page.name}</h1>
            {page.tagline && <p className="mt-4 text-2xl font-semibold">{page.tagline}</p>}
            <p className="mt-4 max-w-md text-lg text-bone/80">{page.intro}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              {(page.buttons ?? DEFAULT_BUTTONS).map((b, i) => (
                <Link key={b.label} to={b.to.replace(':sport', slug)} className={cx('btn group', i === 0 ? 'btn-primary' : 'btn-ghost')}>
                  <span>{b.label}</span>
                  {i === 0 && <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />}
                </Link>
              ))}
            </div>
          </div>
          <div className="relative h-72 bg-[radial-gradient(circle_at_50%_45%,rgba(34,228,246,0.16),transparent_65%)] md:h-[460px]">
            <Art image={page.hero.image} kits={page.hero.kits} label={`${page.name} kit`} />
          </div>
        </div>
      </section>

      {/* Feature blocks, picture and text alternating sides */}
      <div className="container-x mt-12 space-y-6 md:mt-16">
        {page.blocks.map((b, i) => (
          <Reveal key={b.title}>
            <section className="grid overflow-hidden rounded-[28px] border border-line bg-coal md:grid-cols-2">
              <div className={cx('relative h-64 bg-[#e9e9e9] md:h-auto md:min-h-96', i % 2 === 1 && 'md:order-2')}>
                <Art image={b.image} kits={b.kits} label={b.title} />
              </div>
              <div className="flex flex-col justify-center p-8 md:p-12">
                <p className="eyebrow mb-3">{b.eyebrow}</p>
                <h2 className="font-display text-4xl uppercase md:text-5xl">{b.title}</h2>
                <ul className="mt-5 space-y-2.5 text-bone/85">
                  {b.points.map((pt) => (
                    <li key={pt} className="flex gap-2.5">
                      <Check size={18} className="mt-0.5 shrink-0 text-blaze" aria-hidden />
                      {pt}
                    </li>
                  ))}
                </ul>
                <Link to={b.cta.to} className="btn btn-primary group mt-8 w-fit">
                  <span>{b.cta.label}</span>
                  <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                </Link>
              </div>
            </section>
          </Reveal>
        ))}
      </div>
    </div>
  )
}

// ─── /sports/:sport/shop ─────────────────────────────────

export function SportStock() {
  const { sport: slug } = useParams()
  const page = findSportPage(slug)
  useSeo({ title: page ? `${page.name} stock` : 'Shop', description: page ? `${page.name} kit and accessories from Mako Sports.` : undefined })
  const shopLink = useShopLink(slug, page?.name ?? '')
  const { data: sports } = useApi(api.sports, 'sports')
  const known = (sports ?? []).some((s) => s.slug === slug)
  const query = known ? { sport: slug, limit: 8 } : { search: page?.name.toLowerCase(), limit: 8 }
  const { data, loading } = useApi(() => api.products(query), `sport-stock-${slug}-${known}`)
  if (!page) return <Navigate to="/shop" replace />
  const products = data?.products ?? []

  return (
    <div className="container-x pt-24 md:pt-32">
      <Breadcrumb items={[['Home', '/'], ['Products', '/shop'], ['Sports'], [page.name, `/sports/${slug}`], ['Stock']]} />
      <h1 className="mt-6 text-center font-display text-5xl uppercase md:text-6xl">{page.name}</h1>

      {/* Category tiles */}
      <ul className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {page.tiles.map((t) => (
          <li key={t.name}>
            <Link to={shopLink(t)} className="group flex h-full flex-col rounded-2xl border border-line bg-coal p-4 transition-colors hover:border-bone/40">
              <span className="grid aspect-square place-items-center overflow-hidden rounded-xl bg-[#e9e9e9]">
                {t.image ? (
                  <img src={t.image} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                ) : (
                  <KitFace kit={t.kit} label={t.name} className="h-4/5 w-auto transition-transform duration-500 group-hover:scale-105" />
                )}
              </span>
              <span className="mt-4 text-center font-semibold group-hover:text-blaze">{t.name}</span>
            </Link>
          </li>
        ))}
      </ul>

      {/* What's in the shop now */}
      <section className="mt-16 md:mt-20">
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <h2 className="font-display text-3xl uppercase md:text-4xl">In the shop now</h2>
          <Link to={shopLink()} className="btn btn-ghost w-fit">
            <span>See all {page.name.toLowerCase()}</span>
            <ArrowRight size={16} />
          </Link>
        </div>
        {loading ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <ProductCardSkeleton key={i} />
            ))}
          </div>
        ) : products.length ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 lg:grid-cols-4">
            {products.map((p, i) => (
              <ProductCard key={p.id} product={p} index={i} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-line bg-coal p-8 text-center">
            <p className="text-bone/85">No {page.name.toLowerCase()} products in the shop yet.</p>
            <Link to={`/kit-builder/${slug}`} className="btn btn-primary mx-auto mt-5 w-fit">
              <span>Design your own kit</span>
              <ArrowRight size={16} />
            </Link>
          </div>
        )}
      </section>
    </div>
  )
}
