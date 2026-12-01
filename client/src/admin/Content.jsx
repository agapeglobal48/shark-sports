import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, ExternalLink, Pencil, Plus, RotateCcw, Trash2, Upload } from 'lucide-react'
import { HOME_VIDEO } from '../config.js'
import { adminApi } from '../api/client.js'
import { cx } from '../lib/format.js'
import RichText from '../components/RichText.jsx'
import { Button, Card, EmptyState, Field, Input, PageHeader, Select, Spinner, StatusPill, Textarea, Toggle, useConfirm, useToast } from './ui.jsx'

const TABS = [
  ['banners', 'Banners'],
  ['pages', 'Pages'],
  ['links', 'Menus'],
]

export default function Content() {
  const [tab, setTab] = useState('banners')
  return (
    <>
      <PageHeader title="Content" subtitle="Homepage slides, the announcement bar, pages and menu links. Changes show on the site within a minute." />
      <div className="mb-6 flex gap-1 rounded-xl border border-line bg-coal p-1" role="tablist">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cx('flex-1 rounded-lg px-4 py-2 text-sm font-bold transition-colors', tab === id ? 'bg-blaze text-ink' : 'text-bone/70 hover:text-bone')}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'banners' && (
        <>
          <HomeVideo />
          <Banners />
        </>
      )}
      {tab === 'pages' && <Pages />}
      {tab === 'links' && <Menus />}
    </>
  )
}

// Loads a list and gives { items, reload } for one content kind.
function useList(kind, key) {
  const toast = useToast()
  const [items, setItems] = useState(null)
  const reload = () =>
    adminApi
      .content(kind)
      .list()
      .then((d) => setItems(d[key]))
      .catch((e) => toast(e.message, 'error'))
  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return { items, reload }
}

const toLocal = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const fromLocal = (v) => (v ? new Date(v).toISOString() : null)

// ─── Homepage video ──────────────────────────────────────

const MAX_VIDEO_MB = 100

function HomeVideo() {
  const toast = useToast()
  const confirm = useConfirm()
  const [video, setVideo] = useState(undefined)
  const [progress, setProgress] = useState(null)

  useEffect(() => {
    adminApi.homeVideo
      .get()
      .then(setVideo)
      .catch((e) => {
        setVideo(null)
        toast(e.message, 'error')
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function upload(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) return toast(`That video is too big. The limit is ${MAX_VIDEO_MB} MB.`, 'error')
    setProgress(0)
    try {
      setVideo(await adminApi.homeVideo.upload(file, setProgress))
      toast('Homepage video updated. It shows on the site within a minute.')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setProgress(null)
    }
  }

  async function reset() {
    if (!(await confirm({ title: 'Go back to the original video?', message: 'The shark video will show on the homepage again.' }))) return
    try {
      await adminApi.homeVideo.remove()
      setVideo(null)
      toast('The original video is back on the homepage.')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const busy = progress !== null
  return (
    <Card className="mb-6" title="Homepage video" description="The video at the top of the homepage. It plays once, without sound, and stops on its last frame.">
      <div className="grid gap-5 md:grid-cols-[minmax(0,22rem)_1fr] md:items-center">
        <div className="overflow-hidden rounded-xl border border-line bg-ink">
          {video === undefined ? (
            <div className="grid aspect-video place-items-center">
              <Spinner />
            </div>
          ) : (
            <video key={video?.videoUrl ?? 'original'} src={video?.videoUrl ?? HOME_VIDEO.src} poster={video?.imageUrl ?? (video ? undefined : HOME_VIDEO.poster)} className="aspect-video w-full object-cover" muted playsInline controls />
          )}
        </div>
        <div className="space-y-3 text-sm">
          <p className="text-mute">{video ? 'Showing your uploaded video.' : 'Showing the original shark video.'}</p>
          <p className="text-mute">MP4, WebM or MOV, up to {MAX_VIDEO_MB} MB. A wide (landscape) video works best.</p>
          <div className="flex flex-wrap gap-2">
            <label className={cx('inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-blaze px-4 py-2.5 font-bold text-ink transition-colors hover:bg-bone', busy && 'pointer-events-none opacity-50')}>
              <Upload size={16} /> {busy ? `Uploading… ${Math.round(progress * 100)}%` : 'Upload new video'}
              <input type="file" accept="video/mp4,video/webm,video/quicktime" className="sr-only" onChange={upload} disabled={busy} />
            </label>
            {video && (
              <Button variant="ghost" icon={RotateCcw} onClick={reset} disabled={busy}>
                Use the original video
              </Button>
            )}
          </div>
          {busy && (
            <div className="h-1.5 overflow-hidden rounded-full bg-steel" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full bg-blaze transition-[width]" style={{ width: `${progress * 100}%` }} />
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}

// ─── Banners ─────────────────────────────────────────────

const BLANK_BANNER = { placement: 'home-hero', eyebrow: '', title: '', text: '', ctaLabel: '', ctaUrl: '', imageUrl: '', videoUrl: '', sortOrder: 0, status: 'DRAFT', startsAt: '', endsAt: '' }

function bannerState(b) {
  const now = Date.now()
  if (b.status !== 'PUBLISHED') return 'Draft'
  if (b.startsAt && new Date(b.startsAt) > now) return 'Starts later'
  if (b.endsAt && new Date(b.endsAt) <= now) return 'Ended'
  return 'Live'
}

function Banners() {
  const { items, reload } = useList('banners', 'banners')
  const [editing, setEditing] = useState(null)
  const toast = useToast()
  const confirm = useConfirm()

  if (!items) return <Spinner />
  if (editing) return <BannerForm banner={editing} onDone={() => setEditing(null) || reload()} />

  async function remove(b) {
    if (!(await confirm({ title: `Delete “${b.title}”?`, message: 'This cannot be undone.' }))) return
    try {
      await adminApi.content('banners').remove(b.id)
      toast('Banner deleted')
      reload()
    } catch (e) {
      toast(e.message, 'error')
    }
  }

  const groups = [
    ['home-hero', 'Homepage banners', 'Shown as promo cards just under the homepage video. The video, logo and headline stay as they are.'],
    ['announcement', 'Announcement bar', 'The thin bar under the menu. The first live one is shown; otherwise the Kit Builder message.'],
  ]
  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button variant="primary" icon={Plus} onClick={() => setEditing(BLANK_BANNER)}>
          New banner
        </Button>
      </div>
      {groups.map(([placement, title, description]) => {
        const list = items.filter((b) => b.placement === placement)
        return (
          <Card key={placement} title={title} description={description}>
            {list.length === 0 ? (
              <p className="text-sm text-mute">None yet – the site is using its built-in content.</p>
            ) : (
              <ul className="divide-y divide-line">
                {list.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center gap-3 py-3">
                    {b.imageUrl ? <img src={b.imageUrl} alt="" className="h-12 w-20 rounded-lg object-cover" /> : <span className="grid h-12 w-20 place-items-center rounded-lg bg-steel text-[10px] text-mute">{b.videoUrl ? 'Video' : 'No image'}</span>}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{b.title}</span>
                      <span className="block truncate text-xs text-mute">
                        {bannerState(b)}
                        {b.ctaUrl && ` · ${b.ctaUrl}`}
                        {b.endsAt && ` · until ${new Date(b.endsAt).toLocaleDateString('en-GB')}`}
                      </span>
                    </span>
                    <StatusPill active={bannerState(b) === 'Live'} />
                    <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditing(b)} aria-label={`Edit ${b.title}`} />
                    <Button size="sm" variant="ghost" icon={Trash2} onClick={() => remove(b)} aria-label={`Delete ${b.title}`} className="hover:text-red-400" />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )
      })}
    </div>
  )
}

function BannerForm({ banner, onDone }) {
  const isNew = !banner.id
  const [form, setForm] = useState({ ...BLANK_BANNER, ...banner, startsAt: toLocal(banner.startsAt), endsAt: toLocal(banner.endsAt) })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const toast = useToast()
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }))

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    const body = { ...form, startsAt: fromLocal(form.startsAt), endsAt: fromLocal(form.endsAt), sortOrder: Number(form.sortOrder) || 0 }
    for (const k of ['id', 'createdAt', 'updatedAt']) delete body[k]
    try {
      if (isNew) await adminApi.content('banners').create(body)
      else await adminApi.content('banners').update(banner.id, body)
      toast(isNew ? 'Banner created' : 'Banner saved')
      onDone()
    } catch (err) {
      setErrors(err.errors || {})
      toast(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const isHero = form.placement === 'home-hero'
  return (
    <form onSubmit={save} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card title={isNew ? 'New banner' : 'Edit banner'}>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Where">
            <Select value={form.placement} onChange={set('placement')}>
              <option value="home-hero">Homepage banner</option>
              <option value="announcement">Announcement bar</option>
            </Select>
          </Field>
          <Field label="Order" hint="Lower numbers show first.">
            <Input type="number" min="0" value={form.sortOrder} onChange={set('sortOrder')} />
          </Field>
          {isHero && (
            <Field label="Small heading" className="md:col-span-2">
              <Input value={form.eyebrow ?? ''} onChange={set('eyebrow')} maxLength={60} placeholder="e.g. New season" />
            </Field>
          )}
          <Field label={isHero ? 'Heading' : 'Message'} error={errors.title} className="md:col-span-2">
            <Input value={form.title} onChange={set('title')} maxLength={120} error={errors.title} />
          </Field>
          {isHero && (
            <Field label="Text" className="md:col-span-2">
              <Textarea value={form.text ?? ''} onChange={set('text')} maxLength={400} className="min-h-20" />
            </Field>
          )}
          {isHero && (
            <Field label="Button label">
              <Input value={form.ctaLabel ?? ''} onChange={set('ctaLabel')} maxLength={40} placeholder="e.g. Shop now" />
            </Field>
          )}
          <Field label="Link" error={errors.ctaUrl} hint="A page on this site like /kit-builder, or an https:// address.">
            <Input value={form.ctaUrl ?? ''} onChange={set('ctaUrl')} error={errors.ctaUrl} placeholder="/shop" />
          </Field>
          {isHero && (
            <>
              <Field label="Image address" error={errors.imageUrl} hint="https:// link to a wide photo (e.g. from Cloudinary)." className="md:col-span-2">
                <Input value={form.imageUrl ?? ''} onChange={set('imageUrl')} error={errors.imageUrl} />
              </Field>
              <Field label="Video address (optional)" error={errors.videoUrl} hint="Plays instead of the image, muted and looping." className="md:col-span-2">
                <Input value={form.videoUrl ?? ''} onChange={set('videoUrl')} error={errors.videoUrl} />
              </Field>
            </>
          )}
          <Field label="Show from (optional)">
            <Input type="datetime-local" value={form.startsAt} onChange={set('startsAt')} />
          </Field>
          <Field label="Show until (optional)" error={errors._ ?? errors['']}>
            <Input type="datetime-local" value={form.endsAt} onChange={set('endsAt')} />
          </Field>
          <div className="md:col-span-2">
            <Toggle checked={form.status === 'PUBLISHED'} onChange={(on) => set('status')(on ? 'PUBLISHED' : 'DRAFT')} label="Published" description="Drafts are never shown on the site." />
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2 border-t border-line pt-5">
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {isNew ? 'Create banner' : 'Save banner'}
          </Button>
        </div>
      </Card>

      <Card title="Preview">
        {isHero ? (
          <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[#05070b]">
            {form.imageUrl && <img src={form.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" />}
            <div className="absolute inset-0 bg-linear-to-r from-[#05070b] to-transparent" />
            <div className="relative flex h-full flex-col justify-center p-5">
              {form.eyebrow && <p className="text-[9px] font-bold uppercase tracking-[0.3em] text-fin">{form.eyebrow}</p>}
              <p className="mt-1 font-display text-2xl leading-none text-white">{form.title || 'Your heading'}</p>
              {form.text && <p className="mt-2 line-clamp-3 text-[11px] text-white/80">{form.text}</p>}
              {form.ctaLabel && <span className="mt-3 w-fit rounded-full bg-white px-3 py-1 text-[10px] font-bold text-black">{form.ctaLabel}</span>}
            </div>
          </div>
        ) : (
          <p className="rounded-lg border border-line bg-ink px-3 py-2 text-center text-xs">{form.title || 'Your message'} →</p>
        )}
      </Card>
    </form>
  )
}

// ─── Pages ───────────────────────────────────────────────

const BLANK_PAGE = { title: '', slug: '', body: '', metaTitle: '', metaDescription: '', status: 'DRAFT' }

function Pages() {
  const { items, reload } = useList('pages', 'pages')
  const [editing, setEditing] = useState(null)
  const toast = useToast()
  const confirm = useConfirm()

  if (!items) return <Spinner />
  if (editing) return <PageForm page={editing} onDone={() => setEditing(null) || reload()} />

  async function remove(p) {
    if (!(await confirm({ title: `Delete “${p.title}”?`, message: 'Links to this page will stop working.' }))) return
    try {
      await adminApi.content('pages').remove(p.id)
      toast('Page deleted')
      reload()
    } catch (e) {
      toast(e.message, 'error')
    }
  }

  return (
    <Card
      title="Pages"
      description="Simple pages such as About us. Each one is shown at /p/its-address. Add it to a menu under Menus."
      actions={
        <Button variant="primary" icon={Plus} onClick={() => setEditing(BLANK_PAGE)}>
          New page
        </Button>
      }
    >
      {items.length === 0 ? (
        <EmptyState title="No pages yet" text="Create a page, then link to it from the header or footer." />
      ) : (
        <ul className="divide-y divide-line">
          {items.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{p.title}</span>
                <span className="block text-xs text-mute">/p/{p.slug}</span>
              </span>
              <StatusPill active={p.status === 'PUBLISHED'} />
              {p.status === 'PUBLISHED' && (
                <a href={`/p/${p.slug}`} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-mute hover:text-bone" aria-label={`View ${p.title}`}>
                  <ExternalLink size={15} />
                </a>
              )}
              <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditing(p)} aria-label={`Edit ${p.title}`} />
              <Button size="sm" variant="ghost" icon={Trash2} onClick={() => remove(p)} aria-label={`Delete ${p.title}`} className="hover:text-red-400" />
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function PageForm({ page, onDone }) {
  const isNew = !page.id
  const [form, setForm] = useState({ ...BLANK_PAGE, ...page, metaTitle: page.metaTitle ?? '', metaDescription: page.metaDescription ?? '' })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const toast = useToast()
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }))

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    const body = { title: form.title, body: form.body, metaTitle: form.metaTitle || null, metaDescription: form.metaDescription || null, status: form.status, ...(form.slug && { slug: form.slug }) }
    try {
      if (isNew) await adminApi.content('pages').create(body)
      else await adminApi.content('pages').update(page.id, body)
      toast(isNew ? 'Page created' : 'Page saved')
      onDone()
    } catch (err) {
      setErrors(err.errors || {})
      toast(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-6 xl:grid-cols-2">
      <Card title={isNew ? 'New page' : 'Edit page'}>
        <div className="grid gap-4">
          <Field label="Title" error={errors.title}>
            <Input value={form.title} onChange={set('title')} maxLength={120} error={errors.title} />
          </Field>
          <Field label="Address" error={errors.slug} hint={`Shown at /p/${form.slug || '(made from the title)'} – a–z, 0–9 and dashes.`}>
            <Input value={form.slug} onChange={set('slug')} error={errors.slug} placeholder="about-us" />
          </Field>
          <Field label="Text" hint="## Heading · ### Smaller heading · - list item · **bold** · [link text](/a-page). Blank line = new paragraph.">
            <Textarea value={form.body} onChange={set('body')} className="min-h-72 font-mono text-xs" />
          </Field>
          <details className="rounded-xl border border-line p-4">
            <summary className="cursor-pointer text-sm font-bold">Search engines (SEO)</summary>
            <div className="mt-4 grid gap-4">
              <Field label="SEO title">
                <Input value={form.metaTitle} onChange={set('metaTitle')} maxLength={70} />
              </Field>
              <Field label="SEO description">
                <Textarea value={form.metaDescription} onChange={set('metaDescription')} maxLength={160} className="min-h-20" />
              </Field>
            </div>
          </details>
          <Toggle checked={form.status === 'PUBLISHED'} onChange={(on) => set('status')(on ? 'PUBLISHED' : 'DRAFT')} label="Published" description="Drafts can't be seen on the site." />
        </div>
        <div className="mt-6 flex justify-end gap-2 border-t border-line pt-5">
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {isNew ? 'Create page' : 'Save page'}
          </Button>
        </div>
      </Card>
      <Card title="Preview">
        <h2 className="font-display text-4xl uppercase">{form.title || 'Page title'}</h2>
        <div className="mt-4">
          <RichText text={form.body} />
        </div>
      </Card>
    </form>
  )
}

// ─── Menus ───────────────────────────────────────────────

const MENU_INFO = {
  header: ['Header', 'Links in the main menu, after Products and Kit Builder. Empty = Club Shop, Size Guide, Care, Help.'],
  'footer-information': ['Footer: Information', 'Empty = the built-in Information links.'],
  'footer-services': ['Footer: Customer Services', 'Empty = Help centre, Delivery, Returns and Contact.'],
  'footer-legal': ['Footer: Legal', 'Empty = Terms, Privacy and Cookies.'],
}

function Menus() {
  const { items, reload } = useList('links', 'links')
  if (!items) return <Spinner />
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {Object.entries(MENU_INFO).map(([menu, [title, description]]) => (
        <MenuCard key={menu} menu={menu} title={title} description={description} links={items.filter((l) => l.menu === menu)} reload={reload} />
      ))}
    </div>
  )
}

function MenuCard({ menu, title, description, links, reload }) {
  const toast = useToast()
  const [draft, setDraft] = useState({ label: '', url: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const crud = adminApi.content('links')

  async function run(fn) {
    setBusy(true)
    try {
      await fn()
      await reload()
      return true
    } catch (err) {
      setErrors(err.errors || {})
      toast(err.message, 'error')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function add(e) {
    e.preventDefault()
    setErrors({})
    if (await run(() => crud.create({ menu, label: draft.label, url: draft.url, sortOrder: links.length }))) setDraft({ label: '', url: '' })
  }

  async function move(i, dir) {
    const list = [...links]
    const j = i + dir
    ;[list[i], list[j]] = [list[j], list[i]]
    await run(() => Promise.all(list.map((l, k) => (l.sortOrder !== k ? crud.update(l.id, { sortOrder: k }) : null))))
  }

  return (
    <Card title={title} description={description}>
      <ul className="divide-y divide-line">
        {links.map((l, i) => (
          <li key={l.id} className="flex items-center gap-2 py-2.5">
            <span className="min-w-0 flex-1">
              <span className={cx('block truncate font-bold', !l.isVisible && 'text-mute line-through')}>{l.label}</span>
              <span className="block truncate text-xs text-mute">{l.url}</span>
            </span>
            <Toggle checked={l.isVisible} onChange={() => run(() => crud.update(l.id, { isVisible: !l.isVisible }))} />
            <Button size="sm" variant="ghost" icon={ArrowUp} disabled={i === 0 || busy} onClick={() => move(i, -1)} aria-label="Move up" />
            <Button size="sm" variant="ghost" icon={ArrowDown} disabled={i === links.length - 1 || busy} onClick={() => move(i, 1)} aria-label="Move down" />
            <Button size="sm" variant="ghost" icon={Trash2} onClick={() => run(() => crud.remove(l.id))} aria-label={`Delete ${l.label}`} className="hover:text-red-400" />
          </li>
        ))}
        {links.length === 0 && <li className="py-3 text-sm text-mute">Using the built-in links.</li>}
      </ul>
      <form onSubmit={add} className="mt-4 grid gap-2 border-t border-line pt-4 sm:grid-cols-[1fr_1fr_auto]">
        <Input value={draft.label} onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))} placeholder="Label" aria-label="Link label" maxLength={40} error={errors.label} />
        <Input value={draft.url} onChange={(e) => setDraft((d) => ({ ...d, url: e.target.value }))} placeholder="/p/about-us" aria-label="Link address" error={errors.url} />
        <Button type="submit" variant="primary" icon={Plus} loading={busy} disabled={!draft.label.trim() || !draft.url.trim()}>
          Add
        </Button>
        {(errors.url || errors.label) && <p className="text-xs text-red-400 sm:col-span-3">{errors.url || errors.label}</p>}
      </form>
    </Card>
  )
}
