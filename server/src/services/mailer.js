// Sends transactional email through Resend (https://resend.com) when RESEND_API_KEY and
// EMAIL_FROM are set. Without them, emails are not sent: in development the message is
// printed to the console so links can still be tested.

const RESEND_URL = 'https://api.resend.com/emails'

export const emailEnabled = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

/** Plain, readable email: a heading, paragraphs and one button. */
function layout({ heading, paragraphs, button }) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.5">${escape(p)}</p>`).join('')
  const cta = button
    ? `<p style="margin:24px 0"><a href="${escape(button.url)}" style="background:#22e4f6;color:#070708;padding:12px 22px;border-radius:999px;font-weight:bold;text-decoration:none">${escape(button.label)}</a></p><p style="font-size:12px;color:#666">Or copy this link: ${escape(button.url)}</p>`
    : ''
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#111"><h1 style="font-size:22px">${escape(heading)}</h1>${body}${cta}<p style="font-size:12px;color:#888;margin-top:32px">Mako Sports</p></div>`
}

/**
 * Returns { sent: boolean }. Never throws, so a mail outage can't break sign-up or reset.
 */
export async function sendEmail({ to, subject, heading, paragraphs, button }) {
  const text = [heading, ...paragraphs, button ? `${button.label}: ${button.url}` : ''].join('\n\n')
  if (!emailEnabled()) {
    if (process.env.NODE_ENV !== 'production') console.log(`\n[email not configured] To: ${to}\nSubject: ${subject}\n${text}\n`)
    return { sent: false }
  }
  try {
    const res = await fetch(RESEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, html: layout({ heading, paragraphs, button }), text }),
    })
    if (!res.ok) throw new Error(`Resend responded ${res.status}`)
    return { sent: true }
  } catch (err) {
    console.error('Email failed:', err.message)
    return { sent: false }
  }
}
