'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useQueries } from '@tanstack/react-query'
import { AnimatePresence, m } from 'motion/react'
import { CalendarSearch } from 'lucide-react'
import { Avatar, Skeleton } from '@/components/ui/primitives'
import { doctorsApi } from '@/lib/api/services'
import { qk } from '@/hooks/queries'
import { doctors, services } from '@/lib/data/catalog'
import { clinicDate, fmt } from '@/lib/time'
import { cn, doctorAvatarSrc } from '@/lib/utils'

/**
 * The hero's working centrepiece: pick a specialty, see the real earliest
 * openings across its doctors, tap one to book it.
 */
export function SlotFinder() {
  const [serviceId, setServiceId] = useState(services[0].id)
  const docs = useMemo(() => doctors.filter(d => d.active && d.serviceIds.includes(serviceId)), [serviceId])
  const results = useQueries({
    queries: docs.map(d => ({ queryKey: qk.nextAvailable(d.id), queryFn: () => doctorsApi.nextAvailable(d.id), staleTime: 60_000 })),
  })
  const loading = results.some(r => r.isLoading)
  const openings = docs
    .map((d, i) => ({ doctor: d, next: results[i]?.data }))
    .filter(x => x.next)
    .sort((a, b) => a.next!.slot.startsAt.localeCompare(b.next!.slot.startsAt))
  const today = clinicDate()

  return (
    <div className="rounded-3xl bg-white p-2 shadow-lift ring-1 ring-ink-200/80">
      <div className="flex items-center gap-3 px-4 pt-3 pb-2">
        <CalendarSearch className="size-5 text-brand-600" />
        <p className="text-sm font-semibold text-ink-900">Earliest appointments for</p>
      </div>
      <div className="scrollbar-none flex gap-1.5 overflow-x-auto px-3 pb-3" role="tablist" aria-label="Specialty">
        {services.map(s => (
          <button
            key={s.id}
            role="tab"
            aria-selected={s.id === serviceId}
            onClick={() => setServiceId(s.id)}
            className={cn(
              'relative shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors',
              s.id === serviceId ? 'text-white' : 'text-ink-600 hover:bg-ink-50 hover:text-ink-950',
            )}
          >
            {s.id === serviceId && <m.span layoutId="finder-pill" className="absolute inset-0 rounded-full bg-ink-950" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
            <span className="relative">{s.name}</span>
          </button>
        ))}
      </div>
      <div className="rounded-[1.25rem] bg-ink-50 p-2">
        <AnimatePresence mode="wait" initial={false}>
          {loading ? (
            <m.div key="l" exit={{ opacity: 0 }} className="space-y-2">
              <Skeleton className="h-[68px] rounded-2xl" />
            </m.div>
          ) : openings.length ? (
            <m.ul key={serviceId} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="space-y-2">
              {openings.map(({ doctor, next }) => {
                const isToday = next!.date === today
                return (
                  <li key={doctor.id}>
                    <Link
                      href={`/book?doctor=${doctor.id}&date=${next!.date}&slot=${encodeURIComponent(next!.slot.startsAt)}`}
                      className="group flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-ink-200/70 transition hover:ring-brand-400 active:scale-[0.99]"
                    >
                      <Avatar name={doctor.name} accent={doctor.accent} src={doctorAvatarSrc(doctor)} size={44} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-ink-950">{doctor.name}</p>
                        <p className="truncate text-xs text-ink-500">{next!.count} open slots that day</p>
                      </div>
                      <div className="text-right">
                        <p className={cn('text-xs font-semibold', isToday ? 'text-sun-600' : 'text-ink-500')}>{isToday ? 'Today' : fmt.date(next!.slot.startsAt)}</p>
                        <p className="font-display text-lg leading-tight font-bold text-ink-950">{next!.slot.label}</p>
                      </div>
                      <span className="ml-1 hidden rounded-full bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition group-hover:bg-brand-700 sm:inline">Book</span>
                    </Link>
                  </li>
                )
              })}
            </m.ul>
          ) : (
            <m.p key="e" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-5 text-sm text-ink-600">
              No openings in the next 30 days. Call the front desk and we’ll find you a time.
            </m.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
