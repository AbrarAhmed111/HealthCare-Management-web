'use client'
import Link from 'next/link'
import { AnimatePresence, m } from 'motion/react'
import { Bell, CalendarCheck2, CalendarClock, CalendarX2, CheckCheck, Megaphone, MessageSquareReply } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/primitives'
import { useMarkRead, useNotifications } from '@/hooks/queries'
import { fmt } from '@/lib/time'
import { cn } from '@/lib/utils'
import type { Notification } from '@/types'

const icon: Record<Notification['kind'], typeof Bell> = {
  booking: CalendarCheck2,
  cancellation: CalendarX2,
  reschedule: CalendarClock,
  schedule_change: CalendarClock,
  staff_reply: MessageSquareReply,
  admin: Megaphone,
}

export default function NotificationsPage() {
  const { data, isLoading, isError, refetch } = useNotifications()
  const mark = useMarkRead()
  const unread = data?.filter(n => !n.read).length ?? 0

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink-950 sm:text-4xl">Updates</h1>
          <p className="mt-1 text-ink-500">{unread ? `${unread} unread` : 'You’re all caught up'}</p>
        </div>
        {unread > 0 && (
          <Button variant="secondary" size="sm" onClick={() => mark.mutate('all')}>
            <CheckCheck /> Mark all as read
          </Button>
        )}
      </div>
      <div className="mt-6 overflow-hidden rounded-3xl bg-white ring-1 ring-ink-200/70">
        {isLoading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : isError ? (
          <div className="p-5">
            <ErrorState onRetry={() => refetch()} />
          </div>
        ) : data?.length ? (
          <ul className="divide-y divide-ink-100">
            <AnimatePresence initial={false}>
              {data.map(n => {
                const I = icon[n.kind]
                const body = (
                  <div className={cn('flex gap-4 p-5 transition-colors', !n.read && 'bg-sun-50/60')}>
                    <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', n.read ? 'bg-ink-50 text-ink-500' : 'bg-sun-100 text-sun-600')}>
                      <I className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-ink-950">{n.title}</p>
                      <p className="text-sm text-ink-600">{n.body}</p>
                      <p className="mt-1 text-xs text-ink-400">{fmt.relative(n.createdAt)}</p>
                    </div>
                    {!n.read && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-sun-400" aria-label="Unread" />}
                  </div>
                )
                return (
                  <m.li key={n.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    {n.href ? (
                      <Link href={n.href} onClick={() => !n.read && mark.mutate([n.id])} className="block hover:bg-ink-50">
                        {body}
                      </Link>
                    ) : (
                      <button className="block w-full text-left hover:bg-ink-50" onClick={() => !n.read && mark.mutate([n.id])}>
                        {body}
                      </button>
                    )}
                  </m.li>
                )
              })}
            </AnimatePresence>
          </ul>
        ) : (
          <EmptyState icon={<Bell />} title="No updates yet" description="Booking confirmations and replies from the clinic will appear here." />
        )}
      </div>
    </div>
  )
}
