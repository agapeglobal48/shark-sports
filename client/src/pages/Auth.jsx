import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { useSeo } from '../hooks/useSeo.js'
import { ArrowRight, Check, Eye, EyeOff, Loader2, MailCheck } from 'lucide-react'
import { HOME_VIDEO } from '../config.js'
import { api } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { SplitLines } from '../components/motion.jsx'

export function Login() {
  return <AuthPage mode="login" />
}

export function Register() {
  return <AuthPage mode="register" />
}

// Shared layout: video on the left (desktop), form on the right.
// The whole video shows across the top of the panel and fades into the page at its edges.
const LOGIN_MEDIA = 'absolute inset-x-0 top-[10%] aspect-video w-full object-cover [mask-image:linear-gradient(to_bottom,transparent,black_12%,black_78%,transparent)]'

function AuthShell({ headline, eyebrow, title, intro, children }) {
  const [stillOnly, setStillOnly] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-linear-to-b from-[#031a33] to-ink lg:block">
        {/* The Mako logo video: plays once and stops on the logo */}
        {stillOnly ? (
          <img src={HOME_VIDEO.poster} alt="" className={LOGIN_MEDIA} />
        ) : (
          <video src={HOME_VIDEO.src} poster={HOME_VIDEO.poster} autoPlay muted playsInline aria-hidden onError={() => setStillOnly(true)} className={LOGIN_MEDIA} />
        )}
        <div className="relative flex h-full flex-col justify-end p-14 pb-20">
          <h2 className="font-display text-8xl uppercase leading-[0.88]">
            <SplitLines lines={headline} delay={0.2} />
          </h2>
        </div>
      </div>

      <div className="flex items-center justify-center px-4 pb-16 pt-28 sm:px-6">
        <motion.div className="w-full max-w-md" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}>
          <p className="eyebrow mb-3">{eyebrow}</p>
          <h1 className="font-display text-5xl uppercase md:text-6xl">{title}</h1>
          {intro && <div className="mt-3 text-mute">{intro}</div>}
          {children}
        </motion.div>
      </div>
    </div>
  )
}

function Alert({ children, tone = 'error' }) {
  return (
    <motion.p
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      role={tone === 'error' ? 'alert' : 'status'}
      className={tone === 'error' ? 'rounded-xl border border-blaze/40 bg-blaze/10 px-4 py-3 text-sm text-blaze' : 'rounded-xl border border-emerald-400/40 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-300'}
    >
      {children}
    </motion.p>
  )
}

function SubmitButton({ busy, children }) {
  return (
    <button type="submit" disabled={busy} className="btn btn-primary group w-full">
      {busy ? (
        <Loader2 size={18} className="animate-spin" />
      ) : (
        <span className="flex items-center gap-2">
          {children}
          <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
        </span>
      )}
    </button>
  )
}

/** Second login step: the 6-digit code from an authenticator app, or a recovery code. */
export function MfaStep({ ticket, onDone, onCancel }) {
  const { loginMfa } = useAuth()
  const [code, setCode] = useState('')
  const [useRecovery, setUseRecovery] = useState(false)
  const [state, setState] = useState({ busy: false, error: '' })

  async function submit(e) {
    e.preventDefault()
    setState({ busy: true, error: '' })
    try {
      const d = await loginMfa(ticket, code)
      onDone(d)
    } catch (err) {
      setState({ busy: false, error: err.errors?.code || err.message })
    }
  }

  return (
    <form onSubmit={submit} className="mt-10 space-y-5" noValidate>
      <p className="text-sm text-mute">
        {useRecovery ? 'Enter one of the recovery codes you saved when you set up two-step login. Each code works once.' : 'Open your authenticator app and enter the 6-digit code for Mako Sports.'}
      </p>
      <Field
        label={useRecovery ? 'Recovery code' : 'Code'}
        inputMode={useRecovery ? 'text' : 'numeric'}
        autoComplete="one-time-code"
        autoFocus
        value={code}
        onChange={(e) => setCode(useRecovery ? e.target.value.toUpperCase() : e.target.value.replace(/\D/g, '').slice(0, 6))}
        placeholder={useRecovery ? 'XXXX-XXXX' : '123456'}
      />
      {state.error && <Alert>{state.error}</Alert>}
      <SubmitButton busy={state.busy}>Verify</SubmitButton>
      <div className="flex justify-between text-sm">
        <button type="button" className="text-mute hover:text-bone" onClick={() => (setUseRecovery((r) => !r), setCode(''))}>
          {useRecovery ? 'Use the app code instead' : 'Lost your phone? Use a recovery code'}
        </button>
        {onCancel && (
          <button type="button" className="text-mute hover:text-bone" onClick={onCancel}>
            Start again
          </button>
        )}
      </div>
    </form>
  )
}

function AuthPage({ mode }) {
  const isLogin = mode === 'login'
  const { user, ready, login, register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo = location.state?.from || '/account'

  const [form, setForm] = useState({ name: '', email: '', password: '', acceptTerms: false, marketingConsent: false })
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPw, setShowPw] = useState(false)
  const [mfaTicket, setMfaTicket] = useState(null)

  useSeo({ title: isLogin ? 'Log in' : 'Create account', noindex: true })

  if (ready && user) return <Navigate to={redirectTo} replace />

  if (mfaTicket) {
    return (
      <AuthShell headline={['One more', <span key="s" className="text-blaze">step.</span>]} eyebrow="Two-step login" title="Enter your code">
        <MfaStep ticket={mfaTicket} onDone={() => navigate(redirectTo, { replace: true })} onCancel={() => setMfaTicket(null)} />
      </AuthShell>
    )
  }

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
    setErrors((er) => ({ ...er, [k]: undefined }))
  }

  async function submit(e) {
    e.preventDefault()
    if (!isLogin && !form.acceptTerms) return setErrors({ acceptTerms: 'Please accept the terms and privacy policy' })
    setBusy(true)
    setMessage('')
    setErrors({})
    try {
      if (isLogin) {
        const d = await login(form.email, form.password)
        if (d.mfaRequired) return setMfaTicket(d.mfaTicket)
      } else await register(form)
      navigate(redirectTo, { replace: true })
    } catch (err) {
      setErrors(err.errors || {})
      setMessage(Object.keys(err.errors || {}).length ? '' : err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      headline={isLogin ? ['Welcome', <span key="b" className="text-blaze">back.</span>] : ['Join the', <span key="p" className="text-blaze">pack.</span>]}
      eyebrow={isLogin ? 'Log in' : 'Create account'}
      title={isLogin ? 'Good to see you' : 'Get started'}
      intro={
        <>
          {isLogin ? 'New here? ' : 'Already have an account? '}
          <Link to={isLogin ? '/register' : '/login'} state={location.state} className="link-sweep font-bold text-bone">
            {isLogin ? 'Create an account' : 'Log in'}
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="mt-10 space-y-5" noValidate>
        {!isLogin && <Field label="Full name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} />}
        <Field label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
        <Field
          label="Password"
          type={showPw ? 'text' : 'password'}
          autoComplete={isLogin ? 'current-password' : 'new-password'}
          value={form.password}
          onChange={set('password')}
          error={errors.password}
          hint={!isLogin && 'At least 8 characters, with a letter and a number.'}
          suffix={<ShowPassword shown={showPw} toggle={() => setShowPw((s) => !s)} />}
        />
        {isLogin && (
          <p className="-mt-2 text-right text-sm">
            <Link to="/forgot-password" className="text-mute hover:text-bone">
              Forgot password?
            </Link>
          </p>
        )}

        {!isLogin && (
          <div className="space-y-3">
            <Checkbox checked={form.acceptTerms} onChange={set('acceptTerms')} error={errors.acceptTerms}>
              I agree to the{' '}
              <Link to="/terms" target="_blank" className="font-bold text-bone underline">
                terms of sale
              </Link>{' '}
              and{' '}
              <Link to="/privacy" target="_blank" className="font-bold text-bone underline">
                privacy policy
              </Link>
              . <span className="text-mute">(required)</span>
            </Checkbox>
            <Checkbox checked={form.marketingConsent} onChange={set('marketingConsent')}>
              Email me about new kit and offers. <span className="text-mute">(optional – you can change this any time in your account)</span>
            </Checkbox>
          </div>
        )}

        {message && <Alert>{message}</Alert>}
        <SubmitButton busy={busy}>{isLogin ? 'Log in' : 'Create account'}</SubmitButton>
      </form>
    </AuthShell>
  )
}

export function ForgotPassword() {
  useSeo({ title: 'Forgot password', noindex: true })
  const [email, setEmail] = useState('')
  const [state, setState] = useState({ busy: false, done: '', error: '' })

  async function submit(e) {
    e.preventDefault()
    setState({ busy: true, done: '', error: '' })
    try {
      const { message } = await api.forgotPassword(email)
      setState({ busy: false, done: message, error: '' })
    } catch (err) {
      setState({ busy: false, done: '', error: err.errors?.email || err.message })
    }
  }

  return (
    <AuthShell
      headline={['Back in', <span key="g" className="text-blaze">the game.</span>]}
      eyebrow="Forgot password"
      title="Reset your password"
      intro="Enter the email you use for your account and we'll send you a link to choose a new password."
    >
      {state.done ? (
        <div className="mt-10 space-y-6">
          <Alert tone="success">{state.done}</Alert>
          <p className="text-sm text-mute">The link works for 1 hour. Check your spam folder if it hasn't arrived after a few minutes.</p>
          <Link to="/login" className="btn btn-ghost w-full">
            <span>Back to log in</span>
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-10 space-y-5" noValidate>
          <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={state.error} />
          <SubmitButton busy={state.busy}>Send reset link</SubmitButton>
          <p className="text-center text-sm">
            <Link to="/login" className="text-mute hover:text-bone">
              Back to log in
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  )
}

// Also used by new staff: their invitation link opens this page with &invite=1.
export function ResetPassword() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const isInvite = params.get('invite') === '1'
  useSeo({ title: isInvite ? 'Set your password' : 'Choose a new password', noindex: true })
  const { refresh } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [state, setState] = useState({ busy: false, error: '' })
  const [mfaTicket, setMfaTicket] = useState(null)
  const done = () => navigate(isInvite ? '/admin' : '/account', { replace: true, state: { notice: 'Your password has been changed.' } })

  if (mfaTicket) {
    return (
      <AuthShell headline={['Password', <span key="s" className="text-blaze">changed.</span>]} eyebrow="Two-step login" title="Enter your code" intro="Your password has been changed. Enter your code to sign in.">
        <MfaStep ticket={mfaTicket} onDone={done} />
      </AuthShell>
    )
  }

  async function submit(e) {
    e.preventDefault()
    setState({ busy: true, error: '' })
    try {
      const d = await api.resetPassword(token, password)
      if (d.mfaRequired) return setMfaTicket(d.mfaTicket)
      await refresh()
      navigate(isInvite ? '/admin' : '/account', { replace: true, state: { notice: 'Your password has been changed.' } })
    } catch (err) {
      setState({ busy: false, error: err.errors?.password || err.message })
    }
  }

  return (
    <AuthShell
      headline={isInvite ? ['Welcome to', <span key="t" className="text-blaze">the team.</span>] : ['Fresh', <span key="s" className="text-blaze">start.</span>]}
      eyebrow={isInvite ? 'Staff invitation' : 'Reset password'}
      title={isInvite ? 'Set your password' : 'Choose a new password'}
      intro={isInvite ? 'Choose a password for your Mako Sports admin account.' : 'This signs you out on any other devices.'}
    >
      {!token ? (
        <div className="mt-10 space-y-5">
          <Alert>This link is incomplete. Please use the full link from your email, or ask for a new one.</Alert>
          <Link to="/forgot-password" className="btn btn-ghost w-full">
            <span>Get a new link</span>
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-10 space-y-5" noValidate>
          <Field
            label="New password"
            type={showPw ? 'text' : 'password'}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            hint="At least 8 characters, with a letter and a number."
            suffix={<ShowPassword shown={showPw} toggle={() => setShowPw((s) => !s)} />}
          />
          {state.error && (
            <Alert>
              {state.error}{' '}
              {/expired|used/i.test(state.error) && (
                <Link to="/forgot-password" className="font-bold underline">
                  Get a new link
                </Link>
              )}
            </Alert>
          )}
          <SubmitButton busy={state.busy}>{isInvite ? 'Set password' : 'Change password'}</SubmitButton>
        </form>
      )}
    </AuthShell>
  )
}

export function VerifyEmail() {
  useSeo({ title: 'Confirm email', noindex: true })
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const { user, refresh } = useAuth()
  const [state, setState] = useState(token ? { busy: true } : { error: 'This link is incomplete. Please use the full link from your email.' })
  const started = useRef(false)

  // Runs once (the link can only be used once, so React's double-run in development must not repeat it).
  useEffect(() => {
    if (!token || started.current) return
    started.current = true
    api
      .verifyEmail(token)
      .then(({ message }) => {
        setState({ done: message })
        refresh()
      })
      .catch((err) => setState({ error: err.message }))
  }, [token, refresh])

  return (
    <AuthShell headline={['All', <span key="s" className="text-blaze">set.</span>]} eyebrow="Your account" title="Confirm your email">
      <div className="mt-10 space-y-6">
        {state.busy && (
          <p className="flex items-center gap-3 text-mute">
            <Loader2 size={18} className="animate-spin" /> Confirming…
          </p>
        )}
        {state.done && (
          <p className="flex items-center gap-3 rounded-xl border border-emerald-400/40 bg-emerald-400/10 px-4 py-3 text-emerald-300" role="status">
            <MailCheck size={20} /> {state.done}
          </p>
        )}
        {state.error && <Alert>{state.error}</Alert>}
        {!state.busy && (
          <Link to={user ? '/account' : '/login'} className="btn btn-primary w-full">
            <span>{user ? 'Go to my account' : 'Log in'}</span>
          </Link>
        )}
      </div>
    </AuthShell>
  )
}

function ShowPassword({ shown, toggle }) {
  return (
    <button type="button" onClick={toggle} className="p-1 text-mute hover:text-bone" aria-label={shown ? 'Hide password' : 'Show password'}>
      {shown ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
  )
}

function Checkbox({ checked, onChange, error, children }) {
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-3 text-sm text-bone/85">
        <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" aria-invalid={!!error} />
        <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border border-line bg-coal text-ink transition-colors peer-checked:border-blaze peer-checked:bg-blaze peer-focus-visible:outline-2 peer-focus-visible:outline-blaze" aria-hidden>
          {checked && <Check size={14} strokeWidth={3} />}
        </span>
        <span>{children}</span>
      </label>
      {error && <span className="mt-2 block text-sm text-blaze">{error}</span>}
    </div>
  )
}

function Field({ label, error, hint, suffix, ...props }) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-bold uppercase tracking-widest text-mute">{label}</span>
      <span className="relative flex items-center">
        <input {...props} className={`input ${suffix ? 'pr-12' : ''} ${error ? 'border-blaze' : ''}`} aria-invalid={!!error} />
        {suffix && <span className="absolute right-3">{suffix}</span>}
      </span>
      {error ? (
        <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mt-2 block text-sm text-blaze">
          {error}
        </motion.span>
      ) : (
        hint && <span className="mt-2 block text-xs text-mute">{hint}</span>
      )}
    </label>
  )
}
