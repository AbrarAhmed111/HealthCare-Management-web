'use client'
import { Suspense, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { AnimatePresence, m } from 'motion/react'
import { ArrowLeft, MessagesSquare, Search } from 'lucide-react'
import { Badge, EmptyState, Input, Skeleton } from '@/components/ui/primitives'
import { NoAccess, PageHeader } from '@/components/staff/staff-shell'
import { StaffThread } from '@/components/staff/thread'
import { PriorityBadge } from '@/components/shared/status'
import { useInbox } from '@/hooks/queries'
import { useRealtime } from '@/lib/realtime/store'
import { LiveIndicator } from '@/components/realtime/live'
import { can, useSession } from '@/lib/auth/session'
import { fmt } from '@/lib/time'
import { cn } from '@/lib/utils'

type Filter = 'all' | 'needs_human' | 'open' | 'resolved'

function Inbox() {
  const role = useSession(s => (s.session?.kind === 'staff' ? s.session.role : null))
  const params = useSearchParams()
  const router = useRouter()
  const active = params.get('c')
  const { data, isLoading } = useInbox()
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const list = useMemo(
    () => (data ?? []).filter(c => (filter === 'all' || c.status === filter) && (!q || `${c.patientName} ${c.title}`.toLowerCase().includes(q.toLowerCase()))),
    [data, filter, q],
  )
  const current = data?.find(c => c.id === active)
  const seen = useRealtime(s => s.seen)
  // New patient words since this staff member last opened the thread.
  const unseen = (c: NonNullable<typeof data>[number]) =>
    c.id !== active && c.lastMessage?.senderType === 'patient' && (!seen[c.id] || new Date(c.lastMessage.createdAt).toISOString() > seen[c.id])
  if (role && !can.handleConversations(role)) return <NoAccess />

  return (
    <div>
      <PageHeader title="Conversations" description="Every patient chat with the AI receptionist and staff." actions={<LiveIndicator label />} />
      <div className="grid h-[calc(100dvh-12rem)] min-h-[520px] overflow-hidden rounded-2xl bg-white ring-1 ring-ink-200/70 lg:grid-cols-[340px_1fr]">
        <aside className={cn('flex min-h-0 flex-col border-r border-ink-100', active && 'hidden lg:flex')}>
          <div className="space-y-3 border-b border-ink-100 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-400" />
              <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search" className="h-9 pl-9 text-sm" aria-label="Search conversations" />
            </div>
            <div className="flex gap-1 text-xs font-semibold">
              {(
                [
                  ['all', 'All'],
                  ['needs_human', 'Needs staff'],
                  ['open', 'AI'],
                  ['resolved', 'Resolved'],
                ] as [Filter, string][]
              ).map(([k, l]) => (
                <button key={k} onClick={() => setFilter(k)} className={cn('rounded-full px-2.5 py-1 transition', filter === k ? 'bg-ink-950 text-white' : 'text-ink-500 hover:bg-ink-100')}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <ul className="flex-1 overflow-y-auto p-2">
            {isLoading
              ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="m-2 h-16" />)
              : (
                  <AnimatePresence initial={false}>
                    {list.map(c => {
                      const fresh = unseen(c)
                      return (
                        <m.li key={c.id} layout="position" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 40 }}>
                          <button onClick={() => router.replace(`/staff/conversations?c=${c.id}`)} className={cn('w-full rounded-xl px-3 py-3 text-left transition', c.id === active ? 'bg-brand-50' : 'hover:bg-ink-50')}>
                            <span className="flex items-center gap-2">
                              <span className={cn('truncate text-sm text-ink-950', fresh ? 'font-bold' : 'font-semibold')}>{c.patientName}</span>
                              {c.status === 'needs_human' && <span className="size-2 shrink-0 rounded-full bg-sun-400" aria-label="Needs staff" />}
                              <span className={cn('ml-auto shrink-0 text-[11px]', fresh ? 'font-semibold text-brand-700' : 'text-ink-400')}>{fmt.relative(c.updatedAt)}</span>
                            </span>
                            <span className="mt-0.5 flex items-center gap-2">
                              <span className={cn('truncate text-xs', fresh ? 'font-medium text-ink-800' : 'text-ink-500')}>{c.lastMessage?.content}</span>
                              {fresh && <span className="ml-auto size-2 shrink-0 rounded-full bg-brand-500" aria-label="New message" />}
                            </span>
                          </button>
                        </m.li>
                      )
                    })}
                  </AnimatePresence>
                )}
            {!isLoading && !list.length && <li className="p-6 text-center text-sm text-ink-500">No conversations.</li>}
          </ul>
        </aside>
        <section className={cn('min-h-0', !active && 'hidden lg:block')}>
          {current ? (
            <StaffThread
              key={current.id}
              conversationId={current.id}
              resolved={current.status === 'resolved'}
              header={
                <header className="flex items-center gap-3 border-b border-ink-100 px-4 py-3">
                  <button onClick={() => router.replace('/staff/conversations')} className="rounded-full p-1.5 text-ink-600 hover:bg-ink-100 lg:hidden" aria-label="Back">
                    <ArrowLeft className="size-5" />
                  </button>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink-950">{current.patientName}</p>
                    <p className="truncate text-xs text-ink-500">{current.title}</p>
                  </div>
                  <div className="ml-auto flex gap-2">
                    {current.handoff && <PriorityBadge priority={current.handoff.priority} />}
                    <Badge tone={current.status === 'needs_human' ? 'sun' : current.status === 'resolved' ? 'green' : 'violet'}>
                      {current.status === 'needs_human' ? 'Needs staff' : current.status === 'resolved' ? 'Resolved' : 'With AI'}
                    </Badge>
                  </div>
                </header>
              }
            />
          ) : (
            <EmptyState icon={<MessagesSquare />} title="Select a conversation" description="Conversations needing staff are marked with a yellow dot." className="h-full" />
          )}
        </section>
      </div>
    </div>
  )
}

export default function ConversationsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[520px] rounded-2xl" />}>
      <Inbox />
    </Suspense>
  )
}
