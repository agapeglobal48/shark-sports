import { useState } from 'react'
import { ShieldCheck, ShieldOff } from 'lucide-react'
import { api } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

// Turn two-step login (authenticator app) on or off for the signed-in account.
// Steps: start → scan the QR code → type a code to confirm → save the recovery codes.
export default function TwoStepSetup({ onEnabled }) {
  const { user, refresh } = useAuth()
  const [setup, setSetup] = useState(null) // { qrDataUrl, secret }
  const [codes, setCodes] = useState(null) // recovery codes, shown once
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [disabling, setDisabling] = useState(false)
  const [state, setState] = useState({ busy: false, error: '' })

  const run = async (fn) => {
    setState({ busy: true, error: '' })
    try {
      await fn()
      setState({ busy: false, error: '' })
    } catch (err) {
      setState({ busy: false, error: Object.values(err.errors ?? {})[0] || err.message })
    }
  }

  if (codes) {
    return (
      <div className="space-y-4">
        <p className="flex items-center gap-2 font-bold text-emerald-300">
          <ShieldCheck size={18} /> Two-step login is on
        </p>
        <p className="text-sm text-mute">
          Save these recovery codes somewhere safe (a password manager is ideal). If you lose your phone, each code lets you sign in once. They won't be shown again.
        </p>
        <ul className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-ink p-4 font-mono text-sm">
          {codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => navigator.clipboard?.writeText(codes.join('\n'))}>
            <span>Copy codes</span>
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              setCodes(null)
              await refresh()
              onEnabled?.()
            }}
          >
            <span>I've saved them</span>
          </button>
        </div>
      </div>
    )
  }

  if (user?.mfaEnabled) {
    return (
      <div className="space-y-3">
        <p className="flex items-center gap-2 font-bold text-emerald-300">
          <ShieldCheck size={18} /> Two-step login is on
        </p>
        <p className="text-sm text-mute">You'll be asked for a code from your authenticator app each time you log in.</p>
        {!disabling ? (
          <button type="button" className="text-sm font-bold text-mute hover:text-bone" onClick={() => setDisabling(true)}>
            Turn off two-step login
          </button>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              run(async () => {
                await api.mfaDisable(password, code)
                setDisabling(false)
                setPassword('')
                setCode('')
                await refresh()
              })
            }}
          >
            <input className="input" type="password" autoComplete="current-password" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <input className="input" inputMode="numeric" autoComplete="one-time-code" placeholder="Code from your app (or a recovery code)" value={code} onChange={(e) => setCode(e.target.value)} />
            {state.error && <p className="text-sm text-blaze">{state.error}</p>}
            <div className="flex gap-2">
              <button className="btn btn-ghost" disabled={state.busy}>
                <span className="flex items-center gap-2">
                  <ShieldOff size={16} /> Turn off
                </span>
              </button>
              <button type="button" className="text-sm text-mute hover:text-bone" onClick={() => setDisabling(false)}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    )
  }

  if (!setup) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-mute">
          Protect your account with a code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password and others) as well as your password.
        </p>
        {state.error && <p className="text-sm text-blaze">{state.error}</p>}
        <button type="button" className="btn btn-primary" disabled={state.busy} onClick={() => run(async () => setSetup(await api.mfaSetup()))}>
          <span className="flex items-center gap-2">
            <ShieldCheck size={16} /> Set up two-step login
          </span>
        </button>
      </div>
    )
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        run(async () => {
          const d = await api.mfaEnable(code)
          setCodes(d.recoveryCodes)
          setSetup(null)
          setCode('')
        })
      }}
    >
      <p className="text-sm text-mute">1. Scan this QR code with your authenticator app.</p>
      <img src={setup.qrDataUrl} alt="QR code for your authenticator app" width={180} height={180} className="rounded-lg bg-white p-2" />
      <p className="text-xs text-mute">
        Can't scan it? Enter this key instead: <code className="break-all font-mono text-bone">{setup.secret.replace(/(.{4})/g, '$1 ').trim()}</code>
      </p>
      <p className="text-sm text-mute">2. Enter the 6-digit code the app shows.</p>
      <input
        className="input max-w-[12rem] text-center font-mono text-lg tracking-[0.3em]"
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="123456"
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
      />
      {state.error && <p className="text-sm text-blaze">{state.error}</p>}
      <div className="flex gap-2">
        <button className="btn btn-primary" disabled={state.busy || code.length !== 6}>
          <span>Turn on</span>
        </button>
        <button type="button" className="text-sm text-mute hover:text-bone" onClick={() => setSetup(null)}>
          Cancel
        </button>
      </div>
    </form>
  )
}
