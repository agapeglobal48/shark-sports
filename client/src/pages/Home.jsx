import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useScroll, useTransform } from 'motion/react'
import { ArrowRight, Droplets, Ruler, Shirt, Store } from 'lucide-react'
import { HERO_VIDEO, HOME_VIDEO, LOGO } from '../config.js'
import { api } from '../api/client.js'
import { useApi } from '../hooks/useApi.js'
import { useCatalog } from '../context/CatalogContext.jsx'
import { Magnetic, Marquee, Reveal, SplitLines } from '../components/motion.jsx'
import ProductCard, { ProductCardSkeleton } from '../components/ProductCard.jsx'
import { useSeo } from '../hooks/useSeo.js'
import { BUSINESS } from '../content/business.js'
import { KitFace } from '../kitbuilder/KitRender.jsx'
import { SPORTS, findColourway, findDesign, kitPath } from '../kitbuilder/data.js'
import { cx } from '../lib/format.js'
import { isInternal, useSite } from '../context/SiteContext.jsx'


export default function Home() {
  useSeo({})
  return (
    <>
      <SiteJsonLd />
      <Hero />
      <PromoBanners />
      <SportsBand />
      <div className="mt-6 space-y-6 px-3 md:px-5">
        <FeatureBanner
          title="Kit Builder"
          text="Design your own team kit online. Pick a design and colours, then add your club logo, sponsors, names and numbers."
          action="Build your kit"
          to="/kit-builder"
          art={<KitTrio />}
        />
        <FeatureBanner
          title="Club Shops"
          text="A shop for your club, so players, parents and fans can order kit in their own size."
          action="Find out more"
          to="/club-shop"
          bleed
          art={<img src={HERO_VIDEO.poster} alt="" className="h-full w-full object-cover" />}
        />
      </div>
      <SportTiles />
      <CategoryCards />
      <NewArrivals />
      <Services />
    </>
  )
}

// ─── Hero slider ──────────────────────────────────────────

const coverKit = (sport, overrides = {}) => {
  const design = findDesign(sport.cover.design)
  const colourway = findColourway(sport.cover.colourway)
  return { garment: sport.products[0].garment, pattern: design.pattern, primary: colourway.primary, secondary: colourway.secondary, trim: colourway.trim, ...overrides }
}

function KitTrio() {
  const [a, b, c] = ['football', 'rugby', 'cricket'].map((slug) => SPORTS.find((s) => s.slug === slug))
  return (
    <div className="relative mx-auto grid h-full max-w-xl grid-cols-3 items-center">
      <KitFace kit={coverKit(b)} className="w-full translate-x-6 -rotate-6 scale-90 opacity-90" label="Rugby shirt" />
      <KitFace kit={coverKit(a)} className="relative z-10 w-full scale-110 drop-shadow-2xl" label="Football shirt" />
      <KitFace kit={coverKit(c)} className="w-full -translate-x-6 rotate-6 scale-90 opacity-90" label="Cricket shirt" />
    </div>
  )
}

// The logo sits in the upper part of the frame, so keep that part in view when the sides are cropped.
const HERO_MEDIA = 'h-full w-full object-cover object-[50%_30%]'

function Hero() {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const videoY = useTransform(scrollYProgress, [0, 1], ['0%', '25%'])
  const videoScale = useTransform(scrollYProgress, [0, 1], [1, 1.15])
  const textY = useTransform(scrollYProgress, [0, 1], ['0%', '40%'])
  const textOpacity = useTransform(scrollYProgress, [0, 0.7], [1, 0])

  // The intro plays once and stops on the logo. If it can't play (autoplay blocked,
  // e.g. iPhone Low Power Mode, or the visitor prefers reduced motion), show the logo frame instead.
  const videoRef = useRef(null)
  const [stillOnly, setStillOnly] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  // Uploaded in Admin → Content; the shark video until then.
  const { homeVideo } = useSite()
  const video = homeVideo?.src ? homeVideo : HOME_VIDEO
  useEffect(() => {
    if (stillOnly) return
    videoRef.current?.play()?.catch(() => setStillOnly(true))
  }, [stillOnly, video.src])

  return (
    <section ref={ref} className="relative h-[calc(100svh-6.5rem)] min-h-150 overflow-hidden bg-[#031a33] md:h-[calc(100svh-7.5rem)]">
      {/* The video takes the top of the hero so the logo is never behind the text */}
      <motion.div className="absolute inset-x-0 top-0 aspect-3/2 sm:aspect-2/1 md:aspect-auto md:h-[80%] [mask-image:linear-gradient(to_bottom,black_70%,transparent)]" style={{ y: videoY, scale: videoScale }}>
        <motion.div className="h-full w-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2 }}>
          {stillOnly && video.poster ? (
            <img src={video.poster} alt="" className={HERO_MEDIA} />
          ) : (
            <video key={video.src} ref={videoRef} className={HERO_MEDIA} src={video.src} poster={video.poster ?? undefined} muted playsInline preload="auto" aria-hidden />
          )}
        </motion.div>
      </motion.div>

      {/* Blend the bottom of the video into the page, leaving the logo bright */}
      <div className="absolute inset-0 bg-linear-to-t from-ink via-ink/70 via-30% to-transparent to-55%" />

      <motion.div style={{ y: textY, opacity: textOpacity }} className="container-x relative flex h-full flex-col justify-end pb-16 md:pb-12">
        <motion.p
          className="eyebrow mb-5 flex items-center gap-3"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.3, duration: 0.8 }}
        >
          <span className="h-px w-10 bg-blaze" /> New season · Mako Sports
        </motion.p>

        <h1 className="font-display text-[17vw] uppercase leading-[0.86] tracking-tight sm:text-[12vw] md:text-[7.5vw] xl:text-[7rem]">
          <SplitLines lines={['Built to', <span key="b" className="text-outline">hunt.</span>]} className="block md:flex md:gap-[0.25em]" delay={0.4} stagger={0.14} />
        </h1>

        <div className="mt-6 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <motion.p
            className="max-w-md text-base text-bone/80 md:text-lg"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1, duration: 0.8 }}
          >
            Hoodies, jerseys and training gear for the ones who show up early, stay late and never ease off.
          </motion.p>

          <motion.div
            className="flex flex-wrap gap-3"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.15, duration: 0.8 }}
          >
            <Magnetic>
              <Link to="/shop" className="btn btn-primary group">
                <span>Shop now</span>
                <ArrowRight size={18} className="transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
            </Magnetic>
            <Magnetic>
              <a href="#categories" className="btn btn-ghost">
                <span>Explore categories</span>
              </a>
            </Magnetic>
          </motion.div>
        </div>
      </motion.div>

      {/* Scroll hint */}
      <motion.div
        className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 md:block"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.8 }}
        aria-hidden
      >
        <div className="flex h-10 w-6 justify-center rounded-full border border-bone/40 pt-2">
          <span className="h-2 w-1 animate-scroll-dot rounded-full bg-blaze" />
        </div>
      </motion.div>
    </section>
  )
}

// Banners published in Admin → Content (Homepage slides) appear under the hero.
function PromoBanners() {
  const { slides } = useSite()
  if (!slides.length) return null
  return (
    <section className="container-x mt-6 grid gap-3 md:grid-cols-2" aria-label="Featured">
      {slides.map((b) => {
        const inner = (
          <>
            {b.imageUrl && <img src={b.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60 transition-transform duration-700 group-hover:scale-105" />}
            <span className="absolute inset-0 bg-linear-to-r from-ink via-ink/70 to-transparent" />
            <span className="relative block max-w-md p-8">
              {b.eyebrow && <span className="eyebrow mb-2 block">{b.eyebrow}</span>}
              <span className="block font-display text-4xl uppercase leading-none">{b.title}</span>
              {b.text && <span className="mt-3 block text-sm text-bone/80">{b.text}</span>}
              {b.ctaLabel && (
                <span className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-blaze">
                  {b.ctaLabel} <ArrowRight size={15} />
                </span>
              )}
            </span>
          </>
        )
        const cls = 'group relative flex min-h-56 items-center overflow-hidden rounded-3xl border border-line bg-coal'
        if (!b.ctaUrl) return <div key={b.id} className={cls}>{inner}</div>
        return isInternal(b.ctaUrl) ? (
          <Link key={b.id} to={b.ctaUrl} className={cls}>{inner}</Link>
        ) : (
          <a key={b.id} href={b.ctaUrl} rel="noopener" className={cls}>{inner}</a>
        )
      })}
    </section>
  )
}

// ─── Sports band ──────────────────────────────────────────

function SportsBand() {
  return (
    <div className="bg-[#161514] py-5 text-white">
      <Marquee duration={36}>
        {[...SPORTS, ...SPORTS].map((s, i) => (
          <Link key={i} to={kitPath(s.slug)} className="flex items-center border-r border-white/15 px-10 text-center transition-opacity hover:opacity-70">
            <span>
              <span className="block text-2xl font-semibold md:text-3xl">{s.name}</span>
              <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.3em] text-white/50">Kit Builder</span>
            </span>
          </Link>
        ))}
      </Marquee>
    </div>
  )
}

// ─── Feature banners ──────────────────────────────────────

function FeatureBanner({ title, text, action, to, art, bleed }) {
  return (
    <Reveal>
      <section className="relative grid min-h-[420px] overflow-hidden rounded-[28px] bg-[#333] md:grid-cols-2">
        <div className="relative z-10 flex flex-col justify-center p-8 md:p-12">
          <h2 className="font-display text-4xl text-white md:text-5xl">{title}</h2>
          <p className="mt-3 max-w-md text-white/85">{text}</p>
          <Link to={to} className="mt-7 inline-flex w-fit min-w-48 items-center justify-center gap-2 rounded-full bg-white px-7 py-3 text-sm font-bold text-black transition-colors hover:bg-fin">
            {action}
          </Link>
        </div>
        <div className="relative h-64 bg-linear-to-r from-[#333] via-[#9a9a9a] to-[#f2f2f2] md:h-auto">
          <div className={cx('absolute inset-0', bleed ? 'md:[mask-image:linear-gradient(to_right,transparent,black_35%)]' : 'p-6 md:p-10')}>{art}</div>
        </div>
      </section>
    </Reveal>
  )
}

// ─── Sport tiles ──────────────────────────────────────────

const SPORT_PHOTOS = {
  football: '/kits/football-mannequin.webp',
  rugby: '/kits/rugby-mannequin.webp',
  cricket: '/kits/cricket-mannequin.webp',
}

function SportTiles() {
  const tiles = ['football', 'rugby', 'cricket'].map((slug) => SPORTS.find((s) => s.slug === slug))
  return (
    <section className="container-x mt-16 md:mt-20" aria-label="Design kit by sport">
      <ul className="grid gap-4 sm:grid-cols-3 md:gap-3">
        {tiles.map((s) => (
          <li key={s.slug}>
            <Link to={kitPath(s.slug)} className="group block">
              <span className="block aspect-[16/10] overflow-hidden rounded-[22px] bg-white">
                <img
                  src={SPORT_PHOTOS[s.slug]}
                  alt={`${s.name} kit, front and back`}
                  loading="lazy"
                  className="h-full w-full object-contain transition-transform duration-500 ease-out-expo group-hover:scale-105"
                />
              </span>
              <span className="mt-3 block text-center font-bold group-hover:text-blaze">Design {s.name} Kit</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

// ─── Two large category cards ─────────────────────────────

// Photos for the two featured categories. Socks and Hoodies are shown first when they exist.
const CATEGORY_PHOTOS = {
  socks: { src: '/kits/socks-category.webp', position: 'object-[50%_75%]' },
  hoodies: { src: '/kits/hoodies-category.webp', position: 'object-[50%_20%]' },
}

function CategoryCards() {
  const { categories } = useCatalog()
  const rank = (c) => (CATEGORY_PHOTOS[c.slug] ? 2 : c.imageUrl ? 1 : 0)
  const picks = [...categories].sort((a, b) => rank(b) - rank(a)).slice(0, 2)
  if (picks.length === 0) return null
  return (
    <section className="mt-16 grid gap-3 px-3 md:mt-20 md:grid-cols-2 md:px-5" aria-label="Shop by category">
      {picks.map((c, i) => (
        <Reveal key={c.slug} delay={i * 0.08}>
          <Link to={`/shop/${c.slug}`} className="group relative flex h-[420px] items-end overflow-hidden rounded-[28px] bg-[#111] md:h-[520px]">
            {CATEGORY_PHOTOS[c.slug] || c.imageUrl ? (
              <img
                src={CATEGORY_PHOTOS[c.slug]?.src ?? c.imageUrl}
                alt=""
                className={`absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out-expo group-hover:scale-105 ${CATEGORY_PHOTOS[c.slug]?.position ?? ''}`}
              />
            ) : (
              <img src={LOGO} alt="" className="absolute inset-0 m-auto w-2/3 opacity-10" />
            )}
            <span className="absolute inset-0 bg-linear-to-t from-black/70 via-black/10 to-transparent" />
            <span className="relative p-8 md:p-12">
              <span className="block font-display text-3xl uppercase leading-tight text-white md:text-4xl">
                Shop
                <br />
                {c.name}
              </span>
              <span className="mt-5 inline-flex min-w-44 items-center justify-center rounded-full bg-white px-7 py-3 text-sm font-bold text-black transition-colors group-hover:bg-fin">
                Shop Now
              </span>
            </span>
          </Link>
        </Reveal>
      ))}
    </section>
  )
}

// ─── New products ─────────────────────────────────────────

function NewArrivals() {
  const { data, loading } = useApi(() => api.products({ limit: 8, sort: 'newest' }), 'home-new')
  const products = data?.products ?? []
  if (!loading && products.length === 0) return null

  return (
    <section className="container-x mt-20 md:mt-28">
      <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="eyebrow mb-3">Just landed</p>
          <h2 className="font-display text-4xl md:text-5xl">
            New <span className="text-blaze">in</span>
          </h2>
        </div>
        <Link to="/shop" className="btn btn-primary w-fit">
          <span>Shop all</span>
          <ArrowRight size={16} />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 lg:grid-cols-4">
        {loading ? Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={i} />) : products.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
      </div>
    </section>
  )
}

// ─── Services ─────────────────────────────────────────────

const SERVICES = [
  { icon: Shirt, title: 'Kit Builder', text: 'Design your team kit online, free.', to: '/kit-builder' },
  { icon: Store, title: 'Club Shops', text: 'An online shop for your club.', to: '/club-shop' },
  { icon: Ruler, title: 'Size Guides', text: 'Find the right fit for everyone.', to: '/size-guide' },
  { icon: Droplets, title: 'Kit Care', text: 'Keep colours and prints looking good.', to: '/care' },
]

function Services() {
  return (
    <section className="container-x mt-20 md:mt-28" aria-labelledby="services">
      <p className="eyebrow mb-3">Mako Sports</p>
      <h2 id="services" className="font-display text-4xl md:text-5xl">
        Everything your <span className="text-blaze">team</span> needs
      </h2>
      <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {SERVICES.map(({ icon: Icon, title, text, to }) => (
          <li key={title}>
            <Link to={to} className="group flex h-full flex-col rounded-2xl border border-line p-6 transition-colors hover:border-bone">
              <Icon size={26} className="text-blaze" />
              <span className="mt-5 text-lg font-bold">{title}</span>
              <span className="mt-1 flex-1 text-sm text-mute">{text}</span>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold">
                Find out more <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

// Tells Google the store's name, logo and how to search it.
function SiteJsonLd() {
  const origin = window.location.origin
  const data = [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: BUSINESS.tradingName,
      url: origin,
      logo: `${origin}${LOGO}`,
      ...(BUSINESS.email && { email: BUSINESS.email }),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: BUSINESS.tradingName,
      url: origin,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${origin}/shop?search={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  ]
  return <script type="application/ld+json">{JSON.stringify(data)}</script>
}
