'use client'
import { Suspense, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { AnimatePresence, m } from 'motion/react'
import { LiveIndicator } from '@/components/realtime/live'
import { Headset, RotateCcw, StickyNote, UserCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState, Select, Skeleton, Textarea } from '@/components/ui/primitives'
import { Dialog, SheetContent, Tabs, TabsList, TabsTrigger } from '@/components/ui/overlay'
import { NoAccess, PageHeader } from '@/components/staff/staff-shell'
import { StaffThread } from '@/components/staff/thread'
import { HandoffStatusBadge, PriorityBadge } from '@/components/shared/status'
import { useHandoffNotes, useHandoffs, useStaff, useUpdateHandoff } from '@/hooks/queries'
import { staffInboxApi, type HandoffView } from '@/lib/api/services'
import { can, useSession } from '@/lib/auth/session'
import { fmt } from '@/lib/time'
import { cn, maskPhone } from '@/lib/utils'
import { useQueryClient } from '@tanstack/react-query'
import type { HandoffPriority } from '@/types'

const rank: Record<HandoffPriority, number> = { urgent: 0, high: 1, normal: 2, low: 3 }
const edge: Record<HandoffPriority, string> = { urgent: 'bg-red-500', high: 'bg-sun-400', normal: 'bg-sky-400', low: 'bg-ink-300' }

function Queue() {
  const session = useSession(s => (s.session?.kind === 'staff' ? s.session : null))
  const params = useSearchParams()
  const router = useRouter()
  const { data, isLoading } = useHandoffs()
  const [tab, setTab] = useState<'open' | 'mine' | 'resolved'>('open')
  const list = useMemo(
    () =>
      (data ?? [])
        .filter(h => (tab === 'resolved' ? h.status === 'resolved' : h.status !== 'resolved') && (tab !== 'mine' || h.assignedStaffId === session?.staffId))
        .sort((a, b) => rank[a.priority] - rank[b.priority] || a.createdAt.localeCompare(b.createdAt)),
    [data, tab, session],
  )
  const selected = data?.find(h => h.id === params.get('id'))
  if (session && !can.handleConversations(session.role)) return <NoAccess />

  return (
    <div>
      <PageHeader title="Handoffs" description="Patients the AI receptionist passed to staff. Most urgent first." actions={<LiveIndicator label />} />
      <Tabs value={tab} onValueChange={v => setTab(v as typeof tab)} className="mb-4">
        <TabsList>
          <TabsTrigger value="open">Open</TabsTrigger>
          <TabsTrigger value="mine">Assigned to me</TabsTrigger>
          <TabsTrigger value="resolved">Resolved</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="space-y-2">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)
        ) : list.length ? (
          <AnimatePresence initial={false}>
          {list.map(h => (
            <m.button
              key={h.id}
              layout="position"
              initial={{ opacity: 0, scale: 0.98, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              onClick={() => router.replace(`/staff/handoffs?id=${h.id}`)}
              className="relative flex w-full items-center gap-4 overflow-hidden rounded-2xl bg-white p-4 pl-6 text-left ring-1 ring-ink-200/70 transition hover:ring-brand-300"
            >
              <span className={cn('absolute inset-y-0 left-0 w-1.5', edge[h.priority])} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink-950">{h.patientName}</p>
                <p className="truncate text-sm text-ink-600">{h.reason}</p>
              </div>
              <div className="hidden text-right text-xs text-ink-500 sm:block">
                <p>{h.assigneeName ?? 'Unassigned'}</p>
                <p>{fmt.relative(h.createdAt)}</p>
              </div>
              <PriorityBadge priority={h.priority} />
              <HandoffStatusBadge status={h.status} />
            </m.button>
          ))}
          </AnimatePresence>
        ) : (
          <div className="rounded-2xl bg-white ring-1 ring-ink-200/70">
            <EmptyState icon={<Headset />} title={tab === 'resolved' ? 'Nothing resolved yet' : 'No open handoffs'} description={tab === 'resolved' ? undefined : 'When a patient asks for a person, it shows up here.'} />
          </div>
        )}
      </div>
      <Dialog open={!!selected} onOpenChange={o => !o && router.replace('/staff/handoffs')}>
        {selected && <HandoffSheet h={selected} />}
      </Dialog>
    </div>
  )
}

function HandoffSheet({ h }: { h: HandoffView }) {
  const me = useSession(s => (s.session?.kind === 'staff' ? s.session : null))
  const staff = useStaff()
  const update = useUpdateHandoff()
  const notes = useHandoffNotes(h.id)
  const qc = useQueryClient()
  const [note, setNote] = useState('')
  const [view, setView] = useState<'chat' | 'notes'>('chat')
  // Someone else picked this up while it was open here (live update).
  const openedWith = useRef(h.assignedStaffId)
  const takenBy = h.assignedStaffId && h.assignedStaffId !== me?.staffId && h.assignedStaffId !== openedWith.current ? (h.assigneeName ?? 'A colleague') : null

  return (
    <SheetContent title={h.patientName} description={`${maskPhone(h.patientPhone)}, raised ${fmt.relative(h.createdAt)}`} className="max-w-2xl">
      <div className="flex h-full flex-col">
        <div className="space-y-4 border-b border-ink-100 p-5">
          <AnimatePresence>
            {takenBy && (
              <m.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="rounded-xl bg-sky-50 px-3 py-2 text-sm font-medium text-sky-800 ring-1 ring-sky-100">
                {takenBy} just took this handoff.
              </m.p>
            )}
          </AnimatePresence>
          <div className="flex flex-wrap items-center gap-2">
            <PriorityBadge priority={h.priority} />
            <HandoffStatusBadge status={h.status} />
            <span className="text-sm text-ink-600">{h.reason}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {h.status !== 'resolved' && h.assignedStaffId !== me?.staffId && (
              <Button size="sm" onClick={() => update.mutate({ id: h.id, patch: { assignedStaffId: me!.staffId, status: 'assigned' } })}>
                <UserCheck /> Accept
              </Button>
            )}
            <Select
              value={h.assignedStaffId ?? ''}
              onChange={e => e.target.value && update.mutate({ id: h.id, patch: { assignedStaffId: e.target.value } })}
              className="h-8 w-auto text-sm"
              aria-label="Assign to"
            >
              <option value="">Assign to…</option>
              {staff.data
                ?.filter(s => s.role !== 'schedule_manager')
                .map(s => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
            </Select>
            <Select value={h.priority} onChange={e => update.mutate({ id: h.id, patch: { priority: e.target.value as HandoffPriority } })} className="h-8 w-auto text-sm" aria-label="Priority">
              {(['low', 'normal', 'high', 'urgent'] as HandoffPriority[]).map(p => (
                <option key={p} value={p}>
                  {p[0].toUpperCase() + p.slice(1)} priority
                </option>
              ))}
            </Select>
            {h.status === 'resolved' ? (
              <Button size="sm" variant="secondary" onClick={() => update.mutate({ id: h.id, patch: { status: 'reopened' } })}>
                <RotateCcw /> Reopen
              </Button>
            ) : (
              <Button size="sm" variant="soft" className="ml-auto" onClick={() => update.mutate({ id: h.id, patch: { status: 'resolved' } })}>
                Mark resolved
              </Button>
            )}
          </div>
          <div className="inline-flex rounded-full bg-ink-100 p-1 text-xs font-semibold">
            {(['chat', 'notes'] as const).map(v => (
              <button key={v} onClick={() => setView(v)} className={cn('rounded-full px-3 py-1 capitalize', view === v ? 'bg-white shadow-soft' : 'text-ink-500')}>
                {v === 'chat' ? 'Conversation' : `Internal notes${notes.data?.length ? ` (${notes.data.length})` : ''}`}
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1">
          {view === 'chat' ? (
            <StaffThread conversationId={h.conversationId} resolved={h.status === 'resolved'} />
          ) : (
            <div className="space-y-4 p-5">
              <p className="flex items-center gap-2 text-xs text-ink-500">
                <StickyNote className="size-4" /> Notes are visible to staff only.
              </p>
              <ul className="space-y-3">
                {notes.data?.map(n => (
                  <li key={n.id} className="rounded-xl bg-sun-50 p-3 text-sm ring-1 ring-sun-100">
                    <p className="text-ink-900">{n.content}</p>
                    <p className="mt-1 text-xs text-ink-500">
                      {n.staffName}, {fmt.relative(n.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
              <Textarea rows={3} value={note} onChange={e => setNote(e.target.value)} placeholder="Add an internal note" />
              <Button
                size="sm"
                disabled={!note.trim()}
                onClick={async () => {
                  await staffInboxApi.addNote(h.id, note)
                  setNote('')
                  qc.invalidateQueries({ queryKey: ['handoff-notes', h.id] })
                }}
              >
                Add note
              </Button>
            </div>
          )}
        </div>
      </div>
    </SheetContent>
  )
}

export default function HandoffsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
      <Queue />
    </Suspense>
  )
}
