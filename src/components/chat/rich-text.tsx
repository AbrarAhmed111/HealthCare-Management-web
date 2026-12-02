import Link from 'next/link'
import { Fragment, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

// Small, safe Markdown subset for assistant and staff messages: **bold**,
// `code`, [label](href) and "- " bullet lines. Builds React nodes, never HTML.
// Links go only to clinic pages ("/…") or https URLs.

const INLINE = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g

function inline(text: string, onDark: boolean): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(INLINE)) {
    if (m.index! > last) out.push(text.slice(last, m.index))
    const key = m.index
    if (m[1]) out.push(<strong key={key} className="font-semibold">{m[1]}</strong>)
    else if (m[2]) out.push(<code key={key} className={cn('rounded px-1 py-0.5 font-mono text-[13px]', onDark ? 'bg-white/15' : 'bg-ink-100')}>{m[2]}</code>)
    else {
      const [label, href] = [m[3], m[4]]
      const cls = cn('font-semibold underline decoration-2 underline-offset-2', onDark ? 'decoration-white/50' : 'text-brand-700 decoration-brand-300 hover:decoration-brand-600')
      if (href.startsWith('/') && !href.startsWith('//'))
        out.push(<Link key={key} href={href} className={cls}>{label}</Link>)
      else if (href.startsWith('https://'))
        out.push(<a key={key} href={href} target="_blank" rel="noopener noreferrer" className={cls}>{label}</a>)
      else out.push(m[0])
    }
    last = m.index! + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function RichText({ text, onDark = false }: { text: string; onDark?: boolean }) {
  const blocks: ReactNode[] = []
  let bullets: string[] = []
  const flush = () => {
    if (!bullets.length) return
    blocks.push(
      <ul key={`ul-${blocks.length}`} className="my-1 space-y-1 ps-4">
        {bullets.map((b, i) => (
          <li key={i} className="list-disc marker:text-ink-300">{inline(b, onDark)}</li>
        ))}
      </ul>,
    )
    bullets = []
  }
  text.split('\n').forEach((line, i) => {
    const b = /^\s*[-•*]\s+(.*)$/.exec(line)
    if (b) return void bullets.push(b[1])
    flush()
    blocks.push(line.trim() ? <p key={i}>{inline(line, onDark)}</p> : <div key={i} className="h-2" />)
  })
  flush()
  return <Fragment>{blocks}</Fragment>
}
