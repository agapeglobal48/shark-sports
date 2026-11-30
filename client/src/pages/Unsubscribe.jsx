import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { call } from '../api/client.js'
import { useSeo } from '../hooks/useSeo.js'
import { Notice } from '../components/StoreUI.jsx'

// Opened from the link in a newsletter. Asks before unsubscribing, so email scanners that
// open links automatically can't unsubscribe people by accident.
export default function Unsubscribe() {
  useSeo({ title: 'Unsubscribe', noindex: true })
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [state, setState] = useState({ busy: false, message: '', error: '' })

  async function confirm() {
    setState({ busy: true, message: '', error: '' })
    try {
      const { message } = await call.post(`/newsletter/unsubscribe?token=${encodeURIComponent(token)}`)
      setState({ busy: false, message, error: '' })
    } catch (err) {
      setState({ busy: false, message: '', error: err.message })
    }
  }

  return (
    <div className="container-x flex min-h-[60vh] max-w-xl flex-col justify-center pt-28">
      <h1 className="font-display text-5xl uppercase">Unsubscribe</h1>
      {state.message ? (
        <div className="mt-6">
          <Notice tone="success">{state.message}</Notice>
        </div>
      ) : !token ? (
        <div className="mt-6">
          <Notice tone="error">This link is incomplete. Please use the full link from the email.</Notice>
        </div>
      ) : (
        <>
          <p className="mt-4 text-mute">Stop receiving the Mako Sports newsletter? Order and account emails are not affected.</p>
          {state.error && (
            <div className="mt-4">
              <Notice tone="error">{state.error}</Notice>
            </div>
          )}
          <button type="button" onClick={confirm} disabled={state.busy} className="btn btn-primary mt-6 w-fit">
            <span>{state.busy ? 'Unsubscribing…' : 'Yes, unsubscribe me'}</span>
          </button>
        </>
      )}
      <Link to="/" className="mt-8 text-sm font-bold text-blaze hover:underline">
        Back to the shop
      </Link>
    </div>
  )
}
