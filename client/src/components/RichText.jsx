import { Fragment } from 'react'
import { Link } from 'react-router-dom'

// Renders the small text format used by content pages. No HTML is ever rendered,
// so nothing typed in the admin can run scripts on the site.
//   ## Heading      ### Smaller heading
//   - list item     (consecutive lines make one list)
//   **bold**        [link text](/a-page-on-this-site) or [text](https://…)
//   A blank line starts a new paragraph.

const SAFE_URL = /^(\/(?!\/)|https:\/\/|mailto:)/

function inline(text, keyBase) {
  const parts = []
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g
  let last = 0
  let m
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    const key = `${keyBase}-${m.index}`
    if (m[1]) parts.push(<strong key={key}>{m[1]}</strong>)
    else if (SAFE_URL.test(m[3])) {
      parts.push(
        m[3].startsWith('/') ? (
          <Link key={key} to={m[3]}>
            {m[2]}
          </Link>
        ) : (
          <a key={key} href={m[3]} rel="noopener noreferrer" target={m[3].startsWith('mailto:') ? undefined : '_blank'}>
            {m[2]}
          </a>
        ),
      )
    } else parts.push(m[2]) // unsafe link: show the words only
    last = re.lastIndex
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

export default function RichText({ text = '', className = 'prose-info' }) {
  const blocks = []
  let list = null
  let para = []
  const flushPara = () => {
    if (para.length) blocks.push({ type: 'p', text: para.join(' ') })
    para = []
  }
  const flushList = () => {
    if (list) blocks.push({ type: 'ul', items: list })
    list = null
  }

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) {
      flushPara()
      flushList()
    } else if (line.startsWith('### ')) {
      flushPara()
      flushList()
      blocks.push({ type: 'h3', text: line.slice(4) })
    } else if (line.startsWith('## ')) {
      flushPara()
      flushList()
      blocks.push({ type: 'h2', text: line.slice(3) })
    } else if (/^[-*] /.test(line)) {
      flushPara()
      ;(list ??= []).push(line.slice(2))
    } else {
      flushList()
      para.push(line)
    }
  }
  flushPara()
  flushList()

  return (
    <div className={className}>
      {blocks.map((b, i) => (
        <Fragment key={i}>
          {b.type === 'h2' && <h2 className="pt-4 font-display text-3xl uppercase text-bone">{inline(b.text, i)}</h2>}
          {b.type === 'h3' && <h3>{inline(b.text, i)}</h3>}
          {b.type === 'p' && <p>{inline(b.text, i)}</p>}
          {b.type === 'ul' && (
            <ul>
              {b.items.map((item, j) => (
                <li key={j}>{inline(item, `${i}-${j}`)}</li>
              ))}
            </ul>
          )}
        </Fragment>
      ))}
    </div>
  )
}
