import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { cx } from '../lib/format.js'

/**
 * Site pop-ups, in place of the browser's alert and confirm boxes.
 *
 *   const { toast, confirm } = useDialog()
 *   toast({ title: 'Saved', text: '…', action: { label: 'View', to: '/somewhere' } })
 *   if (await confirm({ title: 'Delete this design?', text: '…', confirmLabel: 'Delete', danger: true })) { … }
 */
const DialogContext = createContext(null)
const EASE = [0.16, 1, 0.3, 1]
const TOAST_MS = 5000

export function DialogProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const [ask, setAsk] = useState(null)
  const nextId = useRef(0)

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), [])
  const toast = useCallback((t) => {
    const id = ++nextId.current
    // Newest on top; at most three on screen.
    setToasts((list) => [{ tone: 'success', ...t, id }, ...list].slice(0, 3))
    return id
  }, [])
  const confirm = useCallback((options) => new Promise((resolve) => setAsk({ ...options, resolve })), [])
  const value = useMemo(() => ({ toast, confirm, dismiss }), [toast, confirm, dismiss])

  function answer(yes) {
    ask?.resolve(yes)
    setAsk(null)
  }

  return (
    <DialogContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-3 z-[90] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:items-end">
        <AnimatePresence initial={false}>
          {toasts.map((t) => (
            <Toast key={t.id} toast={t} onClose={() => dismiss(t.id)} />
          ))}
        </AnimatePresence>
      </div>
      <AnimatePresence>{ask && <ConfirmDialog key="confirm" ask={ask} onAnswer={answer} />}</AnimatePresence>
    </DialogContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDialog() {
  const ctx = useContext(DialogContext)
  if (!ctx) throw new Error('useDialog must be used inside DialogProvider')
  return ctx
}

const TONES = {
  success: { icon: CheckCircle2, colour: 'text-blaze', bar: 'bg-blaze' },
  info: { icon: Info, colour: 'text-blaze', bar: 'bg-blaze' },
  error: { icon: AlertTriangle, colour: 'text-red-400', bar: 'bg-red-400' },
}

function Toast({ toast, onClose }) {
  const tone = TONES[toast.tone] ?? TONES.success
  const Icon = tone.icon
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused) return
    const timer = setTimeout(onClose, toast.duration ?? TOAST_MS)
    return () => clearTimeout(timer)
  }, [paused, onClose, toast.duration])

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: 40, transition: { duration: 0.2 } }}
      transition={{ duration: 0.35, ease: EASE }}
      role={toast.tone === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="pointer-events-auto relative w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-coal/95 shadow-[0_18px_50px_rgba(0,0,0,0.55)] backdrop-blur"
    >
      <span className={cx('absolute inset-y-0 left-0 w-1', tone.bar)} />
      <div className="flex gap-3 py-4 pl-5 pr-3">
        <Icon size={22} className={cx('mt-0.5 shrink-0', tone.colour)} />
        <div className="min-w-0 flex-1">
          {toast.title && <p className="font-bold text-bone">{toast.title}</p>}
          {toast.text && <p className="mt-0.5 text-sm text-bone/75">{toast.text}</p>}
          {toast.action && (
            <Link to={toast.action.to} onClick={onClose} className="mt-2 inline-block text-sm font-bold text-blaze hover:underline">
              {toast.action.label}
            </Link>
          )}
        </div>
        <button type="button" onClick={onClose} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-mute transition-colors hover:bg-ink hover:text-bone" aria-label="Close message">
          <X size={16} />
        </button>
      </div>
      {!paused && (
        <motion.span
          className={cx('absolute bottom-0 left-0 h-0.5 opacity-60', tone.bar)}
          initial={{ width: '100%' }}
          animate={{ width: '0%' }}
          transition={{ duration: (toast.duration ?? TOAST_MS) / 1000, ease: 'linear' }}
        />
      )}
    </motion.div>
  )
}

function ConfirmDialog({ ask, onAnswer }) {
  const confirmRef = useRef(null)
  const cancelRef = useRef(null)

  useEffect(() => {
    // Start on the safe choice for destructive actions.
    ;(ask.danger ? cancelRef : confirmRef).current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') onAnswer(false)
      // Keep Tab inside the dialog.
      if (e.key === 'Tab') {
        const order = [cancelRef.current, confirmRef.current]
        const i = order.indexOf(document.activeElement)
        e.preventDefault()
        order[(i + (e.shiftKey ? -1 : 1) + order.length) % order.length]?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [ask, onAnswer])

  return (
    <motion.div className="fixed inset-0 z-[100] grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
      <button type="button" tabIndex={-1} aria-label="Cancel" className="absolute inset-0 cursor-default bg-black/70 backdrop-blur-sm" onClick={() => onAnswer(false)} />
      <motion.div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={ask.text ? 'confirm-text' : undefined}
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.97 }}
        transition={{ duration: 0.3, ease: EASE }}
        className="relative w-full max-w-md rounded-3xl border border-line bg-coal p-7 shadow-[0_30px_80px_rgba(0,0,0,0.6)]"
      >
        <span className={cx('grid h-12 w-12 place-items-center rounded-2xl', ask.danger ? 'bg-red-500/15 text-red-400' : 'bg-blaze/15 text-blaze')}>
          {ask.danger ? <AlertTriangle size={24} /> : <Info size={24} />}
        </span>
        <h2 id="confirm-title" className="mt-5 font-display text-2xl uppercase leading-tight">
          {ask.title}
        </h2>
        {ask.text && (
          <p id="confirm-text" className="mt-2 text-bone/75">
            {ask.text}
          </p>
        )}
        <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button ref={cancelRef} type="button" onClick={() => onAnswer(false)} className="btn btn-ghost">
            <span>{ask.cancelLabel ?? 'Cancel'}</span>
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={() => onAnswer(true)}
            className={cx('btn', ask.danger ? 'border-red-500 bg-red-500 text-white hover:bg-red-600' : 'btn-primary')}
          >
            <span>{ask.confirmLabel ?? 'OK'}</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}
