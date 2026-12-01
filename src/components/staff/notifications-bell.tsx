'use client'
// Staff alert centre: new handoffs, online bookings, cancellations, contact
// requests and system problems, pushed live from the database.
import { useRouter } from 'next/navigation'
import { Popover as P } from 'radix-ui'
import { AnimatePresence, m } from 'motion/react'
import { AlertTriangle, Bell, BellOff, CalendarCheck2, CalendarClock, CalendarX2, CheckCheck, Headset, PhoneCall, RotateCcw, UserCheck, Volume2 } from 'lucide-react'
import { useMarkStaffRead, useStaffNotifications } from '@/hooks/queries'
import { LiveIndicator } from '@/components/realtime/live'
import { useRealtime } from '@/lib/realtime/store'
import { fmt } from '@/lib/time'
import { cn } from '@/lib/utils'
import type { StaffNotification } from '@/types'

const icon: Record<StaffNotification['kind'], typeof Bell> = {
  handoff: Headset,
  handoff_assigned: UserCheck,
  handoff_reopened: RotateCcw,
  booking: CalendarCheck2,
  cancellation: CalendarX2,
  reschedule: CalendarClock,
  contact: PhoneCall,
  system: AlertTriangle,
}

const tone: Record<StaffNotification['priority'], string> = {
  urgent: 'bg-red-100 text-red-600',
  high: 'bg-sun-100 text-sun-600',
  normal: 'bg-brand-50 text-brand-700',
  low: 'bg-ink-50 text-ink-500',
}

export function StaffNotificationsBell({ className }: { className?: string }) {
  const router = useRouter()
  const { data, isLoading } = useStaffNotifications()
  const mark = useMarkStaffRead()
  const muted = useRealtime(s => s.muted)
  const toggleMuted = useRealtime(s => s.toggleMuted)
  const unread = data?.filter(n => !n.read).length ?? 0

  const open = (n: StaffNotification) => {
    if (!n.read) mark.mutate([n.id])
    if (n.href) router.push(n.href)
  }

  return (
    <P.Root>
      <P.Trigger asChild>
        <button className={cn('relative rounded-lg p-2 text-ink-600 transition hover:bg-ink-100 hover:text-ink-950 active:scale-95', className)} aria-label={unread ? `Alerts, ${unread} unread` : 'Alerts'}>
          <Bell className="size-5" />
          <AnimatePresence>
            {unread > 0 && (
              <m.span
                key={unread}
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.4, opacity: 0 }}
                className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-sun-400 px-1 text-[10px] font-bold text-ink-950 ring-2 ring-paper"
              >
                {unread > 9 ? '9+' : unread}
              </m.span>
            )}
          </AnimatePresence>
        </button>
      </P.Trigger>
      <P.Portal>
        <P.Content
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 flex max-h-[min(560px,80dvh)] w-[min(380px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl bg-white shadow-lift ring-1 ring-ink-200 outline-none data-[state=open]:animate-[pop-in_.14s_var(--ease-out-expo)]"
        >
          <div className="flex items-center gap-2 border-b border-ink-100 px-4 py-3">
            <p className="font-semibold text-ink-950">Alerts</p>
            <LiveIndicator label className="ml-1" />
            <button onClick={toggleMuted} className="ml-auto rounded-lg p-1.5 text-ink-500 hover:bg-ink-100" aria-label={muted ? 'Turn alert sounds on' : 'Mute alert sounds'} title={muted ? 'Sounds off' : 'Sounds on'}>
              {muted ? <BellOff className="size-4" /> : <Volume2 className="size-4" />}
            </button>
            {unread > 0 && (
              <button onClick={() => mark.mutate('all')} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50">
                <CheckCheck className="size-3.5" /> Mark all read
              </button>
            )}
          </div>
          <ul className="flex-1 overflow-y-auto">
            {isLoading ? (
              <li className="p-6 text-center text-sm text-ink-500">Loading…</li>
            ) : data?.length ? (
              <AnimatePresence initial={false}>
                {data.map(n => {
                  const I = icon[n.kind] ?? Bell
                  return (
                    <m.li key={n.id} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} transition={{ duration: 0.22 }}>
                      <P.Close asChild>
                        <button onClick={() => open(n)} className={cn('flex w-full gap-3 border-b border-ink-100/70 px-4 py-3 text-left transition-colors hover:bg-ink-50', !n.read && 'bg-sun-50/50')}>
                          <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', tone[n.priority])}>
                            <I className="size-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-ink-950">{n.title}</span>
                            <span className="line-clamp-2 block text-xs text-ink-600">{n.body}</span>
                            <span className="mt-0.5 block text-[11px] text-ink-400">{fmt.relative(n.createdAt)}</span>
                          </span>
                          {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-sun-400" aria-label="Unread" />}
                        </button>
                      </P.Close>
                    </m.li>
                  )
                })}
              </AnimatePresence>
            ) : (
              <li className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                <Bell className="size-6 text-ink-300" />
                <span className="text-sm font-medium text-ink-700">No alerts yet</span>
                <span className="text-xs text-ink-500">New handoffs, online bookings and call-back requests show up here instantly.</span>
              </li>
            )}
          </ul>
        </P.Content>
      </P.Portal>
    </P.Root>
  )
}
