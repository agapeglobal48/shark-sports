import { useEffect, useState } from 'react'
import { Copy, Mail, Pencil, Plus, ShieldCheck, Trash2, UserPlus } from 'lucide-react'
import { adminApi, call } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { cx } from '../lib/format.js'
import { Button, Card, Field, Input, PageHeader, Spinner, StatusPill, Textarea, useConfirm, useToast } from './ui.jsx'

const dateTime = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export default function Staff() {
  const toast = useToast()
  const [data, setData] = useState(null)
  const [roles, setRoles] = useState(null)

  const load = () =>
    Promise.all([adminApi.staff(), adminApi.roles()])
      .then(([s, r]) => {
        setData(s)
        setRoles(r)
      })
      .catch((e) => toast(e.message, 'error'))
  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!data || !roles) return <Spinner />
  return (
    <>
      <PageHeader title="Staff & roles" subtitle="Who can use the admin, and what each person can do." />
      <div className="space-y-6">
        <Invite roles={roles.roles} emailEnabled={data.emailEnabled} onDone={load} />
        <StaffList staff={data.staff} roles={roles.roles} reload={load} />
        <Roles roles={roles.roles} permissions={roles.permissions} reload={load} />
      </div>
    </>
  )
}

function RolePicker({ roles, value, onChange }) {
  const toggle = (id) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])
  return (
    <div className="flex flex-wrap gap-2">
      {roles.map((r) => (
        <button
          key={r.id}
          type="button"
          aria-pressed={value.includes(r.id)}
          onClick={() => toggle(r.id)}
          title={r.description ?? ''}
          className={cx('rounded-full border px-3 py-1.5 text-xs font-bold transition-colors', value.includes(r.id) ? 'border-blaze bg-blaze text-ink' : 'border-line hover:border-bone/50')}
        >
          {r.name}
        </button>
      ))}
    </div>
  )
}

function InviteLink({ url }) {
  const toast = useToast()
  return (
    <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm">
      <p className="font-bold text-amber-200">Email isn't set up yet, so send this link yourself (it works for 7 days):</p>
      <div className="mt-2 flex gap-2">
        <Input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Invitation link" />
        <Button
          type="button"
          icon={Copy}
          onClick={() =>
            navigator.clipboard
              .writeText(url)
              .then(() => toast('Link copied'))
              .catch(() => toast('Copy failed – select the link and copy it', 'error'))
          }
        >
          Copy
        </Button>
      </div>
    </div>
  )
}

function Invite({ roles, emailEnabled, onDone }) {
  const toast = useToast()
  const [form, setForm] = useState({ name: '', email: '', roleIds: [] })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState(null)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    setLink(null)
    try {
      const res = await adminApi.inviteStaff(form)
      toast(res.emailSent ? `Invitation emailed to ${form.email}` : `${form.name} added`)
      setLink(res.inviteUrl)
      setForm({ name: '', email: '', roleIds: [] })
      onDone()
    } catch (err) {
      setErrors(err.errors || {})
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="Invite a staff member" description={emailEnabled ? 'They get an email with a link to choose their password.' : 'Email is not set up yet: you will get a link to send them yourself.'}>
      <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
        <Field label="Name" error={errors.name}>
          <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} error={errors.name} />
        </Field>
        <Field label="Work email" error={errors.email} hint="Must not already be used for a customer account.">
          <Input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} error={errors.email} />
        </Field>
        <div className="md:col-span-2">
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-mute">Roles</p>
          <RolePicker roles={roles} value={form.roleIds} onChange={(roleIds) => setForm((f) => ({ ...f, roleIds }))} />
          {errors.roleIds && <p className="mt-2 text-xs text-red-400">{errors.roleIds}</p>}
        </div>
        <div className="flex justify-end md:col-span-2">
          <Button type="submit" variant="primary" icon={UserPlus} loading={busy} disabled={!form.name || !form.email || form.roleIds.length === 0}>
            Send invitation
          </Button>
        </div>
      </form>
      {link && <InviteLink url={link} />}
    </Card>
  )
}

function StaffList({ staff, roles, reload }) {
  const { user } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const [editing, setEditing] = useState(null) // { id, roleIds }
  const [link, setLink] = useState(null)

  async function run(fn, success) {
    try {
      await fn()
      if (success) toast(success)
      await reload()
      return true
    } catch (err) {
      toast(err.message, 'error')
      return false
    }
  }

  async function toggleActive(s) {
    if (s.isActive && !(await confirm({ title: `Suspend ${s.name}?`, message: 'They are signed out straight away and cannot log in until reactivated.' }))) return
    run(() => adminApi.updateStaff(s.id, { isActive: !s.isActive }), s.isActive ? 'Suspended' : 'Reactivated')
  }

  async function resetMfa(s) {
    if (!(await confirm({ title: `Reset two-step login for ${s.name}?`, message: 'Use this if they lost their phone. They are signed out, log in with just their password, and can set it up again.' }))) return
    run(() => call.post(`/admin/staff/${s.id}/reset-mfa`), 'Two-step login reset')
  }

  async function resend(s) {
    try {
      const res = await adminApi.resendInvite(s.id)
      toast(res.emailSent ? 'Invitation sent again' : 'New link created')
      setLink(res.inviteUrl)
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  return (
    <Card title="Staff">
      <ul className="divide-y divide-line">
        {staff.map((s) => (
          <li key={s.id} className="py-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block font-bold">
                  {s.name} {s.id === user.id && <span className="text-xs font-normal text-mute">(you)</span>}
                </span>
                <span className="block truncate text-xs text-mute">
                  {s.email} · {s.lastLoginAt ? `last seen ${dateTime.format(new Date(s.lastLoginAt))}` : 'invited, not signed in yet'}
                </span>
              </span>
              <span className="flex flex-wrap gap-1">
                {s.staffRoles.map((r) => (
                  <span key={r.id} className="rounded-full bg-steel px-2.5 py-1 text-[11px] font-bold">
                    {r.name}
                  </span>
                ))}
              </span>
              <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold', s.mfaEnabledAt ? 'bg-emerald-500/15 text-emerald-300' : 'bg-bone/10 text-mute')} title={s.mfaEnabledAt ? 'Uses an authenticator app to log in' : 'Password only'}>
                <ShieldCheck size={12} /> {s.mfaEnabledAt ? '2-step on' : '2-step off'}
              </span>
              <StatusPill active={s.isActive} labels={['Active', 'Suspended']} />
              {s.mfaEnabledAt && s.id !== user.id && (
                <Button size="sm" variant="ghost" onClick={() => resetMfa(s)}>
                  Reset 2-step
                </Button>
              )}
              <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditing({ id: s.id, roleIds: s.staffRoles.map((r) => r.id) })} aria-label={`Change roles for ${s.name}`} />
              {!s.lastLoginAt && <Button size="sm" variant="ghost" icon={Mail} onClick={() => resend(s)} aria-label={`Send ${s.name} a new invitation`} />}
              {s.id !== user.id && (
                <Button size="sm" variant={s.isActive ? 'danger' : 'secondary'} onClick={() => toggleActive(s)}>
                  {s.isActive ? 'Suspend' : 'Reactivate'}
                </Button>
              )}
            </div>
            {editing?.id === s.id && (
              <div className="mt-3 rounded-xl border border-line bg-ink p-4">
                <RolePicker roles={roles} value={editing.roleIds} onChange={(roleIds) => setEditing({ ...editing, roleIds })} />
                <div className="mt-3 flex justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                  <Button size="sm" variant="primary" disabled={!editing.roleIds.length} onClick={async () => (await run(() => adminApi.updateStaff(s.id, { roleIds: editing.roleIds }), 'Roles updated')) && setEditing(null)}>
                    Save roles
                  </Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {link && <InviteLink url={link} />}
    </Card>
  )
}

function Roles({ roles, permissions, reload }) {
  const toast = useToast()
  const confirm = useConfirm()
  const [editing, setEditing] = useState(null) // role or blank

  async function remove(r) {
    if (!(await confirm({ title: `Delete the role “${r.name}”?`, message: 'This cannot be undone.' }))) return
    try {
      await adminApi.deleteRole(r.id)
      toast('Role deleted')
      reload()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  return (
    <Card
      title="Roles"
      description="A role is a set of permissions. Changing a role signs out the people who have it, so the change applies straight away."
      actions={
        <Button icon={Plus} onClick={() => setEditing({ name: '', description: '', permissions: [] })}>
          New role
        </Button>
      }
    >
      {editing && <RoleForm role={editing} permissions={permissions} onDone={() => setEditing(null) || reload()} />}
      <ul className="divide-y divide-line">
        {roles.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start gap-3 py-3">
            <span className="min-w-0 flex-1">
              <span className="block font-bold">
                {r.name} <span className="text-xs font-normal text-mute">· {r.userCount} staff</span>
              </span>
              <span className="block text-xs text-mute">{r.permissions.includes('*') ? 'Everything, including staff and roles' : r.permissions.map((p) => permissions[p] ?? p).join(' · ')}</span>
            </span>
            {!r.isSystem && (
              <>
                <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditing(r)} aria-label={`Edit ${r.name}`} />
                <Button size="sm" variant="ghost" icon={Trash2} onClick={() => remove(r)} aria-label={`Delete ${r.name}`} className="hover:text-red-400" />
              </>
            )}
          </li>
        ))}
      </ul>
    </Card>
  )
}

function RoleForm({ role, permissions, onDone }) {
  const toast = useToast()
  const [form, setForm] = useState({ name: role.name, description: role.description ?? '', permissions: role.permissions })
  const [busy, setBusy] = useState(false)
  const toggle = (p) => setForm((f) => ({ ...f, permissions: f.permissions.includes(p) ? f.permissions.filter((x) => x !== p) : [...f.permissions, p] }))

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      if (role.id) await adminApi.updateRole(role.id, form)
      else await adminApi.createRole(form)
      toast(role.id ? 'Role saved' : 'Role created')
      onDone()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="mb-4 rounded-xl border border-line bg-ink p-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Role name">
          <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} maxLength={40} />
        </Field>
        <Field label="Description">
          <Textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} maxLength={200} className="min-h-11" />
        </Field>
      </div>
      <p className="mb-2 mt-4 text-xs font-bold uppercase tracking-widest text-mute">Permissions</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {Object.entries(permissions).map(([key, label]) => (
          <label key={key} className="flex cursor-pointer items-start gap-2 text-sm">
            <input type="checkbox" checked={form.permissions.includes(key)} onChange={() => toggle(key)} className="mt-1 accent-[var(--color-blaze)]" />
            <span>{label}</span>
          </label>
        ))}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={busy} disabled={!form.name.trim() || !form.permissions.length}>
          {role.id ? 'Save role' : 'Create role'}
        </Button>
      </div>
    </form>
  )
}
