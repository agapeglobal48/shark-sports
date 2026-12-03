import { useState } from 'react'
import { CheckCircle2, CircleDashed, RefreshCw, Send, XCircle } from 'lucide-react'
import { call } from '../api/client.js'
import { useResource } from '../hooks/useResource.js'
import { useAuth } from '../context/AuthContext.jsx'
import { cx } from '../lib/format.js'
import TwoStepSetup from '../components/TwoStepSetup.jsx'
import { Button, Card, Field, Input, PageHeader, Spinner, Textarea, Toggle, useToast } from './ui.jsx'

// Admin → Settings: store details, VAT, operations, security, email wording and integrations.
// API keys aren't shown or edited here; they're set as environment variables on the server.

const TABS = [
  ['store', 'Store'],
  ['tax', 'VAT'],
  ['operations', 'Operations'],
  ['security', 'Security'],
  ['emails', 'Emails'],
  ['integrations', 'Integrations'],
]
const firstError = (err) => Object.values(err.errors ?? {}).find((v) => typeof v === 'string') ?? err.message

export default function Settings() {
  const [tab, setTab] = useState('store')
  const { data, reload } = useResource(() => call.get('/admin/settings'))

  return (
    <>
      <PageHeader title="Settings" subtitle="How the store runs. Changes take effect within a minute and are recorded in the audit log." />
      <div className="mb-6 flex flex-wrap gap-1 rounded-xl border border-line bg-coal p-1" role="tablist">
        {TABS.map(([v, label]) => (
          <button key={v} type="button" role="tab" aria-selected={tab === v} onClick={() => setTab(v)} className={cx('rounded-lg px-3 py-1.5 text-sm font-bold', tab === v ? 'bg-blaze text-ink' : 'text-bone/70 hover:text-bone')}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'emails' ? (
        <EmailTemplates />
      ) : tab === 'integrations' ? (
        <Integrations />
      ) : !data ? (
        <Spinner />
      ) : (
        <GroupForm key={tab} group={tab} initial={data.settings[tab]} onSaved={reload} />
      )}
    </>
  )
}

const GROUP_FIELDS = {
  store: {
    title: 'Store details',
    description: 'Printed on invoices, packing slips and quotes.',
    fields: [
      ['name', 'Store name'],
      ['legalName', 'Legal business name', 'e.g. Mako Sports Ltd'],
      ['companyNumber', 'Company number'],
      ['email', 'Customer service email'],
      ['phone', 'Phone'],
      ['address', 'Business address', null, 'textarea'],
    ],
  },
  tax: {
    title: 'VAT',
    description: 'Prices on the site always include VAT. When you are VAT registered, invoices and receipts show the VAT part of each order.',
    fields: [
      ['vatRegistered', 'VAT registered', 'Show VAT on invoices and receipts', 'toggle'],
      ['vatRate', 'VAT rate (%)', 'Standard UK rate is 20%', 'number'],
      ['vatNumber', 'VAT number', 'e.g. GB123456789'],
    ],
  },
  operations: {
    title: 'Operations',
    fields: [
      ['lowStockThreshold', 'Low stock alert at', 'Sizes with this many or fewer left are flagged on the dashboard', 'number'],
      ['returnWindowDays', 'Return window (days)', 'How long after dispatch customers can request a return online. 0 = no limit', 'number'],
      ['reservationMinutes', 'Hold stock during checkout (minutes)', 'Items are held while a shopper pays, then released if they leave. Minimum 30 (Stripe)', 'number'],
      ['orderPrefix', 'Order number prefix', 'Letters before new order numbers, e.g. SS → SS-7K2M9Q'],
    ],
  },
  security: {
    title: 'Staff security',
    fields: [['requireStaffMfa', 'Require two-step login for staff', 'Staff without an authenticator app set up are asked to add one before they can use the admin', 'toggle']],
  },
}

function GroupForm({ group, initial, onSaved }) {
  const toast = useToast()
  const { user } = useAuth()
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const spec = GROUP_FIELDS[group]

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    try {
      await call.put(`/admin/settings/${group}`, form)
      toast('Settings saved')
      onSaved()
    } catch (err) {
      setErrors(err.errors ?? {})
      toast(firstError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card title={spec.title} description={spec.description}>
        <form onSubmit={save} className="grid max-w-3xl gap-4 sm:grid-cols-2">
          {spec.fields.map(([key, label, hint, type]) =>
            type === 'toggle' ? (
              <div key={key} className="sm:col-span-2">
                <Toggle checked={Boolean(form[key])} onChange={(v) => setForm((f) => ({ ...f, [key]: v }))} label={label} description={hint} />
                {errors[key] && <p className="mt-1 text-xs text-red-400">{errors[key]}</p>}
              </div>
            ) : (
              <Field key={key} label={label} hint={hint} error={errors[key]} className={type === 'textarea' ? 'sm:col-span-2' : undefined}>
                {type === 'textarea' ? (
                  <Textarea value={form[key] ?? ''} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} className="min-h-20" />
                ) : (
                  <Input type={type === 'number' ? 'number' : 'text'} value={form[key] ?? ''} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} error={errors[key]} />
                )}
              </Field>
            ),
          )}
          <div className="sm:col-span-2">
            <Button type="submit" variant="primary" loading={busy}>
              Save
            </Button>
          </div>
        </form>
      </Card>
      {group === 'security' && (
        <Card title="Your two-step login" description={`For ${user.email}. Turn it on before requiring it for everyone. Staff who lose their phone can be reset from Staff & roles.`}>
          <div className="max-w-md">
            <TwoStepSetup />
          </div>
        </Card>
      )}
    </div>
  )
}

function EmailTemplates() {
  const { data, reload } = useResource(() => call.get('/admin/email-templates'))
  const toast = useToast()
  const [open, setOpen] = useState(null)
  const [busy, setBusy] = useState(false)

  if (!data) return <Spinner />

  async function testEmail() {
    setBusy(true)
    try {
      const r = await call.post('/admin/settings/test-email')
      toast(`Test email sent to ${r.to}`)
    } catch (err) {
      toast(firstError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card
        title="Customer emails"
        description="Turn emails off, or change their subject, heading and opening line. Leave a box empty to keep the built-in wording. Order details are always included below your text."
        actions={
          <Button size="sm" icon={Send} loading={busy} onClick={testEmail}>
            Send me a test
          </Button>
        }
      >
        {!data.emailEnabled && (
          <p className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm">Emails aren't being sent yet: add RESEND_API_KEY and EMAIL_FROM on the server (see Integrations).</p>
        )}
        <ul className="divide-y divide-line">
          {data.templates.map((t) => (
            <li key={t.key} className="py-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-bold">{t.label}</span>
                {!t.enabled && <span className="rounded-full bg-bone/10 px-2 py-0.5 text-[11px] font-bold uppercase text-mute">Off</span>}
                {(t.subject || t.heading || t.intro) && <span className="rounded-full bg-blaze/15 px-2 py-0.5 text-[11px] font-bold uppercase text-blaze">Customised</span>}
                <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setOpen(open === t.key ? null : t.key)}>
                  {open === t.key ? 'Close' : 'Edit'}
                </Button>
              </div>
              {open === t.key && (
                <TemplateForm
                  template={t}
                  onSaved={() => {
                    setOpen(null)
                    reload()
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}

function TemplateForm({ template, onSaved }) {
  const toast = useToast()
  const [form, setForm] = useState({ enabled: template.enabled, subject: template.subject, heading: template.heading, intro: template.intro })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await call.put(`/admin/email-templates/${template.key}`, form)
      toast('Email saved')
      onSaved()
    } catch (err) {
      toast(firstError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="mt-4 grid max-w-3xl gap-4 rounded-xl border border-line bg-ink p-4">
      <Toggle checked={form.enabled} onChange={(v) => setForm((f) => ({ ...f, enabled: v }))} label="Send this email" />
      <Field label="Subject" hint="Empty = built-in subject">
        <Input value={form.subject} onChange={set('subject')} maxLength={150} />
      </Field>
      <Field label="Heading" hint="Empty = built-in heading">
        <Input value={form.heading} onChange={set('heading')} maxLength={150} />
      </Field>
      <Field label="Opening paragraph" hint="Added above the built-in text">
        <Textarea value={form.intro} onChange={set('intro')} maxLength={1000} className="min-h-20" />
      </Field>
      <p className="text-xs text-mute">
        You can use: {template.vars.map((v) => `{${v}}`).join(', ')}
      </p>
      <div>
        <Button type="submit" variant="primary" loading={busy}>
          Save email
        </Button>
      </div>
    </form>
  )
}

function Integrations() {
  const { data, loading, reload } = useResource(() => call.get('/admin/integrations'))
  if (!data) return <Spinner />
  return (
    <Card
      title="Integrations"
      description="Keys are stored as environment variables on the server (Railway → Variables), never in the database. This page only shows whether each one is set and working."
      actions={
        <Button size="sm" variant="ghost" icon={RefreshCw} loading={loading} onClick={reload}>
          Check again
        </Button>
      }
    >
      <ul className="divide-y divide-line">
        {data.integrations.map((i) => {
          const state = !i.configured ? 'off' : i.ok === false ? 'error' : 'ok'
          const Icon = state === 'ok' ? CheckCircle2 : state === 'error' ? XCircle : CircleDashed
          return (
            <li key={i.key} className="flex flex-wrap items-start gap-3 py-3 text-sm">
              <Icon size={18} className={cx('mt-0.5 shrink-0', state === 'ok' ? 'text-emerald-400' : state === 'error' ? 'text-red-400' : 'text-mute')} />
              <div className="min-w-0 flex-1">
                <p className="font-bold">
                  {i.name}
                  {i.mode && <span className="ml-2 rounded-full bg-bone/10 px-2 py-0.5 text-[11px] uppercase">{i.mode} mode</span>}
                </p>
                <p className="text-mute">
                  {state === 'off' ? `Not set up${i.optional ? ' (optional)' : ''}` : state === 'error' ? `Set up, but not working: ${i.error}` : i.detail ?? 'Set up'}
                  {i.ms != null && state !== 'off' && ` · ${i.ms} ms`}
                </p>
                {i.env && <p className="mt-0.5 font-mono text-xs text-mute/80">{i.env.join(', ')}</p>}
                {i.note && <p className="text-xs text-mute">{i.note}</p>}
              </div>
            </li>
          )
        })}
      </ul>
      <p className="mt-4 text-xs text-mute">
        Site address: {data.site.clientUrl ?? 'not set (CLIENT_URL)'} · {data.site.nodeEnv}
      </p>
    </Card>
  )
}
