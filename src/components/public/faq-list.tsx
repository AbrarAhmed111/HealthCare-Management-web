'use client'
import { useMemo, useState } from 'react'
import { Accordion } from 'radix-ui'
import { Plus, Search } from 'lucide-react'
import { Input } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import type { FAQ } from '@/types'

export function FaqAccordion({ items }: { items: FAQ[] }) {
  return (
    <Accordion.Root type="single" collapsible className="divide-y divide-ink-100 overflow-hidden rounded-3xl bg-white ring-1 ring-ink-200/70 shadow-soft">
      {items.map(f => (
        <Accordion.Item key={f.id} value={f.id} className="group">
          <Accordion.Header>
            <Accordion.Trigger className="flex w-full items-center justify-between gap-6 px-6 py-5 text-left text-[15px] font-semibold text-ink-900 transition hover:bg-ink-50/60">
              {f.question}
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink-50 text-ink-600 transition-all duration-300 group-data-[state=open]:rotate-45 group-data-[state=open]:bg-brand-600 group-data-[state=open]:text-white">
                <Plus className="size-4" />
              </span>
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Content className="overflow-hidden data-[state=closed]:animate-[acc-up_.22s_ease-out] data-[state=open]:animate-[acc-down_.26s_var(--ease-out-expo)]">
            <p className="px-6 pb-5 text-[15px] leading-relaxed text-ink-600">{f.answer}</p>
          </Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  )
}

export function FaqSearch({ items }: { items: FAQ[] }) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string>('All')
  const cats = ['All', ...Array.from(new Set(items.map(i => i.category)))]
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return items.filter(i => (cat === 'All' || i.category === cat) && (!s || `${i.question} ${i.answer}`.toLowerCase().includes(s)))
  }, [q, cat, items])

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-400" />
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search questions — e.g. parking, fees, reschedule" className="h-14 rounded-2xl pl-12 text-base shadow-soft" aria-label="Search FAQs" />
      </div>
      <div className="scrollbar-none mt-4 flex gap-2 overflow-x-auto pb-1">
        {cats.map(c => (
          <button
            key={c}
            onClick={() => setCat(c)}
            className={cn(
              'shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition active:scale-95',
              cat === c ? 'bg-ink-950 text-white' : 'bg-white text-ink-600 ring-1 ring-ink-200 hover:text-ink-950',
            )}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {filtered.length ? (
          <FaqAccordion items={filtered} />
        ) : (
          <div className="rounded-3xl bg-white p-10 text-center ring-1 ring-ink-200/70">
            <p className="font-semibold text-ink-900">No matching questions</p>
            <p className="mt-1 text-sm text-ink-500">Try another word, or ask our AI receptionist below.</p>
          </div>
        )}
      </div>
    </div>
  )
}
