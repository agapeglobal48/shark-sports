import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check } from 'lucide-react'
import { call } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { Field, Notice } from './StoreUI.jsx'

const TOPICS = ['An order', 'Sizing', 'Returns or refunds', 'Custom kit or club shop', 'Something else']

export function ContactForm() {
  const { user } = useAuth()
  // name/email stay null until typed in, so they show the logged-in user's details once known.
  const [form, setForm] = useState({ name: null, email: null, topic: '', orderNumber: '', message: '', consent: false, website: '' })
  const [errors, setErrors] = useState({})
  const [state, setState] = useState({ busy: false, done: '', error: '' })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  async function submit(e) {
    e.preventDefault()
    setState({ busy: true, done: '', error: '' })
    setErrors({})
    try {
      const { message } = await call.post('/enquiries', { ...form, name: form.name ?? user?.name ?? '', email: form.email ?? user?.email ?? '', orderNumber: form.orderNumber || undefined })
      setState({ busy: false, done: message, error: '' })
    } catch (err) {
      setErrors(err.errors ?? {})
      // The form keeps everything typed so nothing has to be re-entered.
      setState({ busy: false, done: '', error: Object.keys(err.errors ?? {}).length ? '' : err.message })
    }
  }

  if (state.done) {
    return (
      <Notice tone="success">
        <span className="flex items-center gap-2">
          <Check size={16} /> {state.done} We've also emailed you a copy.
        </span>
      </Notice>
    )
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label="Your name" error={errors.name}>
        <input className="input" value={form.name ?? user?.name ?? ''} onChange={set('name')} autoComplete="name" />
      </Field>
      <Field label="Email" error={errors.email}>
        <input className="input" type="email" value={form.email ?? user?.email ?? ''} onChange={set('email')} autoComplete="email" />
      </Field>
      <Field label="What's it about?" error={errors.topic}>
        <select className="input" value={form.topic} onChange={set('topic')}>
          <option value="">Choose…</option>
          {TOPICS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </Field>
      <Field label="Order number (optional)" hint="Starts with SS-">
        <input className="input uppercase" value={form.orderNumber} onChange={set('orderNumber')} maxLength={20} />
      </Field>
      <Field label="Message" error={errors.message} className="sm:col-span-2">
        <textarea className="input min-h-36" value={form.message} onChange={set('message')} maxLength={3000} />
      </Field>
      {/* Hidden from people; bots fill it in. */}
      <input type="text" name="website" value={form.website} onChange={set('website')} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <label className="flex items-start gap-3 text-sm sm:col-span-2">
        <input type="checkbox" checked={form.consent} onChange={set('consent')} className="mt-1 accent-[var(--color-blaze)]" />
        <span>
          I agree to Mako Sports using these details to reply to my message, as explained in the{' '}
          <Link to="/privacy" className="font-bold underline">
            privacy policy
          </Link>
          .
        </span>
      </label>
      {errors.consent && <p className="text-sm text-blaze sm:col-span-2">{errors.consent}</p>}
      {state.error && (
        <div className="sm:col-span-2">
          <Notice tone="error">{state.error}</Notice>
        </div>
      )}
      <div className="sm:col-span-2">
        <button type="submit" className="btn btn-primary" disabled={state.busy}>
          <span className="flex items-center gap-2">
            {state.busy ? 'Sending…' : 'Send message'} <ArrowRight size={16} />
          </span>
        </button>
      </div>
    </form>
  )
}

export function NewsletterForm() {
  const [email, setEmail] = useState('')
  const [consent, setConsent] = useState(false)
  const [state, setState] = useState({ busy: false, message: '', error: false })

  async function submit(e) {
    e.preventDefault()
    setState({ busy: true, message: '', error: false })
    try {
      const { message } = await call.post('/newsletter', { email, consent })
      setState({ busy: false, message, error: false })
      setEmail('')
    } catch (err) {
      // Only report success when the server has saved it.
      setState({ busy: false, message: Object.values(err.errors ?? {})[0] ?? err.message, error: true })
    }
  }

  return (
    <form onSubmit={submit} className="max-w-sm" noValidate>
      <div className="flex gap-2">
        <input className="input !py-2.5" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" aria-label="Email address for the newsletter" autoComplete="email" />
        <button type="submit" disabled={state.busy} className="grid w-12 shrink-0 place-items-center rounded-xl bg-blaze text-ink disabled:opacity-50" aria-label="Subscribe">
          <ArrowRight size={18} />
        </button>
      </div>
      <label className="mt-2 flex items-start gap-2 text-xs text-mute">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 accent-[var(--color-blaze)]" />
        <span>Email me about new kit and offers. Unsubscribe any time.</span>
      </label>
      {state.message && (
        <p role="status" className={`mt-2 text-sm ${state.error ? 'text-blaze' : 'text-emerald-300'}`}>
          {state.message}
        </p>
      )}
    </form>
  )
}
