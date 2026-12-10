import { Fragment, Suspense, lazy, useCallback, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Check, Download, Loader2, Minus, Plus, RotateCw, Save, Send, Trash2, X } from 'lucide-react'
import { KIT_CATEGORIES, PALETTE, categoryOf, colourwaysFor, designsFor, findCategory, findColourway, findDesign, findProduct, findSport, kitPath } from '../kitbuilder/data.js'
import { KitFace } from '../kitbuilder/KitRender.jsx'
import { svgToImage } from '../kitbuilder/exportSvg.js'
// three.js is large, so the 3D viewer loads only when the customiser opens.
const Kit3D = lazy(() => import('../kitbuilder/Kit3D.jsx'))
import { garmentHasSleeves, garmentTakesPrint, isLight } from '../kitbuilder/garments.js'
import { SIZE_PRODUCTS } from '../content/sizes.js'
import SizeChartPanel from '../components/SizeChartPanel.jsx'
import { useDialog } from '../components/Dialogs.jsx'
import { BUSINESS } from '../content/business.js'
import { LOGO } from '../config.js'
import { useSeo } from '../hooks/useSeo.js'
import { cx } from '../lib/format.js'
import NotFound from './NotFound.jsx'
import { call, http } from '../api/client.js'
import { useApi } from '../hooks/useApi.js'
import { useAuth } from '../context/AuthContext.jsx'

// Staff settings from Admin → Kit Builder: switched-off items, minimums and "from" prices.
function useKitOptions() {
  const { data } = useApi(() => call.get('/kit/options'), 'kit-options')
  const map = new Map((data?.options ?? []).map((o) => [`${o.kind}:${o.key}`, o]))
  return {
    off: (kind, key) => map.get(`${kind}:${key}`)?.isActive === false,
    get: (kind, key) => map.get(`${kind}:${key}`),
  }
}

async function dataUrlToBlob(url) {
  return (await fetch(url)).blob()
}

const LOCKER_KEY = 'mako-locker-room'
const MAX_LOGO_BYTES = 5 * 1024 * 1024
const MAX_LOGO_SIDE = 500
const MAX_LOGOS = 6
const MAX_PLAYERS = 100

const FONTS = [
  ['Manrope, Arial, sans-serif', 'Modern'],
  ['Impact, "Arial Narrow", sans-serif', 'Block'],
  ['Georgia, serif', 'Classic'],
  ['"Courier New", monospace', 'Varsity'],
]

// ─── Shared page frame ────────────────────────────────────

function KitShell({ trail, children }) {
  return (
    <div className="pt-16 md:pt-24">
      <nav aria-label="Breadcrumb" className="container-x pb-2 pt-5 text-sm text-mute">
        <Link to="/" className="hover:text-bone">Home</Link>
        <span className="mx-2">—</span>
        <span className="text-bone">Kit Builder</span>
      </nav>

      <header className="container-x grid items-center gap-4 pt-4 sm:grid-cols-[1fr_auto_1fr]">
        <span className="hidden sm:block" />
        <h1 className="text-center font-display text-3xl md:text-4xl">Kit Builder</h1>
        <div className="flex justify-center sm:justify-end">
          <Link to="/kit-builder/locker-room" className="btn btn-primary !px-8">
            <span>View Locker Room</span>
          </Link>
        </div>
      </header>

      {trail && (
        <nav aria-label="Kit Builder steps" className="container-x mt-6 text-center text-[13px] leading-6">
          {trail.map((t, i) => (
            <Fragment key={t.label}>
              {i > 0 && <span className="mx-1.5 text-mute">/</span>}
              {t.to ? (
                <Link to={t.to} className="hover:text-blaze hover:underline">
                  {t.label}
                </Link>
              ) : (
                <strong aria-current="page">{t.label}</strong>
              )}
            </Fragment>
          ))}
        </nav>
      )}

      <div className="container-x mt-8">{children}</div>
    </div>
  )
}

function KitCard({ to, kit, image, title, text, onClick }) {
  const inner = (
    <>
      {image ? (
        // Photo cards (the first step): the picture fills the top of the card.
        <span className="block overflow-hidden rounded-t-xl bg-[#f3f3f1]">
          <img src={image} alt="" loading="lazy" decoding="async" width="720" height="900" className="aspect-[4/5] w-full object-cover transition-transform duration-500 ease-out-expo group-hover:scale-105" />
        </span>
      ) : (
        <span className="block px-6 pt-8">
          <KitFace kit={kit} className="mx-auto aspect-[400/440] w-full max-w-60 transition-transform duration-500 ease-out-expo group-hover:scale-105" label={title} />
        </span>
      )}
      <span className="block px-4 pb-6 pt-5 text-center text-lg">
        {title}
        {text && <span className="mt-1 block text-sm text-mute">{text}</span>}
      </span>
    </>
  )
  const cls = 'group block h-full rounded-xl border border-line bg-ink transition-shadow hover:shadow-[0_8px_30px_rgba(0,0,0,0.08)] focus-visible:shadow-[0_8px_30px_rgba(0,0,0,0.12)]'
  return onClick ? (
    <button type="button" onClick={onClick} className={cx(cls, 'w-full')}>
      {inner}
    </button>
  ) : (
    <Link to={to} className={cls}>
      {inner}
    </Link>
  )
}

function CardGrid({ children }) {
  return <ul className="mx-auto grid max-w-5xl gap-6 sm:grid-cols-2 md:grid-cols-3 md:gap-8">{children}</ul>
}

const kitFor = (garment, design, colourway) => ({ garment, pattern: design.pattern, primary: colourway.primary, secondary: colourway.secondary, trim: colourway.trim })

// Choosing a product shows plain white garments; choosing a design shows each pattern in black and white.
// Colours come in at the colourway step.
const PLAIN_WHITE = { primary: '#f4f4f2', secondary: '#f4f4f2', trim: '#f4f4f2' }
const BLACK_WHITE = { primary: '#f4f4f2', secondary: '#16171a', trim: '#16171a' }

// ─── Steps: sport → product → design → colourway ─────────

export default function KitBuilder() {
  const params = useParams()
  const [searchParams] = useSearchParams()
  const sport = findSport(params.sport)
  const product = findProduct(sport, params.product)
  const design = findDesign(params.design)
  // The first page shows categories; ?category=<slug> lists the sports and items in one.
  const category = sport ? categoryOf(sport.slug) : findCategory(searchParams.get('category'))
  useSeo({
    title: product ? `${product.name} – Kit Builder` : sport ? `${sport.name} kit – Kit Builder` : category ? `${category.name} – Kit Builder` : 'Kit Builder',
    description: 'Design your own team kit with the free Mako Sports Kit Builder. Choose a sport, design and colours, then add your club logo, sponsors, names and numbers.',
  })

  const options = useKitOptions()
  if ((params.sport && !sport) || (params.product && !product) || (params.design && !design)) return <NotFound />

  const categoryPath = (c) => `/kit-builder?category=${c.slug}`
  const trail = [{ label: 'Kit Builder', to: '/kit-builder' }]
  if (category) trail.push({ label: category.name, to: categoryPath(category) })
  if (sport) trail.push({ label: sport.name, to: kitPath(sport.slug) })
  if (product) trail.push({ label: product.name, to: kitPath(sport.slug, product.slug) })
  if (design) trail.push({ label: design.name, to: kitPath(sport.slug, product.slug, design.slug) })
  trail.push({ label: design ? 'Select a Colourway' : product ? 'Select a Design' : sport ? 'Select a Product' : category ? 'Select a Sport' : 'Select a Category' })
  // The last crumb names the step, so drop the link that points at this same page.
  if (!sport && category) trail.splice(1, 1, { label: category.name })

  const sportCard = (s) => ({ key: s.slug, title: s.name, to: kitPath(s.slug), image: `/kit-builder/sports/${s.slug}.webp` })
  const live = (slugs) => slugs.map(findSport).filter((s) => s && !options.off('SPORT', s.slug))

  // Cards for the current step.
  let cards
  if (!sport && !category) {
    // Photos from public/kit-builder/sports/<slug>.webp
    cards = KIT_CATEGORIES.filter((c) => live(c.sports).length > 0).map((c) => ({ key: c.slug, title: c.name, text: c.text, to: categoryPath(c), image: `/kit-builder/sports/${c.image}.webp` }))
    // Not custom made: ready-to-wear kit from the shop.
    cards.push({ key: 'ready-made', title: 'Ready-made Kit', text: 'Kit in stock, ready to order now.', to: '/shop', image: '/kit-builder/sports/ready-made.webp' })
  } else if (!sport) {
    cards = live(category.sports).map(sportCard)
  } else if (!product) {
    cards = sport.products
      .filter((p) => !options.off('PRODUCT', `${sport.slug}/${p.slug}`))
      .map((p) => {
        // Items with a single design (e.g. the cricket sweater) skip the design step.
        const designs = designsFor(sport, p)
        const only = designs.length === 1 ? designs[0] : null
        return { key: p.slug, title: p.name, to: kitPath(sport.slug, p.slug, only?.slug), kit: kitFor(p.garment, findDesign('classic'), PLAIN_WHITE) }
      })
  } else if (!design) {
    cards = designsFor(sport, product).filter((d) => !options.off('DESIGN', d.slug)).map((d) => ({ key: d.slug, title: d.name, to: kitPath(sport.slug, product.slug, d.slug), kit: kitFor(product.garment, d, BLACK_WHITE) }))
  } else {
    cards = colourwaysFor(sport).filter((c) => !options.off('COLOURWAY', c.slug)).map((c) => ({ key: c.slug, title: `${design.name} – ${c.name}`, to: kitPath(sport.slug, product.slug, design.slug, c.slug), kit: kitFor(product.garment, design, c) }))
  }

  return (
    <KitShell trail={trail}>
      {!sport && !category && (
        <p className="mx-auto -mt-2 mb-10 max-w-2xl text-center text-mute">
          Choose a category, then your sport, a design and colourway. Add your club logo, sponsors, names and numbers, then save it to your Locker Room or send it to us for a quote.
        </p>
      )}
      <CardGrid>
        {cards.map((c) => (
          <li key={c.key}>
            <KitCard to={c.to} kit={c.kit} image={c.image} title={c.title} text={c.text} />
          </li>
        ))}
      </CardGrid>
      {category && !sport && (
        <p className="mt-10 text-center">
          <Link to="/kit-builder" className="inline-flex items-center gap-2 text-sm font-semibold underline hover:text-blaze">
            <ArrowLeft size={14} /> All categories
          </Link>
        </p>
      )}
    </KitShell>
  )
}

// ─── Helpers for the customiser ──────────────────────────

function defaultCustom(colourway) {
  return {
    primary: colourway.primary,
    secondary: colourway.secondary,
    trim: colourway.trim,
    sleeveRight: 'none',
    sleeveLeft: 'none',
    logos: [],
    placedLogo: null,
    logoPlace: 'left',
    logoSize: 56,
    sponsorFront: '',
    backUpper: '',
    backLower: '',
    number: '',
    name: '',
    initials: '',
    centralNumber: false,
    textColor: isLight(colourway.primary) ? '#0c0e12' : '#ffffff',
    outlineColor: 'none',
    bold: true,
    italic: false,
    font: FONTS[0][0],
    teamName: '',
    players: [{ number: '', name: '', size: '' }],
  }
}

function readLocker() {
  try {
    const saved = JSON.parse(localStorage.getItem(LOCKER_KEY) || '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

function writeLocker(entries) {
  try {
    localStorage.setItem(LOCKER_KEY, JSON.stringify(entries))
    return true
  } catch {
    return false
  }
}

// Shrinks uploads so saved designs fit in browser storage.
function resizeLogo(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, MAX_LOGO_SIDE / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/png'))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('That image could not be read.'))
    }
    img.src = url
  })
}

function sizesFor(product) {
  if (product.sizes) return product.sizes
  const guide = SIZE_PRODUCTS.find((p) => p.slug === product.sizeGuide)
  if (!guide) return ['Youth', 'Adult']
  return Object.values(guide.charts).flatMap((c) => c.rows.map((r) => r.size))
}

// Accepts "Number,Name,Size" rows; a header row is skipped.
function parsePlayers(textContent) {
  return textContent
    .split(/\r?\n/)
    .map((line) => line.split(',').map((c) => c.trim().replace(/^"|"$/g, '')))
    .filter((cells) => cells.some(Boolean) && !/^number$/i.test(cells[0]))
    .slice(0, MAX_PLAYERS)
    .map(([number = '', name = '', size = '']) => ({ number: number.replace(/\D/g, '').slice(0, 2), name: name.toUpperCase().slice(0, 12), size }))
}

// ─── Customiser building blocks ──────────────────────────

function Section({ title, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border-b border-bone">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between py-3 text-left text-sm font-bold">
        {title}
        {open ? <X size={17} strokeWidth={3} /> : <Plus size={17} strokeWidth={3} />}
      </button>
      {open && <div className="space-y-4 pb-5">{children}</div>}
    </div>
  )
}

function Swatches({ label, value, onChange, allowNone }) {
  return (
    <fieldset>
      {label && <legend className="mb-2 text-sm font-semibold">{label}</legend>}
      <div className="flex flex-wrap gap-2">
        {allowNone && (
          <button
            type="button"
            onClick={() => onChange('none')}
            aria-label={`${label || 'Colour'}: none`}
            aria-pressed={value === 'none'}
            title="None"
            className={cx('grid h-8 w-8 place-items-center rounded-full border border-line bg-ink text-mute', value === 'none' && 'ring-2 ring-bone ring-offset-2')}
          >
            <Minus size={14} />
          </button>
        )}
        {PALETTE.map(([hex, name]) => (
          <button
            key={hex}
            type="button"
            onClick={() => onChange(hex)}
            aria-label={`${label || 'Colour'}: ${name}`}
            aria-pressed={value === hex}
            title={name}
            style={{ backgroundColor: hex }}
            className={cx('h-8 w-8 rounded-full border border-black/15 transition-transform hover:scale-110', value === hex && 'ring-2 ring-bone ring-offset-2')}
          />
        ))}
      </div>
    </fieldset>
  )
}

function Choice({ active, onClick, children, className }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx('border px-3 py-2 text-sm font-semibold transition-colors', active ? 'border-bone bg-bone text-ink' : 'border-line bg-ink hover:border-bone', className)}
    >
      {children}
    </button>
  )
}

function StepButtons({ onPrev, onNext }) {
  return (
    <div className="flex justify-between gap-3 pt-6">
      {onPrev ? (
        <button type="button" onClick={onPrev} className="w-32 bg-bone py-2 text-sm font-semibold text-ink hover:bg-blaze">
          Prev
        </button>
      ) : (
        <span />
      )}
      {onNext && (
        <button type="button" onClick={onNext} className="w-32 bg-bone py-2 text-sm font-semibold text-ink hover:bg-blaze">
          Next
        </button>
      )}
    </div>
  )
}

const FIELD = 'w-full border border-line bg-ink px-3 py-2 text-sm outline-none focus:border-bone'

// ─── Customiser ──────────────────────────────────────────

export function KitCustomise() {
  const { sport, design, colourway } = useParams()
  // Switching between items in the Team Kit keeps your logos, text and colours.
  return <Customiser key={`${sport}/${design}/${colourway}`} />
}

function Customiser() {
  const params = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const sport = findSport(params.sport)
  const product = findProduct(sport, params.product)
  const design = findDesign(params.design)
  const colourway = findColourway(params.colourway)

  const [custom, setCustom] = useState(() => (colourway ? { ...defaultCustom(colourway), ...location.state?.load } : null))
  const [tab, setTab] = useState(0)
  const [angle, setAngle] = useState(0)
  // Falls back to the flat front/back view if the device can't show 3D.
  const [use3d, setUse3d] = useState(true)
  const disable3d = useCallback(() => setUse3d(false), [])
  const [dragging, setDragging] = useState(false)
  const [notice, setNotice] = useState(null)
  const [textTarget, setTextTarget] = useState('text')
  const dragStart = useRef(null)
  const frontRef = useRef(null)
  const backRef = useRef(null)
  const { user } = useAuth()
  const options = useKitOptions()
  // Set when editing a design that's already saved to the account.
  const accountId = location.state?.accountDesignId ?? null
  const [savingAccount, setSavingAccount] = useState(false)
  // Locker Room saving: one entry per design session, updated on later saves rather than copied.
  const [lockerSaving, setLockerSaving] = useState(false)
  // Blocks a second save straight away, before the button has re-rendered as disabled.
  const lockerBusy = useRef(false)
  const [lockerSaved, setLockerSaved] = useState(null)
  const [lockerId, setLockerId] = useState(location.state?.lockerId ?? null)
  const { toast } = useDialog()
  const originals = useRef(new Map())
  const productOption = sport && product ? options.get('PRODUCT', `${sport.slug}/${product.slug}`) : null

  useSeo({ title: product ? `Customise ${product.name} – Kit Builder` : 'Kit Builder', description: 'Customise your kit with your club logo, sponsors, names and numbers.' })

  if (!sport || !product || !design || !colourway || !custom) return <NotFound />

  const update = (patch) => setCustom((c) => ({ ...c, ...patch }))
  const kit = { garment: product.garment, pattern: design.pattern, ...custom }
  const showingBack = Math.abs(Math.round(angle / 180)) % 2 === 1
  const designTitle = `${product.name} – ${design.name}, ${colourway.name}`
  const tabs = [
    { id: 'product', label: product.name },
    garmentHasSleeves(product.garment) && { id: 'sleeves', label: 'Sleeve Logos' },
    garmentTakesPrint(product.garment) && { id: 'logos', label: 'Club Logo & Sponsors' },
    garmentTakesPrint(product.garment) && { id: 'text', label: 'Names & Numbers' },
    { id: 'team', label: 'Team Details' },
  ].filter(Boolean)
  const current = tabs[Math.min(tab, tabs.length - 1)].id
  const prev = tab > 0 ? () => setTab(tab - 1) : null
  const next = tab < tabs.length - 1 ? () => setTab(tab + 1) : null
  const players = custom.players.filter((p) => p.name || p.number || p.size)
  const sizes = sizesFor(product)

  const category = categoryOf(sport.slug)
  const trail = [
    { label: 'Kit Builder', to: '/kit-builder' },
    ...(category ? [{ label: category.name, to: `/kit-builder?category=${category.slug}` }] : []),
    { label: sport.name, to: kitPath(sport.slug) },
    { label: product.name, to: kitPath(sport.slug, product.slug) },
    { label: design.name, to: kitPath(sport.slug, product.slug, design.slug) },
    { label: `Customise Design (${design.name} – ${colourway.name})` },
  ]

  async function addLogo(e) {
    const file = e.target.files?.[0]
    if (file) originals.current.set(file.name + file.size, file)
    e.target.value = ''
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type)) return setNotice({ error: true, text: 'Please upload a PNG, JPG, WebP or SVG image.' })
    if (file.size > MAX_LOGO_BYTES) return setNotice({ error: true, text: 'Please upload an image under 5 MB.' })
    if (custom.logos.length >= MAX_LOGOS) return setNotice({ error: true, text: `You can upload up to ${MAX_LOGOS} logos. Remove one first.` })
    try {
      const data = await resizeLogo(file)
      // Keep the original file: it's what we upload for production when the design is sent to us.
      originals.current.set(data, file)
      setCustom((c) => ({ ...c, logos: [...c.logos, data], logoIds: [...(c.logoIds ?? []).slice(0, c.logos.length), null], placedLogo: c.placedLogo ?? c.logos.length }))
      setAngle(0)
      setNotice({ text: 'Logo added to the front of your kit.' })
    } catch (err) {
      setNotice({ error: true, text: err.message })
    }
  }

  function removeLogo(i) {
    setCustom((c) => {
      const logos = c.logos.filter((_, j) => j !== i)
      const logoIds = (c.logoIds ?? []).filter((_, j) => j !== i)
      const placedLogo = c.placedLogo === i ? null : c.placedLogo > i ? c.placedLogo - 1 : c.placedLogo
      const sleeve = (s) => (s === 'club' && placedLogo == null ? 'none' : s)
      return { ...c, logos, logoIds, placedLogo, sleeveRight: sleeve(c.sleeveRight), sleeveLeft: sleeve(c.sleeveLeft) }
    })
  }

  function setPlayer(i, patch) {
    setCustom((c) => ({ ...c, players: c.players.map((p, j) => (j === i ? { ...p, ...patch } : p)) }))
  }

  function downloadTemplate() {
    const rows = ['Number,Name,Size', ...players.map((p) => `${p.number},${p.name},${p.size}`)]
    if (players.length === 0) rows.push('10,SMITH,Medium Adult')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' }))
    link.download = 'mako-team-template.csv'
    link.click()
    URL.revokeObjectURL(link.href)
  }

  async function uploadPlayers(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const list = parsePlayers(await file.text())
    if (list.length === 0) return setNotice({ error: true, text: 'No players found. Use the template: Number, Name, Size on each row.' })
    update({ players: list })
    setNotice({ text: `${list.length} player${list.length === 1 ? '' : 's'} added from your file.` })
  }

  // Saves the design to the customer's account (uploading logos as artwork) and opens its request page,
  // where they add contact details and send it to us.
  async function saveToAccount() {
    if (!user) return navigate('/login', { state: { from: location.pathname } })
    setSavingAccount(true)
    setNotice(null)
    try {
      const base = { name: custom.teamName.trim() || `${product.name} – ${design.name}`, sport: sport.slug, product: product.slug, design: design.slug, colourway: colourway.slug }
      // eslint-disable-next-line no-unused-vars
      const { logos, ...rest } = custom
      const config = { ...rest, noSizes: sizes.length === 0, logoIds: [] }
      const saved = accountId ? await call.patch(`/kit/designs/${accountId}`, { ...base, config }) : await call.post('/kit/designs', { ...base, config })
      const id = saved.design.id
      const logoIds = []
      for (const [i, url] of custom.logos.entries()) {
        const existing = custom.logoIds?.[i]
        if (existing && !url.startsWith('data:')) {
          logoIds.push(existing)
          continue
        }
        const form = new FormData()
        const original = originals.current.get(url)
        form.append('file', original ?? (await dataUrlToBlob(url)), original?.name ?? `logo-${i + 1}.png`)
        const { data } = await http.post(`/kit/designs/${id}/artwork`, form)
        logoIds.push(data.artwork.id)
      }
      await call.patch(`/kit/designs/${id}`, { config: { ...config, logoIds } })
      navigate(`/account/kit/${id}`)
    } catch (err) {
      setNotice({ error: true, text: Object.values(err.errors ?? {})[0] ?? err.message })
      setSavingAccount(false)
    }
  }

  async function save() {
    if (lockerBusy.current) return
    lockerBusy.current = true
    setLockerSaving(true)
    const snapshot = JSON.stringify(custom)
    // A short pause so the button shows it's working; also stops double taps saving twice.
    await new Promise((r) => setTimeout(r, 450))
    const entries = readLocker()
    const existing = lockerId ? entries.find((e) => e.id === lockerId) : null
    const entry = {
      id: existing?.id ?? crypto.randomUUID(),
      title: custom.teamName.trim() ? `${custom.teamName.trim()} – ${product.name}` : designTitle,
      savedAt: new Date().toISOString(),
      sport: sport.slug,
      product: product.slug,
      design: design.slug,
      colourway: colourway.slug,
      custom,
    }
    const ok = writeLocker([entry, ...entries.filter((e) => e.id !== entry.id)])
    lockerBusy.current = false
    setLockerSaving(false)
    if (!ok) {
      toast({ tone: 'error', title: "Couldn't save your design", text: 'Your browser storage is full. Delete a design from your Locker Room and try again.', action: { label: 'Open Locker Room', to: '/kit-builder/locker-room' } })
      return
    }
    setLockerId(entry.id)
    setLockerSaved(snapshot)
    toast({
      title: existing ? 'Locker Room updated' : 'Saved to your Locker Room',
      text: `${entry.title} is saved on this device.`,
      action: { label: 'View Locker Room', to: '/kit-builder/locker-room' },
    })
  }

  async function downloadImage() {
    try {
      const [front, back] = await Promise.all([svgToImage(frontRef.current), svgToImage(backRef.current)])
      const canvas = document.createElement('canvas')
      canvas.width = 2000
      canvas.height = 1100
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(front, 0, 0, 1000, 1100)
      ctx.drawImage(back, 1000, 0, 1000, 1100)
      const link = document.createElement('a')
      link.download = 'mako-kit-design.png'
      link.href = canvas.toDataURL('image/png')
      link.click()
      setNotice({ text: 'Your design image has been downloaded.' })
    } catch {
      setNotice({ error: true, text: 'The image could not be created. Please try again.' })
    }
  }

  function requestQuote() {
    const colourName = (hex) => PALETTE.find(([h]) => h === hex)?.[1] ?? hex
    const lines = [
      'Hello Mako Sports, I would like a quote for this kit:',
      '',
      `Item: ${product.name} (${sport.name})`,
      `Design: ${design.name}, ${colourway.name}`,
      `Colours: main ${colourName(custom.primary)}, pattern ${colourName(custom.secondary)}, trim ${colourName(custom.trim)}`,
      custom.sponsorFront && `Front sponsor: ${custom.sponsorFront}`,
      custom.logos.length > 0 && `Club logo: yes (I will attach it)`,
      custom.teamName && `Team: ${custom.teamName}`,
      players.length > 0 && `Players (${players.length}):`,
      ...players.map((p) => `  ${p.number || '-'}  ${p.name || '-'}  ${p.size || 'size to confirm'}`),
      '',
      'I have attached the design image from the Kit Builder.',
    ].filter((l) => typeof l === 'string')
    if (BUSINESS.email) {
      window.location.href = `mailto:${BUSINESS.email}?subject=${encodeURIComponent(`Kit quote: ${product.name}`)}&body=${encodeURIComponent(lines.join('\n'))}`
      setNotice({ text: 'Your email app should open with your kit details. Download the design image and attach it too.' })
    } else {
      navigate('/contact')
    }
  }

  function onPointerDown(e) {
    e.currentTarget.setPointerCapture(e.pointerId)
    dragStart.current = { x: e.clientX, angle }
    setDragging(true)
  }
  function onPointerMove(e) {
    if (dragStart.current) setAngle(dragStart.current.angle + (e.clientX - dragStart.current.x) * 0.6)
  }
  function onPointerUp() {
    dragStart.current = null
    setDragging(false)
    setAngle((a) => Math.round(a / 180) * 180)
  }

  // The same design on the other items in the team kit, or the item's own design if it doesn't offer this one.
  const teamDesign = (p) => {
    const offered = designsFor(sport, p)
    return offered.find((d) => d.slug === design.slug) ?? offered[0]
  }

  const sleeveOptions = [
    ['none', 'None'],
    ['mako', 'Mako logo'],
    ...(custom.placedLogo != null ? [['club', 'Club logo']] : []),
  ]

  return (
    <KitShell trail={trail}>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)] lg:gap-12">
        {/* Options */}
        <section aria-label="Design options" className="order-2 min-w-0 lg:order-1">
          <div className="grid grid-cols-2 overflow-hidden rounded-md bg-black text-white sm:flex" role="tablist">
            {tabs.map((t, i) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={current === t.id}
                onClick={() => setTab(i)}
                className={cx('flex-1 px-2 py-3.5 text-center text-[13px] font-semibold leading-tight transition-colors', current === t.id ? 'bg-[#3a3a3a]' : 'hover:bg-[#222]')}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div role="tabpanel" aria-label={tabs.find((t) => t.id === current).label} className="mt-4">
            {current === 'product' && (
              <>
                <Section title="Product Description" defaultOpen>
                  <p className="font-bold">
                    {design.name} design – {colourway.name}
                  </p>
                  <ul className="space-y-2 text-sm">
                    <li>{product.about}</li>
                    {productOption?.minQuantity > 1 && <li>Minimum order: {productOption.minQuantity} items.</li>}
                    {productOption?.priceFromPence != null && <li>From £{(productOption.priceFromPence / 100).toFixed(2)} each (a guide; your quote confirms the price).</li>}
                    {productOption?.leadTimeNote && <li>{productOption.leadTimeNote}</li>}
                    <li>Change any of the colours below to match your club.</li>
                    {garmentTakesPrint(product.garment) && <li>Add your club logo, sponsors, names, numbers and initials.</li>}
                    <li>Made to order for your team. Prices on request: send us your design for a quote.</li>
                  </ul>
                  <SizeChartPanel slug={product.sizeGuide} sizes={product.sizes} />
                </Section>
                <Section title="Colours" defaultOpen>
                  <Swatches label="Main colour" value={custom.primary} onChange={(primary) => update({ primary })} />
                  {design.pattern !== 'solid' && <Swatches label="Pattern colour" value={custom.secondary} onChange={(secondary) => update({ secondary })} />}
                  <Swatches label="Trim" value={custom.trim} onChange={(trim) => update({ trim })} />
                  <button type="button" onClick={() => update({ primary: colourway.primary, secondary: colourway.secondary, trim: colourway.trim })} className="text-sm underline hover:text-blaze">
                    Back to {colourway.name}
                  </button>
                </Section>
                {designsFor(sport, product).length > 1 && (
                <Section title="Change design">
                  <div className="grid grid-cols-5 gap-2">
                    {designsFor(sport, product).map((d) => (
                      <Link key={d.slug} to={kitPath(sport.slug, product.slug, d.slug, colourway.slug)} state={{ load: custom }} title={d.name} aria-label={`${d.name} design`} aria-current={d.slug === design.slug ? 'true' : undefined} className={cx('rounded border p-1 hover:border-bone', d.slug === design.slug ? 'border-bone' : 'border-line')}>
                        <KitFace kit={{ ...kit, pattern: d.pattern, sponsorFront: '', number: '', initials: '', logos: [], placedLogo: null }} className="aspect-[400/440] w-full" label={d.name} />
                      </Link>
                    ))}
                  </div>
                  <p className="text-xs text-mute">Your colours, logos and text stay the same.</p>
                </Section>
                )}
              </>
            )}

            {current === 'sleeves' &&
              [
                ['sleeveRight', 'Right Sleeve Logo'],
                ['sleeveLeft', 'Left Sleeve Logo'],
              ].map(([key, title], i) => (
                <Section key={key} title={title} defaultOpen={i === 0}>
                  <div className="flex flex-wrap gap-2">
                    {sleeveOptions.map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => {
                          update({ [key]: value })
                          setAngle(0)
                        }}
                        aria-pressed={custom[key] === value}
                        className={cx('w-20 border p-1 text-center text-[11px]', custom[key] === value ? 'border-bone ring-1 ring-bone' : 'border-line hover:border-bone')}
                      >
                        <span className={cx('mb-1 grid aspect-square place-items-center', value === 'none' ? 'bg-[repeating-conic-gradient(#ccc_0_25%,#fff_0_50%)] bg-[length:16px_16px]' : 'bg-steel')}>
                          {value === 'mako' && <img src={LOGO} alt="" className="w-14" />}
                          {value === 'club' && <img src={custom.logos[custom.placedLogo]} alt="" className="max-h-12 max-w-12 object-contain" />}
                        </span>
                        {label}
                      </button>
                    ))}
                  </div>
                  {custom.placedLogo == null && <p className="text-xs text-mute">To put your club logo on a sleeve, upload it in Club Logo &amp; Sponsors first.</p>}
                </Section>
              ))}

            {current === 'logos' && (
              <>
                <Section title="Club Logo" defaultOpen>
                  <p className="text-right text-sm">Click the + button to upload an image.</p>
                  <label className="grid h-11 w-11 cursor-pointer place-items-center rounded border border-mute text-mute hover:border-bone hover:text-bone" title="Upload a logo">
                    <Plus size={24} />
                    <span className="sr-only">Upload a logo</span>
                    <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={addLogo} className="sr-only" />
                  </label>
                  <p className="text-xs text-mute">PNG, JPG, WebP or SVG, up to 5 MB. Only upload a logo you have the right to use.</p>

                  <div>
                    <p className="bg-[#adadad] px-3 py-2 text-sm text-white">Placed Logos</p>
                    {custom.logos.length > 0 && (
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {custom.logos.map((src, i) => (
                          <li key={i} className="relative">
                            <button
                              type="button"
                              onClick={() => {
                                update({ placedLogo: custom.placedLogo === i ? null : i })
                                setAngle(0)
                              }}
                              aria-pressed={custom.placedLogo === i}
                              aria-label={custom.placedLogo === i ? `Logo ${i + 1}: on the kit. Click to take it off` : `Logo ${i + 1}: click to place it on the kit`}
                              className={cx('grid h-16 w-16 place-items-center border bg-ink p-1', custom.placedLogo === i ? 'border-bone ring-1 ring-bone' : 'border-line')}
                            >
                              <img src={src} alt="" className="max-h-full max-w-full object-contain" />
                            </button>
                            {custom.placedLogo === i && <Check size={14} className="absolute -right-1.5 -top-1.5 rounded-full bg-bone p-0.5 text-ink" />}
                            <button type="button" onClick={() => removeLogo(i)} className="mt-1 block w-16 text-center text-[11px] text-mute hover:text-red-600">
                              Remove
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {custom.placedLogo == null && (
                      <p className="mt-2 border border-[#f0e0a8] bg-[#fdf8e4] px-3 py-2 text-sm">Warning: No images have been placed on the garment, click an image to add it to your design.</p>
                    )}
                  </div>

                  {custom.placedLogo != null && (
                    <>
                      <div>
                        <p className="mb-2 text-sm font-semibold">Position</p>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            ['right', "Wearer's right"],
                            ['center', 'Centre'],
                            ['left', "Wearer's left"],
                          ].map(([value, label]) => (
                            <Choice key={value} active={custom.logoPlace === value} onClick={() => update({ logoPlace: value })}>
                              {label}
                            </Choice>
                          ))}
                        </div>
                      </div>
                      <label className="block text-sm font-semibold">
                        Size
                        <input type="range" min="28" max="110" value={custom.logoSize} onChange={(e) => update({ logoSize: Number(e.target.value) })} className="mt-2 w-full accent-black" />
                      </label>
                    </>
                  )}
                </Section>
                <Section title="Front Sponsor">
                  <input className={FIELD} maxLength={16} value={custom.sponsorFront} onFocus={() => setAngle(0)} onChange={(e) => update({ sponsorFront: e.target.value.toUpperCase() })} placeholder="Sponsor name" aria-label="Front sponsor" />
                  <p className="text-xs text-mute">Shown across the chest. Send us the sponsor&rsquo;s logo with your quote and we&rsquo;ll use that instead.</p>
                </Section>
                {hasBackText(product.garment) && (
                  <>
                    <Section title="Back Upper Text">
                      <input className={FIELD} maxLength={20} value={custom.backUpper} onFocus={() => setAngle(180)} onChange={(e) => update({ backUpper: e.target.value.toUpperCase() })} placeholder="e.g. club name or website" aria-label="Back upper text" />
                    </Section>
                    <Section title="Back Lower Text">
                      <input className={FIELD} maxLength={20} value={custom.backLower} onFocus={() => setAngle(180)} onChange={(e) => update({ backLower: e.target.value.toUpperCase() })} placeholder="e.g. a second sponsor" aria-label="Back lower text" />
                    </Section>
                  </>
                )}
              </>
            )}

            {current === 'text' && (
              <>
                <Section title="Add Number" defaultOpen>
                  <input className={FIELD} inputMode="numeric" maxLength={2} value={custom.number} onChange={(e) => update({ number: e.target.value.replace(/\D/g, '') })} placeholder="e.g. 10" aria-label="Number" />
                  <div className="grid grid-cols-2 text-sm font-semibold">
                    {[
                      ['text', 'Text'],
                      ['outline', 'Outline'],
                    ].map(([value, label]) => (
                      <button key={value} type="button" onClick={() => setTextTarget(value)} aria-pressed={textTarget === value} className={cx('py-1.5', textTarget === value ? 'bg-[#adadad] text-white' : 'bg-steel text-mute')}>
                        {label}
                      </button>
                    ))}
                  </div>
                  {textTarget === 'text' ? (
                    <Swatches label="Text colour" value={custom.textColor} onChange={(textColor) => update({ textColor })} />
                  ) : (
                    <Swatches label="Outline colour" value={custom.outlineColor} onChange={(outlineColor) => update({ outlineColor })} allowNone />
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Choice active={custom.bold} onClick={() => update({ bold: !custom.bold })} className="w-10 font-bold">
                      B
                    </Choice>
                    <Choice active={custom.italic} onClick={() => update({ italic: !custom.italic })} className="w-10 italic">
                      I
                    </Choice>
                    {FONTS.map(([value, label]) => (
                      <Choice key={value} active={custom.font === value} onClick={() => update({ font: value })}>
                        <span style={{ fontFamily: value }}>{label}</span>
                      </Choice>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => update({ textColor: isLight(custom.primary) ? '#0c0e12' : '#ffffff', outlineColor: 'none', bold: true, italic: false, font: FONTS[0][0] })}
                    className="bg-[#adadad] px-3 py-1 text-sm text-white hover:bg-mute"
                  >
                    Reset
                  </button>
                </Section>
                {hasBackText(product.garment) && (
                  <Section title="Add Name">
                    <input className={FIELD} maxLength={12} value={custom.name} onFocus={() => setAngle(180)} onChange={(e) => update({ name: e.target.value.toUpperCase() })} placeholder="e.g. TAYLOR" aria-label="Name" />
                  </Section>
                )}
                <Section title="Add Initials">
                  <input className={FIELD} maxLength={3} value={custom.initials} onFocus={() => setAngle(0)} onChange={(e) => update({ initials: e.target.value.toUpperCase() })} placeholder="e.g. JT" aria-label="Initials" />
                </Section>
                <Section title="Add Central Chest Number">
                  <label className="flex items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={custom.centralNumber}
                      onChange={(e) => {
                        update({ centralNumber: e.target.checked })
                        setAngle(0)
                      }}
                      className="h-4 w-4 accent-black"
                    />
                    Show the number on the front too
                  </label>
                </Section>
              </>
            )}

            {current === 'team' && (
              <div className="space-y-4">
                <SizeChartPanel slug={product.sizeGuide} sizes={product.sizes} label="Size Guide" />
                <p className="text-sm">Download a template to edit in Excel then upload it.</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={downloadTemplate} className="bg-bone px-3 py-2 text-sm font-semibold text-ink hover:bg-blaze">
                    Download Template
                  </button>
                  <label className="cursor-pointer bg-bone px-3 py-2 text-sm font-semibold text-ink hover:bg-blaze">
                    Upload File
                    <input type="file" accept=".csv,text/csv,text/plain" onChange={uploadPlayers} className="sr-only" />
                  </label>
                </div>

                <Section title={`(${players.length} player${players.length === 1 ? '' : 's'})`} defaultOpen>
                  <input className={FIELD} maxLength={40} value={custom.teamName} onChange={(e) => update({ teamName: e.target.value })} placeholder="Team name" aria-label="Team name" />
                  <ul className="space-y-2">
                    {custom.players.map((p, i) => (
                      <li key={i} className={cx('grid grid-cols-[3.5rem_1fr] gap-2 sm:items-center', sizes.length ? 'sm:grid-cols-[3.5rem_1fr_1fr_auto]' : 'sm:grid-cols-[3.5rem_1fr_auto]')}>
                        <input className={FIELD} inputMode="numeric" maxLength={2} value={p.number} onChange={(e) => setPlayer(i, { number: e.target.value.replace(/\D/g, '') })} placeholder="No." aria-label={`Player ${i + 1} number`} />
                        <input className={FIELD} maxLength={12} value={p.name} onChange={(e) => setPlayer(i, { name: e.target.value.toUpperCase() })} placeholder="Name" aria-label={`Player ${i + 1} name`} />
                        {sizes.length > 0 && (
                        <select className={cx(FIELD, 'col-span-2 sm:col-span-1')} value={p.size} onChange={(e) => setPlayer(i, { size: e.target.value })} aria-label={`Player ${i + 1} size`}>
                          <option value="">-- Select size --</option>
                          {sizes.map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                        )}
                        <span className="col-span-2 flex gap-3 text-sm sm:col-span-1">
                          <button
                            type="button"
                            onClick={() => {
                              update({ number: p.number, name: p.name })
                              setAngle(180)
                            }}
                            className="underline hover:text-blaze"
                          >
                            Preview
                          </button>
                          {custom.players.length > 1 && (
                            <button type="button" onClick={() => update({ players: custom.players.filter((_, j) => j !== i) })} className="text-mute hover:text-red-600" aria-label={`Remove player ${i + 1}`}>
                              <Trash2 size={15} />
                            </button>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={custom.players.length >= MAX_PLAYERS}
                      onClick={() => update({ players: [...custom.players, { number: '', name: '', size: '' }] })}
                      className="bg-bone px-3 py-2 text-sm font-semibold text-ink hover:bg-blaze disabled:opacity-40"
                    >
                      Add Player
                    </button>
                  </div>
                </Section>

                <div className="flex justify-between border-b border-bone pb-4 text-sm">
                  <span>Items: {players.length || '–'}</span>
                  <strong>Total Item Cost: On request</strong>
                </div>
              </div>
            )}

            <StepButtons onPrev={prev} onNext={next} />
          </div>

          {/* Save, download and quote: always available */}
          <div className="mt-6 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={save}
              disabled={lockerSaving || lockerSaved === JSON.stringify(custom)}
              aria-busy={lockerSaving}
              className="inline-flex min-w-48 items-center justify-center gap-2 bg-bone px-4 py-2.5 text-sm font-semibold text-ink hover:bg-blaze disabled:cursor-not-allowed disabled:hover:bg-bone"
            >
              {lockerSaving ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Saving…
                </>
              ) : lockerSaved === JSON.stringify(custom) ? (
                <>
                  <Check size={16} /> Saved to Locker Room
                </>
              ) : (
                <>
                  <Save size={16} /> {lockerId ? 'Save changes' : 'Save to Locker Room'}
                </>
              )}
            </button>
            <button type="button" onClick={downloadImage} className="inline-flex items-center gap-2 bg-bone px-4 py-2.5 text-sm font-semibold text-ink hover:bg-blaze">
              <Download size={16} /> Download image
            </button>
            <button type="button" onClick={saveToAccount} disabled={savingAccount} className="inline-flex items-center gap-2 bg-blaze px-4 py-2.5 text-sm font-semibold text-ink hover:bg-bone disabled:opacity-60">
              <Send size={16} /> {savingAccount ? 'Saving…' : user ? (accountId ? 'Save changes & continue' : 'Save to my account & request a quote') : 'Log in to request a quote'}
            </button>
            {!user && (
              <button type="button" onClick={requestQuote} className="inline-flex items-center gap-2 bg-mute px-4 py-2.5 text-sm font-semibold text-white hover:bg-blaze">
                Email us instead
              </button>
            )}
          </div>
          {notice && (
            <p role="status" className={cx('mt-3 text-sm font-semibold', notice.error ? 'text-red-600' : 'text-blaze')}>
              {notice.text}
            </p>
          )}
          <p className="mt-3 text-xs text-mute">Designs are saved in this browser, on this device only.</p>
        </section>

        {/* Preview */}
        <section aria-label="Kit preview" className="order-1 lg:order-2">
          <div className="lg:sticky lg:top-28">
            <div className="flex justify-end">
              <button type="button" onClick={() => setAngle(showingBack ? 0 : 180)} className="bg-bone px-3 py-1.5 text-xs font-semibold text-ink hover:bg-blaze">
                {showingBack ? 'View Front' : 'View Back'}
              </button>
            </div>
            {use3d && (
              <div className="mx-auto mt-2 aspect-[400/440] max-h-[60vh] w-full max-w-lg">
                <Suspense fallback={<KitFace kit={kit} side={showingBack ? 'back' : 'front'} label={designTitle} />}>
                  <Kit3D kit={kit} angle={angle} onAngleChange={setAngle} onError={disable3d} label={`${designTitle}, 3D view. Drag to turn.`} />
                </Suspense>
              </div>
            )}
            {/* Flat front and back: shown when 3D isn't available, and always used for the download image */}
            <div
              aria-hidden={use3d || undefined}
              className={cx(
                'mx-auto mt-2 aspect-[400/440] max-h-[60vh] w-full max-w-lg touch-pan-y select-none',
                use3d ? 'pointer-events-none absolute -left-[9999px] top-0 h-[440px] w-[400px]' : dragging ? 'cursor-grabbing' : 'cursor-grab',
              )}
              style={{ perspective: 1200 }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              <div className={cx('relative h-full w-full', !dragging && 'transition-transform duration-700 ease-out-expo')} style={{ transform: `rotateY(${angle}deg)`, transformStyle: 'preserve-3d' }}>
                <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden' }}>
                  <KitFace kit={kit} side="front" svgRef={frontRef} label={`${designTitle}, front`} />
                </div>
                <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
                  <KitFace kit={kit} side="back" svgRef={backRef} label={`${designTitle}, back`} />
                </div>
              </div>
            </div>
            <p className="mt-2 flex items-center justify-center gap-2 text-sm text-mute">
              <RotateCw size={16} /> Drag to turn your kit
            </p>
          </div>
        </section>
      </div>

      {/* Team kit: the matching items in the same design */}
      {sport.products.length > 1 && (
        <section aria-labelledby="team-kit" className="mt-12">
          <h2 id="team-kit" className="text-xl">Team Kit</h2>
          <ul className="mt-3 flex flex-wrap gap-3">
            {sport.products.map((p) => (
              <li key={p.slug}>
                <Link
                  to={kitPath(sport.slug, p.slug, teamDesign(p).slug, colourway.slug)}
                  replace
                  state={{ load: custom }}
                  aria-current={p.slug === product.slug ? 'page' : undefined}
                  className={cx('block w-36 border bg-ink', p.slug === product.slug ? 'border-bone' : 'border-line hover:border-bone')}
                >
                  <KitFace kit={{ ...kit, garment: p.garment, pattern: teamDesign(p).pattern }} className="aspect-[400/440] w-full p-2" label={p.name} />
                  <span className="block truncate bg-[#333] px-1.5 py-1 text-[11px] text-white">{p.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </KitShell>
  )
}

// Shorts and socks have no room for back text.
function hasBackText(garment) {
  return !['shorts', 'socks'].includes(garment)
}

// ─── Locker room ─────────────────────────────────────────

export function LockerRoom() {
  useSeo({ title: 'Locker Room – Kit Builder', description: 'Your saved Mako Sports Kit Builder designs.' })
  const [entries, setEntries] = useState(readLocker)
  const navigate = useNavigate()
  const { confirm, toast } = useDialog()

  async function remove(entry) {
    const yes = await confirm({ title: 'Delete this design?', text: `“${entry.title}” will be removed from your Locker Room. This can't be undone.`, confirmLabel: 'Delete design', danger: true })
    if (!yes) return
    const next = readLocker().filter((e) => e.id !== entry.id)
    if (writeLocker(next)) {
      setEntries(next)
      toast({ title: 'Design deleted', text: `“${entry.title}” was removed from your Locker Room.` })
    }
  }

  const valid = entries.filter((e) => {
    const sport = findSport(e.sport)
    return findProduct(sport, e.product) && findDesign(e.design) && findColourway(e.colourway)
  })

  return (
    <KitShell trail={[{ label: 'Kit Builder', to: '/kit-builder' }, { label: 'Locker Room' }]}>
      <p className="mx-auto -mt-2 mb-10 max-w-2xl text-center text-mute">Your saved designs. They&rsquo;re kept in this browser, on this device only.</p>
      {valid.length === 0 ? (
        <div className="mx-auto max-w-md rounded-xl border border-line p-10 text-center">
          <p className="font-bold">Your Locker Room is empty</p>
          <p className="mt-2 text-sm text-mute">Design a kit and press &ldquo;Save to Locker Room&rdquo; to keep it here.</p>
          <Link to="/kit-builder" className="btn btn-primary mt-6">
            <span>Start designing</span>
          </Link>
        </div>
      ) : (
        <CardGrid>
          {valid.map((e) => {
            const sport = findSport(e.sport)
            const product = findProduct(sport, e.product)
            const design = findDesign(e.design)
            const to = kitPath(e.sport, e.product, e.design, e.colourway)
            return (
              <li key={e.id} className="flex flex-col rounded-xl border border-line">
                <button type="button" onClick={() => navigate(to, { state: { load: e.custom, lockerId: e.id } })} className="group block px-6 pt-8 text-left">
                  <KitFace kit={{ garment: product.garment, pattern: design.pattern, ...e.custom }} className="mx-auto aspect-[400/440] w-full max-w-60 transition-transform duration-500 group-hover:scale-105" label={e.title} />
                  <span className="mt-4 block text-center font-semibold group-hover:text-blaze">{e.title}</span>
                </button>
                <p className="mt-1 text-center text-xs text-mute">Saved {new Date(e.savedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                <div className="mt-auto flex justify-center gap-4 p-4 text-sm">
                  <button type="button" onClick={() => navigate(to, { state: { load: e.custom, lockerId: e.id } })} className="font-semibold underline hover:text-blaze">
                    Open
                  </button>
                  <button type="button" onClick={() => remove(e)} className="inline-flex items-center gap-1 text-mute hover:text-red-600">
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </li>
            )
          })}
        </CardGrid>
      )}
      <p className="mt-10 text-center">
        <Link to="/kit-builder" className="inline-flex items-center gap-2 text-sm font-semibold underline hover:text-blaze">
          <ArrowLeft size={14} /> Back to the Kit Builder
        </Link>
      </p>
    </KitShell>
  )
}
